// Reads one World of Warcraft combat log and yields a summary per Mythic+ key and per raid pull.
// Only the log owner is summarised. `party` says who else was there, and sync.mjs scrambles those names before anything is sent.
import { createReadStream, readFileSync } from 'node:fs';
import { add, buttonLog, coach, enemyTimeline, gearLevel, LASHES, meleeLog, meleeUptime, NOT_PRESSED, PETS, plainName, POTIONS, pressesOf, round, top } from './coach.mjs';

const load = (name) => JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
export const SEASONS = load('seasons');
export const SPECS = load('specs');
export const VERSION = 11; // raise this when the summary changes, and the uploader reads the logs again
export const SINCE = '20260818'; // the first day the newest VERSION changes anything, so older logs can be left alone



const DAMAGE = new Set(['SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE', 'RANGE_DAMAGE', 'SWING_DAMAGE']);
const HEAL = new Set(['SPELL_HEAL', 'SPELL_PERIODIC_HEAL']);
const ENERGIZE = new Set(['SPELL_ENERGIZE', 'SPELL_PERIODIC_ENERGIZE']);
const RAID_DIFFICULTIES = new Set([14, 15, 16, 17]);
const MINE = 0x1, PLAYER = 0x400;



export function fields(s) {
  const out = []; let cur = '', quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"') quoted = !quoted;
    else if (c === ',' && !quoted) { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur); return out;
}

const dayCache = new Map();
// "12/24/2026 14:33:59.179-7" -> milliseconds since 1970
export function timeOf(stamp) {
  const sp = stamp.indexOf(' '), date = stamp.slice(0, sp), t = stamp.slice(sp + 1);
  let day = dayCache.get(date);
  if (day === undefined) { const [m, d, y] = date.split('/').map(Number); day = Date.UTC(y, m - 1, d); dayCache.set(date, day); }
  const [h, mi, rest] = t.split(':'), m = /^(\d+\.\d+)([-+]\d+(?:\.\d+)?)?/.exec(rest);
  const offset = m[2] === undefined ? -new Date(day).getTimezoneOffset() / 60 : Number(m[2]);
  return day + (Number(h) - offset) * 3600e3 + Number(mi) * 60e3 + Math.round(Number(m[1]) * 1000);
}

// Stats, talents and gear as they were when the key or pull began.
// gear: [slot, item, item level, enchant, gems]. talents: [entry, points], named in data/talents.json.
export function buildOf(line) {
  const m = /^.*?COMBATANT_INFO,[^,]+,([\d.,-]+),\[([^\]]*)\],\([^)]*\),\[(.*?)\],\[/.exec(line); if (!m) return null;
  const n = m[1].split(',').map(Number), gear = [...m[3].matchAll(/\((\d+),(\d+),\(([^)]*)\),\([^)]*\),\(([^)]*)\)\)/g)];
  return {
    stats: { main: Math.max(n[1], n[2], n[4]), crit: n[9], haste: n[14], mastery: n[18], versatility: n[19] },
    talents: [...m[2].matchAll(/\((\d+),(\d+),(\d+)\)/g)].map((t) => [Number(t[2]), Number(t[3])]),
    gear: gear.map((g, slot) => [slot, Number(g[1]), Number(g[2]), Number(g[3].split(',')[0]) || 0, g[4].split(',').filter((_, i) => i % 2 === 0).map(Number).filter(Boolean)]).filter((g) => g[1]),
  };
}

