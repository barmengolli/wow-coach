'use server';
import { redirect } from 'next/navigation';
import { requireLogin } from '@/lib/auth';
import { db } from '@/lib/db';
import { inSeason, parseMode, parseSeason } from '@/lib/game';

const text = (form: FormData, key: string, most = 40) => String(form.get(key) ?? '').trim().slice(0, most);
const back = (form: FormData, friend?: string): never => redirect(`/friends?mode=${parseMode(text(form, 'mode'))}${inSeason(parseSeason(text(form, 'season')))}${friend ? `&friend=${encodeURIComponent(friend)}` : ''}`);
const check = (error: { message: string } | null) => { if (error) throw new Error(`Couldn't save your friends: ${error.message}`); };

// A new friend starts with this character's name. An alt gets the name of the friend it belongs to.
export async function star(form: FormData) {
  await requireLogin();
  const name = text(form, 'name'), realm = text(form, 'realm', 60), friend = text(form, 'friend') || name;
  if (name && realm) check((await db().from('friends').upsert([{ name, realm, friend }], { onConflict: 'name,realm' })).error);
  back(form, friend);
}
export async function unstar(form: FormData) {
  await requireLogin();
  check((await db().from('friends').delete().eq('name', text(form, 'name')).eq('realm', text(form, 'realm', 60))).error);
  back(form, text(form, 'friend'));
}
// Giving two friends the same name makes them one person.
export async function rename(form: FormData) {
  await requireLogin();
  const from = text(form, 'from'), to = text(form, 'to') || from;
  check((await db().from('friends').update({ friend: to }).eq('friend', from)).error);
  back(form, to);
}
