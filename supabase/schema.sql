-- Run this once in Supabase: SQL Editor > New query > paste > Run.
-- It is safe to run again.

create table if not exists public.runs (
  id text primary key,
  mode text not null check (mode in ('mplus', 'raid')),
  season text not null,
  started_at timestamptz not null,
  character text not null,
  spec_id integer not null,
  activity text not null,          -- dungeon or raid boss
  level integer not null,          -- key level, or raid difficulty (14 Normal, 15 Heroic, 16 Mythic, 17 Raid Finder)
  result text not null check (result in ('Timed', 'Over time', 'Not finished', 'Kill', 'Wipe')),
  seconds integer not null,
  rating integer,
  score real,
  dps integer not null,
  active real,
  cd_used integer not null,
  cd_possible integer not null,
  cd_cut integer not null,
  potions integer not null,
  potions_possible integer not null,
  resource_wasted real,
  overheal real,
  kicks integer not null,
  deaths integer not null,
  early_deaths integer not null,
  group_deaths integer not null,
  death_log jsonb not null default '[]',
  cooldowns jsonb not null default '[]',
  casts jsonb not null default '[]',
  bosses jsonb not null default '[]',
  uploaded_at timestamptz not null default now()
);
-- What the coach looks at: burst windows, spending, defensives.
alter table public.runs add column if not exists coach jsonb;
alter table public.runs add column if not exists damage jsonb; -- damage by ability
alter table public.runs add column if not exists timeline jsonb; -- enemies hit and damage, every 5 seconds
alter table public.runs add column if not exists party jsonb; -- who else was there: scrambled codes, spec, deaths, interrupts
alter table public.runs add column if not exists buttons jsonb; -- every press and pull, for specs with a kit in specs.json
alter table public.runs add column if not exists build jsonb; -- stats, talents and gear when it began
create index if not exists runs_season_mode_started on public.runs (season, mode, started_at desc);

-- Numbers from similar players, filled by the Warcraft Logs step.
create table if not exists public.benchmarks (
  season text not null,
  mode text not null check (mode in ('mplus', 'raid')),
  activity text not null,
  level integer not null,
  spec_id integer not null,
  players integer not null,
  numbers jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (season, mode, activity, level, spec_id)
);

-- The player each key is compared with, read from Warcraft Logs. No names, only a link to the public log.
create table if not exists public.rivals (
  run_id text primary key references public.runs (id) on delete cascade,
  rival jsonb,
  seen jsonb not null default '[]',   -- players already shown for this key
  notes jsonb,                        -- how the last search went
  updated_at timestamptz not null default now()
);

-- Your friends' characters. The only other players whose names are kept, because you starred them.
create table if not exists public.friends (
  name text not null,
  realm text not null,
  friend text not null,               -- the same for all of one person's characters
  primary key (name, realm)
);

-- Only the site's server can read or write. The public keys get nothing.
alter table public.runs enable row level security;
alter table public.benchmarks enable row level security;
alter table public.rivals enable row level security;
alter table public.friends enable row level security;
revoke all on public.runs, public.benchmarks, public.rivals, public.friends from anon, authenticated;
grant select, insert, update, delete on public.runs, public.benchmarks, public.rivals, public.friends to service_role;
