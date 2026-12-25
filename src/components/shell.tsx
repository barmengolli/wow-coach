import Link from 'next/link';
import { season } from '@/lib/game';
import type { Mode } from '@/lib/types';

type Props = { mode: Mode; page: 'overview' | 'compare'; color?: string; children: React.ReactNode };
const PATH = { overview: '/', compare: '/compare' };

export function Shell({ mode, page, color, children }: Props) {
  const tab = (on: boolean) => (on ? 'border-(--toon) text-ink' : 'border-transparent text-dim hover:text-ink');
  return (
    <div style={{ '--toon': color ?? '#a9b0cc' } as React.CSSProperties} className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-rule py-4">
        <div className="mr-auto"><Link href={`/?mode=${mode}`} className="text-lg font-semibold">WoW Coach</Link><span className="ml-3 text-sm text-dim">{season.name}</span></div>
        <nav aria-label="Pages" className="flex gap-5">
          <Link href={`/?mode=${mode}`} aria-current={page === 'overview' ? 'page' : undefined} className={`border-b-2 pb-1 ${tab(page === 'overview')}`}>Overview</Link>
          <Link href={`/compare?mode=${mode}`} aria-current={page === 'compare' ? 'page' : undefined} className={`border-b-2 pb-1 ${tab(page === 'compare')}`}>Compare</Link>
        </nav>
        <nav aria-label="What to show" className="flex rounded-sm border border-rule p-0.5">
          {([['mplus', 'Mythic+'], ['raid', 'Raid']] as const).map(([m, label]) => (
            <Link key={m} href={`${PATH[page]}?mode=${m}`} aria-current={mode === m ? 'true' : undefined} className={`rounded-xs px-3 py-1 ${mode === m ? 'bg-ink font-semibold text-night' : 'text-dim hover:text-ink'}`}>{label}</Link>
          ))}
        </nav>
      </header>
      {children}
    </div>
  );
}

export function Empty({ mode }: { mode: Mode }) {
  return (
    <section className="max-w-xl py-14">
      <h1>{mode === 'raid' ? 'No raid pulls yet' : 'No keys yet'}</h1>
      <p className="mt-4 text-dim">On your PC, double-click <code>uploader\sync.cmd</code>. It reads your combat logs and sends a summary of every {mode === 'raid' ? 'pull' : 'key'} from this season.</p>
    </section>
  );
}
