import Link from 'next/link';
import { AutoForm } from '@/components/auto-form';
import { Empty, Shell } from '@/components/shell';
import { Builds } from '@/components/build';
import { Reasons, SamePack } from '@/components/buttons';
import { Group, type Row } from '@/components/side';
import { Race } from '@/components/timeline';
import { ToonMark } from '@/components/ui';
import { requireLogin } from '@/lib/auth';
import { packSize, type Pair, samePacks, share, sideOf, tells, whyHarder } from '@/lib/buttons';
import { getRival, getRuns, listRuns } from '@/lib/db';
import { clock, dayOf, one, pct, thousands } from '@/lib/format';
import { inSeason, parseSeason, specName, specOf } from '@/lib/game';
import { lessons, pullSize, type Lesson, type Pulls } from '@/lib/lessons';
import { outdated } from '@/lib/rival';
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
  const q = await searchParams, season = parseSeason(q.season), runs = await listRuns('mplus', season.id);
  if (!runs.length) return <Shell mode="mplus" season={season} page="rival" toons={[]}><Empty mode="mplus" /></Shell>;
  const asked = runs.find((r) => r.id === q.run), people = toons(runs), toon = people.find((t) => t.key === (asked ? toonKey(asked) : q.toon)) ?? people[0];
  const timed = toon.runs.filter((r) => r.result === 'Timed'), pick = timed.find((r) => r.id === q.run) ?? timed[0];
  const [run] = pick ? await getRuns([pick.id]) : [], saved = run ? await getRival(run.id) : null, problem = saved?.notes?.problem as string | undefined;

  return (
    <Shell mode="mplus" season={season} page="rival" toons={people} current={toon.key}>
      <h1>Your rival</h1>
      <p className="mt-1 max-w-2xl text-dim">Someone of your spec who timed the same key in about the same time, with similar gear, and did more damage.</p>
      {!run ? <section className="panel mt-5 max-w-xl"><p>No timed keys on this character yet.</p></section> : <>
        <div className="mt-5 mb-5 flex flex-wrap items-end gap-3">
          <AutoForm className="min-w-0 max-sm:w-full"><label className="flex flex-col gap-1.5 text-[0.8125rem] text-dim">Your key
            <input type="hidden" name="toon" value={toon.key} /><input type="hidden" name="season" value={season.id} />
            <select key={run.id} name="run" defaultValue={run.id} className="field text-base">{timed.map((r) => <option key={r.id} value={r.id}>{r.activity} +{r.level}, {dayOf(r.started_at)}, {clock(r.seconds)}</option>)}</select></label></AutoForm>
          {wclReady() && run.timeline && <form action={search}><input type="hidden" name="run" value={run.id} /><Search label={!saved?.rival ? 'Find a rival' : !outdated(saved.rival, run) ? 'Find someone else' : 'Update this comparison'} /></form>}
        </div>
        {!wclReady() ? <section className="panel max-w-xl"><h2>Connect Warcraft Logs</h2><p className="mt-2 text-dim">Add <code className="text-ink">WCL_CLIENT_ID</code> and <code className="text-ink">WCL_CLIENT_SECRET</code> in Vercel under Settings, Environment Variables, then redeploy.</p></section>
          : !run.timeline ? <section className="panel max-w-xl"><h2>Send your logs again</h2><p className="mt-2 text-dim">This key was sent before WoW Coach counted enemies. Double-click <code className="text-ink">uploader\sync.cmd</code> on your PC.</p></section>
          : <>
            {problem && <p role="status" className="mb-5 max-w-2xl border-l-2 border-late pl-4">{problem}</p>}
            {saved?.rival && <Versus run={run} rival={saved.rival} pull={Number(q.pull ?? -1)} />}
          </>}
      </>}
    </Shell>
  );
}

