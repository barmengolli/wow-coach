'use client';
import { useEffect, useRef, useState } from 'react';
import { clock, dayOf, whole } from '@/lib/format';
import { levelName, won } from '@/lib/game';
import type { Column } from '@/lib/season';
import type { Mode, Run } from '@/lib/types';

function useWidth(initial: number) {
  const ref = useRef<HTMLDivElement>(null), [width, setWidth] = useState(initial);
  useEffect(() => { const el = ref.current; if (!el) return; const o = new ResizeObserver(([e]) => setWidth(e.contentRect.width)); o.observe(el); return () => o.disconnect(); }, []);
  return [ref, width] as const;
}
const Tip = ({ x, width, children }: { x: number; width: number; children: React.ReactNode }) => (
  <div className="pointer-events-none absolute top-0 z-10 w-52 rounded-lg border border-line bg-raised px-3 py-2 text-[0.8125rem] shadow-xl shadow-abyss/60" style={{ left: Math.max(0, Math.min(width - 208, x - 104)) }}>{children}</div>
);

export type RatingPoint = { t: number; rating: number; what: string };
export function RatingChart({ points, character }: { points: RatingPoint[]; character: string }) {
  const [ref, W] = useWidth(720), [hover, setHover] = useState<number | null>(null);
  const H = 220, L = 44, R = 10, T = 14, B = 26, t0 = points[0].t, t1 = points.at(-1)!.t;
  const lo = Math.floor(Math.min(...points.map((p) => p.rating)) / 500) * 500, hi = Math.ceil(Math.max(...points.map((p) => p.rating)) / 500) * 500 || 500;
  const x = (t: number) => L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R), y = (v: number) => H - B - ((v - lo) / (hi - lo || 1)) * (H - B - T);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.rating).toFixed(1)}`).join(''), p = hover == null ? null : points[hover];
  const step = hi - lo > 2000 ? 1000 : 500, grid = Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, i) => lo + i * step), ticks = W < 480 ? 2 : 4;
  return (
    <div ref={ref} className="relative" onPointerLeave={() => setHover(null)} onPointerMove={(e) => { const mx = e.clientX - e.currentTarget.getBoundingClientRect().left; let best = 0; points.forEach((q, i) => { if (Math.abs(x(q.t) - mx) < Math.abs(x(points[best].t) - mx)) best = i; }); setHover(best); }}>
      <svg width={W} height={H} className="block max-w-full" role="img" aria-label={`${character}'s Mythic+ rating went from ${points[0].rating} to ${points.at(-1)!.rating} this season`} fontSize="12" fill="var(--color-dim)">
        <defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--color-teal)" stopOpacity="0.28" /><stop offset="1" stopColor="var(--color-teal)" stopOpacity="0" /></linearGradient></defs>
        {grid.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--color-line)" /><text x={L - 10} y={y(v) + 4} textAnchor="end">{whole(v)}</text></g>)}
        {Array.from({ length: ticks }, (_, i) => t0 + ((t1 - t0) * i) / (ticks - 1)).map((t, i) => <text key={t} x={x(t)} y={H - 6} textAnchor={i === 0 ? 'start' : i === ticks - 1 ? 'end' : 'middle'}>{dayOf(new Date(t).toISOString())}</text>)}
        <path d={`${d}L${x(t1)} ${H - B}L${x(t0)} ${H - B}Z`} fill="url(#fill)" />
        <path d={d} pathLength={1} className="draw" fill="none" stroke="var(--color-teal)" strokeWidth="2.2" strokeLinejoin="round" />
        {p && <><line x1={x(p.t)} x2={x(p.t)} y1={T} y2={H - B} stroke="var(--color-azure)" strokeDasharray="3 3" /><circle cx={x(p.t)} cy={y(p.rating)} r="5" fill="var(--color-teal)" stroke="var(--color-panel)" strokeWidth="2.5" /></>}
      </svg>
      {p && <Tip x={x(p.t)} width={W}><b className="font-semibold">{whole(p.rating)}</b><span className="float-right text-dim">{dayOf(new Date(p.t).toISOString())}</span><br /><span className="text-dim">{p.what}</span></Tip>}
    </div>
  );
}

const fillOf = (r: Run['result']) => (won(r) ? 'var(--color-teal)' : r === 'Over time' ? 'var(--color-late)' : 'var(--color-bad)');
export type StripRun = Pick<Run, 'id' | 'activity' | 'level' | 'result' | 'seconds' | 'deaths' | 'started_at'>;

