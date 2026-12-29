import 'server-only';
import { unstable_cache } from 'next/cache';
import type { Build } from './types';
import { wcl, wclReady } from './wcl';

// Combat logs only hold numbers for gear, so the names come from Warcraft Logs' game data. They never change, so they are kept.
export type Names = { items: Record<string, string>; enchants: Record<string, string> };
const ask = unstable_cache(async (kind: 'item' | 'enchant', ids: string) => {
  const d = (await wcl(`{ gameData { ${ids.split(',').map((id) => `x${id}: ${kind}(id: ${id}) { name }`).join(' ')} } }`)).gameData as Record<string, { name?: string } | null>;
  return Object.fromEntries(Object.entries(d).flatMap(([k, v]) => { const name = v?.name?.replace(/\|A:.*?\|a/g, '').trim(); return name && !name.includes('$') ? [[k.slice(1), name]] : []; }));
}, ['game-names'], { revalidate: false });

export async function namesFor(builds: (Build | null | undefined)[]): Promise<Names> {
  const gear = builds.flatMap((b) => b?.gear ?? []), unique = (v: number[]) => [...new Set(v.filter(Boolean))].sort((a, b) => a - b).join(',');
  const get = async (kind: 'item' | 'enchant', ids: string) => (ids && wclReady() ? await ask(kind, ids).catch(() => ({})) : {});
  const [items, enchants] = await Promise.all([get('item', unique(gear.flatMap((g) => [g[1], ...g[4]]))), get('enchant', unique(gear.map((g) => g[3])))]);
  return { items, enchants };
}
