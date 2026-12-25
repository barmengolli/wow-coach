// The counting that must be the same for you and for the players you are compared with.
// The log reader uses it on your PC and the site uses it on Warcraft Logs data, so it has no dependencies.
// Fired by other abilities or by the dungeon, so they are not button presses.
export const NOT_PRESSED = new Set(['Reclamation', "Light's Blessing", 'Infliction of Sorrow', 'Exterminate', 'Soul Fragment', 'Doom Winds', 'Empower Rune Weapon', 'Bounce', 'Order Up!', 'Sheltered', 'Snowdrift', 'Harsh Winds', 'Defensive Stance', 'Vine Grip', 'Primal Awakening', 'Condensed Mass', 'Demonic Gateway', 'Placing Offering', 'Interrogate', 'Void-Touched', 'Totemic Projection', 'Thorn Bloom', 'Emberwing Heatwave', 'Nullsight', 'Empowering Venom']);
const OFF_GCD = 0.06; // casts closer together than this are one button press

export const round = (x, places = 0) => Math.round(x * 10 ** places) / 10 ** places;
export const add = (map, key, n) => map.set(key, (map.get(key) ?? 0) + n);
export const top = (map, n) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n);

// What the coach looks at beyond totals: the burst window, spending, and self-healing. Only for specs that describe them in specs.json.
export function coach({ log, buffs, end, casts }, spec) {
  const out = {}, near = (names, t) => log.some((x) => names.includes(x.what) && Math.abs(x.t - t) <= OFF_GCD);
  if (spec.burst) {
    const { aura, seconds, strikes, fine } = spec.burst, freed = spec.spend?.abilities ?? [];
    const windows = (buffs.get(aura) ?? []).map((w) => ({ start: w.start, end: w.end ?? end })).filter((w) => w.end > w.start);
    const other = new Map(); let hit = 0, presses = 0, idle = 0, short = 0, full = 0;
    for (const w of windows) {
      if (w.end - w.start < seconds - 1) { short++; continue; } // ended early: you died or the run did
      full++; let prev = w.start;
      const inside = log.filter((x) => x.t > w.start + OFF_GCD && x.t <= w.end && !(freed.includes(x.what) && near(strikes, x.t)));
      // Anything pressed within 0.6 seconds of another button is a trinket, a kick or similar and costs no turn.
      const buttons = inside.filter((x) => strikes.includes(x.what) || fine.includes(x.what) || !inside.some((y) => y !== x && Math.abs(y.t - x.t) < 0.6));
      for (const x of buttons) {
        if (x.t - prev > 2) idle += x.t - prev - 1.2;
        prev = x.t; presses++;
        if (strikes.includes(x.what)) hit++; else if (!fine.includes(x.what)) add(other, x.what, 1);
      }
      if (w.end - prev > 2) idle += w.end - prev - 1.2;
    }
    out.burst = { windows: windows.length, short, full, strikes: hit, presses, idle: round(idle, 1), other: Object.fromEntries(top(other, 6)) };
  }
  if (spec.spend) {
    // Casts below `least` are free procs, not choices, so only the rest are judged.
    const { abilities, full, least, free } = spec.spend, chosen = log.filter((x) => abilities.includes(x.what) && x.stacks >= least && !near(free, x.t));
    out.spend = { casts: chosen.length, full: chosen.filter((x) => x.stacks >= full).length };
  }
  if (spec.defensives) out.defensives = Object.fromEntries(Object.keys(spec.defensives).map((a) => [a, casts.get(a) ?? 0]));
  if (spec.selfHeal) out.self_heals = casts.get(spec.selfHeal.ability) ?? 0;
  return out;
}

// Presses of one cooldown. Two casts within 5 seconds are the same press.
export const pressesOf = (times) => times.reduce((out, t) => (out.length && t - out.at(-1) <= 5 ? out : [...out, t]), []);

// Average of the 16 gear slots, the way the game counts it. Slot 3 is the shirt, 17 and up the tabard,
// and with an empty off hand the main weapon counts twice.
export function gearLevel(levels) {
  if (levels.length < 17) return null;
  const worn = levels.slice(0, 17).filter((_, i) => i !== 3), all = worn.reduce((a, b) => a + b, 0) + (levels[16] ? 0 : levels[15]);
  return all ? round(all / 16, 1) : null;
}

// "Crash Lightning (Unleashed)" and "Crash Lightning" are one ability to a player.
export const plainName = (name) => name.replace(/ \([^)]*\)$/, '');
export const PETS = 'Pets and guardians';

// How many different enemies you were hitting, and how hard, in every 5 seconds of a run.
export const STEP = 5;
export function enemyTimeline() {
  const slots = [];
  return {
    add(second, target, amount) { const i = Math.floor(second / STEP); if (i < 0 || i > 2000) return; const s = (slots[i] ??= { who: new Set(), damage: 0 }); s.who.add(target); s.damage += amount; },
    done(seconds, marks) {
      const n = Math.ceil(seconds / STEP), at = (i) => slots[i];
      return { enemies: Array.from({ length: n }, (_, i) => at(i)?.who.size ?? 0), damage: Array.from({ length: n }, (_, i) => Math.round((at(i)?.damage ?? 0) / 1000)), marks: marks.map((m) => Math.round(m)) };
    },
  };
}
