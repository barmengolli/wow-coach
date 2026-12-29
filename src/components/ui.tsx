import { colorOf, iconOf, specOf, won } from '@/lib/game';
import type { Run } from '@/lib/types';

const ICONS = {
  season: 'M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z',
  overview: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4.5 20.5c.6-3.6 3.7-5.5 7.5-5.5s6.9 1.9 7.5 5.5',
  report: 'M7 3.5h10v17H7zM10 8.5h4M10 12h4M10 15.5h2.5',
  compare: 'M8 4v16M8 4 4.5 7.5M8 4l3.5 3.5M16 20V4M16 20l3.5-3.5M16 20l-3.5-3.5',
  rival: 'M12 3v3M12 18v3M3 12h3M18 12h3M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10M12 11.5v1',
  friends: 'M9 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M2.5 19.5c.5-3.2 3.1-5 6.5-5s6 1.8 6.5 5M16 5a3.3 3.3 0 0 1 0 6.3M18 14.9c2 .6 3.2 2.2 3.5 4.6',
  star: 'm12 4 2.5 5.1 5.5.8-4 3.9 1 5.6-5-2.7-5 2.7 1-5.6-4-3.9 5.5-.8z',
  arrow: 'M5 12h13M13 6l6 6-6 6',
  check: 'm5 12.5 4.5 4.5L19 7.5',
} as const;
export const Icon = ({ name, className = 'size-4.5' }: { name: keyof typeof ICONS; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>
);

export const Logo = () => (
  <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
    <path d="M16 2 28 9v14l-12 7L4 23V9z" fill="var(--color-teal)" />
    <path d="M10 20.5v-4M16 20.5v-8M22 20.5V9.5" stroke="var(--color-abyss)" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

// The class icon. The spec's initials in the class color sit underneath and show if the icon can't load.
// Class colors only ever identify a character. Teal is the app's own color.
export function ToonMark({ specId, size = 'size-9' }: { specId: number; size?: string }) {
  const color = colorOf(specId), { className, name } = specOf(specId);
  return <span aria-hidden="true" className={`${size} relative grid shrink-0 place-items-center overflow-hidden rounded-lg text-[0.8125rem] font-semibold`} style={{ color, background: `color-mix(in oklab, ${color} 17%, transparent)` }}>{name[0]}{className[0]}<i className="absolute inset-0 scale-112 bg-cover" style={{ backgroundImage: `url(${iconOf(specId)})` }} /></span>;
}

export const toneOf = (r: Run['result']) => (won(r) ? 'text-teal' : r === 'Over time' ? 'text-late' : 'text-bad');
export const Result = ({ result }: { result: Run['result'] }) => (
  <span className={`inline-flex items-center gap-2 ${toneOf(result)}`}><i className="size-1.5 rounded-full bg-current" />{result}</span>
);

// How a set of keys or pulls ended, as one bar.
export function Outcome({ rows }: { rows: Run[] }) {
  const parts = ([['Timed', 'bg-teal'], ['Over time', 'bg-late'], ['Not finished', 'bg-bad'], ['Kill', 'bg-teal'], ['Wipe', 'bg-bad']] as const).map(([k, color]) => ({ k, color, n: rows.filter((r) => r.result === k).length })).filter((x) => x.n > 0);
  return (
    <div className="mt-5">
      <div aria-hidden="true" className="flex h-3 gap-0.5 overflow-hidden rounded-full">{parts.map(({ k, n, color }) => <span key={k} className={color} style={{ flexGrow: n }} />)}</div>
      <ul className="mt-3 flex flex-wrap gap-x-7 gap-y-1.5">{parts.map(({ k, n, color }) => <li key={k} className="flex items-center gap-2.5"><i className={`size-2.5 rounded-xs ${color}`} />{k}<span className="font-semibold">{n}</span><span className="text-dim">{Math.round((100 * n) / rows.length)}%</span></li>)}</ul>
    </div>
  );
}

export const Meter = ({ value, className = 'bg-azure' }: { value: number; className?: string }) => (
  <span className="block h-1.5 overflow-hidden rounded-full bg-raised"><span className={`block h-full rounded-full ${className}`} style={{ width: `${value > 0 ? Math.max(2, Math.min(100, value)) : 0}%` }} /></span>
);

// How a number moved: teal when that is good, coral when it is not, grey when it is neither.
export function Delta({ now, before, better, unit = '', places = 0 }: { now: number | null; before: number | null; better: -1 | 0 | 1; unit?: string; places?: number }) {
  if (now == null || before == null) return null;
  const text = Math.abs(now - before).toFixed(places);
  if (Number(text) === 0) return <span className="text-dim">No change</span>;
  const up = now > before, tone = !better ? 'text-dim' : up === better > 0 ? 'text-teal' : 'text-bad';
  return <span className={tone}><span aria-hidden="true">{up ? '▲' : '▼'}</span><span className="sr-only">{up ? 'up' : 'down'}</span> {text}{unit}</span>;
}

export function Spark({ values, label }: { values: (number | null)[]; label: string }) {
  const v = values.filter((x): x is number => x != null); if (v.length < 3) return null;
  const min = Math.min(...v), span = Math.max(...v) - min || 1, pts = v.map((y, i) => [2 + (i * 92) / (v.length - 1), 24 - ((y - min) / span) * 20]);
  return (
    <svg viewBox="0 0 100 28" className="ml-auto h-7 w-25" role="img" aria-label={label}>
      <polyline points={pts.map((p) => p.map((n) => n.toFixed(1)).join()).join(' ')} fill="none" stroke="var(--color-azure)" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r="2.6" fill="var(--color-teal)" />
    </svg>
  );
}
