'use client';
import { useState } from 'react';
import { clock, thousands } from '@/lib/format';
import type { RunDetail, Timeline } from '@/lib/types';

const STEP = 5;
// Logs start with the 10-second countdown, the key timer after it.
const COUNTDOWN = 10;
type Lane = Pick<RunDetail, 'seconds' | 'bosses'> & { timeline?: Timeline | null };

// Damage per second, averaged over 25 seconds so single hits don't turn the line into noise.
const smooth = (t: Timeline) => t.damage.map((_, i) => { const near = t.damage.slice(Math.max(0, i - 2), i + 3); return (near.reduce((a, b) => a + b, 0) * 1000) / (near.length * STEP); });

// Both keys on one clock. Lines are damage, bars are how many enemies you were hitting, circles are bosses dying.
export function Race({ a, b, names: [A, B] = ['A', 'B'], burst }: { a: Lane; b: Lane; names?: [string, string]; burst?: string }) {
  const [at, setAt] = useState<number | null>(null);
  const end = Math.max(a.seconds, b.seconds), bosses = (a.bosses.length >= b.bosses.length ? a : b).bosses.map((x) => x.boss), pulls = !!(a.timeline && b.timeline), top = Math.max(1, ...(a.timeline?.enemies ?? []), ...(b.timeline?.enemies ?? []));
  const lines = pulls ? [smooth(a.timeline!), smooth(b.timeline!)] : [], most = Math.max(1, ...lines.flat()), tick = [1e5, 2e5, 2.5e5, 5e5, 1e6, 2e6, 5e6].find((x) => most / x <= 4) ?? 1e7, high = Math.ceil(most / tick) * tick;
  const killed = (r: Lane, n: string) => { const k = r.bosses.find((x) => x.boss === n)?.killed_at; return k == null ? undefined : k - COUNTDOWN; }, slot = at == null ? 0 : Math.floor((at + COUNTDOWN) / STEP), middle = (i: number) => (i + 0.5) * STEP - COUNTDOWN;
  const tell = (r: Lane, line: number[]) => { const e = r.timeline?.enemies[slot]; return e == null ? 'Finished' : `${thousands(line[slot])} DPS, ${e ? `${e} ${e === 1 ? 'enemy' : 'enemies'}` : 'between fights'}`; };
  const move = (e: React.PointerEvent<HTMLDivElement>) => { const box = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(end - 1, (end * (e.clientX - box.left)) / box.width))); };
  const watch = pulls ? { onPointerMove: move, onPointerDown: move, onPointerLeave: () => setAt(null) } : {}, left = { width: pulls ? '3rem' : `${Math.max(1.2, Math.max(A.length, B.length) * 0.58)}rem` };
  const cursor = at != null && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px bg-ink/70" style={{ left: `${(100 * at) / end}%` }} />;
  return (
    <div>
      <h3 className="font-semibold">{pulls ? 'Damage, pulls and bosses' : 'When each boss died'}</h3>
      {pulls && <div className="mt-4 flex gap-3">
        <div aria-hidden="true" className="relative h-40 shrink-0 text-[0.8125rem] text-dim" style={left}>{Array.from({ length: Math.round(high / tick) + 1 }, (_, i) => i * tick).map((v) => <span key={v} className="absolute right-0 translate-y-1/2 leading-none" style={{ bottom: `${(100 * v) / high}%` }}>{v >= 1e6 ? `${v / 1e6}M` : v ? `${v / 1e3}k` : 0}</span>)}</div>
        <div className="relative h-40 min-w-0 flex-1 touch-pan-y" {...watch}>
          <svg role="img" aria-label={`Damage per second through both keys. ${A} peaked at ${thousands(Math.max(...lines[0]))}, ${B} at ${thousands(Math.max(...lines[1]))}.`} viewBox={`0 0 ${end} 100`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-hidden">
            {Array.from({ length: Math.round(high / tick) + 1 }, (_, i) => <line key={i} x1={0} x2={end} y1={100 - (100 * i * tick) / high} y2={100 - (100 * i * tick) / high} stroke="var(--color-line)" vectorEffect="non-scaling-stroke" />)}
            {([[lines[0], 'var(--color-teal)'], [lines[1], 'var(--color-azure)']] as const).map(([line, color]) => <polyline key={color} points={line.map((v, i) => `${middle(i)},${(100 - (100 * v) / high).toFixed(2)}`).join(' ')} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
          </svg>
          {cursor}
          {at != null && ([[lines[0], 'bg-teal'], [lines[1], 'bg-azure']] as const).map(([line, color]) => line[slot] != null && <span key={color} aria-hidden="true" className={`pointer-events-none absolute size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-panel ${color}`} style={{ left: `${(100 * at) / end}%`, bottom: `${(100 * line[slot]) / high}%` }} />)}
        </div>
        <span className="w-12 shrink-0" />
      </div>}
      {pulls && <p aria-live="off" className="mt-3 mb-5 min-h-16 text-[0.875rem] sm:min-h-6">{at == null ? <span className="text-dim"><span className="text-teal">{A}</span> and <span className="text-azure">{B}</span>, damage per second. Point at the chart to see a moment in both keys.</span> : <span className="flex flex-wrap gap-x-6"><span className="font-semibold">{clock(at)}</span><span className="text-teal">{A}: {tell(a, lines[0])}</span><span className="text-azure">{B}: {tell(b, lines[1])}</span></span>}</p>}
      <div className="mt-4 space-y-3">{([[a, 'bg-teal', 'fill-teal', A], [b, 'bg-azure', 'fill-azure', B]] as const).map(([r, color, fill, name]) => (
        <div key={name} className="flex items-end gap-3"><span className="shrink-0 font-semibold" style={left}>{name}</span>
          <div className={`relative min-w-0 flex-1 touch-pan-y ${pulls ? 'h-24' : 'h-7'}`} {...watch}>
            {r.timeline && pulls && <svg aria-hidden="true" viewBox={`0 0 ${end} 100`} preserveAspectRatio="none" className={`absolute inset-x-0 top-0 h-[5.25rem] w-full overflow-hidden ${fill}`}>
              {r.timeline.enemies.map((e, i) => e > 0 && <rect key={i} x={i * STEP - COUNTDOWN} width={STEP * 0.86} y={100 - (88 * e) / top} height={(88 * e) / top} opacity={at != null && slot === i ? 1 : 0.62} />)}
              {r.timeline.marks.map((m) => <rect key={`m${m}`} x={m - COUNTDOWN} width={15} y={0} height={4} className="fill-ink" />)}
            </svg>}
            <span className="absolute inset-x-0 bottom-[0.6875rem] h-1.5 rounded-full bg-raised" /><span className={`absolute bottom-[0.6875rem] left-0 h-1.5 rounded-full ${color} opacity-45`} style={{ width: `${(100 * r.seconds) / end}%` }} />
            {r.bosses.map((x) => <span key={x.boss} aria-hidden="true" className={`absolute bottom-0.5 grid size-6 -translate-x-1/2 place-items-center rounded-full border-2 border-panel text-[0.75rem] font-semibold text-abyss ${color}`} style={{ left: `${(100 * (x.killed_at - COUNTDOWN)) / end}%` }}>{bosses.indexOf(x.boss) + 1}</span>)}
            {cursor}
          </div><span className="w-12 shrink-0 text-right text-dim">{clock(r.seconds)}</span></div>
      ))}</div>
      {pulls && <p className="mt-3 text-[0.8125rem] text-dim">Taller bars are more enemies hit at once, up to {top}.{burst && <> A white line on top is {burst}.</>} Key times include death penalties.</p>}
      <ol className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-2 md:grid-cols-2">{bosses.map((n, i) => { const x = killed(a, n), y = killed(b, n), gap = x != null && y != null ? x - y : null; return (
        <li key={n} className="flex min-w-0 items-baseline gap-2 sm:gap-3"><span className="w-3 text-dim">{i + 1}</span><span className="min-w-0 flex-1 truncate">{n}</span><span>{x == null ? '–' : clock(x)}</span><span className="text-dim">{y == null ? '–' : clock(y)}</span><span className={`min-w-18 text-right whitespace-nowrap ${gap == null || gap === 0 ? 'text-dim' : gap < 0 ? 'text-teal' : 'text-azure'}`}>{gap == null ? '' : gap === 0 ? 'Even' : `${gap < 0 ? A : B} by ${clock(Math.abs(gap))}`}</span></li>); })}</ol>
    </div>
  );
}
