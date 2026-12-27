import { specName, specOf, won } from './game';
import { toonKey } from './stats';
import type { Run } from './types';

const sum = (rows: Run[], pick: (r: Run) => number) => rows.reduce((n, r) => n + pick(r), 0);
export const rate = (rows: Run[]) => (rows.length ? (100 * rows.filter((r) => won(r.result)).length) / rows.length : 0);
const hours = (rows: Run[]) => sum(rows, (r) => r.seconds) / 3600;

export const totals = (rows: Run[]) => ({
  keys: rows.length, timed: rows.filter((r) => r.result === 'Timed').length, over: rows.filter((r) => r.result === 'Over time').length, left: rows.filter((r) => r.result === 'Not finished').length,
  hours: hours(rows), deaths: sum(rows, (r) => r.deaths), groupDeaths: sum(rows, (r) => r.group_deaths), kicks: sum(rows, (r) => r.kicks),
  best: Math.max(0, ...rows.filter((r) => r.result === 'Timed').map((r) => r.level)), rating: Math.max(0, ...rows.map((r) => r.rating ?? 0)),
});
export type Totals = ReturnType<typeof totals>;

// Harder keys are timed less and kill more, so raw rates only say who played the easier keys.
// This says what your own season average would have been on the same key levels.
const BANDS = [9, 11, 12, 13, 14, 15, 99];
const bandOf = (level: number) => BANDS.findIndex((top) => level <= top);
export function fair(all: Run[]) {
  const bands = BANDS.map((_, i) => all.filter((r) => bandOf(r.level) === i)), wins = bands.map((b) => rate(b) / 100), dying = bands.map((b) => sum(b, (r) => r.deaths) / (hours(b) || 1));
  return (rows: Run[]) => {
    const p = rows.map((r) => wins[bandOf(r.level)]), expected = p.reduce((a, b) => a + b, 0), spread = Math.sqrt(p.reduce((a, b) => a + b * (1 - b), 0)), got = rows.filter((r) => won(r.result)).length;
    const deaths = sum(rows, (r) => r.deaths), due = rows.reduce((n, r) => n + (dying[bandOf(r.level)] * r.seconds) / 3600, 0);
    return {
      timed: rate(rows), versus: rows.length ? (100 * (got - expected)) / rows.length : 0, // points above or below your average
      luck: spread ? (got - expected) / spread : 0, // how many times bigger than ordinary chance
      perHour: deaths / (hours(rows) || 1), dying: due ? deaths / due : 1, dyingLuck: due ? (deaths - due) / Math.sqrt(due) : 0, // 1.5 means half again as many deaths as your average
    };
  };
}
// Two sets of your keys on the same key levels: how many more out of 100 the first set timed, and how sure that is.
export function against(a: Run[], b: Run[]) {
  let weight = 0, gap = 0, spread = 0;
  for (const i of BANDS.keys()) {
    const x = a.filter((r) => bandOf(r.level) === i), y = b.filter((r) => bandOf(r.level) === i); if (!x.length || !y.length) continue;
    const w = (x.length * y.length) / (x.length + y.length), p = rate([...x, ...y]) / 100;
    weight += w; gap += (w * (rate(x) - rate(y))) / 100; spread += w * p * (1 - p);
  }
  return { points: weight ? (100 * gap) / weight : 0, luck: spread ? gap / Math.sqrt(spread) : 0 };
}
export type Fair = ReturnType<ReturnType<typeof fair>>;

const ROLE = { Healer: 'healing', Tank: 'tanking', DPS: 'playing DPS' } as Record<string, string>;
const PARTS = [['before noon', 0, 12], ['between noon and 5 PM', 12, 17], ['after 5 PM', 17, 24]] as const;
const hourOf = (iso: string) => Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/Denver' }).format(new Date(iso)));