function Versus({ run, rival, pull }: { run: RunDetail; rival: Rival; pull: number }) {
  const spec = specOf(run.spec_id), all = lessons(run, rival), better = all.filter((l) => l.gap > run.dps * 0.005).slice(0, 5), yours = all.filter((l) => l.gap < -run.dps * 0.005).reverse().slice(0, 3);
  const pulls = run.timeline && rival.timeline ? pullSize({ dps: run.dps, timeline: run.timeline }, { dps: rival.dps, timeline: rival.timeline }) : null;
  const ahead = rival.dps - run.dps, perMinute = (r: RunDetail | Rival, n: string) => (60 * (r.casts.find((c) => c.ability === n)?.casts ?? 0)) / r.seconds;
  const row = (label: string, x: number | null | undefined, y: number | null | undefined, show: (v: number | null) => string, dir: -1 | 0 | 1 = 0): Row => {
    const a = x ?? null, b = y ?? null; return { label, a: show(a), b: show(b), x: a, y: b, better: dir && a != null && b != null && show(a) !== show(b) ? (a > b === dir > 0 ? 'a' : 'b') : undefined };
  };
  const count = (x: number | null) => (x == null ? '–' : String(x)), strikes = (r: RunDetail | Rival) => (r.coach?.burst?.full ? r.coach.burst.strikes / r.coach.burst.full : null), full = (r: RunDetail | Rival) => (r.coach?.spend?.casts ? (100 * r.coach.spend.full) / r.coach.spend.casts : null);
  const play = [
    ...rival.cooldowns.map((c) => row(`${c.ability} used`, run.cooldowns.find((x) => x.ability === c.ability)?.used, c.used, count, 1)),
    ...(pulls?.burst && spec.burst ? [row(`Enemies per ${spec.burst.aura}`, pulls.burst[0], pulls.burst[1], one, 1)] : []),
    ...(spec.burst ? [row(`Strikes per ${spec.burst.aura}`, strikes(run), strikes(rival), one, 1)] : []),
    ...(spec.spend ? [row(`Spenders at ${spec.spend.full} stacks`, full(run), full(rival), pct, 1)] : []),
    ...(spec.resource?.aura ? [row(`${spec.resource.name} wasted`, run.resource_wasted, rival.resource_wasted, pct, -1)] : []),
    ...(spec.selfHeal ? [row(`${spec.selfHeal.ability}s`, run.coach?.self_heals, rival.coach.self_heals, count)] : []),
    ...Object.keys(rival.coach.defensives ?? {}).filter((d) => run.coach?.defensives?.[d] || rival.coach.defensives![d]).map((d) => row(d, run.coach?.defensives?.[d], rival.coach.defensives![d], count)),
    row('Deaths', run.deaths, rival.deaths, count, -1),
  ];
  const names = [...new Set([...run.casts, ...rival.casts].map((c) => c.ability))].sort((m, n) => Math.max(perMinute(run, n), perMinute(rival, n)) - Math.max(perMinute(run, m), perMinute(rival, m))).slice(0, 12);
  const byDamage = [...all].sort((p, q) => Math.max(q.mine, q.theirs) - Math.max(p.mine, p.theirs)).slice(0, 12);
  // Only worth a table when each cast hit clearly harder and both sides were read button by button.
  const because = (l: Lesson) => { const why = run.buttons && rival.buttons && l.each && l.each >= 1.05 ? whyHarder(l.what, run.buttons, rival.buttons, run.spec_id, l.each) : null; return why && <details open={l === better[0]} className="mt-2"><summary className="cursor-pointer font-medium text-teal">Why each cast hit harder</summary><Reasons why={why} tone="text-azure" /></details>; };
  // Both keys have to be cut into packs the same way.
  const packs = run.buttons && rival.buttons && run.buttons.cut === rival.buttons.cut ? samePacks(run.buttons, rival.buttons, run.bosses, rival.bosses) : [];
  const pack = packs[pull] ?? [...packs].sort((p, q) => Number(p.boss) - Number(q.boss) || q.gap - p.gap)[0];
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
          <p className="mt-0.5 text-dim">They were {thousands(ahead)} ahead, or {Math.round((100 * ahead) / run.dps)}%.</p>
          {pulls && <Split pulls={pulls} />}
          <h3 className="mt-6 font-semibold">Abilities behind the gap</h3>
          <ol className="mt-4 space-y-5">{better.map((l) => <Piece key={l.what} what={l.what} gap={l.gap} why={l.why} tone="bg-azure" top={better[0].gap}>{because(l)}</Piece>)}</ol>
        </section>
        <section className="panel xl:self-start">
          <h2>What you did better</h2>
          {yours.length ? <ol className="mt-4 space-y-5">{yours.map((l) => <Piece key={l.what} what={l.what} gap={-l.gap} why={l.why} tone="bg-teal" top={better[0]?.gap ?? -yours[0].gap} />)}</ol> : <p className="mt-2 text-dim">Nothing by a clear margin this time.</p>}
          <p className="mt-6 text-[0.8125rem] text-dim">Damage in a key also depends on the group. If yours hit harder, there was less left for you.</p>
        </section>
      </div>

      {(pulls || rival.bosses.length > 0) && <section className="panel"><Race key={run.id + rival.report} a={{ seconds: run.seconds, bosses: run.bosses, timeline: run.timeline }} b={{ seconds: rival.seconds, bosses: rival.bosses, timeline: rival.timeline }} names={['You', 'Rival']} burst={spec.burst?.aura} /></section>}

      <section className="panel"><h2>Gear and talents</h2>
        {run.build && rival.build ? <Builds a={{ name: 'You', build: run.build, group: run.party?.map((m) => m.spec_id) }} b={{ name: 'Rival', build: rival.build, group: rival.group }} />
          : <p className="mt-2 max-w-2xl text-dim">{!run.build ? <>This key was sent before the app kept gear. Double-click <code className="text-ink">uploader\sync.cmd</code> on your PC.</> : rival.build === undefined ? 'This rival was saved before the app kept gear. Choose “Update this comparison” above.' : 'Warcraft Logs didn’t have this rival’s gear.'}</p>}
      </section>

      {!pack && spec.kit && <section className="panel"><h2>Same pack, side by side</h2><p className="mt-2 max-w-2xl text-dim">{outdated(rival, run) ? 'This rival was saved before the app could tell packs apart. Choose “Update this comparison” above to read them again.' : run.buttons && run.buttons.cut === rival.buttons?.cut ? 'You two had no pack or boss in common.' : <>This key was sent before the app could tell packs apart. Double-click <code className="text-ink">uploader\sync.cmd</code> on your PC, then update this comparison.</>}</p></section>}
      {pack && <Pack packs={packs} chosen={packs.indexOf(pack)} run={run} rival={rival} />}

      <section className="panel">
        <div className="grid gap-x-12 gap-y-9 *:min-w-0 md:grid-cols-2 xl:grid-cols-3 xl:gap-x-10">
          <div className="space-y-9"><Group title="How you both played" rows={play} />{pulls && <Group title="DPS by pull size" note="Same number of enemies, so this is down to play." rows={pulls.sizes.map((s) => row(s.label, s.mine, s.theirs, thousands, 1))} />}</div>
          <Group title="Casts per minute" rows={names.map((n) => row(n, perMinute(run, n), perMinute(rival, n), one))} shared />
          <Group title="Damage per second by ability" rows={byDamage.map((l) => row(l.what, l.mine, l.theirs, thousands, 1))} shared />
        </div>
      </section>
    </div>
  );
}

