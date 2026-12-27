import { REACT, TANK, type Answer } from '@/lib/stats';

const ANSWERS = [
  ['had', 'You had something ready', 'bg-bad'], ['kick', 'An interruptible cast got through', 'bg-late'],
  ['none', 'Nothing was ready', 'bg-azure'], ['up', 'Defensive already on', 'bg-azure/55'], ['fast', 'Too fast to react', 'bg-dim/60'], ['tank', 'Your tank died first', 'bg-dim/30'],
] as const;
export function Falls({ total, count }: { total: number; count: Record<Answer, number> }) {
  const shown = ANSWERS.filter(([k]) => count[k] > 0);
  return (
    <div className="mt-3">
      <div aria-hidden="true" className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">{shown.map(([k, , color]) => <span key={k} className={color} style={{ flexGrow: count[k] }} />)}</div>
      <ul className="mt-3 space-y-1.5">{shown.map(([k, label, color]) => <li key={k} className="flex items-center gap-2.5"><i className={`size-2.5 rounded-xs ${color}`} /><span className="flex-1">{label}</span><span className="font-semibold">{count[k]}</span></li>)}</ul>
      <p className="mt-3 text-[0.8125rem] text-dim">Of {total} deaths.{count.tank > 0 && ` Tank died first means melee killed you within ${TANK} seconds of it, so it isn\u2019t held against you.`}{count.fast > 0 && ` Too fast means under ${REACT} seconds from 80% health to dead.`}</p>
    </div>
  );
}
