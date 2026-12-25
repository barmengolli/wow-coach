import { AutoForm } from '@/components/auto-form';
import { Empty, Shell } from '@/components/shell';
import { Group, Race, type Row } from '@/components/side';
import { ToonMark } from '@/components/ui';
import { requireLogin } from '@/lib/auth';
import { getRival, getRuns, listRuns } from '@/lib/db';
import { clock, dayOf, one, pct, thousands } from '@/lib/format';
import { specName, specOf } from '@/lib/game';
import { lessons } from '@/lib/lessons';
import { toonKey, toons } from '@/lib/stats';
import type { Rival, RunDetail } from '@/lib/types';
import { wclReady } from '@/lib/wcl';
import { search } from './actions';
import { Search } from './button';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
type Params = Promise<Record<string, string | string[] | undefined>>;

export default async function RivalPage({ searchParams }: { searchParams: Params }) {
  await requireLogin();
  const q = await searchParams, runs = await listRuns('mplus');
  if (!runs.length) return <Shell mode="mplus" page="rival" toons={[]}><Empty mode="mplus" /></Shell>;
  const asked = runs.find((r) => r.id === q.run), people = toons(runs), toon = people.find((t) => t.key === (asked ? toonKey(asked) : q.toon)) ?? people[0];
  const timed = toon.runs.filter((r) => r.result === 'Timed'), pick = timed.find((r) => r.id === q.run) ?? timed[0];
  const [run] = pick ? await getRuns([pick.id]) : [], saved = run ? await getRival(run.id) : null, problem = saved?.notes?.problem as string | undefined;

  return (
    <Shell mode="mplus" page="rival" toons={people} current={toon.key}>
      <h1>Your rival</h1>
      <p className="mt-1 max-w-2xl text-dim">Someone of your spec who timed the same key in about the same time, with similar gear, and did more damage.</p>
      {!run ? <section className="panel mt-5 max-w-xl"><p>No timed keys on this character yet.</p></section> : <>
        <div className="mt-5 mb-5 flex flex-wrap items-end gap-3">
          <AutoForm className="min-w-0 max-sm:w-full"><label className="flex flex-col gap-1.5 text-[0.8125rem] text-dim">Your key
            <input type="hidden" name="toon" value={toon.key} />
            <select key={run.id} name="run" defaultValue={run.id} className="field text-base">{timed.map((r) => <option key={r.id} value={r.id}>{r.activity} +{r.level}, {dayOf(r.started_at)}, {clock(r.seconds)}</option>)}</select></label></AutoForm>
          {wclReady() && run.damage && <form action={search}><input type="hidden" name="run" value={run.id} /><Search label={saved?.rival ? 'Find someone else' : 'Find a rival'} /></form>}
        </div>
        {!wclReady() ? <section className="panel max-w-xl"><h2>Connect Warcraft Logs</h2><p className="mt-2 text-dim">Add <code className="text-ink">WCL_CLIENT_ID</code> and <code className="text-ink">WCL_CLIENT_SECRET</code> in Vercel under Settings, Environment Variables, then redeploy.</p></section>
          : !run.damage ? <section className="panel max-w-xl"><h2>Send your logs again</h2><p className="mt-2 text-dim">This key was sent before WoW Coach saved damage by ability. Double-click <code className="text-ink">uploader\sync.cmd</code> on your PC.</p></section>
          : <>
            {problem && <p role="status" className="mb-5 max-w-2xl border-l-2 border-late pl-4">{problem}</p>}
            {saved?.rival && <Versus run={run} rival={saved.rival} />}
          </>}
      </>}
    </Shell>
  );
}