// One bar per run, oldest to newest. Height is key level, or how long the pull lasted. Dots are your deaths.
export function RunStrip({ runs, mode }: { runs: StripRun[]; mode: Mode }) {
  const [ref, W] = useWidth(720), [hover, setHover] = useState<number | null>(null);
  const size = (r: StripRun) => (mode === 'mplus' ? r.level : r.seconds), max = Math.max(...runs.map(size)), H = 118, base = 88;
  const slot = Math.min(W / Math.max(runs.length, 1), 34), bar = Math.max(3, slot * 0.68), r = hover == null ? null : runs[hover];
  return (
    <figure>
      <div ref={ref} className="relative pt-2" onPointerLeave={() => setHover(null)} onPointerMove={(e) => { const i = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left) / slot); setHover(i >= 0 && i < runs.length ? i : null); }}>
        <svg width={W} height={H} className="block max-w-full" role="img" aria-label={`Your last ${runs.length} ${mode === 'mplus' ? 'keys' : 'pulls'}, oldest first: ${runs.filter((q) => won(q.result)).length} ${mode === 'mplus' ? 'timed' : 'kills'}`}>
          {runs.map((q, i) => { const h = Math.max(5, (size(q) / max) * (base - 6)); return (
            <g key={q.id} opacity={hover == null || hover === i ? 1 : 0.35}>
              <rect x={i * slot} y={base - h} width={bar} height={h} rx={Math.min(3, bar / 3)} fill={fillOf(q.result)} />
              {Array.from({ length: Math.min(q.deaths, 3) }, (_, n) => <circle key={n} cx={i * slot + bar / 2} cy={base + 9 + n * 8} r="2.3" fill="var(--color-ink)" />)}
            </g>); })}
        </svg>
        {r && <Tip x={hover! * slot} width={W}><b className="font-semibold">{r.activity} {levelName(mode, r.level)}</b><br /><span style={{ color: fillOf(r.result) }}>{r.result}</span><span className="text-dim"> in {clock(r.seconds)}, {r.deaths} {r.deaths === 1 ? 'death' : 'deaths'}</span></Tip>}
      </div>
      <figcaption className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] text-dim">
        {(mode === 'mplus' ? (['Timed', 'Over time', 'Not finished'] as const) : (['Kill', 'Wipe'] as const)).map((k) => <span key={k} className="inline-flex items-center gap-2"><i className="size-2.5 rounded-[3px]" style={{ background: fillOf(k) }} />{k}</span>)}
        <span className="inline-flex items-center gap-2"><i className="size-1.5 rounded-full bg-ink" />You died</span>
        <span className="sm:ml-auto">{mode === 'mplus' ? 'Taller bars are higher keys' : 'Taller bars are longer pulls'}</span>
      </figcaption>
    </figure>
  );
}

// Stacked columns of keys: timed, over time and not finished, by week or by key level.
export function KeyColumns({ columns, what }: { columns: Column[]; what: string }) {
  const [ref, W] = useWidth(720), [hover, setHover] = useState<number | null>(null);
  const H = 190, L = 30, T = 8, B = 24, size = (c: Column) => c.timed + c.over + c.left, most = Math.max(1, ...columns.map(size)), step = [5, 10, 20, 25, 50, 100, 200, 500].find((s) => most / s <= 4) ?? 1000, top = Math.ceil(most / step) * step;
  const slot = (W - L) / columns.length, bar = Math.min(38, slot * 0.72), y = (v: number) => H - B - (v / top) * (H - B - T), skip = Math.ceil(46 / slot), c = hover == null ? null : columns[hover];
  return (
    <div ref={ref} className="relative" onPointerLeave={() => setHover(null)} onPointerMove={(e) => { const i = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - L) / slot); setHover(i >= 0 && i < columns.length ? i : null); }}>
      <svg width={W} height={H} className="block max-w-full" role="img" aria-label={`Keys ${what}: ${columns.filter(size).map((q) => `${q.tip}, ${size(q)} keys, ${q.timed} timed`).join('; ')}`} fontSize="12" fill="var(--color-dim)">
        {Array.from({ length: top / step + 1 }, (_, i) => i * step).map((v) => <g key={v}><line x1={L} x2={W} y1={y(v)} y2={y(v)} stroke="var(--color-line)" /><text x={L - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
        {columns.map((q, i) => { const x = L + i * slot + (slot - bar) / 2; let from = 0; return (
          <g key={q.label} opacity={hover == null || hover === i ? 1 : 0.4}>
            {([[q.timed, 'Timed'], [q.over, 'Over time'], [q.left, 'Not finished']] as const).map(([n, r]) => { if (!n) return null; const y0 = y(from); from += n; return <rect key={r} x={x} width={bar} y={y(from)} height={Math.max(1, y0 - y(from) - 1)} rx="2" fill={fillOf(r)} />; })}
            {i % skip === 0 && <text x={L + i * slot + slot / 2} y={H - 6} textAnchor="middle">{q.label}</text>}
          </g>); })}
      </svg>
      {c && <Tip x={L + hover! * slot + slot / 2} width={W}><b className="font-semibold">{c.tip}</b><br />{size(c) ? <span className="text-dim"><span className="text-teal">{c.timed} timed</span>, {c.over} over time, {c.left} not finished. {Math.round((100 * c.timed) / size(c))}% timed.</span> : <span className="text-dim">No keys</span>}</Tip>}
    </div>
  );
}
