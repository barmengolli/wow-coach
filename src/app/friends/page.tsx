import Link from 'next/link';
import { AutoForm } from '@/components/auto-form';
import { Empty, Shell } from '@/components/shell';
import { Icon, Meter, Outcome, ToonMark } from '@/components/ui';
import { requireLogin } from '@/lib/auth';
import { findPlayer, listFriends, listGroupRuns } from '@/lib/db';
import { dayOf, one, pct, whole } from '@/lib/format';
import { parseMode, seasons, specName, won } from '@/lib/game';
import { matches, pals, people, realmName, sameStretch, tidyName, withFriends, type Pal, type Shared } from '@/lib/friends';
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
  const list = pals(runs, friends), chosen = list.find((p) => p.friend === q.friend), typed = tidyName(typeof q.find === 'string' ? q.find.slice(0, 60) : '');
  const keep = (friend?: string) => `/friends?mode=${mode}${season !== seasons.at(-1) ? `&season=${season.id}` : ''}${friend ? `&friend=${encodeURIComponent(friend)}` : ''}`;

  return (
    <Shell mode={mode} page="friends" toons={[]}>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>{chosen ? <Link href={keep()} className="font-medium text-teal hover:underline">All friends</Link> : <><h1>Friends</h1><p className="mt-1 text-dim">{season.name}</p></>}</div>
        <div className="flex flex-wrap items-end gap-3">
          {seasons.length > 1 && <AutoForm><input type="hidden" name="mode" value={mode} />{chosen && <input type="hidden" name="friend" value={chosen.friend} />}<label className="flex flex-col gap-1.5 text-[0.8125rem] text-dim">Season<select key={season.id} name="season" defaultValue={season.id} className="field text-base">{[...seasons].reverse().map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label></AutoForm>}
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
        : chosen ? <One pal={chosen} mode={mode} season={season.name} />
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

function Everyone({ runs, list, mode, link, before }: { runs: Shared[]; list: Pal[]; mode: Mode; link: (friend: string) => string; before: { name: string; runs: Shared[] }[] }) {
  const { together, alone } = sameStretch(runs), raid = mode === 'raid', w = words(mode), a = totals(together), b = totals(alone);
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
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{list.map((p) => <li key={p.friend}><Link href={link(p.friend)} className="panel group block h-full transition-colors hover:border-azure/60">
          <p className="text-lg font-semibold group-hover:text-teal">{p.friend}</p>
          <Marks pal={p} />
          {p.runs.length ? <>
            <p className="mt-4"><b className="font-semibold">{count(p.runs.length, mode)}</b> <span className="text-dim">together, {pct(rate(p.runs))} {w.won}</span></p>
            <div className="mt-2"><Meter value={rate(p.runs)} className="bg-teal" /></div>
            <p className="mt-3 text-[0.8125rem] text-dim">{each(sum(p.mine, (m) => m.deaths), p.mine)} deaths and {each(sum(p.mine, (m) => m.kicks), p.mine)} interrupts per {w.run}</p>
          </> : <p className="mt-4 text-dim">No {w.runs} together this season yet.</p>}
        </Link></li>)}</ul>
      </section>

      {!raid && before.length > 1 && <section className="panel xl:col-span-2">
        <h2 className="mb-3">Season by season</h2>
        <div className="overflow-x-auto"><table className="table"><thead><tr><th>Season</th><th>Keys with friends</th><th>Timed with friends</th><th>Timed with randoms</th></tr></thead><tbody>{[...before].reverse().map((s) => { const x = sameStretch(s.runs); return <tr key={s.name}><td>{s.name}</td><td>{x.together.length}</td><td className="font-semibold">{pct(rate(x.together))}</td><td>{x.alone.length ? pct(rate(x.alone)) : '–'}</td></tr>; })}</tbody></table></div>
      </section>}
    </div>
  );
}

const Marks = ({ pal }: { pal: Pal }) => <div className="mt-2 flex flex-wrap gap-1.5">{pal.toons.filter((t) => t.specId).map((t) => <ToonMark key={t.name} specId={t.specId} size="size-8" />)}</div>;

// The first panel holds everything worth sharing, so one screenshot of it is enough.
function One({ pal, mode, season }: { pal: Pal; mode: Mode; season: string }) {
  const { runs, mine, toons, friend } = pal, raid = mode === 'raid', w = words(mode), t = totals(runs), bosses = new Set(runs.filter((r) => won(r.result)).map((r) => r.activity)).size;
  const table = <K,>(rows: Map<K, Shared[]>) => [...rows].map(([k, r]) => ({ k, r })).sort((a, b) => b.r.length - a.r.length);
  const pairs = table(Map.groupBy(runs, (r) => `${r.character} and ${r.mates.find((m) => m.friend === friend)!.name}`)).filter((x) => x.r.length >= 5).slice(0, 10);
  const versus = [['Deaths', t.deaths, sum(mine, (m) => m.deaths)], ['Interrupts', t.kicks, sum(mine, (m) => m.kicks)]] as const;
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="panel bg-linear-to-b from-[#0f3049] to-panel xl:col-span-2">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><h1>You and {friend}</h1><p className="mt-1 text-dim">{season}{raid && ', raid'}</p></div><Marks pal={pal} /></div>
        {runs.length === 0 ? <p className="mt-5 text-dim">No {w.runs} together this season yet.</p> : <>
          <p className="mt-6 text-4xl font-semibold tracking-tight">{whole(runs.length)} <span className="text-lg font-normal text-dim">{runs.length === 1 ? w.run : w.runs} together, {pct(rate(runs))} {w.won}</span></p>
          <Outcome rows={runs} />
          <div className="mt-7 grid gap-x-10 gap-y-6 lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)]">
            <dl className="flex gap-10">{([raid ? ['Bosses killed', String(bosses)] : ['Highest timed', t.best ? `+${t.best}` : '–'], ['Time together', t.hours >= 1 ? `${Math.round(t.hours)} h` : `${Math.round(t.hours * 60)} min`]]).map(([k, v]) => <div key={k}><dt className="text-[0.8125rem] text-dim">{k}</dt><dd className="mt-0.5 text-xl font-semibold">{v}</dd></div>)}</dl>
            {versus.map(([label, you, they]) => <div key={label}>
              <p className="mb-1.5 text-[0.8125rem] text-dim">{label}</p>
              <div aria-hidden="true" className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-raised">{you + they > 0 && <><span className="bg-teal" style={{ flexGrow: you }} /><span className="bg-azure" style={{ flexGrow: they }} /></>}</div>
              <p className="mt-1.5 flex justify-between gap-3"><span>You <b className="font-semibold text-teal">{whole(you)}</b></span><span>{friend} <b className="font-semibold text-azure">{whole(they)}</b></span></p>
            </div>)}
          </div>
          <div className="mt-7 overflow-x-auto border-t border-line/60 pt-4"><table className="table">
            <thead><tr><th>{friend}&apos;s characters</th><th>{raid ? 'Pulls' : 'Keys'}</th><th>{raid ? 'Killed' : 'Timed'}</th>{!raid && <th>Highest timed</th>}<th>Deaths per {w.run}</th><th>Interrupts per {w.run}</th></tr></thead>
            <tbody>{toons.filter((x) => x.runs.length).map((x) => { const s = totals(x.runs); return <tr key={x.name}><td><span className="flex items-center gap-3"><ToonMark specId={x.specId} size="size-8" /><span><span className="block font-medium">{x.name}</span><span className="block text-[0.8125rem] text-dim">{specName(x.specId)}</span></span></span></td><td>{x.runs.length}</td><td className="font-semibold">{pct(rate(x.runs))}</td>{!raid && <td>{s.best ? `+${s.best}` : '–'}</td>}<td>{each(sum(x.mine, (m) => m.deaths), x.mine)}</td><td>{each(sum(x.mine, (m) => m.kicks), x.mine)}</td></tr>; })}</tbody>
          </table></div>
        </>}
      </section>

      {runs.length > 0 && <Rates title={raid ? 'Bosses together' : 'Dungeons together'} head={raid ? 'Boss' : 'Dungeon'} rows={table(Map.groupBy(runs, (r) => r.activity))} mode={mode} />}
      {pairs.length > 0 && <Rates title="Your pairings" head="You and them" rows={pairs} mode={mode} note={`Pairs with 5 or more ${w.runs}.`} />}

      <section className="panel xl:col-span-2">
        <h2>Manage {friend}</h2>
        <form action={rename} className="mt-4 flex flex-wrap items-end gap-2"><input type="hidden" name="mode" value={mode} /><input type="hidden" name="from" value={friend} /><label className="flex flex-col gap-1.5 text-[0.8125rem] text-dim">Name<input key={friend} name="to" defaultValue={friend} maxLength={40} required className="field text-base" /></label><button className="field">Save name</button></form>
        <ul className="mt-5 flex flex-wrap gap-2">{toons.map((x) => <li key={x.name}><form action={unstar} className="flex items-center gap-3 rounded-lg border border-line py-1.5 pr-1.5 pl-3"><input type="hidden" name="mode" value={mode} /><input type="hidden" name="friend" value={friend} /><input type="hidden" name="name" value={x.name} /><input type="hidden" name="realm" value={x.realm} />{x.name}<button aria-label={`Remove ${x.name}`} className="rounded-md px-2 py-0.5 text-dim hover:bg-raised hover:text-ink">Remove</button></form></li>)}</ul>
        <p className="mt-4 text-[0.8125rem] text-dim">To add an alt, find the character at the top and choose “Alt of {friend}”.</p>
      </section>
    </div>
  );
}

const Rates = ({ title, head, rows, mode, note }: { title: string; head: string; rows: { k: string; r: Shared[] }[]; mode: Mode; note?: string }) => (
  <section className="panel"><h2 className="mb-3">{title}</h2>
    <div className="overflow-x-auto"><table className="table"><thead><tr><th>{head}</th><th>{mode === 'raid' ? 'Pulls' : 'Keys'}</th><th>{mode === 'raid' ? 'Killed' : 'Timed'}</th></tr></thead><tbody>{rows.map(({ k, r }) => <tr key={k}><td>{k}</td><td>{r.length}</td><td className="font-semibold">{pct(rate(r))}</td></tr>)}</tbody></table></div>
    {note && <p className="mt-3 text-[0.8125rem] text-dim">{note}</p>}
  </section>
);
