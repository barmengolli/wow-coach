import type { Pair, SideOfPull, Turn, Why } from '@/lib/buttons';
import { clock, pct } from '@/lib/format';

const signed = (x: number) => { const n = Math.round(100 * x); return n ? `${n > 0 ? '+' : '\u2212'}${Math.abs(n)}%` : 'none'; };

// Why each cast of one ability hit harder: how often each of you had it right, and what that was worth.
export function Reasons({ why, tone }: { why: Why; tone: string }) {
  return (
    <table className="mt-3 w-full text-[0.8125rem] [&_td]:border-t [&_td]:border-line/50 [&_td]:py-1.5 [&_th]:pb-1.5 [&_th]:font-normal [&_th]:text-dim">
      <thead><tr><th className="text-left">Per cast</th><th className="w-14 text-right">You</th><th className="w-14 text-right">Rival</th><th className="w-16 text-right">Damage</th></tr></thead>
      <tbody>
        {why.reasons.map((r) => <tr key={r.label}><td>{r.label}</td>{[r.mine, r.theirs].map((x, i) => <td key={i} className="text-right">{r.share ? pct(x) : x.toFixed(1)}</td>)}<td className={`text-right font-semibold ${Math.abs(r.effect) >= 0.03 ? tone : 'text-dim'}`}>{signed(r.effect)}</td></tr>)}
        <tr><td colSpan={3}>Everything else, like gear, talents and crits</td><td className="text-right font-semibold text-dim">{signed(why.rest)}</td></tr>
      </tbody>
    </table>
  );
}

const PX = 27, LEAD = 3; // pixels per second, and seconds shown before the first hit
const x = (t: number) => (t + LEAD) * PX;
// Blizzard's own spell icons. The initials underneath show if one can't load.
function Icon({ what, icons, size }: { what: string; icons: Record<string, string>; size: number }) {
  return <span className="grid place-items-center overflow-hidden rounded-[4px] bg-raised bg-cover text-[0.625rem] font-semibold" style={{ width: size, height: size }}><span className="col-start-1 row-start-1">{size > 16 ? what.split(' ').map((w) => w[0]).join('').slice(0, 2) : ''}</span>{icons[what] && <span className="col-start-1 row-start-1 size-full bg-cover" style={{ backgroundImage: `url(https://render.worldofwarcraft.com/us/icons/56/${icons[what]}.jpg)` }} />}</span>;
}
const BANDS: Record<string, string> = { Potion: 'bg-[#8d7bf2]', Trinket: 'bg-dim' };

function Lane({ who, ink, bar, side, most, icons, labels, width }: { who: string; ink: string; bar: string; side: SideOfPull; most: number; icons: Record<string, string>; labels: string[]; width: number }) {
  const say = (t: Turn) => `${t.what}${t.also.length ? ` with ${t.also.map((q) => q.what).join(' and ')}` : ''}, ${Math.max(0, t.t).toFixed(1)} seconds in${t.low != null ? `, only ${t.low} stacks` : ''}${t.amount ? `, ${Math.round(t.amount).toLocaleString('en-US')}k damage` : ''}`;
  return (
    <div className="relative" style={{ width, height: 136 + labels.length * 8 }}>
      <p className={`sticky left-0 w-max font-semibold ${ink}`}>{who}</p>
      {labels.map((l, i) => (side.up[l] ?? []).map(([from, to]) => <span key={`${l}${from}`} title={l} className={`absolute h-1.5 rounded-full ${BANDS[l] ?? 'bg-late'}`} style={{ left: x(from), width: Math.max(4, (to - from) * PX), top: 26 + i * 8 }} />))}
      <ol className="absolute inset-x-0" style={{ top: 30 + labels.length * 8 }}>{side.turns.map((t) => (
        <li key={t.t} title={say(t)} className="absolute top-0" style={{ left: x(t.t) }}>
          <span className="sr-only">{say(t)}</span>
          <span aria-hidden="true" className="flex w-[22px] flex-col items-center gap-0.5">
            <Icon what={t.what} icons={icons} size={22} />
            <span className="flex h-3.5 justify-center">{t.also.slice(0, 1).map((q) => <Icon key={q.what} what={q.what} icons={icons} size={14} />)}</span>
            <span className={`w-2.5 rounded-b-sm ${bar}`} style={{ height: Math.max(t.amount ? 1 : 0, (48 * t.amount) / most) }} />
            {t.low != null && <span className="text-[0.6875rem] leading-none text-bad">{t.low}</span>}
          </span>
        </li>))}</ol>
    </div>
  );
}

// One pack in both keys, button by button, both starting at the first hit.
export function SamePack({ pair, me, they, icons, burst }: { pair: Pair; me: SideOfPull; they: SideOfPull; icons: Record<string, string>; burst?: string }) {
  const labels = [burst, 'Potion', 'Trinket'].filter((l): l is string => !!l && !!(me.up[l]?.length || they.up[l]?.length)), length = Math.max(me.seconds, they.seconds), width = x(length) + PX;
  const most = Math.max(1, ...[...me.turns, ...they.turns].map((t) => t.amount)), gaps = Array.from({ length: Math.floor(length / 5) + 1 }, (_, i) => i * 5);
  return (
    <>
      <ul className="mt-5 mb-3 flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] text-dim">
        {labels.map((l) => <li key={l} className="flex items-center gap-2"><i className={`h-1.5 w-5 rounded-full ${BANDS[l] ?? 'bg-late'}`} />{l === 'Potion' ? 'Potion up' : l === 'Trinket' ? 'Trinket up' : `${l} up`}</li>)}
        <li className="flex items-center gap-2"><i className="h-3.5 w-2 rounded-b-sm bg-ink/70" />Damage of that press</li>
        <li className="flex items-center gap-2"><b className="font-normal text-bad">7</b>Spent below full stacks</li>
      </ul>
      <div className="overflow-x-auto pb-2" tabIndex={0} role="group" aria-label={`${pair.name}, button by button`}>
        <div className="relative" style={{ width }}>
          <div aria-hidden="true" className="absolute inset-0">{gaps.map((s) => <span key={s} className="absolute inset-y-0 border-l border-line/50" style={{ left: x(s) }} />)}</div>
          <Lane who="Rival" ink="text-azure" bar="bg-azure" side={they} most={most} icons={icons} labels={labels} width={width} />
          <div aria-hidden="true" className="relative my-2 h-6 border-y border-line text-[0.75rem] text-dim">{gaps.map((s) => <span key={s} className="absolute top-0.5 pl-1.5" style={{ left: x(s) }}>{clock(s)}</span>)}</div>
          <Lane who="You" ink="text-teal" bar="bg-teal" side={me} most={most} icons={icons} labels={labels} width={width} />
        </div>
      </div>
    </>
  );
}
