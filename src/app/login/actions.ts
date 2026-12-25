'use server';
import { redirect } from 'next/navigation';
import { openSession, same } from '@/lib/auth';
import { missingSettings } from '@/lib/db';

export async function login(_: string | null, form: FormData): Promise<string | null> {
  if (missingSettings().length) redirect('/setup');
  if (!same(String(form.get('password') ?? ''), process.env.APP_PASSWORD!)) {
    await new Promise((r) => setTimeout(r, 1000)); // slows down guessing
    return 'That password is wrong. It is the APP_PASSWORD you set in Vercel.';
  }
  await openSession();
  redirect('/');
}
