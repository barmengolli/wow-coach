import { gearRows, SLOTS, talentGap, type Piece } from '@/lib/build';
import { whole } from '@/lib/format';
import { specName } from '@/lib/game';
import { namesFor, type Names } from '@/lib/items';
import type { Build } from '@/lib/types';
import { Group, type Row } from './side';

type Side = { name: string; build: Build; group?: number[] };
const STATS = [['main', 'Main stat'], ['crit', 'Crit'], ['haste', 'Haste'], ['mastery', 'Mastery'], ['versatility', 'Versatility']] as const;

// Stats, talents and gear of two keys next to each other. Only what differs stands out.
export async function Builds({ a, b }: { a: Side; b: Side }) {
  const names = await namesFor([a.build, b.build]), rows = gearRows(a.build, b.build), other = rows.filter((r) => !r.same).length, gap = talentGap(a.build, b.build);
  const stats = STATS.map(([k, label]): Row => ({ label, a: whole(a.build.stats[k]), b: whole(b.build.stats[k]), x: a.build.stats[k], y: b.build.stats[k] }));
  return (
    <div className="mt-5 grid gap-x-12 gap-y-9 *:min-w-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
      <div>
        <h3 className="font-semibold">Gear</h3><p className="text-[0.8125rem] text-dim">{other ? `${other} of ${rows.length} pieces are different. The rest are dimmed.` : 'The same in every slot.'}</p>
        <div className="mt-2 overflow-x-auto"><table className="table"><thead><tr><th>Slot</th><th className="left">{a.name}</th><th className="left">{b.name}</th></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i} className={r.same ? 'opacity-50' : ''}><td className="align-top text-dim">{SLOTS[r.slot]}</td>{[r.a, r.b].map((p, k) => <td key={k} className="left min-w-44 align-top whitespace-normal"><Item p={p} names={names} more={r.a?.enchant === r.b?.enchant && String(r.a?.gems) === String(r.b?.gems) ? null : p} /></td>)}</tr>)}</tbody></table></div>
      </div>
      <div className="space-y-9">
        <Group title="Stats" note="When the key began, before any procs." rows={stats} />
        <div><h3 className="font-semibold">Talents</h3>
          {!gap ? <p className="mt-1 text-dim">Not saved for one of these.</p> : !gap.a.length && !gap.b.length ? <p className="mt-1">Exactly the same.</p> : ([[a.name, gap.a], [b.name, gap.b]] as const).map(([who, only]) => only.length > 0 && <div key={who} className="mt-3"><p className="text-[0.8125rem] text-dim">Only {who === 'You' ? 'you' : who === 'Rival' ? 'your rival' : who}</p><ul>{only.map((t) => <li key={t.tree + t.name} className="flex justify-between gap-3"><span>{t.name}</span><span className="text-[0.8125rem] text-dim">{t.tree}</span></li>)}</ul></div>)}
        </div>
        {(a.group?.length ?? 0) + (b.group?.length ?? 0) > 0 && <div><h3 className="font-semibold">Group</h3><div className="mt-3 grid grid-cols-2 gap-6">{[a, b].map((s) => <div key={s.name}><p className="text-[0.8125rem] text-dim">{s.name}</p><ul>{s.group?.length ? s.group.map((id, i) => <li key={i} className={id === 1473 ? 'text-late' : ''}>{specName(id)}</li>) : <li className="text-dim">Not saved</li>}</ul></div>)}</div>
          {[a, b].some((s) => s.group?.includes(1473)) && <p className="mt-2 text-[0.8125rem] text-dim">An Augmentation Evoker makes everyone else hit harder.</p>}</div>}
      </div>
    </div>
  );
}

function Item({ p, names, more }: { p: Piece | null; names: Names; more: Piece | null }) {
  if (!p) return <span className="text-dim">Empty</span>;
  const extra = more ? [more.enchant && (names.enchants[more.enchant] ?? `Enchant ${more.enchant}`), ...more.gems.map((g) => names.items[g] ?? `Gem ${g}`)].filter(Boolean) : [];
  return <><a href={`https://www.wowhead.com/item=${p.id}`} target="_blank" rel="noreferrer" className="hover:text-teal">{names.items[p.id] ?? `Item ${p.id}`}</a> <span className="text-dim">{p.level}</span>{extra.length > 0 && <span className="block text-[0.8125rem] text-dim">{extra.join(', ')}</span>}</>;
}

// One line per piece that changed, for the same character in two keys.
export async function Changes({ from, to }: { from: Build; to: Build }) {
  const names = await namesFor([from, to]), gear = gearRows(from, to).filter((r) => !r.same), gap = talentGap(from, to), say = (p: Piece | null) => (p ? `${names.items[p.id] ?? `item ${p.id}`} (${p.level})` : 'nothing');
  if (!gear.length && !gap?.a.length && !gap?.b.length) return <p className="mt-2 text-dim">Nothing. Same gear and talents.</p>;
  return (
    <ul className="mt-3 space-y-2">
      {gear.map((r, i) => <li key={i}><span className="text-dim">{SLOTS[r.slot]}: </span>{r.a?.id === r.b?.id ? <>{names.items[r.b!.id] ?? `Item ${r.b!.id}`} <span className="text-dim">{r.a!.level} to {r.b!.level}</span></> : <>{say(r.b)} <span className="text-dim">instead of {say(r.a)}</span></>}</li>)}
      {gap && gap.b.length > 0 && <li><span className="text-dim">New talents: </span>{gap.b.map((t) => t.name).join(', ')}</li>}
      {gap && gap.a.length > 0 && <li><span className="text-dim">Dropped: </span>{gap.a.map((t) => t.name).join(', ')}</li>}
    </ul>
  );
}
