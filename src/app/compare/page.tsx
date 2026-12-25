import Link from 'next/link';
import { AutoForm } from '@/components/auto-form';
import { Empty, Shell } from '@/components/shell';
import { Result, ToonMark } from '@/components/ui';
import { requireLogin } from '@/lib/auth';
import { getRuns, listRuns } from '@/lib/db';
import { clock, dateTime, dayOf, one, pct, thousands } from '@/lib/format';
import { levelName, parseMode, specName, specOf, won } from '@/lib/game';
import { neverPressed, review, toonKey, toons } from '@/lib/stats';
import type { Death, Run, RunDetail } from '@/lib/types';

export const dynamic = 'force-dynamic';
type Search = Promise<Record<string, string | string[] | undefined>>;
const text = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '');

const SORTS: Record<string, [string, (a: Run, b: Run) => number]> = {
  newest: ['Newest', (a, b) => Date.parse(b.started_at) - Date.parse(a.started_at)],
  best: ['Best result', (a, b) => Number(won(b.result)) - Number(won(a.result)) || (won(a.result) ? a.seconds - b.seconds : b.seconds - a.seconds)],
  damage: ['Highest damage', (a, b) => b.dps - a.dps],
  deaths: ['Fewest deaths', (a, b) => a.deaths - b.deaths || Date.parse(b.started_at) - Date.parse(a.started_at)],
};

