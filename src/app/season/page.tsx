import Link from 'next/link';
import { AutoForm } from '@/components/auto-form';
import { KeyColumns } from '@/components/charts';
import { Falls } from '@/components/falls';
import { Empty, Shell } from '@/components/shell';
import { Meter, ToonMark } from '@/components/ui';
import { requireLogin } from '@/lib/auth';
import { listRuns } from '@/lib/db';
import { dayOf, one, pct, whole } from '@/lib/format';
import { seasons, specOf } from '@/lib/game';
import { byLevel, byWeek, fair, findings, totals, within, type Fair, type Totals } from '@/lib/season';
import { allDeaths, toons } from '@/lib/stats';
import type { Run } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Season' };
type Params = Promise<Record<string, string | string[] | undefined>>;
const ROLES = [['Healer', 'Healing'], ['Tank', 'Tanking'], ['DPS', 'DPS']] as const;
const DAY = 864e5;

export default async function SeasonPage({ searchParams }: { searchParams: Params }) {
  await requireLogin();
  const q = await searchParams, at = Math.max(0, seasons.findIndex((s) => s.id === q.season)), i = seasons.some((s) => s.id === q.season) ? at : seasons.length - 1;
  const season = seasons[i], next = seasons[i + 1], last = seasons[i - 1];
  const [runs, pulls, before] = await Promise.all([listRuns('mplus', season.id), listRuns('raid', season.id), last ? listRuns('mplus', last.id) : []]);
  const people = toons(runs), latest = i === seasons.length - 1;
  const picker = seasons.length > 1 && <AutoForm><label className="flex flex-col gap-1.5 text-[0.8125rem] text-dim">Season<select key={season.id} name="season" defaultValue={season.id} className="field text-base">{[...seasons].reverse().map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label></AutoForm>;
  if (!runs.length) return <Shell mode="mplus" page="season" toons={[]}>{picker && <div className="mb-5">{picker}</div>}<Empty mode="mplus" /></Shell>;

  const t = totals(runs), judge = fair(runs), says = findings(runs), deaths = allDeaths(runs), days = new Set(runs.map((r) => dayOf(r.started_at))).size;
  const places = [...Map.groupBy(runs, (r) => r.activity)].map(([name, r]) => ({ name, r, ...judge(r) })).sort((a, b) => a.versus - b.versus);
  const roles = ROLES.map(([role, label]) => ({ label, r: runs.filter((x) => specOf(x.spec_id).role === role) })).filter((x) => x.r.length).map((x) => ({ ...x, ...judge(x.r) }));
  const top = people.reduce((a, b) => ((b.rating ?? 0) > (a.rating ?? 0) ? b : a)), kills = pulls.filter((r) => r.result === 'Kill');
  // A season in progress is held against the same number of days of the one before.
  const length = ((latest ? Date.now() : Date.parse(next.start)) - Date.parse(season.start)) / DAY, past = last ? within(before, last.start, length) : [];

  return (
    <Shell mode="mplus" page="season" toons={latest ? people : []}>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div><h1>Your season</h1><p className="mt-1 text-dim">{season.name}, {dayOf(runs.at(-1)!.started_at)} to {dayOf(runs[0].started_at)}. You played keys on {days} days.</p></div>{picker}
      </header>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <section className="panel">
          <h2>All your keys</h2>
          <p className="mt-2 text-4xl font-semibold tracking-tight">{whole(t.keys)} <span className="text-lg font-normal text-dim">keys. You finished {pct((100 * (t.timed + t.over)) / t.keys)} and timed {pct((100 * t.timed) / t.keys)}.</span></p>
          <Outcome t={t} />
          <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">{([
            ['Time in keys', `${Math.round(t.hours)} hours`], ['Highest timed', `+${t.best}`], ['Best rating', `${whole(t.rating)}, ${top.character}`],
            ['Your deaths', `${whole(t.deaths)}, one every ${Math.round((60 * t.hours) / (t.deaths || 1))} min`], ['Teammate deaths', whole(t.groupDeaths)], ['Your interrupts', whole(t.kicks)],
          ] as const).map(([k, v]) => { const [big, small] = v.split(/, (.+)/); return <div key={k}><dt className="text-[0.8125rem] text-dim">{k}</dt><dd className="mt-0.5 text-xl font-semibold">{big}{small && <span className="block text-[0.8125rem] font-normal text-dim">{small}</span>}</dd></div>; })}</dl>
          <h3 className="mt-7 border-t border-line/60 pt-5 font-semibold">By role</h3>
          <ul className="mt-3 grid gap-x-6 gap-y-5 sm:grid-cols-3">{roles.map((x) => <li key={x.label}>
            <p className="mb-1.5 flex items-baseline justify-between gap-3"><span className="font-medium">{x.label}</span><span className="text-[0.8125rem] text-dim">{x.r.length} keys</span></p>
            <Meter value={x.timed} className="bg-teal" />
            <p className="mt-2 text-[0.8125rem] text-dim"><span className="text-ink">{pct(x.timed)} timed</span>, <Versus f={x} /> on the same levels<br />{one(x.perHour)} deaths an hour</p>
          </li>)}</ul>
          {pulls.length > 0 && <p className="mt-6 border-t border-line/60 pt-4 text-dim">You also raided: {pulls.length} pulls and {kills.length} {kills.length === 1 ? 'kill' : 'kills'}, on {new Set(kills.map((r) => r.activity)).size} different bosses. <Link href="/?mode=raid" className="font-medium text-teal hover:underline">Open raid</Link></p>}
        </section>

        <section className="panel bg-linear-to-b from-[#0f3049] to-panel">
          <h2>What your season says</h2>
          {says.length ? <ol className="mt-4 space-y-4">{says.slice(0, 6).map((f) => <li key={f.title} className="border-l-2 border-teal pl-4"><p className="font-medium">{f.title}</p><p className="mt-0.5 text-dim">{f.detail}</p></li>)}</ol> : <p className="mt-3 text-dim">This fills in after about 40 keys.</p>}
        </section>

        <section className="panel xl:col-span-2">
          <h2 className="mb-4">Week by week</h2>
          <KeyColumns what="by week" columns={byWeek(runs, season.start, dayOf)} />
        </section>

        <section className="panel">
          <h2 className="mb-4">By key level</h2>
          <KeyColumns what="by level" columns={byLevel(runs)} />
        </section>

        {deaths.total > 0 && <section className="panel xl:self-start"><h2>How you die</h2><Falls {...deaths} /></section>}

        <section className="panel xl:col-span-2">
          <h2 className="mb-3">Characters</h2>
          <div className="overflow-x-auto"><table className="table">
            <thead><tr><th>Character</th><th>Keys</th><th>Hours</th><th>Timed</th><th>On the same levels</th><th>Highest timed</th><th>Rating</th><th>Deaths an hour</th></tr></thead>
            <tbody>{[...people].sort((a, b) => b.runs.length - a.runs.length).map((p) => { const f = judge(p.runs), s = totals(p.runs); return (
              <tr key={p.key}>
                <td><Link href={`/?toon=${encodeURIComponent(p.key)}`} className="flex items-center gap-3 hover:text-teal"><ToonMark specId={p.specId} size="size-8" /><span><span className="block font-medium">{p.character}</span><span className="block text-[0.8125rem] text-dim">{specOf(p.specId).name}</span></span></Link></td>
                <td>{s.keys}</td><td>{Math.round(s.hours)}</td><td>{pct(f.timed)}</td><td><Versus f={f} /></td><td>{s.best ? `+${s.best}` : '–'}</td><td>{whole(p.rating)}</td><td>{one(f.perHour)}</td>
              </tr>); })}</tbody>
          </table></div>
          <p className="mt-4 max-w-3xl text-[0.8125rem] text-dim">On the same levels: how many more or fewer keys out of 100 you time than your own average at those key levels. Grey means the difference could be luck.</p>
        </section>

        <section className="panel xl:col-span-2">
          <h2 className="mb-3">Dungeons, hardest for you first</h2>
          <div className="overflow-x-auto"><table className="table">
            <thead><tr><th>Dungeon</th><th>Keys</th><th>Timed</th><th>On the same levels</th><th>Deaths an hour</th></tr></thead>
            <tbody>{places.map((x) => <tr key={x.name}><td className="font-medium">{x.name}</td><td>{x.r.length}</td><td>{pct(x.timed)}</td><td><Versus f={x} /></td><td>{one(x.perHour)}</td></tr>)}</tbody>
          </table></div>
        </section>

        <section className="panel xl:col-span-2">
          <h2>Season by season</h2>
          {last && past.length > 0 ? <Seasons now={runs} past={past} names={[season.name, last.name]} days={latest ? Math.round(length) : null} /> : <p className="mt-2 max-w-2xl text-dim">{latest ? 'When the next season starts, it shows up here next to this one, compared at the same number of days in. Nothing from this season gets lost.' : 'There is no earlier season to compare with.'}</p>}
        </section>
      </div>
    </Shell>
  );
}