export type Finding = { title: string; detail: string; size: number };
// Things about you as a player. Each one is compared at the same key levels, and only said
// when it is too big to be chance (about 1 in 50 or rarer), so a quiet season says little.
export function findings(all: Run[]): Finding[] {
  if (all.length < 40) return [];
  const out: Finding[] = [], judge = fair(all), p = (x: number) => `${Math.round(x)}%`, solid = 2.3;
  const groups = <T,>(key: (r: Run) => T, least: number) => [...Map.groupBy(all, key)].filter(([, r]) => r.length >= least).map(([k, r]) => ({ k, r, ...judge(r) }));
  const signed = (x: number) => `${Math.abs(Math.round(x))} points ${x > 0 ? 'above' : 'below'}`;

  const roles = groups((r) => specOf(r.spec_id).role, 20).sort((a, b) => b.versus - a.versus), top = roles[0], low = roles.at(-1);
  if (top && low && top !== low && (top.luck >= solid || low.luck <= -solid)) out.push({ title: `You time more keys ${ROLE[top.k]}`, detail: `${p(top.timed)} timed, against ${p(low.timed)} ${ROLE[low.k]}. On the same key levels that is ${signed(top.versus)} and ${signed(low.versus)} your average.`, size: Math.max(top.luck, -low.luck) });
  // The raw rates often differ only because one role played easier keys. That is worth knowing too.
  else if (top && low && top !== low) { const raw = [...roles].sort((a, b) => b.timed - a.timed), a = raw[0], b = raw.at(-1)!; if (a.timed - b.timed >= 6) out.push({ title: 'Your role isn\u2019t what decides your keys', detail: `You timed ${p(a.timed)} ${ROLE[a.k]} and ${p(b.timed)} ${ROLE[b.k]}, but mostly because the keys were different levels. On the same levels, every role is within ${Math.ceil(Math.max(...roles.map((r) => Math.abs(r.versus))))} points of your average.`, size: 3 }); }
  const calm = [...roles].sort((a, b) => a.dying - b.dying), safe = calm[0], risky = calm.at(-1);
  if (safe && risky && safe !== risky && (risky.dyingLuck >= solid || safe.dyingLuck <= -solid)) out.push({ title: `You die most ${ROLE[risky.k]}`, detail: `${risky.perHour.toFixed(1)} deaths an hour, against ${safe.perHour.toFixed(1)} ${ROLE[safe.k]}.`, size: Math.max(risky.dyingLuck, -safe.dyingLuck) });

  const people = groups(toonKey, 20), name = (r: Run) => `${r.character} (${specName(r.spec_id)})`;
  const hero = people.filter((x) => x.luck >= solid).sort((a, b) => b.luck - a.luck)[0], hard = people.filter((x) => x.luck <= -solid).sort((a, b) => a.luck - b.luck)[0];
  if (hero) out.push({ title: `${hero.r[0].character} is your most reliable`, detail: `${name(hero.r[0])} timed ${p(hero.timed)} of ${hero.r.length} keys, ${signed(hero.versus)} your average on the same levels.`, size: hero.luck });
  if (hard) out.push({ title: `${hard.r[0].character} is your hardest climb`, detail: `${name(hard.r[0])} timed ${p(hard.timed)} of ${hard.r.length} keys, ${signed(hard.versus)} your average on the same levels.`, size: -hard.luck });
  for (const role of ['DPS', 'Healer', 'Tank']) {
    const same = people.filter((x) => specOf(x.r[0].spec_id).role === role).sort((a, b) => a.dying - b.dying), a = same[0], b = same.at(-1);
    if (!a || !b || a === b) continue;
    // Both have to be compared with each other here, not with the whole season.
    const da = sum(a.r, (r) => r.deaths), db = sum(b.r, (r) => r.deaths), gap = Math.log(b.dying / a.dying) / Math.sqrt(1 / Math.max(da, 1) + 1 / Math.max(db, 1));
    if (gap >= solid) out.push({ title: `${a.r[0].character} dies least of your ${{ DPS: 'DPS characters', Healer: 'healers', Tank: 'tanks' }[role]}`, detail: `${a.perHour.toFixed(1)} deaths an hour as ${specName(a.r[0].spec_id)}, against ${b.perHour.toFixed(1)} on ${name(b.r[0])}.`, size: gap });
  }

  const places = groups((r) => r.activity, 20).sort((a, b) => a.luck - b.luck), worst = places[0], best = places.at(-1);
  if (worst && worst.luck <= -solid) out.push({ title: `${worst.k} is your worst dungeon`, detail: `${p(worst.timed)} of ${worst.r.length} timed, ${signed(worst.versus)} your average on the same levels.`, size: -worst.luck });
  if (best && best.luck >= solid) out.push({ title: `${best.k} is your best dungeon`, detail: `${p(best.timed)} of ${best.r.length} timed, ${signed(best.versus)} your average on the same levels.`, size: best.luck });

  const times = groups((r) => PARTS.findIndex(([, a, b]) => { const h = hourOf(r.started_at); return h >= a && h < b; }), 40).sort((a, b) => a.luck - b.luck), slow = times[0];
  if (slow && slow.luck <= -solid) out.push({ title: `Your keys go worse ${PARTS[slow.k][0]}`, detail: `${p(slow.timed)} timed, ${signed(slow.versus)} your average on the same levels.`, size: -slow.luck });

  // The first level where you time less than half, after one where you time most.
  const steps = [...Map.groupBy(all, (r) => r.level)].filter(([, r]) => r.length >= 10).sort(([a], [b]) => a - b), wall = steps.findIndex(([, r], i) => i > 0 && rate(r) < 50 && rate(steps[i - 1][1]) >= 60);
  if (wall > 0) out.push({ title: `+${steps[wall][0]} is your wall`, detail: `You time ${p(rate(steps[wall - 1][1]))} at +${steps[wall - 1][0]} and ${p(rate(steps[wall][1]))} at +${steps[wall][0]}.`, size: 6 });

  const good = all.filter((r) => won(r.result)), bad = all.filter((r) => !won(r.result)), perKey = (rows: Run[]) => sum(rows, (r) => r.deaths + r.group_deaths) / rows.length;
  if (good.length >= 20 && bad.length >= 20 && perKey(bad) > 1.5 * perKey(good)) out.push({ title: 'Deaths decide your keys', detail: `Your group dies ${perKey(good).toFixed(1)} times in keys you time and ${perKey(bad).toFixed(1)} times in the rest.`, size: 5 });

  const half = Math.floor(all.length / 2), late = judge(all.slice(0, half)), early = judge(all.slice(half)); // newest first
  if (Math.abs(late.luck - early.luck) / Math.SQRT2 >= solid) out.push({ title: late.versus > early.versus ? 'You got better as the season went on' : 'Your season got harder', detail: `On the same key levels, your second half was ${Math.round(Math.abs(late.versus - early.versus))} points ${late.versus > early.versus ? 'better' : 'worse'} than your first.`, size: Math.abs(late.luck - early.luck) / Math.SQRT2 });
  return out.sort((a, b) => b.size - a.size);
}

