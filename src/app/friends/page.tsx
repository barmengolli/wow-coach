import Link from 'next/link';
import { AutoForm } from '@/components/auto-form';
import { Empty, Shell } from '@/components/shell';
import { Icon, Meter, Outcome, ToonMark } from '@/components/ui';
import { requireLogin } from '@/lib/auth';
import { findPlayer, listFriends, listGroupRuns } from '@/lib/db';
import { dayOf, one, pct, whole } from '@/lib/format';
import { parseMode, seasons, specName, won } from '@/lib/game';
import { circles, listed, matches, pals, people, realmName, sameStretch, tidyName, withAll, withFriends, type Pal, type Shared } from '@/lib/friends';
import { against, rate, totals } from '@/lib/season';
import type { Friend, Mode } from '@/lib/types';
import { codeOf } from '@uploader/party.mjs';
import { rename, star, unstar } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Friends' };
type Params = Promise<Record<string, string | string[] | undefined>>;
const words = (mode: Mode) => (mode === 'raid' ? { run: 'pull', runs: 'pulls', won: 'killed' } : { run: 'key', runs: 'keys', won: 'timed' });
const count = (n: number, mode: Mode) => `${whole(n)} ${n === 1 ? words(mode).run : words(mode).runs}`;
const each = (n: number, rows: unknown[]) => one(n / (rows.length || 1));
const sum = <T,>(rows: T[], pick: (r: T) => number) => rows.reduce((n, r) => n + pick(r), 0);

