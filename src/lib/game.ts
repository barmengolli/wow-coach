import seasonData from '@data/seasons.json';
import specs from '@data/specs.json';
import type { Mode, Result } from './types';

export type Season = { id: string; name: string; start: string; keys: string; timers: Record<string, number>; raidInstances: number[] };
export const seasons = seasonData as unknown as Season[];
export const season: Season = seasons[seasons.length - 1];
// The season tab lives in the URL. The newest one is the default, so it needs nothing there.
export const parseSeason = (v: string | string[] | undefined): Season => seasons.find((s) => s.id === v) ?? season;
export const inSeason = (s: Season) => (s === season ? '' : `&season=${s.id}`);

type Spec = { className: string; name: string; role: string; cooldowns: Record<string, number>; resource: { name: string; aura?: string } | null; burst?: { aura: string }; kit?: string[]; spend?: { full: number; least: number; abilities: string[]; free: string[] }; selfHeal?: { ability: string }; defensives?: Record<string, unknown>; kick?: { ability: string } };
const byId = specs as unknown as Record<string, Spec>;
export const specOf = (id: number): Spec => byId[id] ?? { className: 'Unknown', name: `Spec ${id}`, role: 'DPS', cooldowns: {}, resource: null };
export const specName = (id: number) => { const s = specOf(id); return `${s.name} ${s.className}`; };

// Blizzard's own class icons, from its image server.
export const iconOf = (specId: number) => `https://render.worldofwarcraft.com/us/icons/56/classicon_${specOf(specId).className.toLowerCase().replace(/ /g, '')}.jpg`;

// The colors players already know each class by.
const CLASS_COLORS: Record<string, string> = { 'Death Knight': '#e8485f', 'Demon Hunter': '#c069e0', Druid: '#ff8a2b', Evoker: '#4db39b', Hunter: '#aad372', Mage: '#3fc7eb', Monk: '#2fe89b', Paladin: '#f48cba', Priest: '#f2f0ea', Rogue: '#fff468', Shaman: '#4d9bf0', Warlock: '#9d9ef2', Warrior: '#d0a77c' };
export const colorOf = (specId: number) => CLASS_COLORS[specOf(specId).className] ?? '#c9cede';

export const DIFFICULTY: Record<number, string> = { 17: 'Raid Finder', 14: 'Normal', 15: 'Heroic', 16: 'Mythic' };
export const levelName = (mode: Mode, level: number) => (mode === 'mplus' ? `+${level}` : DIFFICULTY[level] ?? String(level));
export const won = (r: Result) => r === 'Timed' || r === 'Kill';
export const parseMode = (v: string | string[] | undefined): Mode => (v === 'raid' ? 'raid' : 'mplus');
