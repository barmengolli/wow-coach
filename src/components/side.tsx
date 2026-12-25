export type Row = { label: string; a: string; b: string; x?: number | null; y?: number | null; better?: 'a' | 'b' };

// Bars grow outward from the middle, so the longer side is the bigger number.
export function Group({ title, rows, note, shared = false }: { title: string; rows: Row[]; note?: string; shared?: boolean }) {
  const top = Math.max(...rows.flatMap((r) => [r.x ?? 0, r.y ?? 0]));
  return (
    <div>
      <h3 className="font-semibold">{title}</h3>{note && <p className="text-[0.8125rem] text-dim">{note}</p>}
      <dl className="mt-3 space-y-3.5">{rows.map((r) => { const max = (shared ? top : Math.max(r.x ?? 0, r.y ?? 0)) || 1; return (
        <div key={r.label}>
          <div className="grid grid-cols-[minmax(3.5rem,1fr)_auto_minmax(3.5rem,1fr)] items-baseline gap-2"><dd className={`${r.better === 'a' ? 'font-semibold text-teal' : ''}`}>{r.a}{r.better === 'a' && <span className="sr-only"> better</span>}</dd><dt className="text-center text-[0.8125rem] text-dim">{r.label}</dt><dd className={`text-right ${r.better === 'b' ? 'font-semibold text-azure' : ''}`}>{r.b}{r.better === 'b' && <span className="sr-only"> better</span>}</dd></div>
          {(r.x != null || r.y != null) && <div aria-hidden="true" className="mt-1.5 grid grid-cols-2 gap-1">
            <span className="flex justify-end rounded-l-full bg-raised/70"><i className={`h-1.5 rounded-l-full bg-teal ${r.better === 'b' ? 'opacity-40' : ''}`} style={{ width: `${(100 * (r.x ?? 0)) / max}%` }} /></span>
            <span className="flex rounded-r-full bg-raised/70"><i className={`h-1.5 rounded-r-full bg-azure ${r.better === 'a' ? 'opacity-40' : ''}`} style={{ width: `${(100 * (r.y ?? 0)) / max}%` }} /></span>
          </div>}
        </div>); })}</dl>
    </div>
  );
}
