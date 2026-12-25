import { redirect } from 'next/navigation';
import { missingSettings } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default function Setup() {
  const missing = missingSettings();
  if (!missing.length) redirect('/');
  return (
    <main className="mx-auto max-w-lg px-5 py-16">
      <h1>Finish setting up WoW Coach</h1>
      <p className="mt-4 text-dim">Add these in Vercel under Settings, Environment Variables, then redeploy:</p>
      <ul className="mt-4 space-y-1">{missing.map((k) => <li key={k}><code>{k}</code></li>)}</ul>
      <p className="mt-4 text-dim">The README says where to find each one.</p>
    </main>
  );
}
