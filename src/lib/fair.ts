import { specOf } from './game';
import type { Run } from './types';

// How well you did for the pulls you got. DPS alone mostly says how many enemies there were.
// Tested on 1,300 keys: this halves how much the same character swings from key to key, and key level barely moves it.
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1);
const sizes = (r: Run) => r.coach?.sizes ?? [];
export const enemiesOf = (r: Run) => { const s = sizes(r); return s.reduce((n, x) => n + x[1], 0) / (s.reduce((n, x) => n + x[0], 0) || 1); };
export const scorable = (r: Run) => specOf(r.spec_id).role !== 'Healer' && r.result !== 'Not finished' && sizes(r).some((s) => s[0] > 0);

// Damage per slot at each number of enemies. A size never seen before gets the same damage per enemy as the closest smaller one.
function rates(base: Run[]) {
  let each = 0;
  return [0, 1, 2, 3, 4].map((i) => { const [n, e, d] = [0, 1, 2].map((k) => base.reduce((t, r) => t + (sizes(r)[i]?.[k] ?? 0), 0)); if (n) each = d / e; return n ? () => d / n : (enemies: number) => each * enemies; });
}
const expected = (r: Run, rate: ReturnType<typeof rates>) => sizes(r).reduce((t, [n, e], i) => t + (n ? n * rate[i](e / n) : 0), 0);
const done = (r: Run) => sizes(r).reduce((t, s) => t + s[2], 0);

export type Fair = ReturnType<typeof fairness>;
export function fairness(all: Run[]) {
  // Some dungeons are easier to do damage in, on every character. Learned from all of them together.
  const lean = new Map<string, number[]>();
  for (const rows of Map.groupBy(all.filter(scorable), (r) => `${r.character}-${r.spec_id}`).values()) {
    if (rows.length < 10) continue;
    const rate = rates(rows), off = rows.map((r) => Math.log(done(r) / expected(r, rate))), usual = mean(off);
    rows.forEach((r, i) => { if (Number.isFinite(off[i])) lean.set(r.activity, [...(lean.get(r.activity) ?? []), off[i] - usual]); });
  }
  const ease = (activity: string) => { const v = lean.get(activity) ?? []; return Math.exp(v.reduce((a, b) => a + b, 0) / (v.length + 5)); };
  const against = (base: Run[]) => {
    const rate = rates(base), score = (r: Run) => (scorable(r) ? done(r) / (expected(r, rate) * ease(r.activity)) : null);
    const own = base.map(score).filter((x) => x != null), usual = mean(own), perSecond = (r: Run) => (1000 * expected(r, rate)) / r.seconds;
    return {
      // 1 is your usual. 1.1 is 10% more damage than you usually do with these pulls.
      score,
      // How far one key normally lands from your usual, up or down.
      swing: Math.min(0.15, Math.max(0.05, Math.sqrt(mean(own.map((x) => (x - usual) ** 2))))),
      // DPS that comes only from getting bigger or smaller pulls than usual.
      fromPulls: (r: Run) => perSecond(r) - mean(base.map(perSecond)),
      // Your DPS if every key had your usual pulls.
      dps: (r: Run) => { const s = score(r); return s == null ? null : s * mean(base.map((b) => b.dps)); },
    };
  };
  return { against };
}
// What a key is judged by: the 20 finished ones before it, or the closest ones while there are few.
export function before(run: Run, mine: Run[]) {
  const others = mine.filter((r) => r.id !== run.id && r.result !== 'Not finished'), at = Date.parse(run.started_at), earlier = others.filter((r) => Date.parse(r.started_at) < at).slice(0, 20);
  return earlier.length >= 8 ? earlier : others.sort((a, b) => Math.abs(Date.parse(a.started_at) - at) - Math.abs(Date.parse(b.started_at) - at)).slice(0, 20);
}
