import 'server-only';
import { add, buttonLog, coach, enemyTimeline, gearLevel, isItem, NOT_PRESSED, PETS, plainName, POTIONS, pressesOf } from '@uploader/coach.mjs';
import { parseSeason, specOf } from './game';
import { getRival, saveRival } from './db';
import { namesFor } from './items';
import type { Build, Rival, RunDetail } from './types';
import { wcl } from './wcl';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Pick = { report: string; fight: number; name: string; seconds: number; dps: number; when: number; itemLevel: number | null };
const slug = (s: string) => s.replace(/[^A-Za-z]/g, '');
const keyOf = (p: { report: string; fight: number }) => `${p.report}:${p.fight}`;

// Saved before the app kept as much as it does now, so the same rival is read once more.
export const outdated = (rival: Rival, run: RunDetail) => !rival.timeline || (!!run.build && rival.build === undefined) || (!!run.buttons && (rival.buttons ? rival.buttons.cut ?? 1 : 0) < (run.buttons.cut ?? 1));

// Finds someone of your spec who timed the same key in about the same time, with about the same gear, and did more damage.
export async function findRival(run: RunDetail) {
  const before = await getRival(run.id), old = before?.rival && outdated(before.rival, run) ? keyOf(before.rival) : '', seen = (before?.seen ?? []).filter((k) => k !== old), notes: Record<string, unknown> = {};
  try {
    const found = await candidates(run, notes), fresh = found.filter((p) => !seen.includes(keyOf(p))), tried: string[] = [];
    if (!found.length) throw new Error(`No one on Warcraft Logs timed ${run.activity} +${run.level} in a similar time, with similar gear and more damage than you. Try another key.`);
    if (!fresh.length) throw new Error('You have seen every close match for this key. Try another key.');
    for (const p of fresh.slice(0, 5)) {
      tried.push(keyOf(p));
      const rival = await read(p, run);
      const other = run.cooldowns.filter((c) => c.used).some((c) => !rival.cooldowns.find((x) => x.ability === c.ability)?.used);
      if (other || rival.dps <= run.dps) continue; // plays a different build, or isn't ahead once counted your way
      const names = await namesFor([run.build, rival.build]);
      Object.assign(notes, { talents: rival.build?.talents.length ?? null, gear: rival.build?.gear.length ?? null, names: Object.keys(names.items).length, enchants: Object.keys(names.enchants).length });
      await saveRival({ run_id: run.id, rival, seen: [...seen, ...tried], notes });
      return;
    }
    await saveRival({ run_id: run.id, rival: before?.rival ?? null, seen: [...seen, ...tried], notes });
    throw new Error('The closest matches play a different build. Search again to try the next ones.');
  } catch (e) {
    const problem = e instanceof Error ? e.message : 'Something went wrong.', now = await getRival(run.id);
    await saveRival({ run_id: run.id, rival: now?.rival ?? null, seen: now?.seen ?? seen, notes: { ...notes, problem } });
  }
}