// How far into a season to look, so a new season is compared with the same number of days of the last one.
export const within = (rows: Run[], start: string, days: number) => rows.filter((r) => (Date.parse(r.started_at) - Date.parse(start)) / 864e5 <= days);

export type Column = { label: string; tip: string; timed: number; over: number; left: number };
const column = (label: string, tip: string, rows: Run[]): Column => { const t = totals(rows); return { label, tip, timed: t.timed, over: t.over, left: t.left }; };
export function byWeek(rows: Run[], start: string, day: (iso: string) => string): Column[] {
  const week = (r: Run) => Math.max(0, Math.floor((Date.parse(r.started_at) - Date.parse(start)) / 6048e5)), groups = Map.groupBy(rows, week), last = Math.max(...groups.keys());
  return Array.from({ length: last + 1 }, (_, i) => { const d = day(new Date(Date.parse(start) + i * 6048e5 + 432e5).toISOString()); return column(d, `Week of ${d}`, groups.get(i) ?? []); });
}
export function byLevel(rows: Run[]): Column[] {
  const groups = Map.groupBy(rows, (r) => r.level), levels = [...groups.keys()], low = Math.min(...levels);
  return Array.from({ length: Math.max(...levels) - low + 1 }, (_, i) => column(`+${low + i}`, `Level +${low + i}`, groups.get(low + i) ?? []));
}