export default async function FriendsPage({ searchParams }: { searchParams: Params }) {
  await requireLogin();
  const q = await searchParams, mode = parseMode(q.mode), season = seasons.find((s) => s.id === q.season) ?? seasons.at(-1)!, token = process.env.UPLOAD_TOKEN!;
  const [friends, ...played] = await Promise.all([listFriends(), ...seasons.map((s) => listGroupRuns(mode, s.id))]);
  const all = played.map((rows) => withFriends(rows, friends, token)), runs = all[seasons.indexOf(season)], ready = runs.some((r) => r.party);
  const list = pals(runs, friends), asked = [q.friend ?? []].flat(), chosen = list.map((p) => p.friend).filter((n) => asked.includes(n)), typed = tidyName(typeof q.find === 'string' ? q.find.slice(0, 60) : '');
  const keep = (names: string[] = []) => `/friends?mode=${mode}${season !== seasons.at(-1) ? `&season=${season.id}` : ''}${names.map((n) => `&friend=${encodeURIComponent(n)}`).join('')}`;

  return (
    <Shell mode={mode} page="friends" toons={[]}>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>{chosen.length ? <Link href={keep()} className="font-medium text-teal hover:underline">All friends</Link> : <><h1>Friends</h1><p className="mt-1 text-dim">{season.name}</p></>}</div>
        <div className="flex flex-wrap items-end gap-3">
          {seasons.length > 1 && <AutoForm><input type="hidden" name="mode" value={mode} />{chosen.map((n) => <input key={n} type="hidden" name="friend" value={n} />)}<label className="flex flex-col gap-1.5 text-[0.8125rem] text-dim">Season<select key={season.id} name="season" defaultValue={season.id} className="field text-base">{[...seasons].reverse().map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label></AutoForm>}
          <form method="get" className="flex items-end gap-2"><input type="hidden" name="mode" value={mode} />
            <label className="flex flex-col gap-1.5 text-[0.8125rem] text-dim">Find a friend<input key={typed} name="find" defaultValue={typed} placeholder="Exact character name" required maxLength={60} autoComplete="off" spellCheck={false} className="field w-56 text-base" /></label>
            <button className="button">Find</button>
          </form>
        </div>
      </header>

      {typed && <Search typed={typed} mode={mode} friends={friends} token={token} ready={ready} />}
      {!runs.length ? <Empty mode={mode} />
        : !ready ? <section className="panel max-w-xl"><h2>Sync once to fill this in</h2><p className="mt-2 text-dim">On your PC, double-click <code className="text-ink">uploader\sync.cmd</code>. It reads your logs again to learn who was in each group. Names are scrambled before they leave your PC. Only friends you star here are saved by name.</p></section>
        : !friends.length ? !typed && <section className="panel max-w-xl"><h2>Star your first friend</h2><p className="mt-2 text-dim">Type the exact name of a character you&apos;ve played with. Star it, and every {words(mode).run} you played together counts, past ones too.</p></section>
        : chosen.length ? <Together names={chosen} everyone={list} runs={runs} friends={friends} mode={mode} season={season.name} link={keep} />
        : <Everyone runs={runs} list={list} mode={mode} link={keep} before={seasons.map((s, i) => ({ name: s.name, runs: all[i] })).filter((s) => s.runs.some((r) => r.mates.length))} />}
    </Shell>
  );
}

async function Search({ typed, mode, friends, token, ready }: { typed: string; mode: Mode; friends: Friend[]; token: string; ready: boolean }) {
  const n = codeOf(typed, token), found = matches(await findPlayer(n), n), names = [...new Set(friends.map((f) => f.friend))];
  if (!found.length) return ready && <section className="panel mb-5"><p>No one called <b className="font-semibold">{typed}</b> has been in your groups.</p><p className="mt-1 text-dim">The name has to be exact, including accents like ø or é.</p></section>;
  return (
    <section className="panel mb-5">
      <ul className="space-y-5">{found.map((f) => {
        const known = friends.find((x) => x.name === typed && x.realm === f.realm), together = [f.keys && count(f.keys, 'mplus'), f.pulls && count(f.pulls, 'raid')].filter(Boolean).join(' and ');
        return <li key={f.realm} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <div className="flex items-center gap-4"><ToonMark specId={f.specId} size="size-11 text-base" /><div><p className="font-semibold">{typed} <span className="font-normal text-dim">{realmName(f.realm)}</span></p><p className="text-dim">{specName(f.specId)}. {together} with you, last on {dayOf(f.last)}.</p></div></div>
          {known ? <p className="flex items-center gap-2 text-teal"><Icon name="star" className="size-4.5 fill-current" /><Link href={`/friends?mode=${mode}&friend=${encodeURIComponent(known.friend)}`} className="font-medium hover:underline">{known.friend === typed ? 'Already a friend' : `Alt of ${known.friend}`}</Link></p> : (
            <form action={star} className="flex flex-wrap items-center gap-2"><input type="hidden" name="mode" value={mode} /><input type="hidden" name="name" value={typed} /><input type="hidden" name="realm" value={f.realm} />
              {names.length > 0 && <select name="friend" aria-label="Who is this?" className="field"><option value="">New friend</option>{names.map((x) => <option key={x} value={x}>Alt of {x}</option>)}</select>}
              <button className="button gap-2"><Icon name="star" />Star</button>
            </form>)}
        </li>; })}</ul>
    </section>
  );
}

function Everyone({ runs, list, mode, link, before }: { runs: Shared[]; list: Pal[]; mode: Mode; link: (names: string[]) => string; before: { name: string; runs: Shared[] }[] }) {
  const { together, alone } = sameStretch(runs), raid = mode === 'raid', w = words(mode), a = totals(together), b = totals(alone);
  const groups = circles(runs, list.map((p) => p.friend));
  const sizes = [...Map.groupBy(together, people)].sort(([x], [y]) => x - y), gap = against(together, alone), points = Math.round(Math.abs(gap.points)), sure = Math.abs(gap.luck) >= 2 && points > 0;
  const rows: [string, (t: typeof a, r: Shared[]) => string][] = [['Keys', (t) => whole(t.keys)], ['Timed', (_, r) => pct(rate(r))], ['Not finished', (t) => pct((100 * t.left) / t.keys)], ['Highest timed', (t) => (t.best ? `+${t.best}` : '–')], ['Your deaths per key', (t, r) => each(t.deaths, r)], ['Group deaths per key', (t, r) => each(t.deaths + t.groupDeaths, r)]];
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_23rem]">
      <section className={`panel ${raid || !alone.length || !together.length ? 'xl:col-span-2' : ''}`}>
        <h2>{raid ? 'Pulls' : 'Keys'} with friends</h2>
        {together.length ? <><p className="mt-2 text-4xl font-semibold tracking-tight">{whole(together.length)} <span className="text-lg font-normal text-dim">of your {count(runs.length, mode)} {together.length === 1 ? 'was' : 'were'} with friends. You {w.won} {pct(rate(together))} of them.</span></p><Outcome rows={together} /></> : <p className="mt-2 text-dim">No {w.runs} with friends this season yet.</p>}
        {!raid && together.length > 0 && alone.length > 0 && <>
          <div className="mt-6 overflow-x-auto border-t border-line/60 pt-4"><table className="table"><thead><tr><th>&nbsp;</th><th><span className="max-sm:hidden">With </span><span className="max-sm:capitalize">friends</span></th><th><span className="max-sm:hidden">Only </span><span className="max-sm:capitalize">randoms</span></th></tr></thead><tbody>{rows.map(([label, show]) => <tr key={label}><td>{label}</td><td className="font-semibold">{show(a, together)}</td><td>{show(b, alone)}</td></tr>)}</tbody></table></div>
          <p className="mt-3 text-[0.8125rem] text-dim">Both from {dayOf(together.at(-1)!.started_at)} to {dayOf(together[0].started_at)}, while you were playing with friends.</p>
        </>}
      </section>

      {!raid && together.length > 0 && alone.length > 0 && <section className="panel bg-linear-to-b from-[#0f3049] to-panel">
        <h2>What friends change</h2>
        <p className="mt-3"><span className="block text-2xl font-semibold tracking-tight">{sure ? `${points} ${gap.points > 0 ? 'more' : 'fewer'} keys timed` : 'No clear difference yet'}</span><span className="text-dim">{sure ? 'out of every 100, against randoms on the same key levels.' : 'On the same key levels, the gap to randoms is small enough to be luck.'}</span></p>
        <h3 className="mt-6 mb-3 font-semibold">Timed, by friends in the group</h3>
        <ul className="space-y-4">{[[0, alone] as const, ...sizes].map(([n, r]) => <li key={n}><p className="mb-1.5 flex justify-between gap-3"><span>{n ? `${n} ${n === 1 ? 'friend' : 'friends'}` : 'Only randoms'}</span><span><b className="font-semibold">{pct(rate(r))}</b> <span className="text-[0.8125rem] text-dim">of {r.length}</span></span></p><Meter value={rate(r)} className={n ? 'bg-teal' : 'bg-azure'} /></li>)}</ul>
      </section>}

      <section className="xl:col-span-2"><h2 className="mb-3">Your friends</h2>
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{list.map((p) => <li key={p.friend}><Link href={link([p.friend])} className="panel group block h-full transition-colors hover:border-azure/60">
          <p className="text-lg font-semibold group-hover:text-teal">{p.friend}</p>
          <Marks pal={p} />
          {p.runs.length ? <>
            <p className="mt-4"><b className="font-semibold">{count(p.runs.length, mode)}</b> <span className="text-dim">together, {pct(rate(p.runs))} {w.won}</span></p>
            <div className="mt-2"><Meter value={rate(p.runs)} className="bg-teal" /></div>
            <p className="mt-3 text-[0.8125rem] text-dim">{each(sum(p.mine, (m) => m.deaths), p.mine)} deaths and {each(sum(p.mine, (m) => m.kicks), p.mine)} interrupts per {w.run}</p>
          </> : <p className="mt-4 text-dim">No {w.runs} together this season yet.</p>}
        </Link></li>)}</ul>
      </section>

      {groups.length > 0 && <section className="xl:col-span-2"><h2 className="mb-3">Together in one group</h2>
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{groups.map((c) => <li key={c.friends.join()}><Link href={link(c.friends)} className="panel group block h-full transition-colors hover:border-azure/60">
          <p className="text-lg font-semibold group-hover:text-teal">{listed(c.friends)}</p>
          <p className="mt-3"><b className="font-semibold">{count(c.runs.length, mode)}</b> <span className="text-dim">with you, {pct(rate(c.runs))} {w.won}</span></p>
          <div className="mt-2"><Meter value={rate(c.runs)} className="bg-teal" /></div>
        </Link></li>)}</ul>
      </section>}

      {!raid && before.length > 1 && <section className="panel xl:col-span-2">
        <h2 className="mb-3">Season by season</h2>
        <div className="overflow-x-auto"><table className="table"><thead><tr><th>Season</th><th>Keys with friends</th><th>Timed with friends</th><th>Timed with randoms</th></tr></thead><tbody>{[...before].reverse().map((s) => { const x = sameStretch(s.runs); return <tr key={s.name}><td>{s.name}</td><td>{x.together.length}</td><td className="font-semibold">{pct(rate(x.together))}</td><td>{x.alone.length ? pct(rate(x.alone)) : '–'}</td></tr>; })}</tbody></table></div>
      </section>}
    </div>
  );
}