async function candidates(run: RunDetail, notes: Record<string, unknown>): Promise<Pick[]> {
  const spec = specOf(run.spec_id), limit = parseSeason(run.season).timers[run.activity] * 60;
  const zones = (await wcl('{ worldData { zones { id name brackets { min } encounters { id name } } } }')).worldData.zones as any[];
  const zone = zones.filter((z) => z.encounters?.some((e: any) => e.name === run.activity)).sort((a, b) => Number(/mythic\+/i.test(b.name)) - Number(/mythic\+/i.test(a.name)) || b.id - a.id)[0];
  if (!zone) throw new Error(`Warcraft Logs has no rankings for ${run.activity}.`);
  const encounter = zone.encounters.find((e: any) => e.name === run.activity).id;
  const page = async (bracket: number, n: number) => {
    const d = (await wcl('query($e:Int!,$c:String,$s:String,$b:Int,$p:Int){ worldData { encounter(id:$e) { characterRankings(className:$c, specName:$s, bracket:$b, page:$p, metric:dps, includeCombatantInfo:true) } } }', { e: encounter, c: slug(spec.className), s: slug(spec.name), b: bracket, p: n })).worldData.encounter.characterRankings;
    if (d?.error) throw new Error(`Warcraft Logs: ${d.error}`);
    return d;
  };
  // A bracket is a key level, counted from the lowest one, so check that the rows really are your level.
  const levelOf = (r: any) => r.hardModeLevel ?? r.keystoneLevel ?? r.bracketData;
  let bracket = 0, first: any = null;
  for (const b of [...new Set([zone.brackets?.min != null ? run.level - zone.brackets.min + 1 : 0, run.level, run.level - 1])].filter((x) => x > 0)) {
    const d = await page(b, 1); if (d?.rankings?.some((r: any) => levelOf(r) === run.level)) { bracket = b; first = d; break; }
  }
  Object.assign(notes, { zone: zone.name, bracket, fields: Object.keys(first?.rankings?.[0] ?? {}) });
  if (!first) throw new Error(`Warcraft Logs has no ${spec.name} ${spec.className} logs for ${run.activity} +${run.level} yet.`);

  const rows: any[] = []; let d = first, pages = 1;
  const near = () => rows.filter((r) => levelOf(r) === run.level && r.report?.code && r.name !== run.character && r.duration <= limit * 1000 && Math.abs(r.duration / 1000 - run.seconds) <= run.seconds * 0.12 && r.amount > run.dps * 1.03 && r.amount < run.dps * 1.5);
  for (;;) { rows.push(...(d.rankings ?? [])); if (!d.hasMorePages || pages >= 8 || near().length >= 30) break; d = await page(bracket, ++pages); }
  Object.assign(notes, { pages, rows: rows.length, near: near().length });

  const picks = near().map((r): Pick => ({ report: r.report.code, fight: r.report.fightID, name: r.name, seconds: r.duration / 1000, dps: r.amount, when: r.startTime, itemLevel: levelOfGear(r.combatantInfo?.gear ?? r.gear) }))
    .sort((a, b) => Math.abs(a.seconds - run.seconds) - Math.abs(b.seconds - run.seconds)).slice(0, 12);
  await Promise.all(picks.filter((p) => p.itemLevel == null).slice(0, 8).map(async (p) => { p.itemLevel = await lookUpItemLevel(p).catch(() => null); }));
  notes.itemLevels = picks.map((p) => p.itemLevel);
  const mine = run.coach?.item_level;
  // Lower is closer. One item level counts like 2% of the key's length, and older logs count a little less.
  const distance = (p: Pick) => (100 * Math.abs(p.seconds - run.seconds)) / run.seconds + (p.itemLevel != null && mine ? 2 * Math.abs(p.itemLevel - mine) : 12) + Math.abs(p.when - Date.parse(run.started_at)) / (14 * 864e5);
  return picks.filter((p) => p.itemLevel == null || !mine || Math.abs(p.itemLevel - mine) <= 8).sort((a, b) => distance(a) - distance(b));
}

const levelOfGear = (gear: any[] | undefined) => (gear ? gearLevel(gear.map((g) => Number(g?.itemLevel) || 0)) : null);
async function lookUpItemLevel(p: Pick) {
  const d = (await wcl('query($c:String!,$f:Int!){ reportData { report(code:$c) { playerDetails(fightIDs:[$f], includeCombatantInfo:true) } } }', { c: p.report, f: p.fight })).reportData.report.playerDetails;
  const all = Object.values(d?.data?.playerDetails ?? d?.playerDetails ?? {}).flat() as any[], me = all.find((x) => x.name === p.name);
  return levelOfGear(me?.combatantInfo?.gear) ?? me?.maxItemLevel ?? null;
}

// Stats, talents and gear when the key began, in the same shape as your own logs give. The rest of the group only as specs.
async function builds(at: { c: string; f: number }, who: number): Promise<{ build: Build | null; group: number[] }> {
  const all = (await wcl('query($c:String!,$f:Int!){ reportData { report(code:$c) { events(dataType:CombatantInfo, fightIDs:[$f], limit:300) { data } } } }', at)).reportData.report.events.data as any[], first = new Map<number, any>();
  for (const e of all ?? []) if (!first.has(e.sourceID)) first.set(e.sourceID, e);
  const me = first.get(who), n = (x: any) => Number(x) || 0;
  return {
    group: [...first].filter(([id]) => id !== who).map(([, e]) => n(e.specID)).filter(Boolean),
    build: me ? {
      stats: { main: Math.max(n(me.strength), n(me.agility), n(me.intellect)), crit: n(me.critMelee ?? me.critSpell), haste: n(me.hasteMelee ?? me.hasteSpell), mastery: n(me.mastery), versatility: n(me.versatilityDamageDone) },
      talents: (me.talentTree ?? []).map((t: any) => [n(t.id), n(t.rank)]),
      gear: (me.gear ?? []).map((g: any, slot: number) => [slot, n(g?.id), n(g?.itemLevel), n(g?.permanentEnchant), (g?.gems ?? []).map((x: any) => n(x.id))]).filter((g: any) => g[1]),
    } : null,
  };
}