function Outcome({ t }: { t: Totals }) {
  const parts = [['Timed', t.timed, 'bg-teal'], ['Over time', t.over, 'bg-late'], ['Not finished', t.left, 'bg-bad']] as const;
  return (
    <div className="mt-5">
      <div aria-hidden="true" className="flex h-3 gap-0.5 overflow-hidden rounded-full">{parts.map(([k, n, color]) => n > 0 && <span key={k} className={color} style={{ flexGrow: n }} />)}</div>
      <ul className="mt-3 flex flex-wrap gap-x-7 gap-y-1.5">{parts.map(([k, n, color]) => <li key={k} className="flex items-center gap-2.5"><i className={`size-2.5 rounded-xs ${color}`} />{k}<span className="font-semibold">{n}</span><span className="text-dim">{pct((100 * n) / t.keys)}</span></li>)}</ul>
    </div>
  );
}

// Colored only when it is bigger than ordinary luck.
function Versus({ f }: { f: Fair }) {
  const x = Math.round(f.versus), sure = Math.abs(f.luck) >= 2;
  return <span className={!sure || !x ? 'text-dim' : x > 0 ? 'text-teal' : 'text-bad'}>{x ? `${x > 0 ? '+' : '\u2212'}${Math.abs(x)} ${Math.abs(x) === 1 ? 'point' : 'points'}` : 'even'}</span>;
}

