import { before, enemiesOf, scorable, type Fair } from './fair';
import { specOf } from './game';
import { review, type Known } from './stats';
import type { Run } from './types';

// What went right, what to fix, and what wasn't up to you. Everything is measured against your own last 20 keys,
// and a number only counts when it is further off than it normally swings.
export type Item = { id: string; kind: 'right' | 'fix' | 'group'; title: string; detail: string; next?: string; size: number };
export type Report = { items: Item[]; score: number | null; swing: number; keys: number };

const stats = (rows: Run[], pick: (r: Run) => number | null | undefined) => {
  const v = rows.map(pick).filter((x): x is number => x != null), avg = v.reduce((a, b) => a + b, 0) / (v.length || 1);
  return { avg, sd: Math.sqrt(v.reduce((n, x) => n + (x - avg) ** 2, 0) / (v.length || 1)), n: v.length };
};
const pct = (x: number) => `${Math.round(x)}%`, some = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`, times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const list = (v: string[]) => new Intl.ListFormat('en').format(v);

export function report(run: Run, mine: Run[], facts: Known, fair: Fair): Report | null {
  const base = before(run, mine); if (base.length < 5) return null;
  const items: Item[] = [], spec = specOf(run.spec_id), add = (i: Item) => items.push(i);
  // One number against your usual. `up` is 1 when more is better. `least` is the smallest difference worth a mention.
  const compare = (pick: (r: Run) => number | null | undefined, up: 1 | -1, least: number) => {
    const v = pick(run), u = stats(base, pick); if (v == null || u.n < 5) return null;
    const off = (up * (v - u.avg)) / Math.max(u.sd, least); return { v, usual: u.avg, off };
  };

  const full = compare((r) => (r.coach?.spend?.casts ? (100 * r.coach.spend.full) / r.coach.spend.casts : null), 1, 4);
  if (full && spec.spend) {
    const { full: n, casts } = run.coach!.spend!, detail = `${n} of ${casts} spenders went out at ${spec.spend.full}. Your usual is ${pct(full.usual)}.`;
    if (full.v < 85 || full.off <= -1.2) add({ id: 'spend', kind: 'fix', title: `Wait for ${spec.spend.full} stacks`, detail, next: `Hold your spender until ${spec.spend.full} stacks. Aim for 9 out of 10.`, size: 2 + (90 - full.v) / 6 });
    else if (full.v >= 92 || full.off >= 1) add({ id: 'spend', kind: 'right', title: `You waited for ${spec.spend.full} stacks`, detail, size: 2 + full.off });
  }
  if (spec.role !== 'Healer') {
    const left = run.potions_possible - run.potions;
    if (left >= 2) add({ id: 'potion', kind: 'fix', title: `You left ${left} potions unused`, detail: `${run.potions} of ${run.potions_possible} possible in this key.`, next: `Drink a potion with ${spec.burst?.aura ?? 'your big cooldowns'} every time it\u2019s ready.`, size: 1.5 + left });
    else if (run.potions_possible >= 3) add({ id: 'potion', kind: 'right', title: 'You kept your potions going', detail: `${run.potions} of ${run.potions_possible} possible.`, size: 1.2 });
  }
  for (const c of run.cooldowns) {
    const share = compare((r) => { const x = r.cooldowns.find((k) => k.ability === c.ability); return x?.possible ? (100 * x.used) / x.possible : null; }, 1, 10); if (!share || share.usual < 25) continue;
    const detail = `${c.used} of ${c.possible} possible. Your usual is ${pct(share.usual)}.`;
    if (c.possible - c.used >= 2 && share.off <= -1.2) add({ id: `cd-${c.ability}`, kind: 'fix', title: `${c.ability} sat ready`, detail, next: `Press ${c.ability} sooner. Plan which packs get it.`, size: 1.5 - share.off });
    else if (c.used >= 3 && share.off >= 1) add({ id: `cd-${c.ability}`, kind: 'right', title: `You got more out of ${c.ability}`, detail, size: 1 + share.off });
  }
  const active = compare((r) => r.active, 1, 2);
  if (active && active.off <= -1.2) add({ id: 'active', kind: 'fix', title: 'You stopped pressing more than usual', detail: `Active ${pct(active.v)} of combat. Your usual is ${pct(active.usual)}.`, next: 'Always have the next button queued, even while you move.', size: 1.5 - active.off });
  else if (active && active.off >= 1) add({ id: 'active', kind: 'right', title: 'You kept pressing', detail: `Active ${pct(active.v)} of combat. Your usual is ${pct(active.usual)}.`, size: 1 + active.off });
  const melee = compare((r) => r.coach?.melee?.up, 1, 2.5), reach = melee && `${pct(melee.v)} melee uptime. Your usual is ${pct(melee.usual)}.`;
  if (melee && melee.off <= -1.2) add({ id: 'melee', kind: 'fix', title: 'You were out of melee more than usual', detail: reach!, next: 'Move with your tank as the last enemies of a pack die, and finish them from range.', size: 0.5 - melee.off });
  else if (melee && melee.off >= 1) add({ id: 'melee', kind: 'right', title: 'You stayed in melee', detail: reach!, size: 1 + melee.off });
  const wasted = compare((r) => r.resource_wasted, -1, 3);
  if (wasted && spec.resource && wasted.off <= -1.2) add({ id: 'wasted', kind: 'fix', title: `You wasted more ${spec.resource.name}`, detail: `${pct(wasted.v)} went over the cap. Your usual is ${pct(wasted.usual)}.`, next: `Spend ${spec.resource.name} before it fills up.`, size: 1 - wasted.off });
  else if (wasted && spec.resource && wasted.off >= 1) add({ id: 'wasted', kind: 'right', title: `You wasted less ${spec.resource.name}`, detail: `${pct(wasted.v)} went over the cap. Your usual is ${pct(wasted.usual)}.`, size: 1 + wasted.off });

  // Deaths, by what could have been done about each.
  const seen = run.death_log.map((d) => ({ d, v: review(d, run, facts) })), of = (...a: string[]) => seen.filter((x) => x.v && a.includes(x.v.answer));
  const had = of('had'), kick = of('kick'), tank = of('tank'), stuck = of('none', 'up', 'fast'), dying = stats(base, (r) => r.deaths);
  if (had.length) { const ready = [...new Set(had.flatMap((x) => x.v!.ready))].slice(0, 2); add({ id: 'had', kind: 'fix', title: `You died ${times(had.length)} with something ready`, detail: `${list(ready)} ${ready.length > 1 ? 'were' : 'was'} there, against ${list([...new Set(had.map((x) => x.d.cause))].slice(0, 2))}.`, next: `Press ${ready[0]} before you drop below half.`, size: 3 + had.length }); }
  if (kick.length) { const mineToo = kick.some((x) => x.d.kick_ready) && spec.kick; add({ id: 'kick', kind: mineToo ? 'fix' : 'group', title: `${kick[0].d.cause} got through`, detail: `It killed you ${times(kick.length)}, and it can be interrupted.${mineToo ? ` ${spec.kick!.ability} was ready.` : ''}`, next: mineToo ? `Save ${spec.kick!.ability} for ${kick[0].d.cause}.` : undefined, size: 2.5 + kick.length }); }
  if (tank.length) add({ id: 'tank', kind: 'group', title: 'Your tank died first', detail: `The enemies turned on you ${times(tank.length)} right after.`, size: 2 });
  if (stuck.length) add({ id: 'stuck', kind: 'group', title: `${some(stuck.length, 'death')} you could hardly stop`, detail: `${list([...new Set(stuck.map((x) => x.d.cause))].slice(0, 2))}, with nothing ready or too little time.`, size: 1.5 });
  if (!run.deaths && dying.avg >= 0.4) add({ id: 'alive', kind: 'right', title: 'You didn\u2019t die', detail: `You usually die ${dying.avg.toFixed(1)} times a key.`, size: 1.5 + dying.avg });

  const kicks = spec.kick ? compare((r) => (r.seconds > 300 ? (1800 * r.kicks) / r.seconds : null), 1, 4) : null;
  if (kicks && kicks.off >= 1) add({ id: 'kicks', kind: 'right', title: 'You interrupted more than usual', detail: `${some(run.kicks, 'interrupt')}. For a key this long, your usual is ${Math.round((kicks.usual * run.seconds) / 1800)}.`, size: 1 + kicks.off });
  else if (kicks && kicks.usual >= 6 && kicks.off <= -1.2) add({ id: 'kicks', kind: 'fix', title: 'You interrupted less than usual', detail: `${some(run.kicks, 'interrupt')}. For a key this long, your usual is ${Math.round((kicks.usual * run.seconds) / 1800)}. Your group may have had them.`, next: 'Agree on who interrupts what before the first pull.', size: 0.5 - kicks.off });

  const scored = base.filter(scorable), usual = scored.length >= 5 ? fair.against(scored) : null, score = usual?.score(run) ?? null;
  if (usual && score != null) {
    const now = enemiesOf(run), then = stats(scored, enemiesOf).avg, worth = usual.fromPulls(run), k = `${Math.round(Math.abs(worth) / 1000)}k`;
    if (Math.abs(worth) >= 0.1 * run.dps) add({ id: 'pulls', kind: 'group', title: worth < 0 ? 'Smaller pulls than usual' : 'Bigger pulls than usual', detail: `You hit ${now.toFixed(1)} enemies at a time. Your usual is ${then.toFixed(1)}. That alone ${worth < 0 ? 'took about' : 'gave you about'} ${k} DPS.`, size: 2 + Math.abs(worth) / run.dps });
  }
  const mates = compare((r) => r.group_deaths, -1, 2.5);
  if (mates && mates.off <= -1) add({ id: 'mates', kind: 'group', title: 'Your group died a lot', detail: `${some(run.group_deaths, 'teammate death')}. Your usual is ${mates.usual.toFixed(1)}.`, size: 1 - mates.off });
  return { items: items.sort((a, b) => b.size - a.size), score, swing: usual?.swing ?? 0, keys: base.length };
}

const HABITS: Record<string, string> = { spend: 'Spending too early', potion: 'Potions left unused', active: 'Gaps between presses', melee: 'Out of melee too long', wasted: 'Wasted resources', had: 'Dying with something ready', kick: 'Dying to casts you could stop', kicks: 'Fewer interrupts than usual' };
// What needed fixing again and again in your last 10 finished keys.
export function habits(run: Run, mine: Run[], facts: Known, fair: Fair) {
  const last = [run, ...before(run, mine).filter((r) => Date.parse(r.started_at) < Date.parse(run.started_at))].slice(0, 10), count = new Map<string, { n: number; next: string }>();
  for (const r of last) for (const i of report(r, mine, facts, fair)?.items ?? []) if (i.kind === 'fix') count.set(i.id, { n: (count.get(i.id)?.n ?? 0) + 1, next: i.next! });
  return { keys: last.length, found: [...count].filter(([, c]) => c.n >= 3).sort((a, b) => b[1].n - a[1].n).slice(0, 3).map(([id, c]) => ({ id, title: HABITS[id] ?? `${id.slice(3)} sat ready`, ...c })) };
}
