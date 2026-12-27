// Times are shown where the player lives, not where the server runs.
const TZ = 'America/Denver';
const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: TZ });
const full = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: TZ });

export const dayOf = (iso: string) => day.format(new Date(iso));
export const dateTime = (iso: string) => full.format(new Date(iso));
export const clock = (s: number) => { const n = Math.round(s); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
export const pct = (x: number | null) => (x == null ? '–' : `${Math.round(x)}%`);
export const one = (x: number | null) => (x == null ? '–' : x.toFixed(1));
export const two = (x: number | null) => (x == null ? '–' : x.toFixed(2));
export const thousands = (x: number | null) => (x == null ? '–' : x >= 1e6 ? `${(x / 1e6).toFixed(2)}M` : `${Math.round(x / 1000)}k`);
export const whole = (x: number | null) => (x == null ? '–' : x.toLocaleString('en-US'));