export default async function Compare({ searchParams }: { searchParams: Search }) {
  await requireLogin();
  const q = await searchParams, mode = parseMode(q.mode), raid = mode === 'raid', runs = await listRuns(mode);
  if (!runs.length) return <Shell mode={mode} page="compare" toons={[]}><Empty mode={mode} /></Shell>;

  const activities = [...new Set(runs.map((r) => r.activity))].sort(), activity = activities.includes(text(q.activity)) ? text(q.activity) : runs[0].activity;
  const here = runs.filter((r) => r.activity === activity), levels = [...new Set(here.map((r) => r.level))].sort((a, b) => b - a), level = levels.includes(Number(q.level)) ? Number(q.level) : 0;
  const people = toons(runs), toon = people.some((t) => t.key === text(q.toon)) ? text(q.toon) : '', sort = text(q.sort) in SORTS ? text(q.sort) : 'newest';
  const found = here.filter((r) => (!level || r.level === level) && (!toon || toonKey(r) === toon)).sort(SORTS[sort][1]);

  // Start with your newest finished run and the one before it on the same spec.
  const recent = [...found].sort(SORTS.newest[1]), done = recent.filter((r) => raid || r.result !== 'Not finished');
  const a = found.find((r) => r.id === text(q.a)) ?? done.find((r) => r.id !== text(q.b) && done.some((s) => s !== r && toonKey(s) === toonKey(r))) ?? recent.find((r) => r.id !== text(q.b));
  const b = found.find((r) => r.id === text(q.b) && r !== a) ?? (a && (done.find((r) => r !== a && toonKey(r) === toonKey(a) && r.level === a.level) ?? done.find((r) => r !== a && toonKey(r) === toonKey(a)) ?? recent.find((r) => r !== a)));
  const details = await getRuns([a?.id, b?.id].filter((x): x is string => !!x)), A = details.find((d) => d.id === a?.id), B = details.find((d) => d.id === b?.id);

  const href = (slot: 'a' | 'b', id: string) => {
    const pick = { a: a?.id ?? '', b: b?.id ?? '' }, other = slot === 'a' ? 'b' : 'a';
    if (pick[other] === id) pick[other] = pick[slot];
    pick[slot] = id;
    return `/compare?${new URLSearchParams({ mode, activity, level: level ? String(level) : '', toon, sort, ...pick })}`;
  };

  return (
    <Shell mode={mode} page="compare" toons={people} current={toon || undefined}>
      <h1>Compare {raid ? 'pulls' : 'keys'}</h1>
      <AutoForm className="mt-5 mb-5 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap [&_label]:flex [&_label]:min-w-0 [&_label]:flex-col [&_label]:gap-1.5 [&_label]:text-[0.8125rem] [&_label]:text-dim">
        <input type="hidden" name="mode" value={mode} />
        <label>{raid ? 'Boss' : 'Dungeon'}<select key={activity} name="activity" defaultValue={activity} className="field text-base">{activities.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label>{raid ? 'Difficulty' : 'Level'}<select key={`${activity}-${level}`} name="level" defaultValue={level || ''} className="field text-base"><option value="">All</option>{levels.map((l) => <option key={l} value={l}>{levelName(mode, l)}</option>)}</select></label>
        <label>Character<select key={toon} name="toon" defaultValue={toon} className="field text-base"><option value="">All</option>{people.map((t) => <option key={t.key} value={t.key}>{t.character}, {specName(t.specId)}</option>)}</select></label>
        <label>Sort by<select key={sort} name="sort" defaultValue={sort} className="field text-base">{Object.entries(SORTS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</select></label>
      </AutoForm>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <section className="panel">
          <h2>{found.length} {raid ? 'pull' : 'key'}{found.length === 1 ? '' : 's'}</h2>
          {found.length ? <>
            <p className="mt-0.5 mb-3 text-dim">Pick A and B to put two side by side.</p>
            <div className="max-h-[23rem] overflow-auto"><table className="table">
              <thead className="sticky top-0 z-1 bg-panel"><tr><th>Compare</th><th className="left">Character</th><th>{raid ? 'Difficulty' : 'Level'}</th><th className="left">Result</th><th>Length</th><th>Damage/s</th><th>Deaths</th><th>Active</th><th>Started</th></tr></thead>
              <tbody>{found.map((r) => (
                <tr key={r.id}>
                  <td>{(['a', 'b'] as const).map((slot) => { const on = (slot === 'a' ? a : b)?.id === r.id; return <Link key={slot} href={href(slot, r.id)} scroll={false} aria-label={`Use as ${slot.toUpperCase()}`} aria-current={on ? 'true' : undefined} className={`mr-1.5 inline-grid size-7 place-items-center rounded-md border text-[0.8125rem] font-semibold transition-colors ${on ? (slot === 'a' ? 'border-teal bg-teal text-abyss' : 'border-azure bg-azure text-abyss') : 'border-line text-dim hover:border-azure hover:text-ink'}`}>{slot.toUpperCase()}</Link>; })}</td>
                  <td className="left"><span className="flex items-center gap-2.5"><ToonMark specId={r.spec_id} size="size-7" /><span className="font-medium">{r.character}</span></span></td>
                  <td>{levelName(mode, r.level)}</td><td className="left"><Result result={r.result} /></td><td>{clock(r.seconds)}</td><td>{thousands(r.dps)}</td><td>{r.deaths}</td><td>{pct(r.active)}</td><td className="text-dim">{dateTime(r.started_at)}</td>
                </tr>
              ))}</tbody>
            </table></div>
          </> : <p className="mt-2 text-dim">Nothing matches. Try another level or character.</p>}
        </section>

        {A && B && <SideBySide a={A} b={B} unused={[A, B].map((r) => neverPressed(runs.filter((x) => toonKey(x) === toonKey(r))))} />}
      </div>
    </Shell>
  );
}

type Row = { label: string; a: string; b: string; x?: number | null; y?: number | null; better?: 'a' | 'b' };

function SideBySide({ a, b, unused }: { a: RunDetail; b: RunDetail; unused: Set<string>[] }) {
  const mode = a.mode, raid = mode === 'raid', same = toonKey(a) === toonKey(b), finished = a.result !== 'Not finished' && b.result !== 'Not finished';
  const row = (label: string, pick: (r: RunDetail) => number | null, show: (x: number | null) => string, dir: -1 | 0 | 1 = 0): Row => {
    const x = pick(a), y = pick(b), differs = x != null && y != null && show(x) !== show(y);
    return { label, a: show(x), b: show(y), x, y, better: dir && differs ? (x! > y! === dir > 0 ? 'a' : 'b') : undefined };
  };
  const whole = (x: number | null) => (x == null ? '–' : String(x)), played = same ? 1 : 0;
  const names = (pick: (r: RunDetail) => string[]) => [...new Set([...pick(a), ...pick(b)])];
  const wasted = (specOf(a.spec_id).resource ?? specOf(b.spec_id).resource)?.name;
  const { burst, spend, selfHeal } = same ? specOf(a.spec_id) : ({} as Partial<ReturnType<typeof specOf>>);
  const lengthDir = raid ? (won(a.result) !== won(b.result) ? 0 : won(a.result) ? -1 : 1) : finished && a.level === b.level ? -1 : 0;

  const result = [row('Length', (r) => r.seconds, (x) => (x == null ? '–' : clock(x)), lengthDir), row('Your deaths', (r) => r.deaths, whole, -1), row('Teammate deaths', (r) => r.group_deaths, whole, -1)];
  const play = [
    row('Damage per second', (r) => r.dps, thousands, played), row('Active in combat', (r) => r.active, pct, played),
    ...(wasted ? [row(`${wasted} wasted`, (r) => r.resource_wasted, pct, played ? -1 : 0)] : []),
    ...(burst && a.coach && b.coach ? [row(`Strikes per ${burst.aura}`, (r) => (r.coach?.burst?.full ? r.coach.burst.strikes / r.coach.burst.full : null), one, played)] : []),
    ...(spend && a.coach && b.coach ? [row(`Spenders at ${spend.full} stacks`, (r) => (r.coach?.spend?.casts ? (100 * r.coach.spend.full) / r.coach.spend.casts : null), pct, played)] : []),
    ...(selfHeal && a.coach && b.coach ? [row(`${selfHeal.ability}s`, (r) => r.coach?.self_heals ?? null, whole)] : []),
    ...(a.overheal != null || b.overheal != null ? [row('Overhealing', (r) => r.overheal, pct)] : []),
    ...(a.kicks || b.kicks ? [row('Interrupts', (r) => r.kicks, whole, raid ? 0 : played)] : []),
    ...names((r) => r.cooldowns.map((c) => c.ability)).map((n): Row => { const c = (r: RunDetail) => r.cooldowns.find((k) => k.ability === n), t = (r: RunDetail) => (c(r) ? `${c(r)!.used} of ${c(r)!.possible}` : '–'), v = (r: RunDetail) => (c(r) ? c(r)!.used / c(r)!.possible : null); return { label: n, a: t(a), b: t(b), x: v(a), y: v(b) }; }),
    { label: 'Combat potions', a: `${a.potions} of ${a.potions_possible}`, b: `${b.potions} of ${b.potions_possible}`, x: a.potions / a.potions_possible, y: b.potions / b.potions_possible },
  ];
  const rate = (r: RunDetail, n: string) => r.casts.find((c) => c.ability === n)?.per_minute ?? null;
  const casts = same ? names((r) => r.casts.map((c) => c.ability)).sort((m, n) => Math.max(rate(b, n) ?? 0, rate(a, n) ?? 0) - Math.max(rate(b, m) ?? 0, rate(a, m) ?? 0)).slice(0, 10).map((n) => row(n, (r) => rate(r, n), one)) : [];

  return (
    <section className="panel">
      <h2 className="sr-only">Side by side</h2>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-6">
        <Side slot="A" run={a} /><span className="text-dim">vs</span><Side slot="B" run={b} right />
      </div>
      {!raid && a.bosses.length + b.bosses.length > 0 && a.activity === b.activity && <Race a={a} b={b} />}
      <div className="mt-8 grid gap-x-12 gap-y-9 *:min-w-0 lg:grid-cols-2">
        <div className="space-y-9"><Group title="Result" rows={result} /><Group title="How you played" rows={play} note={same ? undefined : 'These are different specs, so the better side isn\u2019t marked here.'} /></div>
        <div className="space-y-9">
          {casts.length > 0 && <Group title="Casts per minute of combat" rows={casts} shared />}
          {a.deaths + b.deaths > 0 && <div><h3 className="font-semibold">Your deaths</h3><div className="mt-3 grid grid-cols-2 gap-6">{[a, b].map((r, i) => <ul key={r.id} className={`space-y-1.5 ${i ? 'text-right' : ''}`}>{r.death_log.length ? r.death_log.map((d) => <li key={d.second}>{d.cause}<span className="block text-[0.8125rem] text-dim">at {clock(d.second)}{d.after_other ? ', after a teammate' : ''}</span><How d={d} unused={unused[i]} heal={specOf(r.spec_id).selfHeal?.ability} /></li>) : <li className="text-dim">None</li>}</ul>)}</div></div>}
        </div>
      </div>
    </section>
  );
}

// How the death went, and what could have answered it.
function How({ d, unused, heal }: { d: Death; unused: Set<string>; heal?: string }) {
  const v = review(d, unused, heal); if (!v) return null;
  const speed = d.fell_in == null ? 'Low for a while first' : d.fell_in < 1 ? 'Healthy to dead in under a second' : `Healthy to dead in ${Math.round(d.fell_in)} s`;
  return <span className="block text-[0.8125rem] text-dim">{speed}. {v.answer === 'up' ? 'A defensive was already on.' : v.ready.length ? <span className={v.answer === 'had' ? 'text-bad' : ''}>{v.ready.join(' and ')} ready.</span> : 'Nothing was ready.'}</span>;
}

function Side({ slot, run, right = false }: { slot: 'A' | 'B'; run: RunDetail; right?: boolean }) {
  return (
    <div className={`flex min-w-0 items-center gap-3 sm:gap-4 ${right ? 'flex-row-reverse text-right' : ''}`}>
      <span className={`grid size-8 shrink-0 place-items-center rounded-lg text-lg sm:size-10 font-semibold text-abyss ${right ? 'bg-azure' : 'bg-teal'}`}>{slot}</span>
      <div className="min-w-0"><p className="text-lg leading-snug font-semibold tracking-tight break-words">{run.character} {levelName(run.mode, run.level)}</p><p className="text-[0.8125rem] text-dim">{specOf(run.spec_id).name}, {dayOf(run.started_at)}</p><p className="text-[0.8125rem]"><Result result={run.result} /></p></div>
    </div>
  );
}

// Bars grow outward from the middle, so the longer side is the bigger number.
function Group({ title, rows, note, shared = false }: { title: string; rows: Row[]; note?: string; shared?: boolean }) {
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
function Race({ a, b }: { a: RunDetail; b: RunDetail }) {
  const end = Math.max(a.seconds, b.seconds), names = (a.bosses.length >= b.bosses.length ? a : b).bosses.map((x) => x.boss);
  const at = (r: RunDetail, n: string) => r.bosses.find((x) => x.boss === n)?.killed_at;
  return (
    <div className="mt-8">
      <h3 className="font-semibold">When each boss died</h3>
      <div aria-hidden="true" className="mt-4 space-y-3">{([[a, 'bg-teal', 'A'], [b, 'bg-azure', 'B']] as const).map(([r, color, slot]) => (
        <div key={slot} className="flex items-center gap-3"><span className="w-3 font-semibold">{slot}</span>
          <div className="relative h-7 flex-1"><span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-raised" /><span className={`absolute top-1/2 left-0 h-1.5 -translate-y-1/2 rounded-full ${color} opacity-45`} style={{ width: `${(100 * r.seconds) / end}%` }} />
            {r.bosses.map((x) => <span key={x.boss} className={`absolute top-1/2 grid size-6 -translate-1/2 place-items-center rounded-full border-2 border-panel text-[0.75rem] font-semibold text-abyss ${color}`} style={{ left: `${(100 * x.killed_at) / end}%` }}>{names.indexOf(x.boss) + 1}</span>)}
          </div><span className="w-12 text-right text-dim">{clock(r.seconds)}</span></div>
      ))}</div>
      <ol className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-2 md:grid-cols-2">{names.map((n, i) => { const x = at(a, n), y = at(b, n), gap = x != null && y != null ? x - y : null; return (
        <li key={n} className="flex min-w-0 items-baseline gap-2 sm:gap-3"><span className="w-3 text-dim">{i + 1}</span><span className="min-w-0 flex-1 truncate">{n}</span><span>{x == null ? '–' : clock(x)}</span><span className="text-dim">{y == null ? '–' : clock(y)}</span><span className={`w-18 text-right ${gap == null || gap === 0 ? 'text-dim' : gap < 0 ? 'text-teal' : 'text-azure'}`}>{gap == null ? '' : gap === 0 ? 'Even' : `${gap < 0 ? 'A' : 'B'} by ${clock(Math.abs(gap))}`}</span></li>); })}</ol>
    </div>
  );
}
