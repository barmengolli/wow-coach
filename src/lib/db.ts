import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { season } from './game';
import type { Friend, GroupRun, Mode, Rival, Run, RunDetail } from './types';

export const REQUIRED = ['SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'APP_PASSWORD', 'UPLOAD_TOKEN'] as const;
export const missingSettings = () => REQUIRED.filter((k) => !process.env[k]);

let client: SupabaseClient | undefined;
export const db = () => (client ??= createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } }));

const LIST = 'id,mode,season,started_at,character,spec_id,activity,level,result,seconds,rating,score,dps,active,cd_used,cd_possible,cd_cut,potions,potions_possible,resource_wasted,overheal,kicks,deaths,early_deaths,group_deaths,death_log,cooldowns,coach';
const PAGE = 1000; // Supabase returns at most this many rows per request

export const listGroupRuns = (mode: Mode, seasonId: string) => listRuns(mode, seasonId, `${LIST},party`) as Promise<GroupRun[]>;
export async function listRuns(mode: Mode, seasonId = season.id, columns = LIST): Promise<Run[]> {
  const rows: Run[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db().from('runs').select(columns).eq('season', seasonId).eq('mode', mode).order('started_at', { ascending: false }).order('id').range(from, from + PAGE - 1);
    if (error) throw new Error(`Couldn't read your runs: ${error.message}`);
    rows.push(...(data as unknown as Run[]));
    if (data.length < PAGE) return rows;
  }
}

export async function getRuns(ids: string[]): Promise<RunDetail[]> {
  if (!ids.length) return [];
  const { data, error } = await db().from('runs').select('*').in('id', ids);
  if (error) throw new Error(`Couldn't read those runs: ${error.message}`);
  return data as RunDetail[];
}

export async function listFriends(): Promise<Friend[]> {
  const { data, error } = await db().from('friends').select('name,realm,friend').order('friend').order('name');
  if (error) throw new Error(`Couldn't read your friends: ${error.message}`);
  return data;
}
// Every run with a character of this name, newest first.
export async function findPlayer(n: string): Promise<Pick<GroupRun, 'mode' | 'started_at' | 'party'>[]> {
  const { data, error } = await db().from('runs').select('mode,started_at,party').contains('party', JSON.stringify([{ n }])).order('started_at', { ascending: false });
  if (error) throw new Error(`Couldn't search your groups: ${error.message}`);
  return data;
}

export type RivalRow = { run_id: string; rival: Rival | null; seen: string[]; notes: Record<string, unknown> | null };
export async function getRival(runId: string): Promise<RivalRow | null> {
  const { data, error } = await db().from('rivals').select('*').eq('run_id', runId);
  if (error) throw new Error(`Couldn't read the saved comparison: ${error.message}`);
  return (data[0] as RivalRow) ?? null;
}
export async function saveRival(row: RivalRow) {
  const { error } = await db().from('rivals').upsert([{ ...row, updated_at: new Date().toISOString() }], { onConflict: 'run_id' });
  if (error) throw new Error(`Couldn't save the comparison: ${error.message}`);
}
