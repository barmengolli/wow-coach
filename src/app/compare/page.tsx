import Link from 'next/link';
import { AutoForm } from '@/components/auto-form';
import { Builds } from '@/components/build';
import { Progress } from '@/components/progress';
import { Empty, Shell } from '@/components/shell';
import { Group, type Row } from '@/components/side';
import { Race } from '@/components/timeline';
import { Result, ToonMark } from '@/components/ui';
import { requireLogin } from '@/lib/auth';
import { getRuns, listRuns } from '@/lib/db';
import { fairness, scorable } from '@/lib/fair';
import { clock, dateTime, dayOf, one, pct, thousands } from '@/lib/format';
import { levelName, parseMode, parseSeason, specName, specOf, won } from '@/lib/game';
import { known, review, toonKey, toons, type Known } from '@/lib/stats';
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
  const q = await searchParams, mode = parseMode(q.mode), season = parseSeason(q.season), raid = mode === 'raid', runs = await listRuns(mode, season.id);
  if (!runs.length) return <Shell mode={mode} season={season} page="compare" toons={[]}><Empty mode={mode} /></Shell>;

  const activities = [...new Set(runs.map((r) => r.activity))].sort(), activity = activities.includes(text(q.activity)) ? text(q.activity) : runs[0].activity;
  const here = runs.filter((r) => r.activity === activity), levels = [...new Set(here.map((r) => r.level))].sort((a, b) => b - a), level = levels.includes(Number(q.level)) ? Number(q.level) : 0;
  const people = toons(runs), toon = people.some((t) => t.key === text(q.toon)) ? text(q.toon) : '', sort = text(q.sort) in SORTS ? text(q.sort) : 'newest';
  const found = here.filter((r) => (!level || r.level === level) && (!toon || toonKey(r) === toon)).sort(SORTS[sort][1]);

  // Start with your newest finished run and the one before it on the same spec.
  const recent = [...found].sort(SORTS.newest[1]), done = recent.filter((r) => raid || r.result !== 'Not finished');
  const a = found.find((r) => r.id === text(q.a)) ?? done.find((r) => r.id !== text(q.b) && done.some((s) => s !== r && toonKey(s) === toonKey(r))) ?? recent.find((r) => r.id !== text(q.b));
  const b = found.find((r) => r.id === text(q.b) && r !== a) ?? (a && (done.find((r) => r !== a && toonKey(r) === toonKey(a) && r.level === a.level) ?? done.find((r) => r !== a && toonKey(r) === toonKey(a)) ?? recent.find((r) => r !== a)));
  const details = await getRuns([a?.id, b?.id].filter((x): x is string => !!x)), A = details.find((d) => d.id === a?.id), B = details.find((d) => d.id === b?.id);

  // Progress is about one character at a time, so without a choice it is the one who last did this dungeon.
  const who = toon || toonKey((level ? here.find((r) => r.level === level) : null) ?? here[0]), mine = runs.filter((r) => toonKey(r) === who), fair = raid ? null : fairness(runs);
  const usual = new Map(fair ? people.map((t) => { const s = t.runs.filter(scorable); return [t.key, s.length >= 5 ? fair.against(s) : null] as const; }) : []);

  const href = (slot: 'a' | 'b', id: string) => {
    const pick = { a: a?.id ?? '', b: b?.id ?? '' }, other = slot === 'a' ? 'b' : 'a';
    if (pick[other] === id) pick[other] = pick[slot];
    pick[slot] = id;
    return `/compare?${new URLSearchParams({ mode, season: season.id, activity, level: level ? String(level) : '', toon, sort, ...pick })}`;
  };

  return (
    <Shell mode={mode} season={season} page="compare" toons={people} current={toon || undefined}>
      <h1>Compare {raid ? 'pulls' : 'keys'}</h1>
      <AutoForm className="mt-5 mb-5 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap [&_label]:flex [&_label]:min-w-0 [&_label]:flex-col [&_label]:gap-1.5 [&_label]:text-[0.8125rem] [&_label]:text-dim">
        <input type="hidden" name="mode" value={mode} /><input type="hidden" name="season" value={season.id} />
        <label>{raid ? 'Boss' : 'Dungeon'}<select key={activity} name="activity" defaultValue={activity} className="field text-base">{activities.map((x) => <option key={x}>{x}</option>)}</select></label>
        <label>{raid ? 'Difficulty' : 'Level'}<select key={`${activity}-${level}`} name="level" defaultValue={level || ''} className="field text-base"><option value="">All</option>{levels.map((l) => <option key={l} value={l}>{levelName(mode, l)}</option>)}</select></label>
        <label>Character<select key={toon} name="toon" defaultValue={toon} className="field text-base"><option value="">All</option>{people.map((t) => <option key={t.key} value={t.key}>{t.character}, {specName(t.specId)}</option>)}</select></label>
        <label>Sort by<select key={sort} name="sort" defaultValue={sort} className="field text-base">{Object.entries(SORTS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</select></label>
      </AutoForm>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        {fair && <Progress runs={here.filter((r) => toonKey(r) === who)} mine={mine} level={level} fair={fair} season={season} />}
        <section className="panel">
          <h2>{found.length} {raid ? 'pull' : 'key'}{found.length === 1 ? '' : 's'}</h2>
          {found.length ? <>
            <p className="mt-0.5 mb-3 text-dim">Pick A and B to put two side by side.</p>
            <div className="max-h-[23rem] overflow-auto"><table className="table">
              <thead className="sticky top-0 z-1 bg-panel"><tr><th>Compare</th><th className="left">Character</th><th>{raid ? 'Difficulty' : 'Level'}</th><th className="left">Result</th><th>Length</th><th>DPS</th>{!raid && <th>Fair DPS</th>}<th>Deaths</th><th>Active</th><th>Started</th></tr></thead>
              <tbody>{found.map((r) => (
                <tr key={r.id}>
                  <td>{(['a', 'b'] as const).map((slot) => { const on = (slot === 'a' ? a : b)?.id === r.id; return <Link key={slot} href={href(slot, r.id)} scroll={false} aria-label={`Use as ${slot.toUpperCase()}`} aria-current={on ? 'true' : undefined} className={`mr-1.5 inline-grid size-7 place-items-center rounded-md border text-[0.8125rem] font-semibold transition-colors ${on ? (slot === 'a' ? 'border-teal bg-teal text-abyss' : 'border-azure bg-azure text-abyss') : 'border-line text-dim hover:border-azure hover:text-ink'}`}>{slot.toUpperCase()}</Link>; })}</td>
                  <td className="left"><span className="flex items-center gap-2.5"><ToonMark specId={r.spec_id} size="size-7" /><span className="font-medium">{r.character}</span></span></td>
                  <td>{levelName(mode, r.level)}</td><td className="left"><Result result={r.result} /></td><td>{clock(r.seconds)}</td><td>{thousands(r.dps)}</td>{!raid && <td>{thousands(usual.get(toonKey(r))?.dps(r) ?? null)}</td>}<td>{r.deaths}</td><td>{pct(r.active)}</td><td className="text-dim">{dateTime(r.started_at)}</td>
                </tr>
              ))}</tbody>
            </table></div>
          </> : <p className="mt-2 text-dim">Nothing matches. Try another level or character.</p>}
        </section>

        {A && B && <SideBySide a={A} b={B} build={A.build && B.build ? <Builds a={{ name: 'A', build: A.build }} b={{ name: 'B', build: B.build }} /> : null} facts={[A, B].map((r) => known(runs.filter((x) => toonKey(x) === toonKey(r)), runs))} />}
      </div>
    </Shell>
  );
}

function SideBySide({ a, b, facts, build }: { a: RunDetail; b: RunDetail; facts: Known[]; build: React.ReactNode }) {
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
      {!raid && a.bosses.length + b.bosses.length > 0 && a.activity === b.activity && <div className="mt-8"><Race key={`${a.id}${b.id}`} a={lane(a)} b={lane(b)} burst={burst?.aura} /></div>}
      <div className="mt-8 grid gap-x-12 gap-y-9 *:min-w-0 lg:grid-cols-2">
        <div className="space-y-9"><Group title="Result" rows={result} /><Group title="How you played" rows={play} note={same ? undefined : 'These are different specs, so the better side isn\u2019t marked here.'} /></div>
        <div className="space-y-9">
          {casts.length > 0 && <Group title="Casts per minute of combat" rows={casts} shared />}
          {a.deaths + b.deaths > 0 && <div><h3 className="font-semibold">Your deaths</h3><div className="mt-3 grid grid-cols-2 gap-6">{[a, b].map((r, i) => <ul key={r.id} className={`space-y-1.5 ${i ? 'text-right' : ''}`}>{r.death_log.length ? r.death_log.map((d) => <li key={d.second}>{d.cause}<span className="block text-[0.8125rem] text-dim">at {clock(d.second)}{d.after_other ? ', after a teammate' : ''}</span><How d={d} run={r} facts={facts[i]} /></li>) : <li className="text-dim">None</li>}</ul>)}</div></div>}
        </div>
      </div>
      {build && <div className="mt-9 border-t border-line/60 pt-7"><h2>Gear and talents</h2>{build}</div>}
    </section>
  );
}

