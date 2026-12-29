import type { Uptime } from '@/lib/melee';

const pct = (x: number | null) => (x == null ? '\u2013' : `${Math.round(x)}%`);
const FROM = 50; // the scale runs from 50% to 100%, where every key lands
const place = (x: number) => `${Math.max(0, Math.min(100, ((x - FROM) / (100 - FROM)) * 100))}%`;

export function MeleePanel({ melee: { parts, others, bosses, compared } }: { melee: Uptime }) {
  return (
    <section className="panel grid gap-x-12 gap-y-8 *:min-w-0 lg:grid-cols-2">
      <div>
        <h2>Melee uptime</h2>
        <p className="mt-1 text-dim">How much of the fighting your auto-attacks landed.</p>
        <ul className="mt-5 space-y-5">{parts.map((p) => <li key={p.label}>
          <p className="flex justify-between gap-3"><span>{p.label}</span><span><b className="font-semibold">{pct(p.now)}</b>{p.usual != null && <span className="text-dim"> usual {pct(p.usual)}</span>}</span></p>
          <div className="relative mt-2 h-2 rounded-full bg-raised">{p.now != null && <span className="absolute inset-y-0 left-0 rounded-full bg-azure" style={{ width: place(p.now) }} />}{p.usual != null && <span className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: place(p.usual) }} />}</div>
        </li>)}</ul>
        <p className="mt-3 text-[0.8125rem] text-dim">The bars run from {FROM}% to 100%.{parts.some((p) => p.usual != null) && ' The white line is your usual.'}</p>
        {others && <p className="mt-4 border-t border-line/60 pt-4">A good whole key is <b className="font-semibold">{pct(others.best)} or more</b>. <span className="text-dim">That&rsquo;s the best quarter of the {others.count} other melee DPS in your groups this season. The middle one had {pct(others.half)}.</span></p>}
      </div>
      <div>
        <h2>Bosses where the other melee stay in longer</h2>
        {bosses.length ? <>
          <table className="table mt-3"><thead><tr><th>Boss</th><th>You</th><th>Others</th></tr></thead>
            <tbody>{bosses.map((b) => <tr key={b.boss}><td className="whitespace-normal!">{b.boss}<span className="block text-[0.8125rem] text-dim">{b.keys} {b.keys === 1 ? 'key' : 'keys'}</span></td><td className="text-bad">{pct(b.you)}</td><td>{pct(b.others)}</td></tr>)}</tbody></table>
          <p className="mt-3 text-[0.8125rem] text-dim">Averages this season, only from keys with another melee DPS in the group. A few keys only hint at a pattern.</p>
        </> : <p className="mt-2 text-dim">{compared ? 'You keep up with them on every boss so far.' : 'No keys with another melee DPS in the group yet.'}</p>}
      </div>
    </section>
  );
}