function itemLevel(line) {
  const from = line.indexOf('],('), to = line.indexOf(')],[', from); if (from < 0 || to < 0) return null;
  const items = [...line.slice(from, to).matchAll(/\(\d+,(\d+),\(/g)].map((m) => Number(m[1])); // (item, level, (enchants), ...
  return gearLevel(items);
}

const seasonAt = (ms) => SEASONS.filter((s) => Date.parse(s.start) - 864e5 <= ms).at(-1) ?? null;

function begin(mode, t, info) {
  return { mode, t0: t, last: t, ...info, end: null, damage: 0, healing: 0, overhealing: 0, kicks: 0, who: new Map(), specs: new Map(), itemLevels: new Map(), builds: new Map(), damageBy: new Map(), timeline: enemyTimeline(), buttons: buttonLog(), melee: meleeLog(), mobs: new Map(), deaths: [], others: [], hits: [], fighting: new Set(), presses: [], casts: new Map(), castTimes: new Map(), gained: new Map(), lost: new Map(), aura: { stack: 0, paired: false, gained: 0, wasted: 0, before: 0, droppedAt: 0 }, log: [], buffs: new Map(), bosses: [], tanksDown: new Map(), stopped: new Set(), castBegan: new Map(), owners: new Map(), party: new Map() };
}

function finish(r, season) {
  if (!r.who.size) return null;
  const guid = top(r.who, 1)[0][0], name = r.names.get(guid).split('-')[0], specId = r.specs.get(guid) ?? 0;
  const spec = SPECS[specId] ?? { role: 'DPS', cooldowns: {}, resource: null };
  const seconds = r.end ? r.end.seconds : round((r.last - r.t0) / 1000);
  if (seconds < (r.mode === 'mplus' && !r.end ? 120 : 10)) return null;

  // Stretches of fighting: seconds with damage, joined over gaps of up to 5 seconds.
  const segs = [];
  for (const s of [...r.fighting].sort((a, b) => a - b)) {
    const g = segs.at(-1);
    if (g && s - g[1] <= 5) g[1] = s + 1; else segs.push([s, s + 1]);
  }
  const fights = segs.filter(([a, b]) => b - a >= 3);
  const presses = r.presses.map((t) => t / 1000).sort((a, b) => a - b), died = r.deaths.map((d) => d.t / 1000);
  let combat = 0, idle = 0, p = 0;
  for (const [a, b] of fights) {
    while (p < presses.length && presses[p] < a) p++;
    let prev = a;
    const step = (t) => {
      const gap = t - prev;
      if (!(gap > 2.5 && died.some((d) => d >= prev - 1 && d <= t))) { combat += gap; if (gap > 2.5) idle += gap - 1.5; }
      prev = t;
    };
    while (p < presses.length && presses[p] <= b) step(presses[p++]);
    step(b);
  }
  const from = fights[0]?.[0] ?? r.t0 / 1000, to = fights.at(-1)?.[1] ?? r.last / 1000;

  let cut = 0;
  const cooldowns = Object.entries(spec.cooldowns).map(([ability, cd]) => {
    const uses = pressesOf((r.castTimes.get(ability) ?? []).map((x) => x / 1000));
    for (const t of uses) {
      const f = fights.find(([a, b]) => a - 3 <= t && t <= b);
      if (!f || f[1] - t < 8 || died.some((d) => d - t >= 0 && d - t <= 8)) cut++;
    }
    return { ability, used: uses.length, possible: Math.max(uses.length, Math.floor((to - from) / cd) + 1) };
  });

  let wasted = null;
  if (spec.resource) {
    const { aura, power } = spec.resource;
    const lost = aura ? r.aura.wasted : r.lost.get(String(power)) ?? 0, all = lost + (aura ? r.aura.gained : r.gained.get(String(power)) ?? 0);
    wasted = all ? round((100 * lost) / all, 1) : null;
  }

  const { sizes, ...timeline } = r.timeline.done(seconds, spec.burst ? pressesOf((r.castTimes.get(spec.burst.aura) ?? []).map((t) => (t - r.t0) / 1000)) : []);
  const limit = season.timers[r.activity];
  const result = r.mode === 'raid' ? (r.end.success ? 'Kill' : 'Wipe') : !r.end ? 'Not finished' : seconds <= limit * 60 ? 'Timed' : 'Over time';
  return {
    id: `${guid}-${r.t0}`, mode: r.mode, season: season.id, started_at: new Date(r.t0).toISOString(), character: name, spec_id: specId, activity: r.activity, level: r.level, result, seconds: Math.round(seconds),
    rating: r.end?.rating ?? null, score: r.end?.score ?? null,
    dps: Math.round(r.damage / Math.max(seconds, 1)), active: combat > 10 ? round(100 * (1 - idle / combat), 1) : null,
    cd_used: cooldowns.reduce((n, c) => n + c.used, 0), cd_possible: cooldowns.reduce((n, c) => n + c.possible, 0), cd_cut: cut,
    potions: [...r.casts].reduce((n, [a, c]) => n + (POTIONS.has(a) ? c : 0), 0), potions_possible: Math.floor((to - from) / 300) + 1,
    resource_wasted: wasted, overheal: spec.role === 'Healer' && r.healing ? round((100 * r.overhealing) / r.healing, 1) : null,
    kicks: r.kicks, deaths: r.deaths.length, early_deaths: r.deaths.filter((d) => d.t - r.t0 <= 90e3).length, group_deaths: r.others.length,
    death_log: r.deaths.map((d) => ({ second: Math.round((d.t - r.t0) / 1000), cause: d.cause, after_other: d.afterOther, ...deathDetail(d, r, spec) })),
    cooldowns, casts: top(r.casts, 20).filter(([, n]) => n > 1).map(([ability, n]) => ({ ability, casts: n, per_minute: round(n / Math.max(combat / 60, 0.1), 2) })), bosses: r.bosses, coach: { ...coach({ log: r.log, buffs: r.buffs, end: r.last / 1000, casts: r.casts }, spec), item_level: r.itemLevels.get(guid) ?? null, melee: r.mode === 'mplus' && spec.melee ? meleeOf(r, guid, fights) : null, stopped: [...r.stopped], sizes },
    damage: [...r.damageBy].map(([what, d]) => ({ what, ids: [...d.ids], amount: Math.round(d.amount) })).sort((a, b) => b.amount - a.amount).slice(0, 30),
    buttons: r.mode === 'mplus' ? buttons(r, spec) : null,
    party: [...r.specs].filter(([g]) => g !== guid && r.names.has(g)).map(([g, spec_id]) => { const [name, realm = ''] = r.names.get(g).split('-'), p = tally(r, g); return { guid: g, name, realm, spec_id, deaths: p.deaths, kicks: p.kicks }; }),
    timeline, build: buildOf(r.builds.get(guid) ?? ''),
  };
}

// Everything in seconds since 1970, like `fights`.
function meleeOf(r, guid, fights) {
  const others = [...r.specs].filter(([g, id]) => g !== guid && SPECS[id]?.melee && SPECS[id].role === 'DPS').map(([g, id]) => [id, g]);
  return meleeUptime(r.melee, guid, fights, r.bosses.map((b) => [b.boss, r.t0 / 1000 + b.killed_at - b.fight, r.t0 / 1000 + b.killed_at]), others);
}

// Your presses and pulls, with the name of each kind of enemy.
function buttons(r, spec) {
  const since = (t) => t === null ? null : t - r.t0 / 1000, buffs = new Map([...r.buffs].map(([n, list]) => [n, list.map((w) => ({ start: since(w.start), end: since(w.end) }))]));
  const b = r.buttons.done(spec, buffs, since(r.last / 1000), r.bosses);
  return b && { ...b, mobs: Object.fromEntries([...r.mobs].filter(([id]) => b.pulls.some((p) => p.mobs.some(([m]) => m === id)))) };
}

const tally = (r, guid) => r.party.get(guid) ?? r.party.set(guid, { deaths: 0, kicks: 0 }).get(guid);

// Was your interrupt ready when the cast that killed you began?
function kickReady(d, r, spec) {
  const began = d.castBegan.get(d.cause); if (!spec.kick || began === undefined || d.t - began > 8e3) return null;
  const used = (r.castTimes.get(spec.kick.ability) ?? []).filter((x) => x <= began).at(-1);
  return used === undefined || began - used >= spec.kick.every * 1000;
}

function deathDetail(d, r, spec) {
  const t = d.t, hits = d.hits.filter((h) => t - h.t <= 30e3 && h.before !== null), last = hits.at(-1);
  const steady = hits.findLast((h) => h.before >= 0.8), from = hits.filter((h) => steady && h.t >= steady.t), taken = new Map();
  for (const h of from) add(taken, h.what, h.amount);
  const all = [...taken.values()].reduce((a, b) => a + b, 0);
  const guards = Object.entries(spec.defensives ?? {}).map(([ability, { every, lasts }]) => {
    const used = (r.castTimes.get(ability) ?? []).filter((x) => x <= t).at(-1), ago = used === undefined ? Infinity : (t - used) / 1000;
    return { ability, state: ago <= lasts + 0.5 ? 'up' : ago >= every ? 'ready' : 'recharging' };
  });
  const buff = spec.selfHeal && r.buffs.get(spec.selfHeal.ready)?.some((b) => b.start < t / 1000 - 1.5 && (b.end === null || b.end >= t / 1000 - 0.5));
  return {
    last_hit_from: last ? round(100 * last.before) : null, fell_in: steady ? round((t - steady.t) / 1000, 1) : null,
    taken: top(taken, 3).map(([what, n]) => ({ what, share: round((100 * n) / all) })), defensives: guards, heal_ready: spec.selfHeal ? !!buff : null,
    tank_down: d.tankDown === null ? null : round(d.tankDown, 1), kick_ready: kickReady(d, r, spec),
  };
}

export async function* readLog(path) {
  let r = null, inside = true, rest = '';
  const names = new Map(), done = [];
  const close = () => { const season = r && seasonAt(r.t0); if (season) { const s = finish(r, season); if (s) done.push(s); } r = null; };

  const hit = (what, id, amount) => { const d = r.damageBy.get(what) ?? { ids: new Set(), amount: 0 }; d.amount += amount; if (what !== PETS) d.ids.add(id); r.damageBy.set(what, d); };
  // Health is logged after the hit, so adding the hit back gives health before it.
  const hurt = (f, i, amount, what, t) => {
    const known = f[i] === f[5], left = Number(f[i + 2]), max = Number(f[i + 3]);
    r.hits.push({ t, what, amount, before: known && max ? Math.min(1, (left + amount) / max) : null, max: known ? max : null });
    if (r.hits.length > 200) r.hits.shift();
  };

  const onLine = (line) => {
    const gap = line.indexOf('  '); if (gap < 0) return;
    const comma = line.indexOf(',', gap), ev = line.slice(gap + 2, comma < 0 ? undefined : comma);
    const at = () => timeOf(line.slice(0, gap)), split = () => fields(line.slice(gap + 2));

    if (ev === 'CHALLENGE_MODE_START') {
      close(); const f = split(), t = at();
      if (seasonAt(t)?.timers[f[1]]) { r = begin('mplus', t, { names, activity: f[1], instance: f[2], level: Number(f[4]) }); inside = true; }
      return;
    }
    if (ev === 'CHALLENGE_MODE_END') {
      if (r?.mode !== 'mplus') return;
      const f = split(); if (Number(f[2])) r.end = { seconds: Number(f[4]) / 1000, score: round(Number(f[5]), 1), rating: Math.round(Number(f[6])) };
      close(); return;
    }
    if (ev === 'ENCOUNTER_START') {
      const f = split(), t = at(), level = Number(f[3]);
      if (r?.mode === 'mplus') { if (f[5] === r.instance) return; close(); } // a boss somewhere else: you left the key without ending it
      r = null;
      if (RAID_DIFFICULTIES.has(level) && seasonAt(t)?.raidInstances.includes(Number(f[5]))) { r = begin('raid', t, { names, activity: f[2], instance: f[5], level }); inside = true; }
      return;
    }
    if (!r) return;
    if (ev === 'ENCOUNTER_END') {
      const f = split(), success = f[5] === '1', fight = Math.round(Number(f[6]) / 1000);
      if (r.mode === 'mplus') { if (success) r.bosses.push({ boss: f[2], killed_at: Math.round((at() - r.t0) / 1000), fight }); }
      else { r.end = { seconds: fight, success }; close(); }
      return;
    }
    if (ev === 'ZONE_CHANGE') { inside = split()[1] === r.instance; return; }
    if (!inside) return;

    if (ev === 'UNIT_DIED') {
      const f = split(); if (!f[5].startsWith('Player-') || f.at(-1) !== '0') return;
      const t = at(); r.melee.died(f[5], t / 1000);
      const tanks = [...r.specs].filter(([, id]) => SPECS[id]?.role === 'Tank').map(([g]) => g);
      if (SPECS[r.specs.get(f[5])]?.role === 'Tank') r.tanksDown.set(f[5], t);
      // Seconds since the last tank died, if none is standing. Not counted when you are the tank.
      const tankDown = tanks.length && !tanks.includes(f[5]) && tanks.every((g) => r.tanksDown.has(g)) ? (t - Math.max(...r.tanksDown.values())) / 1000 : null;
      if (Number(f[7]) & MINE) r.deaths.push({ t, tankDown, castBegan: new Map(r.castBegan), hits: r.hits.slice(), cause: r.hits.filter((h) => t - h.t <= 6000).at(-1)?.what ?? 'Unknown', afterOther: r.others.some((o) => t - o >= 0 && t - o <= 15e3) });
      else { r.others.push(t); tally(r, f[5]).deaths++; }
      return;
    }
    if (ev === 'COMBATANT_INFO') { const m = /^COMBATANT_INFO,(Player-[^,]+),(.*?),\[/.exec(line.slice(gap + 2)); if (m) { r.specs.set(m[1], Number(m[2].split(',').at(-1))); const level = itemLevel(line); if (level) r.itemLevels.set(m[1], level); if (!r.builds.has(m[1])) r.builds.set(m[1], line); } return; }
    if (ev === 'SPELL_RESURRECT') { r.tanksDown.delete(split()[5]); return; }
    // Enemy casts: when each began, and which ones anyone in the group has stopped.
    if (ev === 'SPELL_CAST_START' && line.startsWith('Creature-', comma + 1)) { r.castBegan.set(split()[10], at()); return; }
    if (ev === 'SPELL_INTERRUPT') { const f = split(); if (f[5].startsWith('Creature-') && f[13]) r.stopped.add(f[13]); tally(r, r.owners.get(f[1]) ?? f[1]).kicks++; }
    // Names of the group, and whose pet is whose, so a pet's interrupt counts for its owner.
    if (ev === 'SPELL_CAST_SUCCESS') {
      const who = line.slice(comma + 1, line.indexOf(',', comma + 1));
      if (r.specs.has(who)) { if (!names.has(who)) names.set(who, split()[2]); } else if (who.startsWith('Pet-') && !r.owners.has(who)) r.owners.set(who, split()[13]);
    }
    if ((ev === 'SWING_DAMAGE' || ev === 'SWING_MISSED' || ev === 'SPELL_DAMAGE') && line.startsWith('Player-', comma + 1)) {
      const who = line.slice(comma + 1, line.indexOf(',', comma + 1));
      if (SPECS[r.specs.get(who)]?.melee && (ev !== 'SPELL_DAMAGE' || LASHES.has(split()[10]))) r.melee.swing(who, at() / 1000);
    }
    if (ev === 'SPELL_CAST_SUCCESS' && line.startsWith('Player-', comma + 1)) r.melee.acted(line.slice(comma + 1, line.indexOf(',', comma + 1)), at() / 1000);
    // A tank who casts again is back up, however that happened.
    if (r.tanksDown.size && ev === 'SPELL_CAST_SUCCESS') { const who = line.slice(comma + 1, line.indexOf(',', comma + 1)); if (r.tanksDown.has(who) && at() - r.tanksDown.get(who) > 1500) r.tanksDown.delete(who); }
    if (ev.startsWith('SPELL_AURA_')) {
      if (!line.includes(',0x511,')) return;
      const f = split(), a = r.aura; if (!(Number(f[7]) & MINE && Number(f[7]) & PLAYER)) return;
      if (!r.buffs.has(f[10])) r.buffs.set(f[10], []);
      const list = r.buffs.get(f[10]), open = list.at(-1)?.end === null ? list.at(-1) : null;
      if (ev === 'SPELL_AURA_REMOVED') { if (open) open.end = at() / 1000; } else if (!open) list.push({ start: at() / 1000, end: null });
      if (f[10] !== 'Maelstrom Weapon') return;
      if (ev === 'SPELL_AURA_REMOVED' || ev === 'SPELL_AURA_REMOVED_DOSE') { a.before = a.stack; a.droppedAt = at(); }
      if (ev === 'SPELL_AURA_APPLIED') { a.stack = 1; a.paired = false; a.gained++; }
      else if (ev === 'SPELL_AURA_APPLIED_DOSE') { a.stack = Number(f.at(-1)); a.paired = true; a.gained++; }
      else if (ev === 'SPELL_AURA_REMOVED') { a.stack = 0; a.paired = false; }
      else if (ev === 'SPELL_AURA_REMOVED_DOSE') { a.stack = Number(f.at(-1)); a.paired = false; }
      else if (ev === 'SPELL_AURA_REFRESH') { if (a.paired) a.paired = false; else if (a.stack >= 10) a.wasted++; }
      return;
    }

    if (ev === 'SWING_DAMAGE_LANDED') {
      if (!line.includes(',0x511,')) return;
      const f = split(); if (Number(f[7]) & MINE && Number(f[7]) & PLAYER && f.length >= 35) hurt(f, 9, (Number(f[28]) || 0) + (Number(f[34]) || 0) - Math.max(0, Number(f[30]) || 0), 'Melee', at());
      return;
    }
    const damage = DAMAGE.has(ev), heal = HEAL.has(ev);
    if (damage) r.fighting.add(Math.floor(at() / 1000));
    if (!damage && !heal && !ENERGIZE.has(ev) && ev !== 'SPELL_CAST_SUCCESS' && ev !== 'SPELL_CAST_START' && ev !== 'SPELL_INTERRUPT') return;
    if (!line.includes(',0x511,') && !line.includes(',0x1111,') && !line.includes(',0x2111,')) return;
    const f = split(), from = Number(f[3]), to = Number(f[7]), mine = from & MINE, me = mine && from & PLAYER;
    if (damage) {
      const swing = ev === 'SWING_DAMAGE', i = swing ? 28 : 31; if (f.length < i + 7) return;
      const amount = (Number(f[i]) || 0) + (Number(f[i + 6]) || 0) - Math.max(0, Number(f[i + 2]) || 0);
      if (mine && !(to & MINE)) { r.damage += amount; r.last = at(); r.timeline.add((r.last - r.t0) / 1000, f[5], amount); if (me) { const mob = Number(f[5].split('-')[5]) || 0; r.mobs.set(mob, f[6]); r.buttons.hit((r.last - r.t0) / 1000, swing ? 'Melee' : plainName(f[10]), f[5], mob, amount); } hit(from & PLAYER ? (swing ? 'Melee' : plainName(f[10])) : PETS, swing ? 1 : Number(f[9]), amount); }
      if (!swing && to & MINE && to & PLAYER) hurt(f, 12, amount, f[10], at());
    } else if (heal) {
      if (mine) { r.healing += Number(f[31]) || 0; r.overhealing += Number(f[33]) || 0; }
    } else if (ENERGIZE.has(ev)) {
      if (to & MINE && to & PLAYER) { add(r.gained, f.at(-2), Number(f.at(-4)) || 0); add(r.lost, f.at(-2), Number(f.at(-3)) || 0); }
    } else if (ev === 'SPELL_INTERRUPT') { if (mine) r.kicks++; }
    else if (me) {
      if (ev === 'SPELL_CAST_SUCCESS') { add(r.who, f[1], 1); names.set(f[1], f[2]); }
      if (ev === 'SPELL_CAST_START') { r.presses.push(at()); return; }
      if (NOT_PRESSED.has(f[10])) return;
      const t = at(), a = r.aura; r.presses.push(t); add(r.casts, f[10], 1);
      const stacks = t - a.droppedAt < 100 ? Math.max(a.stack, a.before) : a.stack; r.log.push({ t: t / 1000, what: f[10], stacks }); r.buttons.press((t - r.t0) / 1000, plainName(f[10]), stacks);
      if (!r.castTimes.has(f[10])) r.castTimes.set(f[10], []); r.castTimes.get(f[10]).push(t);
    }
  };

  for await (const chunk of createReadStream(path, { encoding: 'utf8', highWaterMark: 1 << 22 })) {
    const lines = (rest + chunk).split('\n'); rest = lines.pop();
    for (const l of lines) onLine(l.endsWith('\r') ? l.slice(0, -1) : l);
    while (done.length) yield done.shift();
  }
  if (rest) onLine(rest);
  if (r?.mode === 'mplus') close();
  yield* done;
}
