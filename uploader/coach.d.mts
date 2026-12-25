import type { Coach } from '../src/lib/types';
type Cast = { t: number; what: string; stacks: number };
export const NOT_PRESSED: Set<string>;
export const POTIONS: Set<string>;
export function add<K>(map: Map<K, number>, key: K, n: number): void;
export function coach(run: { log: Cast[]; buffs: Map<string, { start: number; end: number | null }[]>; end: number; casts: Map<string, number> }, spec: object): Coach;
export function gearLevel(levels: number[]): number | null;
export function pressesOf(times: number[]): number[];