// The same enemies in both keys, so what's left is what each of you pressed and when.
function Pack({ packs, chosen, run, rival }: { packs: Pair[]; chosen: number; run: RunDetail; rival: Rival }) {
  const pair = packs[chosen], me = sideOf(run.buttons!, pair.mine, run.spec_id), they = sideOf(rival.buttons!, pair.theirs, run.spec_id), burst = specOf(run.spec_id).burst?.aura;
  const row = (label: string, x: number, y: number, show: (v: number) => string): Row => ({ label, a: show(x), b: show(y), x, y, better: show(x) === show(y) ? undefined : x > y ? 'a' : 'b' });
  const full = (s: typeof me) => (s.spent[1] ? (100 * s.spent[0]) / s.spent[1] : 0), said = tells(me, they);
  return (
    <section className="panel" id="pack">
      <h2>Same pack, side by side</h2>
      <p className="mt-0.5 max-w-2xl text-dim">Fights with the same enemies in both keys, in the order you met them. Each shows who did more DPS.</p>
      {[false, true].map((boss) => packs.some((p) => p.boss === boss) && (
        <nav key={String(boss)} aria-label={boss ? 'Bosses' : 'Packs'} className="mt-4">
          <h3 className="mb-2 font-semibold">{boss ? 'Bosses' : 'Packs'}</h3>
          <div className="grid gap-2 max-sm:-mx-1 max-sm:auto-cols-[14rem] max-sm:grid-flow-col max-sm:overflow-x-auto max-sm:px-1 max-sm:pb-2 sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]">{packs.map((p, i) => p.boss === boss && <Link key={i} href={`/rival?run=${encodeURIComponent(run.id)}&pull=${i}${inSeason(parseSeason(run.season))}`} scroll={false} aria-current={i === chosen ? 'true' : undefined} className={`rounded-lg border px-3 py-1.5 transition-colors ${i === chosen ? 'border-teal/50 bg-teal/12' : 'border-line hover:border-azure/60'}`}><span className="block truncate font-medium" title={p.name}>{p.name}</span><span className="block text-[0.8125rem] text-dim">{clock(Math.max(0, p.mine.from - 10))}, <span className={p.gap >= 0 ? 'text-azure' : 'text-teal'}>{p.gap >= 0 ? `they did ${thousands(p.gap)} more` : `you did ${thousands(-p.gap)} more`}</span></span></Link>)}</div>
        </nav>))}
      <div className="mt-6 grid gap-x-12 gap-y-6 *:min-w-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div>
          <p><span className="text-3xl font-semibold tracking-tight">{thousands(they.dps)}</span> <span className="text-dim">DPS to your</span> <span className="text-3xl font-semibold tracking-tight">{thousands(me.dps)}</span></p>
          {said.length ? <ul className="mt-4 space-y-3">{said.map((s) => <li key={s} className="border-l-2 border-azure pl-4">{s}</li>)}</ul> : <p className="mt-4 text-dim">You both played this pull much the same. The rest is gear, talents, crits and what the group did.</p>}
        </div>
        <Group title="This pull" rows={[row('Enemies hit', packSize(pair.mine), packSize(pair.theirs), String), { label: 'Length', a: clock(me.fighting), b: clock(they.fighting) }, row('Buttons a minute', me.perMinute, they.perMinute, (v) => String(Math.round(v))), ...(burst ? [row(`Time in ${burst}`, share(me, burst), share(they, burst), pct)] : []), row('Spent at full stacks', full(me), full(they), pct)]} />
      </div>
      <SamePack key={chosen} pair={pair} me={me} they={they} icons={rival.icons ?? {}} burst={burst} />
    </section>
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

function Piece({ what, gap, why, tone, top, children }: { what: string; gap: number; why: string; tone: string; top: number; children?: React.ReactNode }) {
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3"><span className="font-medium">{what}</span><span className="font-semibold">+{thousands(gap)}</span></div>
      <span aria-hidden="true" className="mt-1.5 block h-1.5 rounded-full bg-raised"><i className={`block h-full rounded-full ${tone}`} style={{ width: `${Math.min(100, Math.max(3, (100 * gap) / top))}%` }} /></span>
      <p className="mt-1.5 text-dim">{why}</p>
      {children}
    </li>
  );
}

// The gap in two parts, so you know whether to change the route or the buttons.
function Split({ pulls: { fromPulls, fromPlay, average: [mine, theirs] } }: { pulls: Pulls }) {
  const total = Math.max(0, fromPulls) + Math.max(0, fromPlay) || 1, signed = (x: number) => `${x < 0 ? '\u2212' : '+'}${thousands(Math.abs(x))}`;
  return (
    <div className="mt-5">
      <div aria-hidden="true" className="flex h-2.5 gap-0.5 overflow-hidden rounded-full"><span className="bg-dim/60" style={{ width: `${(100 * Math.max(0, fromPulls)) / total}%` }} /><span className="bg-azure" style={{ width: `${(100 * Math.max(0, fromPlay)) / total}%` }} /></div>
      <dl className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
        <div><dt className="flex items-center gap-2.5"><i className="size-2.5 rounded-xs bg-dim/60" /><span className="flex-1 font-medium">Pull size</span><span className="font-semibold">{signed(fromPulls)}</span></dt><dd className="mt-1 text-dim">They hit {one(theirs)} enemies at a time to your {one(mine)}.</dd></div>
        <div><dt className="flex items-center gap-2.5"><i className="size-2.5 rounded-xs bg-azure" /><span className="flex-1 font-medium">How they played</span><span className="font-semibold">{signed(fromPlay)}</span></dt><dd className="mt-1 text-dim">{fromPlay > 0 ? 'More damage on groups of the same size.' : 'On groups of the same size, you did as much or more.'}</dd></div>
      </dl>
    </div>
  );
}
