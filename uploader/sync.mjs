// Finds new combat logs on this PC, summarises them and sends the summaries to WoW Coach.
//   node uploader/sync.mjs          send anything new
//   node uploader/sync.mjs --dry    show what would be sent, without sending
//   node uploader/sync.mjs --all    read every log again (after a change to the reader)
import { once } from 'node:events';
import { availableParallelism } from 'node:os';
import { createInterface } from 'node:readline/promises';
import { Worker } from 'node:worker_threads';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { codeOf, scramble } from './party.mjs';
import { SEASONS, SINCE, VERSION } from './parser.mjs';

const here = import.meta.dirname, CONFIG = path.join(here, 'config.json'), STATE = path.join(here, 'state.json');
const DEFAULT_LOGS = 'C:\\Program Files (x86)\\World of Warcraft\\_retail_\\Logs';
const dry = process.argv.includes('--dry'), all = process.argv.includes('--all');
const readJson = (f, fallback) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : fallback);

// Tries the address and token with nothing to save, so a typo shows up before any log is read.
// Returns what is wrong, or nothing. `ask` means new answers would fix it.
async function problem({ url, token }) {
  if (!url) return { ask: true, text: 'The WoW Coach address is missing.' };
  if (!token) return { ask: true, text: 'The upload token is missing.' };
  let res;
  try { res = await fetch(`${url}/api/ingest`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{"runs":[]}' }); }
  catch { return { ask: true, text: `Couldn't reach ${url}. Check the address and your internet connection.` }; }
  const error = (await res.json().catch(() => null))?.error;
  if (!error) return { ask: true, text: `${url} answered, but it isn't WoW Coach. Copy the address you use to open the site.` };
  if (res.status !== 400) return { ask: res.status === 401, text: error }; // 400 is "you sent no runs", which is right
}

const tidy = (text) => { try { return new URL(/^https?:/i.test(text) ? text : `https://${text}`).origin; } catch { return ''; } };

async function settings() {
  const saved = readJson(CONFIG, null);
  if (dry) return saved ?? { logs: DEFAULT_LOGS };
  let wrong = saved ? await problem(saved) : { ask: true };
  if (!wrong) return saved;
  if (wrong.text) console.error(wrong.text);
  if (!wrong.ask || !process.stdin.isTTY || process.argv.includes('--quiet')) process.exit(1);

  console.log('\nYour answers are saved in uploader/config.json on this PC only.\n');
  const rl = createInterface({ input: process.stdin, output: process.stdout }), old = saved ?? {}, config = {};
  const ask = async (label, fallback) => (await rl.question(`${label}${fallback ? ` [${fallback}]` : ''}: `)).trim() || fallback || '';
  do config.logs = await ask('Logs folder', old.logs || DEFAULT_LOGS); while (!existsSync(config.logs) && (console.error(`Can't find ${config.logs}.`), true));
  while (true) {
    config.url = tidy(await ask('WoW Coach address, such as https://wow-coach.vercel.app', config.url || old.url));
    config.token = config.url ? await ask('Upload token (the UPLOAD_TOKEN you set in Vercel)') : '';
    wrong = await problem(config);
    if (!wrong) break;
    console.error(`\n${wrong.text}\n`);
    if (!wrong.ask) process.exit(1);
  }
  rl.close();
  writeFileSync(CONFIG, JSON.stringify(config, null, 2));
  console.log('\nConnected.');
  return config;
}

// The Warcraft Logs uploader renames logs to "Archive-...", so both names count as one file.
function findLogs(folder) {
  const seen = new Map(), start = Math.min(...SEASONS.map((s) => Date.parse(s.start))) - 864e5;
  for (const dir of [folder, path.join(folder, 'warcraftlogsarchive')]) {
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir)) {
      const m = /WoWCombatLog-(\d\d)(\d\d)(\d\d)_(\d{6})\.txt$/i.exec(file);
      if (!m || Date.UTC(2000 + Number(m[3]), m[1] - 1, m[2]) < start) continue;
      const full = path.join(dir, file);
      seen.set(`20${m[3]}${m[1]}${m[2]}_${m[4]}`, { full, size: statSync(full).size });
    }
  }
  return [...seen].sort(([a], [b]) => (a < b ? -1 : 1));
}

async function send(config, runs) {
  for (let i = 0; i < runs.length; i += 50) {
    const res = await fetch(`${config.url}/api/ingest`, { method: 'POST', headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ runs: runs.slice(i, i + 50) }) });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw Object.assign(new Error(body.error ?? `WoW Coach answered with code ${res.status}.`), { status: res.status });
    }
  }
}

const config = await settings();
if (!existsSync(config.logs)) { console.error(`Can't find ${config.logs}. Fix "logs" in uploader/config.json.`); process.exit(1); }
// A new upload token makes new codes for your group, so that means reading everything again too.
const before = readJson(STATE, {}), token = config.token ? codeOf('token', config.token) : before.token, fresh = before.version !== VERSION || before.token !== token, kept = before.version === VERSION - 1 && before.token === token ? Object.entries(before).filter(([key]) => /^\d{8}_/.test(key) && key < SINCE) : [], state = all ? { version: VERSION, token } : fresh ? { version: VERSION, token, ...Object.fromEntries(kept) } : before;
if (fresh && Object.keys(before).length) console.log(`The log reader has learned something new, so ${kept.length ? 'your recent logs are' : 'every log is'} read once more.`);
const todo = findLogs(config.logs).filter(([key, f]) => state[key] !== f.size);
console.log(todo.length ? `${todo.length} new or changed logs.` : 'Nothing new.');

// Half of the PC's cores, up to 6, so it stays usable while this runs.
let sent = 0, failed = 0, done = 0, stop = false;
const queue = [...todo], reader = () => new Worker(new URL('./reader.mjs', import.meta.url));
async function readThrough() {
  let worker = reader();
  while (!stop && queue.length) {
    const [key, file] = queue.shift(), name = path.basename(file.full);
    try {
      worker.postMessage(file.full);
      const [{ runs, error }] = await once(worker, 'message').catch((e) => { worker = reader(); throw e; });
      if (error) throw new Error(error);
      if (dry) for (const r of runs) console.log(`  ${r.started_at.slice(0, 16)}  ${r.character}  ${r.activity} ${r.mode === 'mplus' ? '+' : 'difficulty '}${r.level}  ${r.result}`);
      else { await send(config, runs.map((r) => ({ ...r, party: scramble(r.party, config.token) }))); state[key] = file.size; writeFileSync(STATE, JSON.stringify(state)); }
      sent += runs.length; console.log(`${++done}/${todo.length}  ${name}  ${runs.length} runs`);
    } catch (e) {
      failed++; console.error(`${++done}/${todo.length}  ${name}  failed: ${e.message}`);
      if (!stop && (e.message === 'fetch failed' || (e.status && e.status !== 400))) { stop = true; console.error('Stopping. Nothing is lost: run it again once this is fixed.'); }
    }
  }
  await worker.terminate();
}
await Promise.all(Array.from({ length: Math.min(todo.length, 6, Math.ceil(availableParallelism() / 2)) }, readThrough));
console.log(`${dry ? 'Would send' : 'Sent'} ${sent} runs.${failed ? ` ${failed} logs failed and will be tried again next time.` : ''}`);
process.exitCode = failed ? 1 : 0;
