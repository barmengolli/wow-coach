import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { season } from './game';
import type { Mode, Run, RunDetail } from './types';

export const REQUIRED = ['SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'APP_PASSWORD', 'UPLOAD_TOKEN'] as const;
export const missingSettings = () => REQUIRED.filter((k) => !process.env[k]);

let client: SupabaseClient | undefined;
export const db = () => (client ??= createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } }));

const LIST = 'id,mode,season,started_at,character,spec_id,activity,level,result,seconds,rating,score,dps,active,cd_used,cd_possible,cd_cut,potions,potions_possible,resource_wasted,overheal,kicks,deaths,early_deaths,group_deaths,death_log,cooldowns,coach';
const PAGE = 1000; // Supabase returns at most this many rows per request

export async function listRuns(mode: Mode): Promise<Run[]> {
  const rows: Run[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db().from('runs').select(LIST).eq('season', season.id).eq('mode', mode).order('started_at', { ascending: false }).order('id').range(from, from + PAGE - 1);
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