// Reads one player's key and counts it exactly like the log reader counts yours.
async function read(p: Pick, run: RunDetail): Promise<Rival> {
  const spec = specOf(run.spec_id), at = { c: p.report, f: p.fight };
  const report = (await wcl('query($c:String!,$f:Int!){ reportData { report(code:$c) { startTime fights(fightIDs:[$f]) { keystoneLevel keystoneTime startTime endTime friendlyPlayers dungeonPulls { name encounterID kill startTime endTime } } masterData { actors { id gameID name type } abilities { gameID name icon } } } } }', at)).reportData.report;
  const fight = report.fights[0], who = report.masterData.actors.find((a: any) => a.type === 'Player' && a.name === p.name && fight.friendlyPlayers.includes(a.id));
  if (!who) throw new Error('A match\u2019s log could not be read. Search again to try the next one.');
  const names = new Map<number, string>(report.masterData.abilities.map((a: any) => [a.gameID, a.name])), scope = { ...at, s: who.id };

  const events = async (type: string, filter?: string) => {
    const out: any[] = []; let start: number | null = fight.startTime;
    for (let i = 0; start != null && i < 6; i++) {
      const e: any = (await wcl(`query($c:String!,$f:Int!,$s:Int!,$a:Float,$b:Float,$x:String){ reportData { report(code:$c) { events(dataType:${type}, fightIDs:[$f], sourceID:$s, startTime:$a, endTime:$b, filterExpression:$x, limit:10000) { data nextPageTimestamp } } } }`, { ...scope, a: start, b: fight.endTime, x: filter })).reportData.report.events;
      out.push(...e.data); start = e.nextPageTimestamp;
    }
    return out;
  };
  const [tables, casts, hits, { build, group }] = await Promise.all([
    wcl('query($c:String!,$f:Int!,$s:Int!){ reportData { report(code:$c) { damage: table(dataType:DamageDone, fightIDs:[$f], sourceID:$s) deaths: table(dataType:Deaths, fightIDs:[$f], sourceID:$s) } } }', scope),
    events('Casts'), events('DamageDone'), builds(at, who.id).catch(() => ({ build: null, group: [] })),
  ]);
  // The buffs that matter: the resource, the burst cooldown, potions, and any trinket they pressed.
  const pressed = new Set(casts.map((e) => names.get(e.abilityGameID) ?? '')), items = [...pressed].filter((n) => n && !NOT_PRESSED.has(n) && (POTIONS.has(n) || isItem(n, spec)));
  const watched = [spec.resource?.aura, spec.burst?.aura, ...items].filter(Boolean).map((n) => `"${n}"`).join(','), buffs = watched ? await events('Buffs', `ability.name in (${watched})`) : [];

  // Replay buffs and casts together, so each cast knows how many stacks it went out with.
  const log: { t: number; what: string; stacks: number }[] = [], windows = new Map<string, { start: number; end: number | null }[]>(), count = new Map<string, number>();
  let stack = 0, dropped = 0, droppedAt = 0, paired = false, gained = 0, wasted = 0;
  const order = (e: any) => (e.type === 'cast' ? 1 : 0);
  for (const e of [...buffs, ...casts].sort((a, b) => a.timestamp - b.timestamp || order(a) - order(b))) {
    const what = names.get(e.abilityGameID) ?? '', t = e.timestamp / 1000;
    if (e.type === 'cast') { if (what && !NOT_PRESSED.has(what)) { add(count, what, 1); log.push({ t, what, stacks: t - droppedAt < 0.1 ? Math.max(stack, dropped) : stack }); } continue; }
    if (what && what !== spec.resource?.aura) {
      const list = windows.get(what) ?? []; windows.set(what, list); const open = list.at(-1)?.end === null ? list.at(-1)! : null;
      if (e.type === 'removebuff') { if (open) open.end = t; } else if (e.type === 'applybuff' && !open) list.push({ start: t, end: null });
    }
    if (what !== spec.resource?.aura) continue;
    if (e.type === 'removebuff' || e.type === 'removebuffstack') { dropped = stack; droppedAt = t; stack = e.type === 'removebuff' ? 0 : e.stack; paired = false; }
    else if (e.type === 'applybuff') { stack = 1; paired = false; gained++; }
    else if (e.type === 'applybuffstack') { stack = e.stack; paired = true; gained++; }
    else if (e.type === 'refreshbuff') { if (paired) paired = false; else if (stack >= 10) wasted++; }
  }

  // Warcraft Logs groups and renames abilities in its tables, so match by spell ID and use the name from your own log.
  const yours = new Map((run.damage ?? []).flatMap((d) => (d.ids ?? []).map((id) => [id, d.what] as const))), damage = new Map<string, number>(), line = enemyTimeline(), buttons = buttonLog(), actors = new Map<number, { gameID: number; name: string }>(report.masterData.actors.map((a: any) => [a.id, a])), mobs: Record<string, string> = {}; let own = 0;
  const since = (t: number) => t - fight.startTime / 1000;
  for (const x of log) buttons.press(since(x.t), plainName(x.what), x.stacks);
  for (const e of hits) {
    if (e.type !== 'damage' || e.sourceID !== who.id || e.targetIsFriendly) continue;
    const amount = (e.amount ?? 0) + (e.absorbed ?? 0); own += amount;
    line.add((e.timestamp - fight.startTime) / 1000, `${e.targetID}.${e.targetInstance ?? 0}`, amount);
    const what = yours.get(e.abilityGameID) ?? plainName(names.get(e.abilityGameID) ?? 'Other'), mob = actors.get(e.targetID); add(damage, what, amount);
    if (mob) mobs[mob.gameID] = mob.name;
    buttons.hit(since(e.timestamp / 1000), what, `${e.targetID}.${e.targetInstance ?? 0}`, mob?.gameID ?? 0, amount);
  }
  const seconds = (fight.keystoneTime || fight.endTime - fight.startTime) / 1000, total = Math.max(own, (tables.reportData.report.damage.data.entries ?? []).reduce((n: number, e: any) => n + e.total, 0));
  if (total - own > total * 0.002) add(damage, PETS, total - own);
  const marks = spec.burst ? pressesOf(log.filter((x) => x.what === spec.burst!.aura).map((x) => x.t - fight.startTime / 1000)) : [];
  const bosses = (fight.dungeonPulls ?? []).filter((x: any) => x.encounterID > 0 && x.kill).map((x: any) => ({ boss: x.name, killed_at: Math.round((x.endTime - fight.startTime) / 1000), fight: Math.round((x.endTime - x.startTime) / 1000) }));
  const byButton = buttons.done(spec, new Map([...windows].map(([n, list]) => [n, list.map((w) => ({ start: since(w.start), end: w.end === null ? null : since(w.end) }))])), since(fight.endTime / 1000), bosses);
  const shown = new Set([...(byButton?.names ?? []), ...(run.buttons?.names ?? [])]), icons: Record<string, string> = {};
  for (const a of report.masterData.abilities) { const n = plainName(a.name ?? ''); if (shown.has(n) && a.icon) icons[n] ??= String(a.icon).replace(/\.(jpg|png)$/, ''); }
  return {
    report: p.report, fight: p.fight, level: fight.keystoneLevel, seconds: Math.round(seconds), dps: Math.round(total / seconds), started_at: new Date(report.startTime + fight.startTime).toISOString(),
    deaths: tables.reportData.report.deaths?.data?.entries?.length ?? 0, resource_wasted: gained + wasted ? Math.round((1000 * wasted) / (gained + wasted)) / 10 : null,
    coach: { ...coach({ log, buffs: windows, end: fight.endTime / 1000, casts: count }, spec), item_level: p.itemLevel },
    damage: [...damage].map(([what, amount]) => ({ what, amount })).sort((a, b) => b.amount - a.amount).slice(0, 30),
    timeline: line.done(seconds, marks),
    buttons: byButton && { ...byButton, mobs }, icons,
    casts: [...count].map(([ability, n]) => ({ ability, casts: n })).sort((a, b) => b.casts - a.casts).slice(0, 30),
    cooldowns: Object.keys(spec.cooldowns).map((ability) => ({ ability, used: pressesOf(log.filter((x) => x.what === ability).map((x) => x.t)).length })),
    bosses, build, group,
  };
}
