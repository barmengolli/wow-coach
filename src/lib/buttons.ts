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

const fighting = (s: Stretch) => s.parts.reduce((n, p) => n + p.to - p.from, 0);
const dps = (s: Stretch) => (1000 * s.amount) / fighting(s);
export const packSize = (p: Pull) => p.mobs.reduce((n, [, c]) => n + c, 0);
// One pull, or neighbors joined because the other player took them together.
export type Stretch = Pull & { parts: Pull[] };
export type Pair = { name: string; boss: boolean; mine: Stretch; theirs: Stretch; gap: number };
const MOST = 5; // pulls joined into one
function stretches(b: Buttons) {
  return b.pulls.flatMap((_, i) => Array.from({ length: Math.min(MOST, b.pulls.length - i) }, (_, k) => {
    const parts = b.pulls.slice(i, i + k + 1), mobs = new Map<number, number>();
    for (const p of parts) for (const [id, n] of p.mobs) mobs.set(id, (mobs.get(id) ?? 0) + n);
    return { from: parts[0].from, to: parts.at(-1)!.to, amount: parts.reduce((n, p) => n + p.amount, 0), mobs: [...mobs], parts } as Stretch;
  }));
}
// How much two stretches share, from 0 to 1. More than 6 of a kind are adds that keep coming, so they count as 6.
function alike(x: Pull, y: Pull) {
  const p = new Map(x.mobs), q = new Map(y.mobs), n = (m: typeof p, id: number) => Math.min(6, m.get(id) ?? 0); let both = 0, any = 0;
  for (const id of new Set([...p.keys(), ...q.keys()])) { both += Math.min(n(p, id), n(q, id)); any += Math.max(n(p, id), n(q, id)); }
  return any ? both / any : 0;
}
type Kills = { boss: string; killed_at: number }[];
const bossOf = (p: Pull, kills: Kills) => kills.find((k) => k.killed_at > p.from && k.killed_at <= p.to + 3)?.boss;
// The same fights in both keys, in the order you met them. A boss goes with the same boss. Packs need at least 60% of
// their enemies in common. The best match is taken first, and joining pulls has to make it clearly better, so packs stay small.
export function samePacks(a: Buttons, b: Buttons, mine: Kills, theirs: Kills): Pair[] {
  const trash = (x: Buttons, kills: Kills) => stretches(x).filter((s) => !s.parts.some((p) => bossOf(p, kills))), used = new Set<Pull>(), out: Pair[] = [];
  const add = (name: string, boss: boolean, x: Stretch, y: Stretch) => out.push({ name, boss, mine: x, theirs: y, gap: dps(y) - dps(x) });
  for (const x of a.pulls) { const boss = bossOf(x, mine), y = boss && b.pulls.find((p) => bossOf(p, theirs) === boss); if (boss && y) add(boss, true, { ...x, parts: [x] }, { ...y, parts: [y] }); }
  const others = trash(b, theirs), options = trash(a, mine).flatMap((x) => others.map((y) => ({ x, y, s: alike(x, y) }))).filter((o) => o.s >= 0.6).map((o) => ({ ...o, s: o.s - 0.08 * (o.x.parts.length + o.y.parts.length - 2) })).sort((p, q) => q.s - p.s);
  for (const { x, y } of options) { const all = [...x.parts, ...y.parts]; if (all.some((p) => used.has(p))) continue; for (const p of all) used.add(p); add(packName(x, a), false, x, y); }
  return out.sort((p, q) => p.mine.from - q.mine.from);
}
function packName(p: Pull, b: Buttons) {
  return [...new Set([...p.mobs].sort((x, y) => y[1] - x[1]).map(([id]) => b.mobs[id] ?? ''))].filter(Boolean).slice(0, 2).join(' and ');
}

