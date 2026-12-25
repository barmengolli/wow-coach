import Link from 'next/link';
import { AutoForm } from '@/components/auto-form';
import { Empty, Shell } from '@/components/shell';
import { requireLogin } from '@/lib/auth';
import { getRuns, listRuns } from '@/lib/db';
import { clock, dateTime, dayOf, one, pct, thousands } from '@/lib/format';
import { colorOf, levelName, parseMode, specName, specOf, won } from '@/lib/game';
import { toonKey, toons } from '@/lib/stats';
import type { Run, RunDetail } from '@/lib/types';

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
  if (!runs.length) return <Shell mode={mode} page="compare"><Empty mode={mode} /></Shell>;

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
    <Shell mode={mode} page="compare" color={A ? colorOf(A.spec_id) : undefined}>
      <main className="space-y-12 py-8">
        <section>
          <h1>Compare {raid ? 'pulls' : 'keys'}</h1>
          <AutoForm className="mt-5 flex flex-wrap gap-4 [&_label]:flex [&_label]:flex-col [&_label]:gap-1 [&_label]:text-sm [&_label]:text-dim">
            <input type="hidden" name="mode" value={mode} />
            <label>{raid ? 'Boss' : 'Dungeon'}<select key={activity} name="activity" defaultValue={activity} className="field text-base">{activities.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label>{raid ? 'Difficulty' : 'Level'}<select key={`${activity}-${level}`} name="level" defaultValue={level || ''} className="field text-base"><option value="">All</option>{levels.map((l) => <option key={l} value={l}>{levelName(mode, l)}</option>)}</select></label>
            <label>Character<select key={toon} name="toon" defaultValue={toon} className="field text-base"><option value="">All</option>{people.map((t) => <option key={t.key} value={t.key}>{t.character}, {specName(t.specId)}</option>)}</select></label>
            <label>Sort by<select key={sort} name="sort" defaultValue={sort} className="field text-base">{Object.entries(SORTS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</select></label>
          </AutoForm>
        </section>

        <section>
          <h2>{found.length} {raid ? 'pull' : 'key'}{found.length === 1 ? '' : 's'}</h2>
          {found.length ? <>
            <p className="mt-1 text-dim">Pick A and B to see two side by side.</p>
            <div className="mt-2 max-h-[30rem] overflow-auto"><table className="table">
              <thead><tr><th>Compare</th><th className="left">Character</th><th>{raid ? 'Difficulty' : 'Level'}</th><th>Result</th><th>Length</th><th>Damage/s</th><th>Deaths</th><th>Active</th><th>Started</th></tr></thead>
              <tbody>{found.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap!">{(['a', 'b'] as const).map((slot) => { const on = (slot === 'a' ? a : b)?.id === r.id; return <Link key={slot} href={href(slot, r.id)} scroll={false} aria-label={`Use as ${slot.toUpperCase()}`} aria-current={on ? 'true' : undefined} className={`mr-1 inline-block size-7 rounded-xs border text-center leading-6.5 ${on ? 'border-ink bg-ink font-semibold text-night' : 'border-rule text-dim hover:text-ink'}`}>{slot.toUpperCase()}</Link>; })}</td>
                  <td className="left"><span style={{ color: colorOf(r.spec_id) }}>{r.character}</span> <span className="text-dim">{specOf(r.spec_id).name}</span></td>
                  <td>{levelName(mode, r.level)}</td><td className={won(r.result) ? 'text-good' : r.result === 'Over time' ? 'text-late' : 'text-bad'}>{r.result}</td><td>{clock(r.seconds)}</td><td>{thousands(r.dps)}</td><td>{r.deaths}</td><td>{pct(r.active)}</td><td className="text-dim">{dateTime(r.started_at)}</td>
                </tr>
              ))}</tbody>
            </table></div>
          </> : <p className="mt-2 text-dim">Nothing matches. Try another level or character.</p>}
        </section>

        {A && B && <SideBySide a={A} b={B} />}
      </main>
    </Shell>
  );
}

