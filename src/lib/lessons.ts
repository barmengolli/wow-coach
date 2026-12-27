import { STEP } from '@uploader/coach.mjs';
import type { Rival, RunDetail, Timeline } from './types';

export type Lesson = { what: string; gap: number; mine: number; theirs: number; why: string; each: number | null };
const f = (x: number) => x.toFixed(1);

// Where the damage gap comes from, ability by ability, and the likeliest reason for each part of it.
export function lessons(run: RunDetail, rival: Rival): Lesson[] {
  const mine = new Map((run.damage ?? []).map((d) => [d.what, d.amount / run.seconds])), theirs = new Map(rival.damage.map((d) => [d.what, d.amount / rival.seconds]));
  const casts = (list: { ability: string; casts: number }[], seconds: number, what: string) => (60 * (list.find((c) => c.ability === what)?.casts ?? 0)) / seconds;
  return [...new Set([...mine.keys(), ...theirs.keys()])].map((what) => {
    const a = mine.get(what) ?? 0, b = theirs.get(what) ?? 0, x = casts(run.casts, run.seconds, what), y = casts(rival.casts, rival.seconds, what);
    return { what, gap: b - a, mine: a, theirs: b, why: b >= a ? reason(a, b, x, y, true) : reason(b, a, y, x, false), each: a && b && x && y ? b / y / (a / x) : null };
  }).sort((p, q) => q.gap - p.gap);
}

// Always told from the side that did more. `they` is true when that is the rival.
function reason(less: number, more: number, x: number, y: number, they: boolean) {
  if (!less) return they ? 'You did none of this. It may be a talent, trinket or enchant you don\u2019t have.' : 'They did none of this. It may be a talent, trinket or enchant they don\u2019t have.';
  if (!x || !y) return 'This fires by itself from other abilities, so it follows what you press and how many enemies you hit.';
  // How much of the gap comes only from pressing it more often?
  const often = ((y - x) * (less / x)) / (more - less), each = Math.round(100 * (more / y / (less / x) - 1)), rate = `${f(y)} a minute to ${they ? 'your' : 'their'} ${f(x)}`, whose = they ? 'each one did' : 'each of yours did';
  if (often >= 0.6) return `Mostly from ${they ? 'pressing' : 'you pressing'} it more: ${rate}.`;
  if (often <= 0.25) return `${Math.abs(y - x) < 0.35 ? 'About as many casts' : `${y > x ? 'Slightly more' : 'Fewer'} casts, ${rate}`}, but ${whose} ${each}% more.`;
  return `Both: ${rate}, and ${whose} ${each}% more.`;
}

const SIZES = [[0, 0, 'Not hitting anything'], [1, 1, '1 enemy'], [2, 3, '2 to 3 enemies'], [4, 6, '4 to 6 enemies'], [7, 10, '7 to 10 enemies'], [11, 999, '11 or more']] as const;
type Side = { dps: number; timeline: Timeline };
function bySize({ dps, timeline }: Side) {
  const all = timeline.damage.reduce((a, b) => a + b, 0) || 1, scale = (dps * timeline.enemies.length) / all; // so the parts add up to the DPS shown
  return SIZES.map(([lo, hi]) => { const i = timeline.enemies.flatMap((e, k) => (e >= lo && e <= hi ? [k] : [])); return { slots: i.length, enemies: i.reduce((n, k) => n + timeline.enemies[k], 0) / (i.length || 1), dps: i.length ? (i.reduce((n, k) => n + timeline.damage[k], 0) * scale) / i.length : 0 }; });
}
// What this player usually does against a given number of enemies: a line through their averages.
// Past their biggest pulls it assumes the same damage per enemy.
function curve(sizes: ReturnType<typeof bySize>) {
  const points = sizes.slice(1).filter((x) => x.slots >= 3);
  return (e: number) => {
    if (!e || !points.length) return 0;
    const next = points.findIndex((p) => p.enemies >= e), last = points[points.length - 1];
    if (next < 0) return (last.dps * e) / last.enemies;
    if (next === 0) return points[0].dps;
    const p = points[next - 1], q = points[next]; return p.dps + ((q.dps - p.dps) * (e - p.enemies)) / (q.enemies - p.enemies);
  };
}
export type Pulls = { fromPulls: number; fromPlay: number; sizes: { label: string; mine: number | null; theirs: number | null }[]; average: [number, number]; burst: [number, number] | null };

// Splits the DPS gap in two. Pull size is what changes when the same player gets the other key's enemy counts,
// averaged over both players. Everything left is how they played.
export function pullSize(a: Side, b: Side): Pulls {
  const m = bySize(a), t = bySize(b), mean = (f: (e: number) => number, { enemies }: Timeline) => enemies.reduce((n, e) => n + f(e), 0) / enemies.length;
  const f = curve(m), g = curve(t), fromPulls = (mean(f, b.timeline) - mean(f, a.timeline) + mean(g, b.timeline) - mean(g, a.timeline)) / 2, fromPlay = b.dps - a.dps - fromPulls;
  const fighting = ({ enemies }: Timeline) => { const e = enemies.filter(Boolean); return e.reduce((n, x) => n + x, 0) / (e.length || 1); };
  const during = ({ enemies, marks }: Timeline) => marks.length ? marks.reduce((n, s) => { const i = Math.floor(s / STEP), w = enemies.slice(i, i + 3); return n + Math.max(0, ...w); }, 0) / marks.length : null;
  const p = during(a.timeline), q = during(b.timeline);
  return { fromPulls, fromPlay, average: [fighting(a.timeline), fighting(b.timeline)], burst: p != null && q != null ? [p, q] : null,
    sizes: SIZES.map(([, , label], i) => ({ label, mine: m[i].slots >= 3 ? m[i].dps : null, theirs: t[i].slots >= 3 ? t[i].dps : null })).slice(1).filter((x) => x.mine != null || x.theirs != null) };
}
