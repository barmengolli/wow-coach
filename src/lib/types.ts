export type Mode = 'mplus' | 'raid';
export type Result = 'Timed' | 'Over time' | 'Not finished' | 'Kill' | 'Wipe';

export type Death = {
  second: number; cause: string; after_other: boolean;
  // Missing on runs sent before the coach existed.
  last_hit_from?: number | null; // health before the last hit, in percent
  fell_in?: number | null; // seconds from 80% health to dead; null when you were already low for a while
  taken?: { what: string; share: number }[];
  defensives?: { ability: string; state: 'up' | 'ready' | 'recharging' }[];
  heal_ready?: boolean | null;
  tank_down?: number | null; // seconds since the last tank died, when none was standing
  kick_ready?: boolean | null; // your interrupt, when the cast that killed you began
};
export type Coach = {
  burst?: { windows: number; short: number; full: number; strikes: number; presses: number; idle: number; other: Record<string, number> };
  spend?: { casts: number; full: number };
  defensives?: Record<string, number>;
  self_heals?: number;
  item_level?: number | null;
  melee?: Melee | null; // only for specs that fight in melee, in Mythic+
  stopped?: string[]; // enemy casts anyone in the group interrupted
  sizes?: [number, number, number][]; // [5-second slots, enemies, damage in thousands] with 1, 2-3, 4-6, 7-10 and 11 or more enemies
};

// Melee uptime in percent. `others` are the melee damage dealers in the group as [spec, uptime], `bosses` are [name, you, each of them].
export type Melee = { up: number | null; boss: number | null; trash: number | null; others: [number, number][]; bosses: [string, number, number[]][] };

export type Run = {
  id: string; mode: Mode; season: string; started_at: string; character: string; spec_id: number; activity: string; level: number; result: Result; seconds: number;
  rating: number | null; score: number | null; dps: number; active: number | null; cd_used: number; cd_possible: number; cd_cut: number; potions: number; potions_possible: number;
  resource_wasted: number | null; overheal: number | null; kicks: number; deaths: number; early_deaths: number; group_deaths: number;
  death_log: Death[];
  cooldowns: { ability: string; used: number; possible: number }[];
  coach: Coach | null;
};
// Someone else in the group. g and n are codes for the character and the name, see uploader/party.mjs.
export type Member = { g: string; n: string; realm: string; spec_id: number; deaths: number; kicks: number };
export type GroupRun = Run & { party: Member[] | null };
export type Friend = { name: string; realm: string; friend: string };
export type Damage = { what: string; amount: number; ids?: number[] };
// One number per 5 seconds: enemies hit, and damage in thousands. Marks are when the burst cooldown was pressed.
export type Timeline = { enemies: number[]; damage: number[]; marks: number[] };
// Every press as [second, index in names, Maelstrom stacks, enemies hit, damage in thousands], and every pull.
export type Press = [number, number, number, number, number];
export type Pull = { from: number; to: number; amount: number; mobs: [number, number][] };
export type Buttons = { cut?: number; names: string[]; presses: Press[]; moments: Record<string, [number, number][]>; pulls: Pull[]; mobs: Record<string, string> };
// Stats, talents and gear when the key began. Talents are [entry, points], named in data/talents.json. Gear is [slot, item, item level, enchant, gems].
export type Build = { stats: Record<'main' | 'crit' | 'haste' | 'mastery' | 'versatility', number>; talents: [number, number][]; gear: [number, number, number, number, number[]][] };
export type RunDetail = Run & {
  build?: Build | null;
  party?: Member[] | null;
  casts: { ability: string; casts: number; per_minute: number }[];
  bosses: { boss: string; killed_at: number; fight?: number }[];
  damage: Damage[] | null;
  timeline: Timeline | null;
  buttons?: Buttons | null;
};
// A better run of the same key by someone else. Never holds their name.
export type Rival = Pick<RunDetail, 'level' | 'seconds' | 'dps' | 'deaths' | 'resource_wasted' | 'bosses' | 'started_at'> & {
  report: string; fight: number; coach: Coach; damage: Damage[]; timeline?: Timeline; buttons?: Buttons | null; icons?: Record<string, string>; build?: Build | null; group?: number[]; casts: { ability: string; casts: number }[]; cooldowns: { ability: string; used: number }[];
};
