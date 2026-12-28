import { specOf } from './game';
import type { Buttons, Press, Pull } from './types';

const inside = (b: Buttons, label: string, t: number) => (b.moments[label] ?? []).some(([from, to]) => t >= from - 0.1 && t <= to);
const mean = (list: number[]) => list.reduce((n, x) => n + x, 0) / (list.length || 1);

export type Reason = { label: string; mine: number; theirs: number; share: boolean; effect: number };
export type Why = { reasons: Reason[]; rest: number };
// Why each cast of one ability hit harder. All casts from both keys go into one fit that says what an extra enemy,
// full stacks or a cooldown is worth, and each reason is that worth times how differently you two did it.
// `each` is their damage per cast divided by yours, and what the reasons don't explain is left over.
export function whyHarder(what: string, a: Buttons, b: Buttons, specId: number, each: number): Why | null {
  const spec = specOf(specId), full = spec.spend?.full ?? 0, of = (x: Buttons) => { const i = x.names.indexOf(what); return x.presses.filter((p) => p[1] === i && p[3] > 0 && p[4] > 0); };
  const m = of(a), t = of(b); if (m.length < 10 || t.length < 10) return null;
  const labels = [...new Set([...Object.keys(a.moments), ...Object.keys(b.moments)])];
  const traits: { label: string; share: boolean; read: (p: Press, x: Buttons) => number }[] = [
    { label: 'Enemies hit', share: false, read: (p) => p[3] },
    ...(spec.spend?.abilities.includes(what) ? [{ label: `At ${full} stacks`, share: true, read: (p: Press) => Number(p[2] >= full) }] : []),
    ...labels.map((l) => ({ label: `During ${l === 'Potion' || l === 'Trinket' ? `a ${l.toLowerCase()}` : l}`, share: true, read: (p: Press, x: Buttons) => Number(inside(x, l, p[0])) })),
  ];
  // A trinket used with every burst can't be told apart from it, so they share one line.
  const burst = traits.find((q) => q.label === `During ${spec.burst?.aura}`), trinket = traits.find((q) => q.label === 'During a trinket');
  if (burst && trinket && mean([...m.map((p) => Number(burst.read(p, a) === trinket.read(p, a))), ...t.map((p) => Number(burst.read(p, b) === trinket.read(p, b)))]) >= 0.9) { traits.splice(traits.indexOf(trinket), 1); burst.label += ' with a trinket'; }
  const usable = traits.filter((q) => { const s = mean([...m.map((p) => q.read(p, a)), ...t.map((p) => q.read(p, b))]); return !q.share || (s > 0.04 && s < 0.96); });
  const value = (q: (typeof traits)[number], p: Press, x: Buttons) => (q.share ? q.read(p, x) : Math.log(q.read(p, x)));
  const rows = [...m.map((p) => [1, 0, ...usable.map((q) => value(q, p, a))]), ...t.map((p) => [1, 1, ...usable.map((q) => value(q, p, b))])];
  const worth = fit(rows, [...m, ...t].map((p) => Math.log(p[4])));
  if (!worth) return null;
  const reasons = usable.map((q, i) => {
    const mine = mean(m.map((p) => q.read(p, a))), theirs = mean(t.map((p) => q.read(p, b)));
    const differ = mean(t.map((p) => value(q, p, b))) - mean(m.map((p) => value(q, p, a)));
    return { label: q.label, share: q.share, mine: q.share ? 100 * mine : mine, theirs: q.share ? 100 * theirs : theirs, effect: Math.exp(Math.max(0, worth[i + 2]) * differ) - 1 }; // a cooldown can't make you hit softer
  });
  return { reasons, rest: each / reasons.reduce((n, r) => n * (1 + r.effect), 1) - 1 };
}
// Least squares, solved by elimination.
function fit(rows: number[][], y: number[]) {
  const k = rows[0].length, m = Array.from({ length: k }, (_, i) => [...Array.from({ length: k }, (_, j) => rows.reduce((n, r) => n + r[i] * r[j], 0) + (i === j ? 1e-6 : 0)), rows.reduce((n, r, q) => n + r[i] * y[q], 0)]);
  for (let i = 0; i < k; i++) {
    const p = m.slice(i).reduce((best, r, j) => (Math.abs(r[i]) > Math.abs(m[best][i]) ? i + j : best), i); [m[i], m[p]] = [m[p], m[i]];
    if (Math.abs(m[i][i]) < 1e-9) return null;
    for (let j = 0; j < k; j++) if (j !== i) { const f = m[j][i] / m[i][i]; for (let c = i; c <= k; c++) m[j][c] -= f * m[i][c]; }
  }
  return m.map((r, i) => r[k] / r[i]);
}

const dps = (p: Pull) => (1000 * p.amount) / (p.to - p.from);
export const packSize = (p: Pull) => p.mobs.reduce((n, [, c]) => n + c, 0);
export type Pair = { name: string; mine: Pull; theirs: Pull; gap: number };
// The same pack in both keys: at least half of the enemies in common. Biggest lead for them first.
export function samePacks(a: Buttons, b: Buttons, bosses: string[]): Pair[] {
  const alike = (x: Pull, y: Pull) => { const p = new Map(x.mobs), q = new Map(y.mobs); let both = 0, any = 0; for (const id of new Set([...p.keys(), ...q.keys()])) { both += Math.min(p.get(id) ?? 0, q.get(id) ?? 0); any += Math.max(p.get(id) ?? 0, q.get(id) ?? 0); } return both / any; };
  const options = a.pulls.flatMap((x) => b.pulls.map((y) => ({ x, y, s: alike(x, y) }))).filter((o) => o.s >= 0.5).sort((p, q) => q.s - p.s), used = new Set<Pull>(), out: Pair[] = [];
  for (const { x, y } of options) { if (used.has(x) || used.has(y)) continue; used.add(x); used.add(y); out.push({ name: packName(x, a, bosses), mine: x, theirs: y, gap: dps(y) - dps(x) }); }
  return out.sort((p, q) => q.gap - p.gap);
}
function packName(p: Pull, b: Buttons, bosses: string[]) {
  const names = [...p.mobs].sort((x, y) => y[1] - x[1]).map(([id]) => b.mobs[id] ?? ''), boss = bosses.find((x) => names.some((n) => n && x.includes(n)));
  return boss ?? [...new Set(names)].filter(Boolean).slice(0, 2).join(' and ');
}

