import Link from 'next/link';
import { AutoForm } from '@/components/auto-form';
import { Changes } from '@/components/build';
import { MeleePanel } from '@/components/melee';
import { Empty, Shell } from '@/components/shell';
import { Icon, Result, ToonMark } from '@/components/ui';
import { requireLogin } from '@/lib/auth';
import { getRuns, listRuns } from '@/lib/db';
import { before, fairness } from '@/lib/fair';
import { clock, dayOf, thousands } from '@/lib/format';
import { inSeason, parseSeason, specName, specOf } from '@/lib/game';
import { habits, report, type Item } from '@/lib/report';
import { uptime } from '@/lib/melee';
import { known, toonKey, toons } from '@/lib/stats';

export const dynamic = 'force-dynamic';
type Params = Promise<Record<string, string | string[] | undefined>>;
const COLUMNS = [['right', 'What went right', 'border-teal', 'Nothing beat your usual this time.'], ['fix', 'What to fix', 'border-bad', 'Nothing was clearly below your usual.'], ['group', 'Not up to you', 'border-azure', 'Nothing out of the ordinary.']] as const;

export default async function ReportPage({ searchParams }: { searchParams: Params }) {
  await requireLogin();
  const q = await searchParams, season = parseSeason(q.season), all = await listRuns('mplus', season.id), runs = all.filter((r) => r.result !== 'Not finished');
  if (!runs.length) return <Shell mode="mplus" season={season} page="report" toons={toons(all)}><Empty mode="mplus" /></Shell>;
  const asked = runs.find((r) => r.id === q.run), people = toons(all), toon = people.find((t) => t.key === (asked ? toonKey(asked) : q.toon)) ?? people.find((t) => t.key === toonKey(runs[0]))!;
  const keys = runs.filter((r) => toonKey(r) === toon.key), run = asked ?? keys[0];
  if (!run) return <Shell mode="mplus" season={season} page="report" toons={people} current={toon.key}><h1>Key report</h1><section className="panel mt-5 max-w-xl"><p>No finished keys on this character yet.</p></section></Shell>;

  const facts = known(toon.runs, all), fair = fairness(all), r = report(run, toon.runs, facts, fair), habit = r && habits(run, toon.runs, facts, fair), last = keys[keys.indexOf(run) + 1];
  const details = await getRuns([run.id, last?.id].filter((x): x is string => !!x)), now = details.find((d) => d.id === run.id)?.build, then = details.find((d) => d.id === last?.id)?.build;
  const fix = r?.items.find((i) => i.kind === 'fix'), next = fix ?? habit?.found[0], left = season.timers[run.activity] * 60 - run.seconds, melee = uptime(run, toon.runs, all);

  return (
    <Shell mode="mplus" season={season} page="report" toons={people} current={toon.key}>
      <h1>Key report</h1>
      <AutoForm className="mt-5 mb-5"><label className="flex max-w-md flex-col gap-1.5 text-[0.8125rem] text-dim">Your key
        <input type="hidden" name="toon" value={toon.key} /><input type="hidden" name="season" value={season.id} />
        <select key={run.id} name="run" defaultValue={run.id} className="field text-base">{keys.map((k) => <option key={k.id} value={k.id}>{k.activity} +{k.level}, {dayOf(k.started_at)}, {k.result.toLowerCase()}</option>)}</select></label></AutoForm>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <section className="panel grid gap-x-12 gap-y-7 bg-linear-to-b from-[#0f3049] to-panel *:min-w-0 lg:grid-cols-2">
          <div>
            <div className="flex items-center gap-4"><ToonMark specId={run.spec_id} size="size-12 text-lg" /><div><p className="text-xl leading-snug font-semibold tracking-tight">{run.activity} +{run.level}</p><p className="text-dim">{run.character}, {specName(run.spec_id)}, {dayOf(run.started_at)}</p></div></div>
            <p className="mt-4"><Result result={run.result} /><span className="text-dim"> in {clock(run.seconds)}, {clock(Math.abs(left))} {left >= 0 ? 'to spare' : 'too long'}</span></p>
            <p className="mt-4 flex flex-wrap gap-x-6 gap-y-2"><Link className="inline-flex items-center gap-1.5 font-medium text-teal hover:underline" href={`/compare?mode=mplus${inSeason(season)}&activity=${encodeURIComponent(run.activity)}&toon=${encodeURIComponent(toon.key)}`}>All your {run.activity} keys<Icon name="arrow" className="size-4" /></Link>
              {run.result === 'Timed' && <Link className="inline-flex items-center gap-1.5 font-medium text-teal hover:underline" href={`/rival?run=${encodeURIComponent(run.id)}${inSeason(season)}`}>Compare with a rival<Icon name="arrow" className="size-4" /></Link>}</p>
          </div>
          <div>{r?.score != null ? <Score score={r.score} swing={r.swing} dps={run.dps} keys={before(run, toon.runs).length} /> : <p className="text-dim">{!r ? 'Play a few more keys on this character, and the report can compare this one with your usual.' : specOf(run.spec_id).role === 'Healer' ? 'Damage isn\u2019t scored for healers. The rest is below.' : 'This key has no damage timeline, so it can\u2019t be scored.'}</p>}</div>
        </section>

        {r && <>
          <section className="panel border-teal/50">
            <h2>{next ? 'Try this in your next key' : 'Keep going like this'}</h2>
            <p className="mt-2 max-w-3xl text-lg">{next ? next.next : 'Nothing in this key was below your usual, and nothing keeps coming back.'}</p>
            {habit && habit.found.length > 0 && <div className="mt-5 border-t border-line/60 pt-4"><h3 className="font-semibold">Keeps coming back</h3><ul className="mt-2 flex flex-wrap gap-x-10 gap-y-2">{habit.found.map((h) => <li key={h.id}>{h.title} <span className="text-dim">in {h.n} of your last {habit.keys} keys</span></li>)}</ul></div>}
          </section>
          <div className="grid gap-5 *:min-w-0 lg:grid-cols-3">{COLUMNS.map(([kind, title, edge, none]) => { const items = r.items.filter((i) => i.kind === kind); return (
            <section key={kind} className="panel"><h2>{title}</h2>{items.length ? <ul className="mt-4 space-y-4">{items.map((i) => <Line key={i.id} item={i} edge={edge} />)}</ul> : <p className="mt-2 text-dim">{none}</p>}</section>); })}</div>
          {melee && <MeleePanel melee={melee} />}
          {now && then && <section className="panel"><h2>What you changed since your last key</h2><Changes from={then} to={now} /></section>}
          <p className="max-w-3xl text-[0.8125rem] text-dim">Your usual is your {r.keys} finished keys before this one on this character. Something only shows up here when it is further from your usual than it normally swings.</p>
        </>}
      </div>
    </Shell>
  );
}

