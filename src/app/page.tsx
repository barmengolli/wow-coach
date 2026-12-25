import Link from 'next/link';
import { RatingLine, RunStrip } from '@/components/charts';
import { Empty, Shell } from '@/components/shell';
import { requireLogin } from '@/lib/auth';
import { listRuns } from '@/lib/db';
import { clock, dateTime, one, pct, thousands, two, whole } from '@/lib/format';
import { colorOf, levelName, parseMode, specName, specOf, won } from '@/lib/game';
import { byActivity, cooldownUse, killers, numbers, toons, trend, type Numbers } from '@/lib/stats';
import type { Run } from '@/lib/types';

export const dynamic = 'force-dynamic';
type Search = Promise<Record<string, string | string[] | undefined>>;

const tone = (r: Run['result']) => (won(r) ? 'text-good' : r === 'Over time' ? 'text-late' : 'text-bad');

export default async function Overview({ searchParams }: { searchParams: Search }) {
  await requireLogin();
  const q = await searchParams, mode = parseMode(q.mode), raid = mode === 'raid', runs = await listRuns(mode), all = toons(runs);
  if (!all.length) return <Shell mode={mode} page="overview"><Empty mode={mode} /></Shell>;

  const toon = all.find((t) => t.key === q.toon) ?? all[0], spec = specOf(toon.specId), healer = spec.role === 'Healer';
  const n = numbers(toon.runs), change = trend(toon.runs), activities = byActivity(toon.runs), causes = killers(toon.runs), cds = cooldownUse(toon.runs);
  const deaths = toon.runs.reduce((s, r) => s + r.deaths, 0), early = toon.runs.reduce((s, r) => s + r.early_deaths, 0), weak = activities.find((a) => a.runs >= 3) ?? activities[0];
  const run = raid ? 'pull' : 'key';

  // better: 1 means higher is better, -1 lower, 0 neither
  const rows: [string, keyof Numbers, (x: number | null) => string, -1 | 0 | 1][] = [
    [raid ? 'Pulls that were kills' : 'Keys timed', 'won', pct, 1],
    [`Your deaths per ${run}`, 'deaths', two, -1],
    [`Teammate deaths per ${run}`, 'groupDeaths', one, -1],
    ...(healer ? [['Overhealing', 'overheal', pct, 0] as [string, keyof Numbers, typeof pct, 0]] : [['Damage per second', 'dps', thousands, 1] as [string, keyof Numbers, typeof pct, 1]]),
    ['Active in combat', 'active', pct, 1],
    ['Major cooldowns used', 'cooldowns', pct, 0],
    ...(spec.resource ? [[`${spec.resource.name} wasted`, 'wasted', pct, -1] as [string, keyof Numbers, typeof pct, -1]] : []),
    ...(n.kicks ? [[`Interrupts per ${run}`, 'kicks', one, raid ? 0 : 1] as [string, keyof Numbers, typeof pct, 0 | 1]] : []),
  ];

  return (
    <Shell mode={mode} page="overview" color={colorOf(toon.specId)}>
      <div className="grid gap-x-10 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav aria-label="Characters" className="-mx-4 flex gap-1 overflow-x-auto px-4 py-5 lg:mx-0 lg:block lg:px-0 lg:py-8">
          {all.map((t) => (
            <Link key={t.key} href={`/?mode=${mode}&toon=${encodeURIComponent(t.key)}`} scroll={false} aria-current={t.key === toon.key ? 'true' : undefined} style={{ borderColor: colorOf(t.specId) }} className={`block shrink-0 border-l-4 py-2 pr-4 pl-3 lg:mb-1 ${t.key === toon.key ? 'bg-raised' : 'opacity-75 hover:opacity-100'}`}>
              <span className="font-semibold">{t.character}</span>{!raid && t.rating && <span className="ml-2 text-sm text-dim">{whole(t.rating)}</span>}
              <span className="block text-sm whitespace-nowrap text-dim">{specName(t.specId)}</span>
            </Link>
          ))}
        </nav>

        <main className="min-w-0 space-y-12 py-4 lg:py-8">
          <section>
            <h1 style={{ color: 'var(--toon)' }}>{toon.character}</h1>
            <p className="mt-1 mb-6 text-dim">{specName(toon.specId)}, {toon.runs.length} {toon.runs.length === 1 ? run : `${run}s`} this season</p>
            <RunStrip runs={toon.runs} mode={mode} />
          </section>

          <section className="max-w-3xl">
            <h2>Where to look first</h2>
            <ul className="mt-3 space-y-1.5">
              {weak && <li><b>{weak.activity}</b> is your weakest {raid ? 'boss' : 'dungeon'}: {weak.wins} of {weak.runs} {raid ? 'pulls were kills' : 'keys timed'}.</li>}
              {deaths > 0 && causes[0] && <li><b>{causes[0].cause}</b> {causes[0].cause === 'Melee hits' ? 'kill' : 'kills'} you most: {causes[0].deaths} of {deaths} deaths.</li>}
              {early > 0 && <li>{early} of your {deaths} deaths came in the first 90 seconds.</li>}
            </ul>
          </section>

          <section>
            <h2>How you&apos;re playing</h2>
            <div className="mt-2 overflow-x-auto"><table className="table max-w-3xl">
              <thead><tr><th>Average</th><th>Season</th>{change && <><th>Last 20</th><th>Before that</th></>}</tr></thead>
              <tbody>{rows.map(([label, k, f, better]) => {
                const a = change?.recent[k] ?? null, b = change?.before[k] ?? null, moved = better && a != null && b != null && f(a) !== f(b);
                return <tr key={k}><td>{label}</td><td className="font-semibold">{f(n[k])}</td>{change && <><td className={moved ? ((a! > b!) === (better > 0) ? 'text-good' : 'text-bad') : ''}>{f(a)}</td><td className="text-dim">{f(b)}</td></>}</tr>;
              })}</tbody>
            </table></div>
          </section>

          {cds.length > 0 && <section>
            <h2>Cooldowns</h2>
            <p className="mt-1 max-w-2xl text-dim">Average per {run}. Possible means pressed the moment it was ready. Holding one for a big moment is often right, so 100% isn&apos;t the goal.</p>
            <div className="mt-2 overflow-x-auto"><table className="table max-w-3xl">
              <thead><tr><th>Cooldown</th><th>Used</th><th>Possible</th><th>Share</th></tr></thead>
              <tbody>{cds.map((c) => <tr key={c.ability}><td>{c.ability}</td><td>{one(c.used)}</td><td>{one(c.possible)}</td><td>{pct(c.share)}</td></tr>)}</tbody>
            </table></div>
          </section>}

          {!raid && <section><h2>Rating this season</h2><div className="mt-3 max-w-3xl overflow-x-auto"><div className="min-w-[36rem]"><RatingLine runs={runs} character={toon.character} /></div></div></section>}

          <div className="grid gap-12 *:min-w-0 xl:grid-cols-[3fr_2fr]">
            <section>
              <h2>{raid ? 'Bosses' : 'Dungeons'}, weakest first</h2>
              <div className="mt-2 overflow-x-auto"><table className="table">
                <thead><tr><th>{raid ? 'Boss' : 'Dungeon'}</th><th>{raid ? 'Pulls' : 'Keys'}</th><th>{raid ? 'Kills' : 'Timed'}</th><th>{raid ? 'Fastest kill' : 'Best timed'}</th><th>Deaths per {run}</th></tr></thead>
                <tbody>{activities.map((a) => <tr key={a.activity}><td><Link className="link" href={`/compare?mode=${mode}&activity=${encodeURIComponent(a.activity)}&toon=${encodeURIComponent(toon.key)}`}>{a.activity}</Link></td><td>{a.runs}</td><td>{raid ? a.wins : pct(a.share)}</td><td>{raid ? (a.fastest == null ? '–' : clock(a.fastest)) : a.best == null ? '–' : `+${a.best}`}</td><td>{two(a.deaths)}</td></tr>)}</tbody>
              </table></div>
            </section>
            <section>
              <h2>What kills you</h2>
              {causes.length ? <ol className="mt-4 space-y-2.5">{causes.slice(0, 8).map((c) => (
                <li key={c.cause}><div className="flex justify-between gap-3"><span>{c.cause}</span><span>{c.deaths}</span></div><div className="mt-1 h-1.5 bg-(--toon)" style={{ width: `${(100 * c.deaths) / causes[0].deaths}%` }} /></li>
              ))}</ol> : <p className="mt-3 text-dim">No deaths recorded.</p>}
            </section>
          </div>

          <section>
            <h2>Recent {run}s</h2>
            <div className="mt-2 overflow-x-auto"><table className="table">
              <thead><tr><th>{raid ? 'Boss' : 'Dungeon'}</th><th>{raid ? 'Difficulty' : 'Level'}</th><th>Result</th><th>Length</th><th>Your deaths</th><th>Teammates</th><th>Started</th></tr></thead>
              <tbody>{toon.runs.slice(0, 15).map((r) => <tr key={r.id}><td>{r.activity}</td><td>{levelName(mode, r.level)}</td><td className={tone(r.result)}>{r.result}</td><td>{clock(r.seconds)}</td><td>{r.deaths}</td><td>{r.group_deaths}</td><td className="text-dim">{dateTime(r.started_at)}</td></tr>)}</tbody>
            </table></div>
          </section>
        </main>
      </div>
    </Shell>
  );
}
