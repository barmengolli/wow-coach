import { redirect } from 'next/navigation';
import { missingSettings } from '@/lib/db';
import { LoginForm } from './form';

export const dynamic = 'force-dynamic';

export default function Login() {
  if (missingSettings().length) redirect('/setup');
  return (<main className="mx-auto max-w-sm px-5 py-24"><h1>WoW Coach</h1><LoginForm /></main>);
}
