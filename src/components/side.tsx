import { clock } from '@/lib/format';
import type { RunDetail } from '@/lib/types';

export type Row = { label: string; a: string; b: string; x?: number | null; y?: number | null; better?: 'a' | 'b' };

// Bars grow outward from the middle, so the longer side is the bigger number.
export function Group({ title, rows, note, shared = false }: { title: string; rows: Row[]; note?: string; shared?: boolean }) {
  const top = Math.max(...rows.flatMap((r) => [r.x ?? 0, r.y ?? 0]));
  return (
    <div>
      <h3 className="font-semibold">{title}</h3>{note && <p className="text-[0.8125rem] text-dim">{note}</p>}
      <dl className="mt-3 space-y-3.5">{rows.map((r) => { const max = (shared ? top : Math.max(r.x ?? 0, r.y ?? 0)) || 1; return (
        <div key={r.label}>
          <div className="grid grid-cols-[minmax(3.5rem,1fr)_auto_minmax(3.5rem,1fr)] items-baseline gap-2"><dd className={`${r.better === 'a' ? 'font-semibold text-teal' : ''}`}>{r.a}{r.better === 'a' && <span className="sr-only"> better</span>}</dd><dt className="text-center text-[0.8125rem] text-dim">{r.label}</dt><dd className={`text-right ${r.better === 'b' ? 'font-semibold text-azure' : ''}`}>{r.b}{r.better === 'b' && <span className="sr-only"> better</span>}</dd></div>
          {(r.x != null || r.y != null) && <div aria-hidden="true" className="mt-1.5 grid grid-cols-2 gap-1">
            <span className="flex justify-end rounded-l-full bg-raised/70"><i className={`h-1.5 rounded-l-full bg-teal ${r.better === 'b' ? 'opacity-40' : ''}`} style={{ width: `${(100 * (r.x ?? 0)) / max}%` }} /></span>
            <span className="flex rounded-r-full bg-raised/70"><i className={`h-1.5 rounded-r-full bg-azure ${r.better === 'a' ? 'opacity-40' : ''}`} style={{ width: `${(100 * (r.y ?? 0)) / max}%` }} /></span>
          </div>}
        </div>); })}</dl>
    </div>
  );
}

// Both keys on one clock. Each marker is a boss dying, so you can see where one run pulled ahead.
type Timed = Pick<RunDetail, 'seconds' | 'bosses'>;
export function Race({ a, b, names: [A, B] = ['A', 'B'] }: { a: Timed; b: Timed; names?: [string, string] }) {
  const end = Math.max(a.seconds, b.seconds), names = (a.bosses.length >= b.bosses.length ? a : b).bosses.map((x) => x.boss);
  const at = (r: Timed, n: string) => r.bosses.find((x) => x.boss === n)?.killed_at;
  return (
    <div className="mt-8">
      <h3 className="font-semibold">When each boss died</h3>
      <div aria-hidden="true" className="mt-4 space-y-3">{([[a, 'bg-teal', A], [b, 'bg-azure', B]] as const).map(([r, color, slot]) => (
        <div key={slot} className="flex items-center gap-3"><span className="min-w-3 shrink-0 font-semibold" style={{ width: `${Math.max(A.length, B.length) * 0.58}rem` }}>{slot}</span>
          <div className="relative h-7 flex-1"><span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-raised" /><span className={`absolute top-1/2 left-0 h-1.5 -translate-y-1/2 rounded-full ${color} opacity-45`} style={{ width: `${(100 * r.seconds) / end}%` }} />
            {r.bosses.map((x) => <span key={x.boss} className={`absolute top-1/2 grid size-6 -translate-1/2 place-items-center rounded-full border-2 border-panel text-[0.75rem] font-semibold text-abyss ${color}`} style={{ left: `${(100 * x.killed_at) / end}%` }}>{names.indexOf(x.boss) + 1}</span>)}
          </div><span className="w-12 text-right text-dim">{clock(r.seconds)}</span></div>
      ))}</div>
      <ol className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-2 md:grid-cols-2">{names.map((n, i) => { const x = at(a, n), y = at(b, n), gap = x != null && y != null ? x - y : null; return (
        <li key={n} className="flex min-w-0 items-baseline gap-2 sm:gap-3"><span className="w-3 text-dim">{i + 1}</span><span className="min-w-0 flex-1 truncate">{n}</span><span>{x == null ? '–' : clock(x)}</span><span className="text-dim">{y == null ? '–' : clock(y)}</span><span className={`min-w-18 text-right whitespace-nowrap ${gap == null || gap === 0 ? 'text-dim' : gap < 0 ? 'text-teal' : 'text-azure'}`}>{gap == null ? '' : gap === 0 ? 'Even' : `${gap < 0 ? A : B} by ${clock(Math.abs(gap))}`}</span></li>); })}</ol>
    </div>
  );
}
