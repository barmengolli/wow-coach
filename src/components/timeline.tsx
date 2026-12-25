'use client';
import { useState } from 'react';
import { clock, thousands } from '@/lib/format';
import type { RunDetail, Timeline } from '@/lib/types';

const STEP = 5;
type Lane = Pick<RunDetail, 'seconds' | 'bosses'> & { timeline?: Timeline | null };

// Both keys on one clock. Bars are how many enemies you were hitting, circles are bosses dying.
export function Race({ a, b, names: [A, B] = ['A', 'B'], burst }: { a: Lane; b: Lane; names?: [string, string]; burst?: string }) {
  const [at, setAt] = useState<number | null>(null);
  const end = Math.max(a.seconds, b.seconds), bosses = (a.bosses.length >= b.bosses.length ? a : b).bosses.map((x) => x.boss), pulls = !!(a.timeline && b.timeline), top = Math.max(1, ...(a.timeline?.enemies ?? []), ...(b.timeline?.enemies ?? []));
  const killed = (r: Lane, n: string) => r.bosses.find((x) => x.boss === n)?.killed_at, slot = at == null ? 0 : Math.floor(at / STEP);
  const tell = (r: Lane) => { const e = r.timeline?.enemies[slot]; return e == null ? 'Finished' : e ? `${e} ${e === 1 ? 'enemy' : 'enemies'}, ${thousands(((r.timeline?.damage[slot] ?? 0) * 1000) / STEP)} DPS` : 'Between fights'; };
  const move = (e: React.PointerEvent<HTMLDivElement>) => { const box = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(end - 1, (end * (e.clientX - box.left)) / box.width))); };
  return (
    <div>
      <h3 className="font-semibold">{pulls ? 'Pulls and bosses' : 'When each boss died'}</h3>
      {pulls && <p className="text-[0.8125rem] text-dim">Taller bars are more enemies hit at once, up to {top}.{burst && <> A white line on top is {burst}.</>}</p>}
      <div className="mt-4 space-y-3">{([[a, 'bg-teal', 'fill-teal', A], [b, 'bg-azure', 'fill-azure', B]] as const).map(([r, color, fill, name]) => (
        <div key={name} className="flex items-end gap-3"><span className="shrink-0 font-semibold" style={{ width: `${Math.max(1.2, Math.max(A.length, B.length) * 0.58)}rem` }}>{name}</span>
          <div className={`relative min-w-0 flex-1 touch-pan-y ${pulls ? 'h-24' : 'h-7'}`} onPointerMove={pulls ? move : undefined} onPointerDown={pulls ? move : undefined} onPointerLeave={() => setAt(null)}>
            {r.timeline && pulls && <svg aria-hidden="true" viewBox={`0 0 ${end} 100`} preserveAspectRatio="none" className={`absolute inset-x-0 top-0 h-[5.25rem] w-full ${fill}`}>
              {r.timeline.enemies.map((e, i) => e > 0 && <rect key={i} x={i * STEP} width={STEP * 0.86} y={100 - (88 * e) / top} height={(88 * e) / top} opacity={at != null && slot === i ? 1 : 0.62} />)}
              {r.timeline.marks.map((m) => <rect key={`m${m}`} x={m} width={15} y={0} height={4} className="fill-ink" />)}
            </svg>}
            <span className="absolute inset-x-0 bottom-[0.6875rem] h-1.5 rounded-full bg-raised" /><span className={`absolute bottom-[0.6875rem] left-0 h-1.5 rounded-full ${color} opacity-45`} style={{ width: `${(100 * r.seconds) / end}%` }} />
            {r.bosses.map((x) => <span key={x.boss} aria-hidden="true" className={`absolute bottom-0.5 grid size-6 -translate-x-1/2 place-items-center rounded-full border-2 border-panel text-[0.75rem] font-semibold text-abyss ${color}`} style={{ left: `${(100 * x.killed_at) / end}%` }}>{bosses.indexOf(x.boss) + 1}</span>)}
            {at != null && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px bg-ink/70" style={{ left: `${(100 * at) / end}%` }} />}
          </div><span className="w-12 shrink-0 text-right text-dim">{clock(r.seconds)}</span></div>
      ))}</div>
      {pulls && <p aria-live="off" className="mt-3 min-h-12 text-[0.875rem] sm:min-h-6">{at == null ? <span className="text-dim">Point at the chart to see a moment in both keys.</span> : <span className="flex flex-wrap gap-x-6"><span className="font-semibold">{clock(at)}</span><span className="text-teal">{A}: {tell(a)}</span><span className="text-azure">{B}: {tell(b)}</span></span>}</p>}
      <ol className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-2 md:grid-cols-2">{bosses.map((n, i) => { const x = killed(a, n), y = killed(b, n), gap = x != null && y != null ? x - y : null; return (
        <li key={n} className="flex min-w-0 items-baseline gap-2 sm:gap-3"><span className="w-3 text-dim">{i + 1}</span><span className="min-w-0 flex-1 truncate">{n}</span><span>{x == null ? '–' : clock(x)}</span><span className="text-dim">{y == null ? '–' : clock(y)}</span><span className={`min-w-18 text-right whitespace-nowrap ${gap == null || gap === 0 ? 'text-dim' : gap < 0 ? 'text-teal' : 'text-azure'}`}>{gap == null ? '' : gap === 0 ? 'Even' : `${gap < 0 ? A : B} by ${clock(Math.abs(gap))}`}</span></li>); })}</ol>
    </div>
  );
}
