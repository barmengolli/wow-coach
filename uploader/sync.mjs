// Finds new combat logs on this PC, summarises them and sends the summaries to WoW Coach.
//   node uploader/sync.mjs          send anything new
//   node uploader/sync.mjs --dry    show what would be sent, without sending
//   node uploader/sync.mjs --all    read every log again (after a change to the reader)
import { createInterface } from 'node:readline/promises';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readLog, SEASONS } from './parser.mjs';

const here = import.meta.dirname, CONFIG = path.join(here, 'config.json'), STATE = path.join(here, 'state.json');
const DEFAULT_LOGS = 'C:\\Program Files (x86)\\World of Warcraft\\_retail_\\Logs';
const dry = process.argv.includes('--dry'), all = process.argv.includes('--all');
const readJson = (f, fallback) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : fallback);

async function settings() {
  const saved = readJson(CONFIG, null);
  if (saved) return saved;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  console.log('First run. Your answers are saved in uploader/config.json on this PC only.\n');
  const logs = (await rl.question(`Logs folder [${DEFAULT_LOGS}]: `)).trim() || DEFAULT_LOGS;
  if (dry) { rl.close(); return { logs }; }
  const url = (await rl.question('WoW Coach address, such as https://wow-coach.vercel.app: ')).trim().replace(/\/+$/, '');
  const token = (await rl.question('Upload token (the UPLOAD_TOKEN you set in Vercel): ')).trim();
  rl.close();
  const config = { logs, url, token };
  writeFileSync(CONFIG, JSON.stringify(config, null, 2));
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
  for (let i = 0; i < runs.length; i += 100) {
    const res = await fetch(`${config.url}/api/ingest`, { method: 'POST', headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ runs: runs.slice(i, i + 100) }) });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error ?? `WoW Coach answered with code ${res.status}.`);
    }
  }
}

const config = await settings();
if (!existsSync(config.logs)) { console.error(`Can't find ${config.logs}. Fix "logs" in uploader/config.json.`); process.exit(1); }
const state = all ? {} : readJson(STATE, {});
const todo = findLogs(config.logs).filter(([key, f]) => state[key] !== f.size);
console.log(todo.length ? `${todo.length} new or changed logs.` : 'Nothing new.');

let sent = 0, failed = 0;
for (const [n, [key, file]] of todo.entries()) {
  try {
    const runs = []; for await (const run of readLog(file.full)) runs.push(run);
    if (dry) for (const r of runs) console.log(`  ${r.started_at.slice(0, 16)}  ${r.character}  ${r.activity} ${r.mode === 'mplus' ? '+' : 'difficulty '}${r.level}  ${r.result}`);
    else { await send(config, runs); state[key] = file.size; writeFileSync(STATE, JSON.stringify(state)); }
    sent += runs.length; console.log(`${n + 1}/${todo.length}  ${path.basename(file.full)}  ${runs.length} runs`);
  } catch (e) {
    failed++; console.error(`${n + 1}/${todo.length}  ${path.basename(file.full)}  failed: ${e.message}`);
    if (/token|fetch failed|code 5/.test(e.message)) { console.error('Stopping. Nothing is lost: run it again once this is fixed.'); break; }
  }
}
console.log(`${dry ? 'Would send' : 'Sent'} ${sent} runs.${failed ? ` ${failed} logs failed and will be tried again next time.` : ''}`);
process.exitCode = failed ? 1 : 0;
