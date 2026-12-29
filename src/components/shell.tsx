import Link from 'next/link';
import { whole } from '@/lib/format';
import { inSeason, seasons, specOf, type Season } from '@/lib/game';
import type { Toon } from '@/lib/stats';
import type { Mode } from '@/lib/types';
import { Icon, Logo, ToonMark } from './ui';

type Props = { mode: Mode; season: Season; page: 'season' | 'overview' | 'report' | 'compare' | 'rival' | 'friends'; toons: Toon[]; current?: string; children: React.ReactNode };
const PAGES = [['season', '/season', 'Season'], ['overview', '/', 'Character'], ['report', '/report', 'Report'], ['compare', '/compare', 'Compare'], ['rival', '/rival', 'Rival'], ['friends', '/friends', 'Friends']] as const;
const ROLES = [['Healer', 'Healers'], ['Tank', 'Tanks'], ['DPS', 'DPS']] as const;

export function Shell({ mode, season, page, toons, current, children }: Props) {
  const here = page === 'overview' || page === 'season' || page === 'friends' ? '/' : `/${page}`, keep = `${inSeason(season)}${current ? `&toon=${encodeURIComponent(current)}` : ''}`;
  const path = PAGES.find(([id]) => id === page)![1], tab = (on: boolean) => `rounded-md px-3 py-1.5 font-medium transition-colors ${on ? 'bg-raised text-ink' : 'text-dim hover:text-ink'}`;
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside className="border-line bg-rail max-lg:border-b lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-r">
        <div className="flex items-center gap-3 px-4 pt-4 lg:px-5 lg:pt-6">
          <Logo />
          <div className="leading-tight"><p className="font-semibold tracking-tight">WoW Coach</p><p className="text-[0.8125rem] text-dim">{season.name.replace(/ Season .*$/, '')}</p></div>
        </div>

        <div className="flex flex-wrap items-center gap-3 px-4 py-4 lg:block lg:space-y-5 lg:px-3 lg:pt-6">
          <nav aria-label="Season" className="grid auto-cols-fr grid-flow-col rounded-lg bg-abyss p-1 text-center max-lg:w-full lg:mx-2">
            {seasons.map((s) => <Link key={s.id} href={`${path}?mode=${mode}${inSeason(s)}${current ? `&toon=${encodeURIComponent(current)}` : ''}`} aria-current={s === season ? 'true' : undefined} className={tab(s === season)}>{s.name.replace(/^.* (?=Season )/, '')}</Link>)}
          </nav>
          <nav aria-label="What to show" className="grid grid-cols-2 rounded-lg bg-abyss p-1 text-center max-lg:w-full lg:mx-2">
            {([['mplus', 'Mythic+'], ['raid', 'Raid']] as const).map(([m, label]) => (
              <Link key={m} href={`${page === 'friends' ? '/friends' : m === 'raid' && (page === 'rival' || page === 'report') ? '/' : here}?mode=${m}${keep}`} aria-current={mode === m ? 'true' : undefined} className={tab(mode === m)}>{label}</Link>
            ))}
          </nav>
          <nav aria-label="Pages" className="flex gap-1 max-lg:w-full max-lg:*:flex-1 max-lg:*:justify-center max-lg:*:gap-2 max-lg:*:px-2 max-sm:gap-0 max-sm:overflow-x-auto max-sm:text-[0.875rem] max-sm:*:px-2 lg:flex-col">
            {PAGES.filter(([id]) => mode === 'mplus' || !['rival', 'season', 'report'].includes(id)).map(([id, path, label]) => (
              <Link key={id} href={`${path}?mode=${mode}${keep}`} aria-current={page === id ? 'page' : undefined} className={`flex items-center gap-3 rounded-lg px-3 py-2 font-medium transition-colors ${page === id ? 'bg-teal/12 text-teal' : 'text-dim hover:bg-raised/50 hover:text-ink'}`}><Icon name={id} className="size-4.5 max-sm:hidden" />{label}</Link>
            ))}
          </nav>
        </div>

        {toons.length > 0 && (
          <nav aria-label="Characters" className="flex gap-2 overflow-x-auto px-4 pb-4 lg:mt-2 lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-0.5 lg:overflow-y-auto lg:px-3">
            {ROLES.map(([role, title]) => { const group = toons.filter((t) => specOf(t.specId).role === role); return group.length > 0 && (
              <section key={role} aria-label={title} className={`flex shrink-0 items-center gap-2 lg:mb-3 lg:block ${group.some((t) => t.key === current) ? 'max-lg:-order-1' : ''}`}>
                <p className="text-[0.8125rem] text-dim max-lg:-order-2 lg:px-3 lg:pb-1">{title}</p>
                {group.map((t) => (
                  <Link key={t.key} href={`${here}?mode=${mode}${inSeason(season)}&toon=${encodeURIComponent(t.key)}`} aria-current={t.key === current ? 'true' : undefined} className={`relative flex shrink-0 items-center gap-3 rounded-lg px-3 py-1.5 transition-colors ${t.key === current ? 'bg-raised max-lg:-order-1' : 'hover:bg-raised/50'}`}>
                    <ToonMark specId={t.specId} size="size-8" />
                    <span className="min-w-0 flex-1 leading-snug"><span className="block font-medium">{t.character}</span><span className="block truncate text-[0.8125rem] text-dim">{specOf(t.specId).name}<span className="sr-only"> {specOf(t.specId).className}</span></span></span>
                    {mode === 'mplus' && t.rating && <span className="text-[0.8125rem] text-dim max-lg:hidden">{whole(t.rating)}</span>}
                  </Link>
                ))}
              </section>
            ); })}
          </nav>
        )}
      </aside>
      <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-9"><div className="mx-auto max-w-6xl">{children}</div></main>
    </div>
  );
}

export function Empty({ mode }: { mode: Mode }) {
  const run = mode === 'raid' ? 'pull' : 'key';
  return (
    <section className="panel max-w-xl">
      <h1>{mode === 'raid' ? 'No raid pulls yet' : 'No keys yet'}</h1>
      <p className="mt-3 text-dim">On your PC, double-click <code className="text-ink">uploader\sync.cmd</code>. It reads your combat logs and sends a summary of every {run} from this season.</p>
    </section>
  );
}
