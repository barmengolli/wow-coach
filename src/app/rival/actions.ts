'use server';
import { revalidatePath } from 'next/cache';
import { requireLogin } from '@/lib/auth';
import { getRuns } from '@/lib/db';
import { findRival } from '@/lib/rival';

export async function search(form: FormData) {
  await requireLogin();
  const [run] = await getRuns([String(form.get('run') ?? '')]);
  if (run?.damage && run.result === 'Timed') await findRival(run);
  revalidatePath('/rival');
}
