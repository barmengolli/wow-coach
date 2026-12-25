import 'server-only';

// Warcraft Logs, read-only. The ID and secret live in Vercel and never reach the browser.
const BASE = process.env.WCL_URL ?? 'https://www.warcraftlogs.com';
export const wclReady = () => !!(process.env.WCL_CLIENT_ID && process.env.WCL_CLIENT_SECRET);

let token: { value: string; until: number } | undefined;
async function signIn() {
  if (token && token.until > Date.now()) return token.value;
  const key = Buffer.from(`${process.env.WCL_CLIENT_ID}:${process.env.WCL_CLIENT_SECRET}`).toString('base64');
  const res = await fetch(`${BASE}/oauth/token`, { method: 'POST', headers: { Authorization: `Basic ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials', cache: 'no-store' });
  if (!res.ok) throw new Error(res.status === 400 || res.status === 401 ? 'Warcraft Logs refused the ID and secret. Check WCL_CLIENT_ID and WCL_CLIENT_SECRET in Vercel, then redeploy.' : `Warcraft Logs sign-in failed with code ${res.status}. Try again in a minute.`);
  const body = await res.json();
  token = { value: body.access_token, until: Date.now() + Math.min(body.expires_in ?? 3600, 86400) * 900 };
  return token.value;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function wcl(query: string, variables: Record<string, unknown> = {}): Promise<any> {
  const res = await fetch(`${BASE}/api/v2/client`, { method: 'POST', headers: { Authorization: `Bearer ${await signIn()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables }), cache: 'no-store' });
  if (res.status === 429) throw new Error('Warcraft Logs says you have used up this hour\u2019s lookups. Try again in an hour.');
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new Error(`Warcraft Logs answered with code ${res.status}. Try again in a minute.`);
  if (body.errors?.length) throw new Error(`Warcraft Logs didn\u2019t understand a question: ${body.errors[0].message}`);
  return body.data;
}
