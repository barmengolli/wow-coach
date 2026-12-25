import { won } from './game';
import type { Run } from './types';

const mean = (rows: Run[], pick: (r: Run) => number | null) => {
  const v = rows.map(pick).filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const sum = (rows: Run[], pick: (r: Run) => number) => rows.reduce((n, r) => n + pick(r), 0);
const share = (part: number, all: number) => (all ? (100 * part) / all : null);

export const numbers = (rows: Run[]) => ({
  won: share(rows.filter((r) => won(r.result)).length, rows.length),
  deaths: mean(rows, (r) => r.deaths),
  groupDeaths: mean(rows, (r) => r.group_deaths),
  dps: mean(rows, (r) => r.dps),
  active: mean(rows, (r) => r.active),
  cooldowns: share(sum(rows, (r) => r.cd_used), sum(rows, (r) => r.cd_possible)),
  wasted: mean(rows, (r) => r.resource_wasted),
  overheal: mean(rows, (r) => r.overheal),
  kicks: mean(rows, (r) => r.kicks),
  potions: mean(rows, (r) => r.potions),
});
export type Numbers = ReturnType<typeof numbers>;

export type Toon = { key: string; character: string; specId: number; runs: Run[]; rating: number | null };
export const toonKey = (r: Pick<Run, 'character' | 'spec_id'>) => `${r.character}-${r.spec_id}`;

// Expects runs newest first. Characters come back in the order they were last played.
export function toons(runs: Run[]): Toon[] {
  const ratings = new Map<string, number>(), out = new Map<string, Toon>();
  for (const r of runs) if (r.rating && !ratings.has(r.character)) ratings.set(r.character, r.rating);
  for (const r of runs) {
    const key = toonKey(r);
    if (!out.has(key)) out.set(key, { key, character: r.character, specId: r.spec_id, runs: [], rating: ratings.get(r.character) ?? null });
    out.get(key)!.runs.push(r);
  }
  return [...out.values()];
}

// The latest 20 runs against everything before them, once there is enough to compare.
export function trend(runs: Run[]) {
  if (runs.length < 30) return null;
  return { recent: numbers(runs.slice(0, 20)), before: numbers(runs.slice(20)) };
}

export function byActivity(runs: Run[]) {
  const groups = Map.groupBy(runs, (r) => r.activity);
  return [...groups].map(([activity, rows]) => {
    const wins = rows.filter((r) => won(r.result));
    return { activity, runs: rows.length, wins: wins.length, share: (100 * wins.length) / rows.length, best: wins.length ? Math.max(...wins.map((r) => r.level)) : null, fastest: wins.length ? Math.min(...wins.map((r) => r.seconds)) : null, deaths: sum(rows, (r) => r.deaths) / rows.length };
  }).sort((a, b) => a.share - b.share || b.deaths - a.deaths);
}

export function killers(runs: Run[]) {
  const count = new Map<string, number>();
  for (const r of runs) for (const d of r.death_log) { const c = d.cause === 'Melee' ? 'Melee hits' : d.cause; count.set(c, (count.get(c) ?? 0) + 1); }
  return [...count].map(([cause, deaths]) => ({ cause, deaths })).sort((a, b) => b.deaths - a.deaths);
}

export function cooldownUse(runs: Run[]) {
  const all = new Map<string, { used: number; possible: number; runs: number }>();
  for (const r of runs) for (const c of r.cooldowns) { const o = all.get(c.ability) ?? { used: 0, possible: 0, runs: 0 }; o.used += c.used; o.possible += c.possible; o.runs++; all.set(c.ability, o); }
  return [...all].map(([ability, o]) => ({ ability, used: o.used / o.runs, possible: o.possible / o.runs, share: (100 * o.used) / o.possible }));
}

// The same number over time, in up to 12 equal groups of runs, oldest first.
export function history(runs: Run[], key: keyof Numbers) {
  const oldest = [...runs].reverse(), groups = Math.min(12, Math.floor(oldest.length / 3));
  return Array.from({ length: groups }, (_, i) => numbers(oldest.slice(Math.floor((i * oldest.length) / groups), Math.floor(((i + 1) * oldest.length) / groups)))[key]);
}

export type Focus = { title: string; detail: string; activity?: string };
// At most three things to work on, worst first.
export function focus(runs: Run[], raid: boolean): Focus[] {
  const out: Focus[] = [], list = byActivity(runs), weak = list.find((a) => a.runs >= 3 && a.share < 100), change = trend(runs), causes = killers(runs);
  const deaths = sum(runs, (r) => r.deaths), early = sum(runs, (r) => r.early_deaths);
  if (weak) out.push(raid ? { title: `Get past ${weak.activity}`, detail: weak.wins ? `${weak.wins} of ${weak.runs} pulls were kills, your lowest rate.` : `${weak.runs} pulls and no kill yet.`, activity: weak.activity } : { title: `Time more ${weak.activity} keys`, detail: `${weak.wins} of ${weak.runs} timed, your lowest rate.`, activity: weak.activity });
  if (change?.recent.deaths != null && change.before.deaths != null && change.recent.deaths > change.before.deaths * 1.15) out.push({ title: 'You\u2019re dying more lately', detail: `${change.recent.deaths.toFixed(2)} deaths per ${raid ? 'pull' : 'key'} in the last 20, up from ${change.before.deaths.toFixed(2)}.` });
  else if (!raid && change?.recent.won != null && change.before.won != null && change.recent.won < change.before.won - 8) out.push({ title: 'Your timed rate is slipping', detail: `${Math.round(change.recent.won)}% in the last 20 keys, down from ${Math.round(change.before.won)}%.` });
  if (!raid && deaths >= 10 && early / deaths >= 0.15) out.push({ title: 'Survive the opening pull', detail: `${early} of your ${deaths} deaths came in the first 90 seconds.` });
  if (causes[0] && causes[0].deaths > 1) out.push({ title: `Plan for ${causes[0].cause === 'Melee hits' ? 'melee hits' : causes[0].cause}`, detail: `It killed you ${causes[0].deaths} times, more than anything else.`.replace('It killed', causes[0].cause === 'Melee hits' ? 'They killed' : 'It killed') });
  return out.slice(0, 3);
}
