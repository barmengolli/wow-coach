export type Mode = 'mplus' | 'raid';
export type Result = 'Timed' | 'Over time' | 'Not finished' | 'Kill' | 'Wipe';

export type Run = {
  id: string; mode: Mode; season: string; started_at: string; character: string; spec_id: number; activity: string; level: number; result: Result; seconds: number;
  rating: number | null; score: number | null; dps: number; active: number | null; cd_used: number; cd_possible: number; cd_cut: number; potions: number; potions_possible: number;
  resource_wasted: number | null; overheal: number | null; kicks: number; deaths: number; early_deaths: number; group_deaths: number;
  death_log: { second: number; cause: string; after_other: boolean }[];
  cooldowns: { ability: string; used: number; possible: number }[];
};
export type RunDetail = Run & {
  casts: { ability: string; casts: number; per_minute: number }[];
  bosses: { boss: string; killed_at: number; fight: number }[];
};
