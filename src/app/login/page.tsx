import { redirect } from 'next/navigation';
import { Logo } from '@/components/ui';
import { missingSettings } from '@/lib/db';
import { LoginForm } from './form';

export const dynamic = 'force-dynamic';

export default function Login() {
  if (missingSettings().length) redirect('/setup');
  return (
    <main className="grid min-h-dvh place-items-center bg-[radial-gradient(60rem_40rem_at_50%_-10%,#123a5c,transparent)] px-4">
      <div className="w-full max-w-sm"><Logo /><h1 className="mt-5">Open WoW Coach</h1><LoginForm /></div>
    </main>
  );
}
