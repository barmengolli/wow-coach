import { dayOf, clock } from '@/lib/format';
import { levelName } from '@/lib/game';
import type { Mode, Run } from '@/lib/types';

const FILL: Record<Run['result'], string> = { Timed: 'var(--color-good)', Kill: 'var(--color-good)', 'Over time': 'var(--color-late)', 'Not finished': 'var(--color-bad)', Wipe: 'var(--color-bad)' };

// One bar per run, oldest to newest. Height is key level, or how long the pull lasted. Dots underneath are your deaths.
export function RunStrip({ runs, mode }: { runs: Run[]; mode: Mode }) {
  const rows = runs.slice(0, 40).reverse(), size = (r: Run) => (mode === 'mplus' ? r.level : r.seconds);
  const max = Math.max(...rows.map(size)), slots = Math.max(rows.length, 20), W = 800 / slots, bar = Math.min(W, 40), H = 120, D = 26;
  return (
    <figure>
      <svg viewBox={`0 0 800 ${H + D}`} className="w-full" role="img" aria-label={`Your last ${rows.length} ${mode === 'mplus' ? 'keys' : 'pulls'}, oldest first, colored by result`}>
        {rows.map((r, i) => {
          const h = Math.max(6, (size(r) / max) * (H - 16)), x = i * W;
          return (
            <g key={r.id}>
              <title>{`${r.activity} ${levelName(mode, r.level)}, ${dayOf(r.started_at)}: ${r.result}, ${clock(r.seconds)}, ${r.deaths} ${r.deaths === 1 ? 'death' : 'deaths'}`}</title>
              <rect x={x + 2} y={H - h} width={bar - 4} height={h} fill={FILL[r.result]} />
              {mode === 'mplus' && <text x={x + bar / 2} y={H - h - 4} textAnchor="middle" fontSize="10" className="max-sm:hidden" fill="var(--color-dim)">{r.level}</text>}
              {Array.from({ length: Math.min(r.deaths, 3) }, (_, d) => <circle key={d} cx={x + bar / 2} cy={H + 7 + d * 7} r="2.4" fill="var(--color-ink)" />)}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-dim">
        {(mode === 'mplus' ? (['Timed', 'Over time', 'Not finished'] as const) : (['Kill', 'Wipe'] as const)).map((k) => <span key={k}><i className="mr-1.5 inline-block size-2.5" style={{ background: FILL[k] }} />{k}</span>)}
        <span><i className="mr-1.5 inline-block size-1.5 rounded-full bg-ink align-middle" />You died</span>
        <span>{mode === 'mplus' ? 'Height is key level' : 'Height is pull length'}</span>
      </figcaption>
    </figure>
  );
}

export function RatingLine({ runs, character }: { runs: Run[]; character: string }) {
  const rated = runs.filter((r) => r.rating).reverse(); if (rated.length < 2) return null;
  const lines = [...Map.groupBy(rated, (r) => r.character)].filter(([, a]) => a.length > 1).sort(([a]) => (a === character ? 1 : -1));
  const W = 760, H = 240, L = 44, R = 84, T = 10, B = 24, t = (r: Run) => Date.parse(r.started_at);
  const t0 = t(rated[0]), t1 = t(rated.at(-1)!), top = Math.ceil(Math.max(...rated.map((r) => r.rating!)) / 1000) * 1000;
  const x = (v: number) => L + ((v - t0) / (t1 - t0 || 1)) * (W - L - R), y = (v: number) => H - B - (v / top) * (H - B - T);
  const labels = lines.map(([name, a]) => ({ name, y: y(a.at(-1)!.rating!) })).sort((a, b) => a.y - b.y);
  labels.forEach((l, i) => { if (i) l.y = Math.max(l.y, labels[i - 1].y + 14); });
  const ticks = [0, 1, 2, 3].map((i) => t0 + ((t1 - t0) * i) / 3);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Mythic+ rating over the season, with ${character} highlighted`} fontSize="12">
      {Array.from({ length: top / 1000 + 1 }, (_, i) => i * 1000).map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--color-rule)" strokeWidth="0.7" /><text x={L - 8} y={y(v) + 4} textAnchor="end" fill="var(--color-dim)">{v.toLocaleString('en-US')}</text></g>)}
      {ticks.map((v, i) => <text key={v} x={x(v)} y={H - 5} textAnchor={i === 0 ? 'start' : i === 3 ? 'end' : 'middle'} fill="var(--color-dim)">{dayOf(new Date(v).toISOString())}</text>)}
      {lines.map(([name, a]) => <path key={name} d={a.map((r, i) => `${i ? 'L' : 'M'}${x(t(r)).toFixed(1)} ${y(r.rating!).toFixed(1)}`).join('')} fill="none" stroke={name === character ? 'var(--toon)' : '#66709a'} strokeWidth={name === character ? 2.6 : 1.3} />)}
      {labels.map((l) => <text key={l.name} x={W - R + 8} y={l.y + 4} fill={l.name === character ? 'var(--toon)' : 'var(--color-dim)'} fontWeight={l.name === character ? 650 : 400}>{l.name}</text>)}
    </svg>
  );
}
