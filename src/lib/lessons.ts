import type { Rival, RunDetail } from './types';

export type Lesson = { what: string; gap: number; mine: number; theirs: number; why: string };
const f = (x: number) => x.toFixed(1);

// Where the damage gap comes from, ability by ability, and the likeliest reason for each part of it.
export function lessons(run: RunDetail, rival: Rival): Lesson[] {
  const mine = new Map((run.damage ?? []).map((d) => [d.what, d.amount / run.seconds])), theirs = new Map(rival.damage.map((d) => [d.what, d.amount / rival.seconds]));
  const casts = (list: { ability: string; casts: number }[], seconds: number, what: string) => (60 * (list.find((c) => c.ability === what)?.casts ?? 0)) / seconds;
  return [...new Set([...mine.keys(), ...theirs.keys()])].map((what) => {
    const a = mine.get(what) ?? 0, b = theirs.get(what) ?? 0, x = casts(run.casts, run.seconds, what), y = casts(rival.casts, rival.seconds, what);
    return { what, gap: b - a, mine: a, theirs: b, why: b >= a ? reason(a, b, x, y, true) : reason(b, a, y, x, false) };
  }).sort((p, q) => q.gap - p.gap);
}

// Always told from the side that did more. `they` is true when that is the rival.
function reason(less: number, more: number, x: number, y: number, they: boolean) {
  if (!less) return they ? 'You did none of this. It may be a talent, trinket or enchant you don\u2019t have.' : 'They did none of this. It may be a talent, trinket or enchant they don\u2019t have.';
  if (!x || !y) return 'This fires by itself from other abilities, so it follows what you press and how many enemies you hit.';
  // How much of the gap comes only from pressing it more often?
  const often = ((y - x) * (less / x)) / (more - less), each = Math.round(100 * (more / y / (less / x) - 1)), rate = `${f(y)} a minute to ${they ? 'your' : 'their'} ${f(x)}`, whose = they ? 'each one did' : 'each of yours did';
  if (often >= 0.6) return `Mostly from ${they ? 'pressing' : 'you pressing'} it more: ${rate}.`;
  if (often <= 0.25) return `${Math.abs(y - x) < 0.35 ? 'About as many casts' : `${y > x ? 'Slightly more' : 'Fewer'} casts, ${rate}`}, but ${whose} ${each}% more. That usually means more enemies hit, or better timing.`;
  return `Both: ${rate}, and ${whose} ${each}% more.`;
}
