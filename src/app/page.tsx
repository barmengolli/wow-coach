import Link from 'next/link';
import { RatingChart, RunStrip } from '@/components/charts';
import { Empty, Shell } from '@/components/shell';
import { Delta, Icon, Meter, Result, Spark, ToonMark } from '@/components/ui';
import { requireLogin } from '@/lib/auth';
import { listRuns } from '@/lib/db';
import { clock, dateTime, one, pct, thousands, two, whole } from '@/lib/format';
import { DIFFICULTY, levelName, parseMode, specName, specOf } from '@/lib/game';
import { byActivity, cooldownUse, deathReview, focus, history, killers, numbers, REACT, TANK, toons, trend, type Numbers } from '@/lib/stats';

export const dynamic = 'force-dynamic';
type Search = Promise<Record<string, string | string[] | undefined>>;
type Metric = { label: string; key: keyof Numbers; show: (x: number | null) => string; better: -1 | 0 | 1; unit?: string; places?: number; scale?: number };

export default async function Overview({ searchParams }: { searchParams: Search }) {
  await requireLogin();
  const q = await searchParams, mode = parseMode(q.mode), raid = mode === 'raid', everyone = await listRuns(mode), all = toons(everyone);
  if (!all.length) return <Shell mode={mode} page="overview" toons={[]}><Empty mode={mode} /></Shell>;

  const toon = all.find((t) => t.key === q.toon) ?? all[0], { runs } = toon, spec = specOf(toon.specId), run = raid ? 'pull' : 'key';
  const n = numbers(runs), change = trend(runs), activities = byActivity(runs), causes = killers(runs, everyone), cds = cooldownUse(runs), tips = focus(runs, everyone, raid), falls = deathReview(runs, everyone);
  const rated = all.filter((t) => t.character === toon.character).flatMap((t) => t.runs).filter((r) => r.rating).sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
  const compare = (activity: string) => `/compare?mode=${mode}&activity=${encodeURIComponent(activity)}&toon=${encodeURIComponent(toon.key)}`;
  const killed = activities.filter((a) => a.wins).length, best = Math.max(0, ...runs.filter((r) => r.result === 'Kill').map((r) => (r.level === 17 ? 13 : r.level)));

  const metrics = ([
    { label: raid ? 'Pulls that were kills' : 'Keys timed', key: 'won', show: pct, better: 1, unit: ' pts' },
    { label: `Your deaths per ${run}`, key: 'deaths', show: two, better: -1, places: 2 },
    { label: `Teammate deaths per ${run}`, key: 'groupDeaths', show: one, better: -1, places: 1 },
    spec.role === 'Healer' ? { label: 'Overhealing', key: 'overheal', show: pct, better: 0, unit: ' pts' } : { label: 'Damage per second', key: 'dps', show: thousands, better: 1, unit: 'k', scale: 1000 },
    { label: 'Active in combat', key: 'active', show: pct, better: 1, unit: ' pts' },
    { label: 'Major cooldowns used', key: 'cooldowns', show: pct, better: 0, unit: ' pts' },
    ...(spec.resource ? [{ label: `${spec.resource.name} wasted`, key: 'wasted', show: pct, better: -1, unit: ' pts' } as Metric] : []),
    ...(spec.burst ? [{ label: `Strikes per ${spec.burst.aura}`, key: 'strikes', show: one, better: 1, places: 1 } as Metric] : []),
    ...(spec.spend ? [{ label: `Spenders at ${spec.spend.full} stacks`, key: 'fullSpends', show: pct, better: 1, unit: ' pts' } as Metric] : []),
    ...(spec.selfHeal ? [{ label: `${spec.selfHeal.ability}s per ${run}`, key: 'selfHeals', show: one, better: 0, places: 1 } as Metric] : []),
    ...(n.kicks ? [{ label: `Interrupts per ${run}`, key: 'kicks', show: one, better: raid ? 0 : 1, places: 1 } as Metric] : []),
  ] as Metric[]).filter((m) => n[m.key] != null);

  return (
    <Shell mode={mode} page="overview" toons={all} current={toon.key}>
      <header className="mb-6 flex items-center gap-4">
        <ToonMark specId={toon.specId} size="size-13 text-lg" />
        <div><h1>{toon.character}</h1><p className="text-dim">{specName(toon.specId)}, {runs.length} {runs.length === 1 ? run : `${run}s`} this season</p></div>
      </header>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
        {raid ? (
          <section className="panel">
            <h2>Raid progress</h2>
            <p className="mt-3 text-4xl font-semibold tracking-tight">{killed} <span className="text-lg font-normal text-dim">of {activities.length} {activities.length === 1 ? 'boss' : 'bosses'} down{best > 0 && `, best on ${DIFFICULTY[best] ?? 'Raid Finder'}`}</span></p>
            <ul className="mt-5 grid gap-x-6 sm:grid-cols-2">{activities.map((a) => (
              <li key={a.activity}><Link href={compare(a.activity)} className="group flex items-center gap-3 border-t border-line/60 py-2.5">
                <span className={`grid size-6 shrink-0 place-items-center rounded-full ${a.wins ? 'bg-teal text-abyss' : 'border border-line'}`}>{a.wins > 0 && <Icon name="check" className="size-3.5" />}<span className="sr-only">{a.wins ? 'Killed' : 'Not killed yet'}</span></span>
                <span className="min-w-0 flex-1 truncate group-hover:text-teal">{a.activity}</span><span className="text-[0.8125rem] text-dim">{a.runs} {a.runs === 1 ? 'pull' : 'pulls'}</span>
              </Link></li>
            ))}</ul>
          </section>
        ) : (
          <section className="panel">
            <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
              <div><h2>Mythic+ rating</h2><p className="mt-1 text-4xl font-semibold tracking-tight">{whole(toon.rating)}</p></div>
              <dl className="flex gap-7">{([['Timed', pct(n.won)], ['Best key', activities.some((a) => a.best) ? `+${Math.max(...activities.map((a) => a.best ?? 0))}` : '–'], ['Deaths per key', two(n.deaths)]] as const).map(([k, v]) => <div key={k}><dt className="text-[0.8125rem] text-dim">{k}</dt><dd className="mt-0.5 text-xl font-semibold">{v}</dd></div>)}</dl>
            </div>
            <div className="mt-5">{rated.length > 1 ? <RatingChart key={toon.character} character={toon.character} points={rated.map((r) => ({ t: Date.parse(r.started_at), rating: r.rating!, what: `${r.activity} +${r.level}` }))} /> : <p className="text-dim">Your rating shows here after two finished keys.</p>}</div>
          </section>
        )}

        <section className="panel flex flex-col bg-linear-to-b from-[#0f3049] to-panel">
          <h2>What to work on</h2>
          {tips.length ? <ol className="mt-4 flex flex-1 flex-col gap-4">{tips.map((t) => (
            <li key={t.title} className="border-l-2 border-teal pl-4">
              <p className="font-medium">{t.title}</p><p className="mt-0.5 text-dim">{t.detail}</p>
              {t.activity && <Link href={compare(t.activity)} className="mt-1.5 inline-flex items-center gap-1.5 font-medium text-teal hover:underline">Compare those {run}s<Icon name="arrow" className="size-4" /></Link>}
            </li>
          ))}</ol> : <p className="mt-3 text-dim">Nothing stands out yet. Play a few more {run}s and check back.</p>}
        </section>

        <section className="panel xl:col-span-2">
          <h2 className="mb-3">Last {Math.min(runs.length, 40)} {run}s</h2>
          <RunStrip key={toon.key} mode={mode} runs={runs.slice(0, 40).reverse().map(({ id, activity, level, result, seconds, deaths, started_at }) => ({ id, activity, level, result, seconds, deaths, started_at }))} />
        </section>

        <section className="panel">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2"><h2>How you&apos;re playing</h2>{change && <p className="text-[0.8125rem] text-dim">Change is your last 20 {run}s against the ones before</p>}</div>
          <div className="overflow-x-auto"><table className="table">
            <thead><tr><th>Average</th><th>Season</th>{change && <><th>Last 20</th><th>Change</th></>}{change && <th className="max-sm:hidden">Over time</th>}</tr></thead>
            <tbody>{metrics.map((m) => { const k = m.scale ?? 1, a = change?.recent[m.key] ?? null, b = change?.before[m.key] ?? null; return (
              <tr key={m.key}><td className="max-sm:whitespace-normal">{m.label}</td><td className="font-semibold">{m.show(n[m.key])}</td>{change && <><td>{m.show(a)}</td><td><Delta now={a == null ? null : a / k} before={b == null ? null : b / k} better={m.better} unit={m.unit} places={m.places} /></td></>}{change && <td className="max-sm:hidden"><Spark values={history(runs, m.key)} label={`${m.label} over the season`} /></td>}</tr>); })}</tbody>
          </table></div>
        </section>

        <section className="panel xl:self-start">
          <h2>How you die</h2>
          {falls.total > 0 && <Falls {...falls} />}
          {causes.length ? <ol className="mt-4 space-y-3.5">{causes.slice(0, falls.total ? 5 : 7).map((c) => <li key={c.cause}><div className="mb-1.5 flex justify-between gap-3"><span className="truncate">{c.cause}{c.stoppable && <span className="text-dim"> can be interrupted</span>}</span><span className="font-semibold">{c.deaths}</span></div><Meter value={(100 * c.deaths) / causes[0].deaths} /></li>)}</ol> : <p className="mt-3 text-dim">No deaths recorded.</p>}
        </section>

        {!raid && <section className="panel">
          <h2 className="mb-3">Dungeons, weakest first</h2>
          <div className="overflow-x-auto"><table className="table">
            <thead><tr><th>Dungeon</th><th className="left w-36">Timed</th><th>Keys</th><th>Best</th><th>Deaths per key</th></tr></thead>
            <tbody>{activities.map((a) => <tr key={a.activity}><td><Link href={compare(a.activity)} className="font-medium hover:text-teal">{a.activity}</Link></td><td className="left"><span className="flex items-center gap-3"><span className="w-9">{pct(a.share)}</span><span className="w-20"><Meter value={a.share} className={a.share >= 80 ? 'bg-teal' : a.share >= 65 ? 'bg-azure' : 'bg-bad'} /></span></span></td><td>{a.runs}</td><td>{a.best == null ? '–' : `+${a.best}`}</td><td>{two(a.deaths)}</td></tr>)}</tbody>
          </table></div>
        </section>}

        {cds.length > 0 && <section className={`panel ${raid ? 'xl:col-span-2' : 'xl:self-start'}`}>
          <h2>Cooldowns</h2>
          <ul className="mt-4 space-y-5">{cds.map((c) => <li key={c.ability}><div className="mb-1.5 flex items-baseline justify-between gap-3"><span>{c.ability}</span><span className="font-semibold">{pct(c.share)}</span></div><Meter value={c.share} /><p className="mt-1.5 text-[0.8125rem] text-dim">{one(c.used)} of {one(c.possible)} possible per {run}</p></li>)}</ul>
          <p className="mt-5 text-[0.8125rem] text-dim">Possible means pressed the moment it was ready. Holding one for a big moment is often right, so 100% isn&apos;t the goal.</p>
        </section>}

        <section className="panel xl:col-span-2">
          <h2 className="mb-3">Recent {run}s</h2>
          <div className="overflow-x-auto"><table className="table">
            <thead><tr><th>{raid ? 'Boss' : 'Dungeon'}</th><th>{raid ? 'Difficulty' : 'Level'}</th><th className="left">Result</th><th>Length</th><th>Your deaths</th><th>Teammates</th><th>Started</th></tr></thead>
            <tbody>{runs.slice(0, 12).map((r) => <tr key={r.id}><td className="font-medium">{!raid && r.result === 'Timed' ? <Link href={`/rival?run=${encodeURIComponent(r.id)}`} className="hover:text-teal">{r.activity}</Link> : r.activity}</td><td>{levelName(mode, r.level)}</td><td className="left"><Result result={r.result} /></td><td>{clock(r.seconds)}</td><td>{r.deaths}</td><td>{r.group_deaths}</td><td className="text-dim">{dateTime(r.started_at)}</td></tr>)}</tbody>
          </table></div>
        </section>
      </div>
    </Shell>
  );
}