function SideBySide({ a, b }: { a: RunDetail; b: RunDetail }) {
  const mode = a.mode, same = toonKey(a) === toonKey(b), finished = a.result !== 'Not finished' && b.result !== 'Not finished', raid = mode === 'raid';
  type Row = [label: string, a: string, b: string, better?: 'a' | 'b'];
  const better = (x: number | null, y: number | null, dir: 1 | -1, on = true) => (!on || x == null || y == null || x === y ? undefined : (x > y) === (dir > 0) ? 'a' : 'b') as Row[3];
  const wasted = (specOf(a.spec_id).resource ?? specOf(b.spec_id).resource)?.name;
  const names = (pick: (r: RunDetail) => string[]) => [...new Set([...pick(a), ...pick(b)])];
  const cd = (r: RunDetail, n: string) => { const c = r.cooldowns.find((x) => x.ability === n); return c ? `${c.used} of ${c.possible}` : '–'; };
  const boss = (r: RunDetail, n: string) => r.bosses.find((x) => x.boss === n)?.killed_at ?? null;
  const rate = (r: RunDetail, n: string) => r.casts.find((x) => x.ability === n)?.per_minute ?? null;
  const cause = (r: RunDetail) => r.death_log.map((d) => `${d.cause} at ${clock(d.second)}`).join(', ') || 'None';

  const groups: [string, Row[]][] = [
    ['Result', [
      ['Result', a.result, b.result],
      ['Length', clock(a.seconds), clock(b.seconds), better(a.seconds, b.seconds, raid && !(won(a.result) && won(b.result)) ? 1 : -1, raid ? won(a.result) === won(b.result) : finished && a.level === b.level)],
      ['Your deaths', cause(a), cause(b), better(a.deaths, b.deaths, -1)],
      ['Teammate deaths', String(a.group_deaths), String(b.group_deaths), better(a.group_deaths, b.group_deaths, -1)],
    ]],
    ['How you played', [
      ['Damage per second', thousands(a.dps), thousands(b.dps), better(a.dps, b.dps, 1, same)],
      ['Active in combat', pct(a.active), pct(b.active), better(a.active, b.active, 1, same)],
      ...(wasted ? [[`${wasted} wasted`, pct(a.resource_wasted), pct(b.resource_wasted), better(a.resource_wasted, b.resource_wasted, -1, same)] as Row] : []),
      ...(a.overheal != null || b.overheal != null ? [['Overhealing', pct(a.overheal), pct(b.overheal)] as Row] : []),
      ...(a.kicks || b.kicks ? [['Interrupts', String(a.kicks), String(b.kicks), better(a.kicks, b.kicks, 1, same && !raid)] as Row] : []),
      ['Combat potions', `${a.potions} of ${a.potions_possible}`, `${b.potions} of ${b.potions_possible}`],
      ...names((r) => r.cooldowns.map((c) => c.ability)).map((n) => [n, cd(a, n), cd(b, n)] as Row),
    ]],
  ];
  if (!raid) { const list = names((r) => r.bosses.map((x) => x.boss)); if (list.length) groups.push(['When each boss died', list.map((n) => { const x = boss(a, n), y = boss(b, n); return [n, x == null ? '–' : clock(x), y == null ? '–' : clock(y), better(x, y, -1)]; })]); }
  if (same) groups.push(['Casts per minute of combat', names((r) => r.casts.map((c) => c.ability)).sort((m, n) => Math.max(rate(b, n) ?? 0, rate(a, n) ?? 0) - Math.max(rate(b, m) ?? 0, rate(a, m) ?? 0)).slice(0, 12).map((n) => [n, one(rate(a, n)), one(rate(b, n))])]);

  const head = (slot: string, r: RunDetail) => <th scope="col" className="align-bottom"><span className="font-semibold" style={{ color: colorOf(r.spec_id) }}>{slot}: {r.character}</span><br />{levelName(mode, r.level)}, {dayOf(r.started_at)}</th>;
  return (
    <section>
      <h2>Side by side</h2>
      <p className="mt-1 text-dim">Green is the better of the two.{same ? '' : ' These are different specs, so how you played isn\u2019t scored.'}</p>
      <div className="mt-2 overflow-x-auto"><table className="table max-w-3xl">
        <thead><tr><th />{head('A', a)}{head('B', b)}</tr></thead>
        {groups.map(([title, list]) => (
          <tbody key={title}>
            <tr><th scope="rowgroup" colSpan={3} className="pt-6! text-left! font-semibold! text-ink!">{title}</th></tr>
            {list.map(([label, x, y, win]) => <tr key={label}><td>{label}</td><td className={`whitespace-normal! ${win === 'a' && x !== y ? 'text-good' : ''}`}>{x}</td><td className={`whitespace-normal! ${win === 'b' && x !== y ? 'text-good' : ''}`}>{y}</td></tr>)}
          </tbody>
        ))}
      </table></div>
    </section>
  );
}