function Seasons({ now, past, names, days }: { now: Run[]; past: Run[]; names: [string, string]; days: number | null }) {
  const a = totals(now), b = totals(past), per = (t: Totals, n: number) => n / (t.keys || 1), share = (t: Totals, n: number) => pct(100 * per(t, n));
  const rows: [string, (t: Totals) => string][] = [['Keys', (t) => whole(t.keys)], ['Timed', (t) => share(t, t.timed)], ['Not finished', (t) => share(t, t.left)], ['Highest timed', (t) => `+${t.best}`], ['Best rating', (t) => whole(t.rating)], ['Hours', (t) => whole(Math.round(t.hours))], ['Your deaths an hour', (t) => one(t.deaths / (t.hours || 1))], ['Teammate deaths per key', (t) => one(per(t, t.groupDeaths))], ['Interrupts per key', (t) => one(per(t, t.kicks))]];
  return <>
    {days != null && <p className="mt-0.5 mb-3 text-dim">Both after {days} days, so a new season isn&apos;t held against a whole one.</p>}
    <div className="overflow-x-auto"><table className="table"><thead><tr><th>&nbsp;</th>{names.map((n) => <th key={n}>{n}</th>)}</tr></thead><tbody>{rows.map(([label, show]) => <tr key={label}><td>{label}</td><td className="font-semibold">{show(a)}</td><td>{show(b)}</td></tr>)}</tbody></table></div>
  </>;
}