// Only what the chart needs goes to the browser.
const lane = ({ seconds, bosses, timeline }: RunDetail) => ({ seconds, bosses, timeline });

// How the death went, and what could have answered it.
function How({ d, run, facts }: { d: Death; run: RunDetail; facts: Known }) {
  const v = review(d, run, facts), kick = specOf(run.spec_id).kick?.ability; if (!v) return null;
  const speed = d.fell_in == null ? 'Low for a while first' : d.fell_in < 1 ? 'Healthy to dead in under a second' : `Healthy to dead in ${Math.round(d.fell_in)} s`;
  const why = v.answer === 'tank' ? `Your tank died ${Math.round(d.tank_down!)} s before.` : v.answer === 'kick' ? `This cast can be interrupted${d.kick_ready && kick ? `, and ${kick} was ready` : ''}.` : '';
  return <span className="block text-[0.8125rem] text-dim">{why && <span className={v.answer === 'kick' ? 'text-late' : 'text-ink'}>{why} </span>}{speed}.{v.answer !== 'tank' && <> {v.ready.length && v.answer !== 'up' ? <span className={v.answer === 'had' ? 'text-bad' : ''}>{new Intl.ListFormat('en').format(v.ready)} ready.</span> : v.answer === 'up' ? 'A defensive was already on.' : v.answer === 'kick' ? '' : 'Nothing was ready.'}</>}</span>;
}

function Side({ slot, run, right = false }: { slot: 'A' | 'B'; run: RunDetail; right?: boolean }) {
  return (
    <div className={`flex min-w-0 items-center gap-3 sm:gap-4 ${right ? 'flex-row-reverse text-right' : ''}`}>
      <span className={`grid size-8 shrink-0 place-items-center rounded-lg text-lg sm:size-10 font-semibold text-abyss ${right ? 'bg-azure' : 'bg-teal'}`}>{slot}</span>
      <div className="min-w-0"><p className="text-lg leading-snug font-semibold tracking-tight break-words">{run.character} {levelName(run.mode, run.level)}</p><p className="text-[0.8125rem] text-dim">{specOf(run.spec_id).name}, {dayOf(run.started_at)}</p><p className="text-[0.8125rem]"><Result result={run.result} /></p></div>
    </div>
  );
}
