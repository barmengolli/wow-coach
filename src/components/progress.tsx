import { KeyTrend } from '@/components/charts';
import { Delta } from '@/components/ui';
import { enemiesOf, scorable, type Fair } from '@/lib/fair';
import { clock, dayOf, one, pct, thousands, whole } from '@/lib/format';
import { inSeason, specName, specOf, type Season } from '@/lib/game';
import type { Run } from '@/lib/types';

type Line = { label: string; pick: (r: Run) => number | null | undefined; show: (x: number | null) => string; better: -1 | 0 | 1; unit?: string; scale?: number; places?: number };
const avg = (rows: Run[], pick: Line['pick']) => { const v = rows.map(pick).filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

// Every key of one dungeon on one character, oldest first, and what changed between the first and the latest.
export function Progress({ runs, mine, level, fair, season }: { runs: Run[]; mine: Run[]; level: number; fair: Fair; season: Season }) {
  const here = runs.filter((r) => r.result !== 'Not finished').reverse(), picked = here.filter((r) => !level || r.level === level), spec = specOf(here[0]?.spec_id ?? 0), scored = mine.filter(scorable);
  const usual = scored.length >= 5 ? fair.against(scored) : null, dps = (r: Run) => usual?.dps(r) ?? null, damage = spec.role !== 'Healer' && usual;
  if (!picked.length) return null;
  const { activity } = picked[0], name = level ? `${activity} +${level}` : activity;
  // With six or more keys, three at each end are averaged, so one lucky key can't decide it.
  const n = picked.length >= 6 ? 3 : 1, first = picked.slice(0, n), last = picked.slice(-n), a = avg(first, dps), b = avg(last, dps), up = a && b ? Math.round(100 * (b / a - 1)) : 0;
  // How far one key lands from the next, learned from these keys once there are enough. Slow progress doesn't count as swing.
  const fairs = picked.map(dps).filter((x) => x != null), steps = fairs.slice(1).map((x, i) => Math.log(x / fairs[i]) ** 2), swing = steps.length >= 4 ? Math.max(0.03, Math.sqrt(steps.reduce((p, q) => p + q, 0) / steps.length / 2)) : usual?.swing ?? 0, noise = 100 * swing * Math.sqrt(2 / n);
  const all: Line[] = [
    ...(damage ? [{ label: 'Fair DPS', pick: dps, show: thousands, better: 1, unit: 'k', scale: 1000 }, { label: 'DPS', pick: (r) => r.dps, show: thousands, better: 0, unit: 'k', scale: 1000 }, { label: 'Enemies at a time', pick: enemiesOf, show: one, better: 0, places: 1 }] satisfies Line[] : []),
    ...(level ? [{ label: 'Length', pick: (r) => r.seconds, show: (x) => (x == null ? '–' : clock(x)), better: -1, unit: ' min', scale: 60, places: 1 }] satisfies Line[] : [{ label: 'Key level', pick: (r) => r.level, show: (x) => (x == null ? '–' : `+${n > 1 ? one(x) : x}`), better: 0, places: n > 1 ? 1 : 0 }] satisfies Line[]),
    { label: 'Your deaths', pick: (r) => r.deaths, show: (x) => (n > 1 ? one(x) : whole(x)), better: -1, places: n > 1 ? 1 : 0 },
    ...(spec.spend ? [{ label: `Spenders at ${spec.spend.full} stacks`, pick: (r) => (r.coach?.spend?.casts ? (100 * r.coach.spend.full) / r.coach.spend.casts : null), show: pct, better: 1, unit: ' pts' }] satisfies Line[] : []),
    { label: 'Active in combat', pick: (r) => r.active, show: pct, better: 1, unit: ' pts' },
    ...(spec.kick ? [{ label: 'Interrupts', pick: (r) => r.kicks, show: (x) => (n > 1 ? one(x) : whole(x)), better: 0, places: n > 1 ? 1 : 0 }] satisfies Line[] : []),
    { label: 'Item level', pick: (r) => r.coach?.item_level, show: one, better: 0, places: 1 },
  ], lines = all.filter((l) => avg(picked, l.pick) != null);

  // One key at this level says nothing by itself, so it is told across every level.
  const all0 = dps(here[0]), all1 = dps(here.at(-1)!), across = all0 && all1 ? Math.round(100 * (all1 / all0 - 1)) : 0, far = usual ? 100 * usual.swing * Math.SQRT2 : 0;
  const verdict = picked.length < 2 ? `You\u2019ve finished one ${name} on ${picked[0].character}.${damage && here.length > 1 && level ? ` Across all levels, your latest ${activity} did ${Math.abs(across) > far ? `${Math.abs(across)}% ${across > 0 ? 'more' : 'less'} damage than your first` : 'about as much damage as your first'}, for the same pulls.` : ''}`
    : !damage ? `${picked.length} finished keys, from ${dayOf(picked[0].started_at)} to ${dayOf(picked.at(-1)!.started_at)}.`
    : Math.abs(up) > noise ? `You do ${Math.abs(up)}% ${up > 0 ? 'more' : 'less'} damage than ${n > 1 ? 'in your first three' : 'the first time'}, for the same pulls.`
    : `No clear change in damage yet. One of these keys normally lands ${Math.round(100 * swing)}% above or below the others.`;
  return (
    <section className="panel">
      <h2>{name}</h2><p className="mt-0.5 text-dim">{picked[0].character}, {specName(picked[0].spec_id)}</p>
      <p className="mt-3 max-w-3xl text-lg">{verdict}</p>
      {damage && here.length > 1 && <div className="mt-6"><KeyTrend key={`${activity}${level}${picked[0].character}`} points={here.map((r) => ({ id: r.id, level: r.level, on: !level || r.level === level, fair: dps(r), dps: r.dps, result: r.result, seconds: r.seconds, deaths: r.deaths, day: dayOf(r.started_at), href: `/report?run=${encodeURIComponent(r.id)}${inSeason(season)}` })).filter((p): p is typeof p & { fair: number } => p.fair != null)} /></div>}
      {picked.length > 1 && <div className="mt-7 overflow-x-auto"><table className="table max-sm:[&_td]:px-1.5 max-sm:[&_td:first-child]:whitespace-normal max-sm:[&_th]:px-1.5">
        <thead><tr><th>{n > 1 ? 'Average' : ''}</th><th>{n > 1 ? 'First 3' : 'First'}</th><th>{n > 1 ? 'Last 3' : 'Latest'}</th><th>Change</th></tr></thead>
        <tbody>{lines.map((l) => { const k = l.scale ?? 1, x = avg(first, l.pick), y = avg(last, l.pick); return <tr key={l.label}><td>{l.label}</td><td>{l.show(x)}</td><td className="font-semibold">{l.show(y)}</td><td><Delta now={y == null ? null : y / k} before={x == null ? null : x / k} better={l.better} unit={l.unit} places={l.places} /></td></tr>; })}</tbody>
      </table></div>}
      {damage && <p className="mt-5 max-w-3xl text-[0.8125rem] text-dim">Fair DPS is what you would have done with your usual pulls, so a key with small packs isn&apos;t held against you. Better gear raises it too.</p>}
    </section>
  );
}
