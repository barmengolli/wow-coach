import 'server-only';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { missingSettings } from './db';

const COOKIE = 'wow-coach';
const hash = (s: string) => createHash('sha256').update(s).digest();
export const same = (a: string, b: string) => timingSafeEqual(hash(a), hash(b));
const sessionValue = () => createHmac('sha256', process.env.APP_PASSWORD!).update('wow-coach-session').digest('hex');

export async function requireLogin() {
  if (missingSettings().length) redirect('/setup');
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value || !same(value, sessionValue())) redirect('/login');
}
export async function openSession() {
  (await cookies()).set(COOKIE, sessionValue(), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 90 });
}