function Versus({ run, rival }: { run: RunDetail; rival: Rival }) {
  const spec = specOf(run.spec_id), all = lessons(run, rival), better = all.filter((l) => l.gap > run.dps * 0.005).slice(0, 5), yours = all.filter((l) => l.gap < -run.dps * 0.005).reverse().slice(0, 3);
  const ahead = rival.dps - run.dps, perMinute = (r: RunDetail | Rival, n: string) => (60 * (r.casts.find((c) => c.ability === n)?.casts ?? 0)) / r.seconds;
  const row = (label: string, x: number | null | undefined, y: number | null | undefined, show: (v: number | null) => string, dir: -1 | 0 | 1 = 0): Row => {
    const a = x ?? null, b = y ?? null; return { label, a: show(a), b: show(b), x: a, y: b, better: dir && a != null && b != null && show(a) !== show(b) ? (a > b === dir > 0 ? 'a' : 'b') : undefined };
  };
  const count = (x: number | null) => (x == null ? '–' : String(x)), strikes = (r: RunDetail | Rival) => (r.coach?.burst?.full ? r.coach.burst.strikes / r.coach.burst.full : null), full = (r: RunDetail | Rival) => (r.coach?.spend?.casts ? (100 * r.coach.spend.full) / r.coach.spend.casts : null);
  const play = [
    ...rival.cooldowns.map((c) => row(`${c.ability} used`, run.cooldowns.find((x) => x.ability === c.ability)?.used, c.used, count, 1)),
    ...(spec.burst ? [row(`Strikes per ${spec.burst.aura}`, strikes(run), strikes(rival), one, 1)] : []),
    ...(spec.spend ? [row(`Spenders at ${spec.spend.full} stacks`, full(run), full(rival), pct, 1)] : []),
    ...(spec.resource?.aura ? [row(`${spec.resource.name} wasted`, run.resource_wasted, rival.resource_wasted, pct, -1)] : []),
    ...(spec.selfHeal ? [row(`${spec.selfHeal.ability}s`, run.coach?.self_heals, rival.coach.self_heals, count)] : []),
    ...Object.keys(rival.coach.defensives ?? {}).filter((d) => run.coach?.defensives?.[d] || rival.coach.defensives![d]).map((d) => row(d, run.coach?.defensives?.[d], rival.coach.defensives![d], count)),
    row('Deaths', run.deaths, rival.deaths, count, -1),
  ];
  const names = [...new Set([...run.casts, ...rival.casts].map((c) => c.ability))].sort((m, n) => Math.max(perMinute(run, n), perMinute(rival, n)) - Math.max(perMinute(run, m), perMinute(rival, m))).slice(0, 12);
  const byDamage = [...all].sort((p, q) => Math.max(q.mine, q.theirs) - Math.max(p.mine, p.theirs)).slice(0, 12);
  const gear = [run.coach?.item_level, rival.coach.item_level];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <section className="panel">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-6">
          <Who name="You" run={run} gear={gear[0]} mark={<ToonMark specId={run.spec_id} size="size-10" />} />
          <span className="text-dim">vs</span>
          <Who name="Rival" run={rival} gear={gear[1]} right mark={<ToonMark specId={run.spec_id} size="size-10" />} />
        </div>
        <p className="mt-6 border-t border-line/60 pt-4 text-dim">{specName(run.spec_id)}, {run.activity} +{run.level}. Their key was on {dayOf(rival.started_at)}. <a className="font-medium text-teal hover:underline" href={`https://www.warcraftlogs.com/reports/${rival.report}?fight=${rival.fight}&type=damage-done`} target="_blank" rel="noreferrer">Open their log</a></p>
      </section>

      <div className="grid gap-5 *:min-w-0 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <section className="panel bg-linear-to-b from-[#0f3049] to-panel">
          <h2>What they did better</h2>
          <p className="mt-0.5 text-dim">They were {thousands(ahead)} ahead, or {Math.round((100 * ahead) / run.dps)}%. The biggest pieces:</p>
          <ol className="mt-5 space-y-5">{better.map((l) => <Piece key={l.what} what={l.what} gap={l.gap} why={l.why} tone="bg-azure" top={better[0].gap} />)}</ol>
        </section>
        <section className="panel xl:self-start">
          <h2>What you did better</h2>
          {yours.length ? <ol className="mt-4 space-y-5">{yours.map((l) => <Piece key={l.what} what={l.what} gap={-l.gap} why={l.why} tone="bg-teal" top={better[0]?.gap ?? -yours[0].gap} />)}</ol> : <p className="mt-2 text-dim">Nothing by a clear margin this time.</p>}
          <p className="mt-6 text-[0.8125rem] text-dim">Damage in a key also depends on the group. If yours hit harder or pulled smaller, there was less left for you, so look first at what you press.</p>
        </section>
      </div>

      <section className="panel">
        <div className="grid gap-x-12 gap-y-9 *:min-w-0 lg:grid-cols-2">
          <div className="space-y-9"><Group title="How you both played" rows={play} /><Group title="Damage per second by ability" rows={byDamage.map((l) => row(l.what, l.mine, l.theirs, thousands, 1))} shared /></div>
          <Group title="Casts per minute" rows={names.map((n) => row(n, perMinute(run, n), perMinute(rival, n), one))} shared />
        </div>
        {rival.bosses.length > 0 && run.bosses.length > 0 && <Race a={run} b={rival} names={['You', 'Rival']} />}
      </section>
    </div>
  );
}

function Who({ name, run, gear, mark, right = false }: { name: string; run: RunDetail | Rival; gear?: number | null; mark: React.ReactNode; right?: boolean }) {
  return (
    <div className={`flex min-w-0 items-center gap-3 sm:gap-4 ${right ? 'flex-row-reverse text-right' : ''}`}>
      <span className="max-sm:hidden">{mark}</span>
      <div className="min-w-0"><p className={`font-semibold ${right ? 'text-azure' : 'text-teal'}`}>{name}</p><p className="text-2xl font-semibold tracking-tight">{thousands(run.dps)}<span className="text-base font-normal text-dim"> DPS</span></p><p className="text-[0.8125rem] text-dim">{clock(run.seconds)}{gear ? `, item level ${Math.round(gear)}` : ''}</p></div>
    </div>
  );
}

function Piece({ what, gap, why, tone, top }: { what: string; gap: number; why: string; tone: string; top: number }) {
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3"><span className="font-medium">{what}</span><span className="font-semibold">+{thousands(gap)}</span></div>
      <span aria-hidden="true" className="mt-1.5 block h-1.5 rounded-full bg-raised"><i className={`block h-full rounded-full ${tone}`} style={{ width: `${Math.min(100, Math.max(3, (100 * gap) / top))}%` }} /></span>
      <p className="mt-1.5 text-dim">{why}</p>
    </li>
  );
}