export type Turn = { t: number; what: string; stacks: number; amount: number; also: { t: number; what: string }[]; low: number | null };
export type SideOfPull = { dps: number; pulls: number; seconds: number; fighting: number; parts: [number, number][]; enemies: number; perMinute: number; spent: [number, number]; up: Record<string, [number, number][]>; turns: Turn[] };
// One player's side of a pull. Second 0 is their first hit, and the 3 seconds before it are kept.
export function sideOf(b: Buttons, p: Stretch, specId: number): SideOfPull {
  const spec = specOf(specId), spenders = spec.spend?.abilities ?? [], full = spec.spend?.full ?? 0, turns: Turn[] = [], seconds = p.to - p.from, time = fighting(p), parts = p.parts.map((q): [number, number] => [q.from - p.from, q.to - p.from]);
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
  return { dps: dps(p), pulls: p.parts.length, seconds, fighting: time, parts, enemies: packSize(p), perMinute: (60 * turns.filter((x) => parts.some(([from, to]) => x.t >= from && x.t <= to)).length) / time, spent: [spent.filter((x) => x.stacks >= full).length, spent.length], up, turns };
}
const covered = (s: SideOfPull, label: string) => (s.up[label] ?? []).reduce((n, [x, y]) => n + s.parts.reduce((m, [from, to]) => m + Math.max(0, Math.min(y, to) - Math.max(x, from)), 0), 0);
export const share = (s: SideOfPull, label: string) => (100 * covered(s, label)) / s.fighting;
// The clearest differences in one pull, in words.
export function tells(me: SideOfPull, they: SideOfPull): string[] {
  // What favors the one who did more comes first.
  const lead = they.dps >= me.dps, out: { size: number; text: string }[] = [], sec = (x: number) => `${Math.round(x)}`, rank = (forThem: boolean, size: number) => (forThem === lead ? 1000 : 0) + size;
  for (const l of new Set([...Object.keys(me.up), ...Object.keys(they.up)])) {
    const x = covered(me, l), y = covered(they, l), name = l === 'Potion' || l === 'Trinket' ? `a ${l.toLowerCase()}` : l, d = share(they, l) - share(me, l);
    if (Math.abs(d) >= 10 && (y - x) * d > 0 && Math.abs(y - x) >= 5) out.push({ size: rank(d > 0, Math.abs(d) * (name === l ? 1 : 0.6)), text: d > 0 ? `They had ${name} up for ${sec(y)} seconds of this pull. You had it for ${sec(x)}.` : `You had ${name} up for ${sec(x)} seconds, and they had it for ${sec(y)}.` });
  }
  if (they.pulls !== me.pulls) out.push({ size: rank(they.pulls < me.pulls, 200), text: they.pulls < me.pulls ? `They pulled this ${they.pulls > 1 ? `in ${they.pulls} packs` : 'all together'}. You took it as ${me.pulls} packs, one after the other.` : `You pulled this ${me.pulls > 1 ? `in ${me.pulls} packs` : 'all together'}. They took it as ${they.pulls} packs, one after the other.` });
  const pace = they.perMinute / me.perMinute - 1;
  if (Math.abs(pace) >= 0.08) out.push({ size: rank(pace > 0, 150 * Math.abs(pace)), text: pace > 0 ? `They pressed ${Math.round(100 * pace)}% more buttons: ${Math.round(they.perMinute)} a minute to your ${Math.round(me.perMinute)}.` : `You pressed more buttons: ${Math.round(me.perMinute)} a minute to their ${Math.round(they.perMinute)}.` });
  const f = ([x, n]: [number, number]) => (n ? (100 * x) / n : 100), low = f(they.spent) - f(me.spent);
  if (Math.abs(low) >= 12 && me.spent[1] >= 4 && they.spent[1] >= 4) out.push({ size: rank(low > 0, Math.abs(low)), text: low > 0 ? `They spent at full stacks more often: ${they.spent.join(' of ')} times to your ${me.spent.join(' of ')}.` : `You spent at full stacks more often: ${me.spent.join(' of ')} times to their ${they.spent.join(' of ')}.` });
  if (Math.abs(they.enemies - me.enemies) >= Math.max(2, 0.2 * me.enemies)) out.push({ size: rank(they.enemies > me.enemies, 60 * Math.abs(they.enemies / me.enemies - 1)), text: `They hit ${they.enemies} enemies here and you hit ${me.enemies}.` });
  return out.sort((a, b) => b.size - a.size).slice(0, 3).map((x) => x.text);
}