export type Turn = { t: number; what: string; stacks: number; amount: number; also: { t: number; what: string }[]; low: number | null };
export type SideOfPull = { dps: number; seconds: number; enemies: number; perMinute: number; spent: [number, number]; up: Record<string, [number, number][]>; turns: Turn[] };
// One player's side of a pull. Second 0 is their first hit, and the 3 seconds before it are kept.
export function sideOf(b: Buttons, p: Pull, specId: number): SideOfPull {
  const spec = specOf(specId), spenders = spec.spend?.abilities ?? [], full = spec.spend?.full ?? 0, turns: Turn[] = [], seconds = p.to - p.from;
  const list = b.presses.filter((x) => x[0] >= p.from - 3 && x[0] <= p.to).map(([t, i, stacks, , amount]) => ({ t: t - p.from, what: b.names[i], stacks, amount }));
  // Only spenders you chose count: a strike can fire one for free, and below `least` it's a free proc.
  const chosen = (x: (typeof list)[number]) => spenders.includes(x.what) && x.stacks >= (spec.spend?.least ?? 1) && !list.some((y) => spec.spend?.free.includes(y.what) && Math.abs(y.t - x.t) <= 0.06);
  for (const x of list) {
    const low = chosen(x) && x.stacks < full ? x.stacks : null, last = turns.at(-1);
    // Within half a second of the last button it came free with it, or took no turn.
    if (!last || x.t - last.t > 0.5) { turns.push({ ...x, also: [], low }); continue; }
    if (x.what === spec.burst?.aura || (spenders.includes(last.what) && spec.spend?.free.includes(x.what) && x.t - last.t <= 0.1)) { last.also.push({ t: last.t, what: last.what }); last.what = x.what; } else last.also.push({ t: x.t, what: x.what });
    last.amount += x.amount; last.low ??= low;
  }
  const spent = list.filter(chosen);
  const up = Object.fromEntries(Object.entries(b.moments).map(([label, w]) => [label, w.map(([x, y]): [number, number] => [Math.max(-3, x - p.from), Math.min(seconds, y - p.from)]).filter(([x, y]) => y > x)]));
  return { dps: dps(p), seconds, enemies: packSize(p), perMinute: (60 * turns.filter((x) => x.t >= 0).length) / seconds, spent: [spent.filter((x) => x.stacks >= full).length, spent.length], up, turns };
}
const covered = (s: SideOfPull, label: string) => (s.up[label] ?? []).reduce((n, [x, y]) => n + Math.max(0, y - Math.max(0, x)), 0);
export const share = (s: SideOfPull, label: string) => (100 * covered(s, label)) / s.seconds;
// The clearest differences in one pull, in words.
export function tells(me: SideOfPull, they: SideOfPull): string[] {
  // What favors the one who did more comes first.
  const lead = they.dps >= me.dps, out: { size: number; text: string }[] = [], sec = (x: number) => `${Math.round(x)}`, rank = (forThem: boolean, size: number) => (forThem === lead ? 1000 : 0) + size;
  for (const l of new Set([...Object.keys(me.up), ...Object.keys(they.up)])) {
    const x = covered(me, l), y = covered(they, l), name = l === 'Potion' || l === 'Trinket' ? `a ${l.toLowerCase()}` : l, d = share(they, l) - share(me, l);
    if (Math.abs(d) >= 10) out.push({ size: rank(d > 0, Math.abs(d) * (name === l ? 1 : 0.6)), text: d > 0 ? `They had ${name} up for ${sec(y)} seconds of this pull. You had it for ${sec(x)}.` : `You had ${name} up for ${sec(x)} seconds, and they had it for ${sec(y)}.` });
  }
  const pace = they.perMinute / me.perMinute - 1;
  if (Math.abs(pace) >= 0.08) out.push({ size: rank(pace > 0, 150 * Math.abs(pace)), text: pace > 0 ? `They pressed ${Math.round(100 * pace)}% more buttons: ${Math.round(they.perMinute)} a minute to your ${Math.round(me.perMinute)}.` : `You pressed more buttons: ${Math.round(me.perMinute)} a minute to their ${Math.round(they.perMinute)}.` });
  const f = ([x, n]: [number, number]) => (n ? (100 * x) / n : 100), low = f(they.spent) - f(me.spent);
  if (Math.abs(low) >= 12 && me.spent[1] >= 4 && they.spent[1] >= 4) out.push({ size: rank(low > 0, Math.abs(low)), text: low > 0 ? `They spent at full stacks more often: ${they.spent.join(' of ')} times to your ${me.spent.join(' of ')}.` : `You spent at full stacks more often: ${me.spent.join(' of ')} times to their ${they.spent.join(' of ')}.` });
  if (Math.abs(they.enemies - me.enemies) >= Math.max(2, 0.2 * me.enemies)) out.push({ size: rank(they.enemies > me.enemies, 60 * Math.abs(they.enemies / me.enemies - 1)), text: `They hit ${they.enemies} enemies here and you hit ${me.enemies}.` });
  return out.sort((a, b) => b.size - a.size).slice(0, 3).map((x) => x.text);
}