const Marks = ({ pal }: { pal: Pal }) => <div className="mt-2 flex flex-wrap gap-1.5">{pal.toons.filter((t) => t.specId).map((t) => <ToonMark key={t.name} specId={t.specId} size="size-8" />)}</div>;

// One friend, or several who were all in the group. The first panel holds everything worth sharing, so one screenshot is enough.
const SHADES = [['bg-azure', 'text-azure'], ['bg-[#a9b8ff]', 'text-[#a9b8ff]'], ['bg-dim', 'text-dim']];
function Together({ names, everyone, runs: all, friends, mode, season, link }: { names: string[]; everyone: Pal[]; runs: Shared[]; friends: Friend[]; mode: Mode; season: string; link: (names: string[]) => string }) {
  const several = names.length > 1, runs = withAll(all, names), group = pals(runs, friends).filter((p) => names.includes(p.friend)).sort((a, b) => names.indexOf(a.friend) - names.indexOf(b.friend)), label = listed(names);
  const raid = mode === 'raid', w = words(mode), t = totals(runs), bosses = new Set(runs.filter((r) => won(r.result)).map((r) => r.activity)).size, toons = group.flatMap((p) => p.toons).filter((x) => x.runs.length).sort((a, b) => b.runs.length - a.runs.length);
  const table = <K,>(rows: Map<K, Shared[]>) => [...rows].map(([k, r]) => ({ k, r })).sort((a, b) => b.r.length - a.r.length), least = several ? 3 : 5;
  const lineups = table(Map.groupBy(runs, (r) => listed([r.character, ...names.map((n) => r.mates.find((m) => m.friend === n)!.name)]))).filter((x) => x.r.length >= least).slice(0, 10);
  const versus = [{ label: 'Deaths', you: t.deaths, pick: 'deaths' }, { label: 'Interrupts', you: t.kicks, pick: 'kicks' }] as const;
  // What changes when only some of them are there.
  const some = several ? all.filter((r) => { const n = names.filter((x) => r.mates.some((m) => m.friend === x)).length; return n > 0 && n < names.length; }) : [];
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      {everyone.length > 1 && <nav aria-label="Who was in the group" className="flex flex-wrap items-center gap-2 xl:col-span-2"><span className="mr-1 text-dim">In the group:</span>{everyone.map(({ friend }) => {
        const on = names.includes(friend), next = everyone.map((p) => p.friend).filter((n) => (n === friend ? !on : names.includes(n)));
        return <Link key={friend} href={link(next)} scroll={false} aria-label={on ? `Leave out ${friend}` : `Add ${friend}`} className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-medium transition-colors ${on ? 'border-teal/50 bg-teal/12 text-teal' : 'border-line text-dim hover:border-azure/60 hover:text-ink'}`}>{on && <Icon name="check" className="size-4" />}{friend}</Link>;
      })}</nav>}

      <section className="panel bg-linear-to-b from-[#0f3049] to-panel xl:col-span-2">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><h1>{listed(['You', ...names])}</h1><p className="mt-1 text-dim">{season}{raid && ', raid'}</p></div>{!several && group[0] && <Marks pal={group[0]} />}</div>
        {runs.length === 0 ? <p className="mt-5 text-dim">No {w.runs} together this season yet.</p> : <>
          <p className="mt-6 text-4xl font-semibold tracking-tight">{whole(runs.length)} <span className="text-lg font-normal text-dim">{runs.length === 1 ? w.run : w.runs} together, {pct(rate(runs))} {w.won}</span></p>
          <Outcome rows={runs} />
          {some.length > 0 && <p className="mt-4 text-dim">With only {names.length === 2 ? 'one' : 'some'} of them: <span className="text-ink">{pct(rate(some))} {w.won}</span>, of {count(some.length, mode)}.</p>}
          <div className="mt-7 grid gap-x-10 gap-y-6 lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)]">
            <dl className="flex gap-10">{([raid ? ['Bosses killed', String(bosses)] : ['Highest timed', t.best ? `+${t.best}` : '–'], ['Time together', t.hours >= 1 ? `${Math.round(t.hours)} h` : `${Math.round(t.hours * 60)} min`]]).map(([k, v]) => <div key={k}><dt className="text-[0.8125rem] text-dim">{k}</dt><dd className="mt-0.5 text-xl font-semibold">{v}</dd></div>)}</dl>
            {versus.map(({ label: title, you, pick }) => { const parts = [{ who: 'You', n: you, bar: 'bg-teal', ink: 'text-teal' }, ...group.map((p, i) => ({ who: p.friend, n: sum(p.mine, (m) => m[pick]), bar: SHADES[i % 3][0], ink: SHADES[i % 3][1] }))]; return <div key={title}>
              <p className="mb-1.5 text-[0.8125rem] text-dim">{title}</p>
              <div aria-hidden="true" className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-raised">{parts.map((x) => x.n > 0 && <span key={x.who} className={x.bar} style={{ flexGrow: x.n }} />)}</div>
              <p className="mt-1.5 flex flex-wrap justify-between gap-x-4">{parts.map((x) => <span key={x.who}>{x.who} <b className={`font-semibold ${x.ink}`}>{whole(x.n)}</b></span>)}</p>
            </div>; })}
          </div>
          <div className="mt-7 overflow-x-auto border-t border-line/60 pt-4"><table className="table">
            <thead><tr><th>{several ? 'Their' : <>{label}&apos;s</>} characters</th><th>{raid ? 'Pulls' : 'Keys'}</th><th>{raid ? 'Killed' : 'Timed'}</th>{!raid && <th>Highest timed</th>}<th>Deaths per {w.run}</th><th>Interrupts per {w.run}</th></tr></thead>
            <tbody>{toons.map((x) => { const s = totals(x.runs); return <tr key={`${x.name}-${x.realm}`}><td><span className="flex items-center gap-3"><ToonMark specId={x.specId} size="size-8" /><span><span className="block font-medium">{x.name}</span><span className="block text-[0.8125rem] text-dim">{specName(x.specId)}{several && x.mine[0].friend !== x.name && `, ${x.mine[0].friend}`}</span></span></span></td><td>{x.runs.length}</td><td className="font-semibold">{pct(rate(x.runs))}</td>{!raid && <td>{s.best ? `+${s.best}` : '–'}</td>}<td>{each(sum(x.mine, (m) => m.deaths), x.mine)}</td><td>{each(sum(x.mine, (m) => m.kicks), x.mine)}</td></tr>; })}</tbody>
          </table></div>
        </>}
      </section>

      {runs.length > 0 && <Rates title={raid ? 'Bosses together' : 'Dungeons together'} head={raid ? 'Boss' : 'Dungeon'} rows={table(Map.groupBy(runs, (r) => r.activity))} mode={mode} />}
      {lineups.length > 0 && <Rates title={several ? 'Your lineups' : 'Your pairings'} head="You and them" rows={lineups} mode={mode} note={`Only those with ${least} or more ${w.runs}.`} />}

      {!several && <section className="panel xl:col-span-2">
        <h2>Manage {label}</h2>
        <form action={rename} className="mt-4 flex flex-wrap items-end gap-2"><input type="hidden" name="mode" value={mode} /><input type="hidden" name="from" value={label} /><label className="flex flex-col gap-1.5 text-[0.8125rem] text-dim">Name<input key={label} name="to" defaultValue={label} maxLength={40} required className="field text-base" /></label><button className="field">Save name</button></form>
        <ul className="mt-5 flex flex-wrap gap-2">{friends.filter((x) => x.friend === label).map((x) => <li key={`${x.name}-${x.realm}`}><form action={unstar} className="flex items-center gap-3 rounded-lg border border-line py-1.5 pr-1.5 pl-3"><input type="hidden" name="mode" value={mode} /><input type="hidden" name="friend" value={label} /><input type="hidden" name="name" value={x.name} /><input type="hidden" name="realm" value={x.realm} />{x.name}<button aria-label={`Remove ${x.name}`} className="rounded-md px-2 py-0.5 text-dim hover:bg-raised hover:text-ink">Remove</button></form></li>)}</ul>
        <p className="mt-4 text-[0.8125rem] text-dim">To add an alt, find the character at the top and choose “Alt of {label}”.</p>
      </section>}
    </div>
  );
}

const Rates = ({ title, head, rows, mode, note }: { title: string; head: string; rows: { k: string; r: Shared[] }[]; mode: Mode; note?: string }) => (
  <section className="panel"><h2 className="mb-3">{title}</h2>
    <div className="overflow-x-auto"><table className="table"><thead><tr><th>{head}</th><th>{mode === 'raid' ? 'Pulls' : 'Keys'}</th><th>{mode === 'raid' ? 'Killed' : 'Timed'}</th></tr></thead><tbody>{rows.map(({ k, r }) => <tr key={k}><td>{k}</td><td>{r.length}</td><td className="font-semibold">{pct(rate(r))}</td></tr>)}</tbody></table></div>
    {note && <p className="mt-3 text-[0.8125rem] text-dim">{note}</p>}
  </section>
);