const Line = ({ item, edge }: { item: Item; edge: string }) => <li className={`border-l-2 pl-4 ${edge}`}><p className="font-medium">{item.title}</p><p className="mt-0.5 text-dim">{item.detail}</p></li>;

// Where this key landed against your usual. The band is how far a normal key lands from it.
function Score({ score, swing, dps, keys }: { score: number; swing: number; dps: number; keys: number }) {
  const off = Math.round(100 * (score - 1)), clear = Math.abs(score - 1) > swing, at = (x: number) => `${Math.max(1, Math.min(99, 50 + (x / 0.3) * 50))}%`;
  return (
    <div>
      <p className="text-dim">Damage for the pulls you got</p>
      <p className={`mt-1 text-3xl font-semibold tracking-tight ${clear ? (off > 0 ? 'text-teal' : 'text-bad') : ''}`}>{clear ? `${Math.abs(off)}% ${off > 0 ? 'better' : 'worse'} than usual` : 'About your usual'}</p>
      <div className="relative mt-5 h-2 rounded-full bg-raised" role="img" aria-label={`${off > 0 ? '+' : ''}${off}% against your usual. Normal keys land within ${Math.round(100 * swing)}%.`}>
        <span className="absolute inset-y-0 rounded-full bg-azure/45" style={{ left: at(-swing), right: `calc(100% - ${at(swing)})` }} /><span className="absolute -inset-y-1 left-1/2 w-px bg-dim/60" /><span className={`absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-3 border-panel ${clear ? (off > 0 ? 'bg-teal' : 'bg-bad') : 'bg-ink'}`} style={{ left: at(score - 1) }} />
      </div>
      <div className="mt-2 flex justify-between text-[0.8125rem] text-dim"><span>Worse</span><span>Your usual</span><span>Better</span></div>
      <p className="mt-3 text-[0.8125rem] text-dim">{thousands(dps)} DPS, adjusted for pull size and dungeon and set against {keys} keys. The blue band is where a normal key lands. New gear counts as better too.</p>
    </div>
  );
}
