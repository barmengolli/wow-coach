import { codeOf } from '@uploader/party.mjs';
import type { Friend, GroupRun, Member } from './types';

// One of your friends in one of your runs.
export type Mate = Member & Friend;
export type Shared = GroupRun & { mates: Mate[] };

// Finds your friends in each run. A name gives the character's own code, and that code still
// finds the character after a rename. Everyone else stays a code.
export function withFriends(runs: GroupRun[], friends: Friend[], token: string): Shared[] {
  const named = new Map(friends.map((f) => [`${codeOf(f.name, token)} ${f.realm}`, f])), who = new Map<string, Friend>();
  for (const r of runs) for (const m of r.party ?? []) { const f = named.get(`${m.n} ${m.realm}`); if (f) who.set(m.g, f); }
  return runs.map((r) => ({ ...r, mates: (r.party ?? []).flatMap((m) => { const f = who.get(m.g); return f ? [{ ...m, ...f }] : []; }) }));
}
export const people = (r: Shared) => new Set(r.mates.map((m) => m.friend)).size;

export type Pal = { friend: string; runs: Shared[]; mine: Mate[]; toons: { name: string; realm: string; specId: number; runs: Shared[]; mine: Mate[] }[] };
export function pals(runs: Shared[], friends: Friend[]): Pal[] {
  return [...new Set(friends.map((f) => f.friend))].map((friend) => {
    const of = (test: (m: Mate) => boolean) => { const rows = runs.filter((r) => r.mates.some(test)); return { runs: rows, mine: rows.flatMap((r) => r.mates.filter(test)) }; };
    const toons = friends.filter((f) => f.friend === friend).map((f) => { const x = of((m) => m.name === f.name && m.realm === f.realm), specs = Map.groupBy(x.mine, (m) => m.spec_id); return { name: f.name, realm: f.realm, specId: [...specs].sort((a, b) => b[1].length - a[1].length)[0]?.[0] ?? 0, ...x }; });
    return { friend, ...of((m) => m.friend === friend), toons: toons.sort((a, b) => b.runs.length - a.runs.length) };
  }).sort((a, b) => b.runs.length - a.runs.length);
}

// Runs with every one of these friends in the group. Others may be there too.
export const withAll = (runs: Shared[], names: string[]) => runs.filter((r) => names.every((n) => r.mates.some((m) => m.friend === n)));
// The sets of two or more friends who shared a group with you, most runs first.
// Built from the groups that happened, and a set that only ever came with someone else is left to the bigger set.
export function circles(runs: Shared[], names: string[]) {
  const found = new Map<string, { friends: string[]; runs: Shared[] }>();
  for (const r of runs) {
    const here = names.filter((n) => r.mates.some((m) => m.friend === n)).slice(0, 8);
    for (const friends of here.reduce<string[][]>((all, n) => [...all, ...all.map((s) => [...s, n])], [[]])) if (friends.length > 1) { const key = friends.join('\n'), c = found.get(key) ?? { friends, runs: [] }; c.runs.push(r); found.set(key, c); }
  }
  const all = [...found.values()], inside = (a: string[], b: string[]) => a.length < b.length && a.every((n) => b.includes(n));
  return all.filter((c) => !all.some((o) => o.runs.length === c.runs.length && inside(c.friends, o.friends))).sort((a, b) => b.runs.length - a.runs.length).slice(0, 6);
}

// Friends against randoms only makes sense while both were happening, so randoms come from the same stretch.
export function sameStretch(runs: Shared[]) {
  const together = runs.filter((r) => r.mates.length); if (!together.length) return { together, alone: [] };
  const from = together.at(-1)!.started_at, to = together[0].started_at; // newest first
  return { together, alone: runs.filter((r) => !r.mates.length && r.started_at >= from && r.started_at <= to) };
}

export type Found = { realm: string; specId: number; keys: number; pulls: number; last: string };
// Characters with exactly this name, one per character, from every season.
export function matches(rows: Pick<GroupRun, 'mode' | 'started_at' | 'party'>[], n: string): Found[] {
  const found = new Map<string, Found>();
  for (const r of rows) for (const m of r.party ?? []) if (m.n === n) {
    const f = found.get(m.g) ?? { realm: m.realm, specId: m.spec_id, keys: 0, pulls: 0, last: r.started_at };
    if (r.mode === 'mplus') f.keys++; else f.pulls++;
    found.set(m.g, f);
  }
  return [...found.values()].sort((a, b) => b.keys + b.pulls - a.keys - a.pulls);
}
export const listed = (names: string[]) => (names.length < 2 ? names.join() : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
// "torrgash" or "Torrgash-BleedingHollow" the way the game writes it.
export function tidyName(text: string) { const [name] = text.trim().normalize('NFC').split('-'); return name ? name[0].toUpperCase() + name.slice(1).toLowerCase() : ''; }
// "BleedingHollow" for reading.
export const realmName = (realm: string) => realm.replace(/([a-z])([A-Z])/g, '$1 $2');
