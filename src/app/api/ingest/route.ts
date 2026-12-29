import { same } from '@/lib/auth';
import { db, missingSettings } from '@/lib/db';

const TEXT = ['id', 'mode', 'season', 'started_at', 'character', 'activity', 'result'] as const;
const NUMBER = ['spec_id', 'level', 'seconds', 'dps', 'cd_used', 'cd_possible', 'cd_cut', 'potions', 'potions_possible', 'kicks', 'deaths', 'early_deaths', 'group_deaths'] as const;
const MAYBE_NUMBER = ['rating', 'score', 'active', 'resource_wasted', 'overheal'] as const;
const LIST = ['death_log', 'cooldowns', 'casts', 'bosses'] as const;

// Codes only: a readable name can't get in here.
const CODE = /^[\w-]{16}$/;
const member = (m: Record<string, unknown>) => CODE.test(String(m?.g)) && CODE.test(String(m.n)) && typeof m.realm === 'string' && m.realm.length < 60 && [m.spec_id, m.deaths, m.kicks].every(Number.isFinite) ? { g: m.g, n: m.n, realm: m.realm, spec_id: m.spec_id, deaths: m.deaths, kicks: m.kicks } : null;

// Copies known fields only, so a changed uploader can't write anything unexpected.
function clean(input: unknown) {
  if (!input || typeof input !== 'object') return null;
  const row = input as Record<string, unknown>, out: Record<string, unknown> = { uploaded_at: new Date().toISOString() };
  for (const k of TEXT) { if (typeof row[k] !== 'string' || !row[k] || row[k].length > 200) return null; out[k] = row[k]; }
  for (const k of NUMBER) { if (!Number.isFinite(row[k])) return null; out[k] = row[k]; }
  for (const k of MAYBE_NUMBER) { if (row[k] != null && !Number.isFinite(row[k])) return null; out[k] = row[k] ?? null; }
  for (const k of LIST) { if (!Array.isArray(row[k]) || row[k].length > 200) return null; out[k] = row[k]; }
  if (row.coach != null && (typeof row.coach !== 'object' || JSON.stringify(row.coach).length > 5000)) return null;
  if (row.damage != null && (!Array.isArray(row.damage) || row.damage.length > 40)) return null;
  if (row.timeline != null && (typeof row.timeline !== 'object' || JSON.stringify(row.timeline).length > 20000)) return null;
  if (row.buttons != null && (typeof row.buttons !== 'object' || JSON.stringify(row.buttons).length > 150000)) return null;
  if (row.build != null && (typeof row.build !== 'object' || JSON.stringify(row.build).length > 8000)) return null;
  const party = row.party == null ? null : Array.isArray(row.party) && row.party.length <= 40 ? row.party.map(member) : [null];
  if (party?.includes(null)) return null;
  out.party = party; out.build = row.build ?? null; out.timeline = row.timeline ?? null; out.buttons = row.buttons ?? null; out.coach = row.coach ?? null; out.damage = row.damage ?? null;
  return out;
}

export async function POST(request: Request) {
  const missing = missingSettings();
  if (missing.length) return Response.json({ error: `WoW Coach is missing settings in Vercel: ${missing.join(', ')}.` }, { status: 503 });
  if (!same(request.headers.get('authorization') ?? '', `Bearer ${process.env.UPLOAD_TOKEN}`)) return Response.json({ error: 'The upload token does not match UPLOAD_TOKEN in Vercel.' }, { status: 401 });
  const body = await request.json().catch(() => null), input: unknown[] = Array.isArray(body?.runs) ? body.runs : [];
  if (!input.length || input.length > 200) return Response.json({ error: 'Send between 1 and 200 runs at a time.' }, { status: 400 });
  const rows = input.map(clean);
  if (rows.some((r) => !r)) return Response.json({ error: 'Some runs are missing fields. Update the uploader and try again.' }, { status: 400 });
  const { error } = await db().from('runs').upsert(rows as Record<string, unknown>[], { onConflict: 'id' });
  if (error) return Response.json({ error: `The database refused the runs: ${error.message}` }, { status: 502 });
  return Response.json({ saved: rows.length });
}
