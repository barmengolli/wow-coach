import { before } from './fair';
import type { Run } from './types';

// Melee uptime against your own usual and against the other melee damage dealers you grouped with this season, so "good"
// comes from real groups. Bosses force everyone out at times, so a boss only counts against you when the others stayed in.
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length, at = (v: number[], p: number) => v[Math.min(v.length - 1, Math.floor(p * v.length))];
const GAP = 5, KEYS = 2; // points behind the others on a boss, and in how many keys, before it is worth showing

export type Uptime = NonNullable<ReturnType<typeof uptime>>;
export function uptime(run: Run, mine: Run[], all: Run[]) {
  const now = run.coach?.melee; if (now?.up == null) return null;
  const usual = (pick: 'up' | 'boss' | 'trash') => { const v = before(run, mine).map((r) => r.coach?.melee?.[pick]).filter((x) => x != null); return v.length >= 5 ? mean(v) : null; };
  const others = all.flatMap((r) => r.coach?.melee?.others ?? []).map(([, up]) => up).sort((a, b) => a - b);
  const fights = Map.groupBy(mine.flatMap((r) => r.coach?.melee?.bosses ?? []).filter(([, , mates]) => mates.length), ([boss]) => boss);
  const bosses = [...fights].map(([boss, f]) => ({ boss, keys: f.length, you: mean(f.map((x) => x[1])), others: mean(f.map((x) => mean(x[2]))) }));
  return {
    parts: [{ label: 'Whole key', now: now.up, usual: usual('up') }, { label: 'Bosses', now: now.boss, usual: usual('boss') }, { label: 'Trash', now: now.trash, usual: usual('trash') }],
    others: others.length >= 10 ? { count: others.length, half: at(others, 0.5), best: at(others, 0.75) } : null,
    compared: fights.size, bosses: bosses.filter((b) => b.keys >= KEYS && b.others - b.you >= GAP).sort((a, b) => b.others - b.you - (a.others - a.you)).slice(0, 4),
  };
}