const ANSWERS = [
  ['had', 'You had something ready', 'bg-bad'], ['kick', 'An interruptible cast got through', 'bg-late'],
  ['none', 'Nothing was ready', 'bg-azure'], ['up', 'Defensive already on', 'bg-azure/55'], ['fast', 'Too fast to react', 'bg-dim/60'], ['tank', 'Your tank died first', 'bg-dim/30'],
] as const;
function Falls({ total, count }: ReturnType<typeof deathReview>) {
  const shown = ANSWERS.filter(([k]) => count[k] > 0);
  return (
    <div className="mt-3 mb-6">
      <div aria-hidden="true" className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">{shown.map(([k, , color]) => <span key={k} className={color} style={{ flexGrow: count[k] }} />)}</div>
      <ul className="mt-3 space-y-1.5">{shown.map(([k, label, color]) => <li key={k} className="flex items-center gap-2.5"><i className={`size-2.5 rounded-xs ${color}`} /><span className="flex-1">{label}</span><span className="font-semibold">{count[k]}</span></li>)}</ul>
      <p className="mt-3 text-[0.8125rem] text-dim">Of {total} deaths.{count.tank > 0 && ` Tank died first means melee killed you within ${TANK} seconds of it, so it isn\u2019t held against you.`}{count.fast > 0 && ` Too fast means under ${REACT} seconds from 80% health to dead.`}</p>
      <h3 className="mt-6 -mb-1 font-semibold">What kills you{count.tank > 0 && <span className="font-normal text-dim"> while your tank is up</span>}</h3>
    </div>
  );
}
