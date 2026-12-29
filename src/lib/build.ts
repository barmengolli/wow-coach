import talentData from '@data/talents.json';
import type { Build } from './types';

const talents = talentData as unknown as Record<string, [string, number, number]>;
export const SLOTS: Record<number, string> = { 0: 'Head', 1: 'Neck', 2: 'Shoulders', 4: 'Chest', 5: 'Waist', 6: 'Legs', 7: 'Feet', 8: 'Wrists', 9: 'Hands', 10: 'Ring', 11: 'Ring', 12: 'Trinket', 13: 'Trinket', 14: 'Back', 15: 'Main hand', 16: 'Off hand' };
export type Piece = { id: number; level: number; enchant: number; gems: number[] };
const piece = (g?: Build['gear'][number]): Piece | null => (g ? { id: g[1], level: g[2], enchant: g[3], gems: g[4] } : null);

// Slot by slot. Rings and trinkets are lined up by item first, because which finger it is on doesn't matter.
export function gearRows(a: Build, b: Build) {
  const at = (x: Build, slot: number) => piece(x.gear.find((g) => g[0] === slot));
  return Object.keys(SLOTS).map(Number).flatMap((slot) => {
    if (slot === 11 || slot === 13) return [];
    if (slot !== 10 && slot !== 12) return [{ slot, a: at(a, slot), b: at(b, slot) }];
    const mine = [at(a, slot), at(a, slot + 1)], other = [at(b, slot), at(b, slot + 1)], swap = (mine[0]?.id === other[1]?.id || mine[1]?.id === other[0]?.id) && mine[0]?.id !== other[0]?.id;
    return [0, 1].map((i) => ({ slot, a: mine[i], b: other[swap ? 1 - i : i] }));
  }).filter((r) => r.a || r.b).map((r) => ({ ...r, same: r.a?.id === r.b?.id && r.a?.level === r.b?.level }));
}

const TREE = ['', 'Class', 'Spec', 'Hero', 'Hero'];
// Talents one side has and the other doesn't, or has more points in. Null when a side has none saved.
export function talentGap(a: Build, b: Build) {
  if (!a.talents.length || !b.talents.length) return null;
  const points = (x: Build) => { const m = new Map<string, number>(); for (const [entry, rank] of x.talents) { const t = talents[entry], k = t ? `${TREE[t[1]] ?? 'Class'}|${t[0]}` : `Other|Talent ${entry}`; m.set(k, (m.get(k) ?? 0) + rank); } return m; };
  const p = points(a), q = points(b), more = (x: typeof p, y: typeof p) => [...x].flatMap(([k, n]) => { const d = n - (y.get(k) ?? 0), [tree, name] = k.split('|'); return d > 0 ? [{ tree, name: y.has(k) || d > 1 ? `${name} +${d}` : name }] : []; });
  return { a: more(p, q), b: more(q, p) };
}
