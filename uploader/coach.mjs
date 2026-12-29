// The counting that must be the same for you and for the players you are compared with.
// The log reader uses it on your PC and the site uses it on Warcraft Logs data, so it has no dependencies.
// Fired by other abilities or by the dungeon, so they are not button presses. Before adding one, look for
// SPELL_CAST_FAILED with its name: only a button you press can fail, and four trinkets once ended up here by mistake.
export const NOT_PRESSED = new Set(['Reclamation', "Light's Blessing", 'Infliction of Sorrow', 'Exterminate', 'Soul Fragment', 'Doom Winds', 'Bounce', 'Order Up!', 'Sheltered', 'Snowdrift', 'Harsh Winds', 'Defensive Stance', 'Vine Grip', 'Primal Awakening', 'Condensed Mass', 'Demonic Gateway', 'Placing Offering', 'Interrogate', 'Void-Touched', 'Totemic Projection', 'Thorn Bloom']);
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
      const inside = log.filter((x) => x.t > w.start + OFF_GCD && x.t <= w.end && !POTIONS.has(x.what) && !isItem(x.what, spec) && !(freed.includes(x.what) && near(strikes, x.t)));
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
// `sizes` adds up the slots by how many enemies were hit: [slots, enemies, damage in thousands] for each of these.
export const SIZES = [1, 2, 4, 7, 11];
export function enemyTimeline() {
  const slots = [];
  return {
    add(second, target, amount) { const i = Math.floor(second / STEP); if (i < 0 || i > 2000) return; const s = (slots[i] ??= { who: new Set(), damage: 0 }); s.who.add(target); s.damage += amount; },
    done(seconds, marks) {
      const n = Math.ceil(seconds / STEP), at = (i) => slots[i];
      return { sizes: Object.values(slots).reduce((all, s) => { const x = all[SIZES.findLastIndex((from) => s.who.size >= from)]; x[0]++; x[1] += s.who.size; x[2] += s.damage / 1000; return all; }, SIZES.map(() => [0, 0, 0])).map((x) => x.map(Math.round)), enemies: Array.from({ length: n }, (_, i) => at(i)?.who.size ?? 0), damage: Array.from({ length: n }, (_, i) => Math.round((at(i)?.damage ?? 0) / 1000)), marks: marks.map((m) => Math.round(m)) };
    },
  };
}

// Melee uptime: the share of the fighting in which your auto-attacks landed, for you and the other melee in your group.
// Ascendance turns them into Windlash, which the log keeps as a spell. A gap counts when it is over 2.8 seconds and well
// over that player's own swing, so slow two-handers aren't punished. Time spent dead is left out.
const without = (spans, cut) => cut.reduce((parts, [d, e]) => parts.flatMap(([a, b]) => [[a, Math.min(b, d)], [Math.max(a, e), b]].filter(([x, y]) => y > x)), spans);
export const LASHES = new Set(['Windlash', 'Windlash Off-Hand']);
export function meleeLog() {
  const who = new Map(), of = (g) => who.get(g) ?? who.set(g, { swings: [], dead: [] }).get(g);
  const back = (p, t) => { const d = p.dead.at(-1); if (d && d[1] === null && t - d[0] > 1.5) d[1] = t; };
  return {
    swing(g, t) { const p = of(g); back(p, t); p.swings.push(t); },
    died(g, t) { of(g).dead.push([t, null]); },
    acted(g, t) { const p = who.get(g); if (p) back(p, t); },
    // Seconds in these stretches, and seconds of them out of melee.
    during(g, spans) {
      const { swings, dead } = of(g), gaps = swings.slice(1).map((t, i) => t - swings[i]).sort((a, b) => a - b), usual = gaps[gaps.length >> 1] ?? 2, long = Math.max(2.8, 1.5 * usual);
      let all = 0, out = 0;
      for (const [from, to] of spans) for (const [a, b] of without([[from, to]], dead.map(([d, e]) => [d, e ?? 1e12]))) {
        let at = a; all += b - a;
        for (const t of [...swings.filter((t) => t > a && t < b), b]) { if (t - at > long) out += t - at - usual; at = t; }
      }
      return { all, out };
    },
    count: (g) => who.get(g)?.swings.length ?? 0,
  };
}
// `fights` are the stretches of fighting, `bosses` the boss fights as [name, from, to], `others` the melee damage dealers in your group as [spec, player].
export function meleeUptime(log, me, fights, bosses, others) {
  if (log.count(me) < 100) return null;
  const up = ({ all, out }) => (all >= 15 ? round(100 * (1 - out / all)) : null), at = bosses.map(([, a, b]) => [a, b]), mates = others.filter(([, g]) => log.count(g) >= 100);
  return {
    up: up(log.during(me, fights)), boss: up(log.during(me, at)), trash: up(log.during(me, without(fights, at))),
    others: mates.map(([spec, g]) => [spec, up(log.during(g, fights))]).filter(([, x]) => x !== null),
    bosses: bosses.map(([name, a, b]) => [name, up(log.during(me, [[a, b]])), mates.map(([, g]) => up(log.during(g, [[a, b]]))).filter((x) => x !== null)]).filter(([, x]) => x !== null),
  };
}

// Button by button: every press with what it did, and every pull with what was in it.
export const POTIONS = new Set(['Potion of Recklessness', "Light's Potential", 'Liquid Luster']);
// A press that isn't in the spec's kit is a trinket or another item.
export const isItem = (what, spec) => !!spec.kit && !spec.kit.includes(what) && !POTIONS.has(what) && !/health|healing/i.test(what);
const LANDS = 1.2, APART = 5; // seconds for a hit to belong to a press, and without a hit before a new pull
// A pull is one pack. Groups chain packs without a break, so a new one starts when a new enemy comes and the ones
// before it are nearly done: at least 90% of the damage you do to them is in. An enemy belongs to the pack it was first
// hit in. A boss fight is one pull from start to kill. After it, or a long break as in a wipe, everything counts as new.
export function packs(hits, fights = []) {
  const left = new Map(), pulls = []; let seen = new Set(), open = 0, all = 0, boss; // `open` is the damage still to come on enemies already seen
  for (const h of hits) left.set(h.target, (left.get(h.target) ?? 0) + h.amount);
  for (const h of hits) {
    const now = fights.find(([from, to]) => h.t >= from - 1 && h.t <= to + 1);
    let pull = pulls.at(-1); const quiet = pull ? h.t - pull.to : 1e9, anew = now !== boss || (!now && quiet > 30);
    if (anew) { seen = new Set(); open = all = 0; boss = now; }
    const fresh = !seen.has(h.target);
    if (!pull || anew || (!now && fresh && open <= 0.1 * all && (quiet > APART || h.t - pull.from >= 8))) { pulls.push(pull = { from: h.t, to: h.t, amount: 0, mobs: new Map() }); all = open; }
    if (fresh) { seen.add(h.target); open += left.get(h.target); all += left.get(h.target); if (!pull.mobs.has(h.mob)) pull.mobs.set(h.mob, new Set()); pull.mobs.get(h.mob).add(h.target); }
    open -= h.amount; left.set(h.target, left.get(h.target) - h.amount); pull.to = h.t; pull.amount += h.amount;
  }
  return pulls;
}
export function buttonLog() {
  const presses = [], hits = [];
  return {
    press(t, what, stacks) { presses.push({ t, what, stacks, on: new Set(), amount: 0 }); },
    hit(t, what, target, mob, amount) { hits.push({ t, what, target, mob, amount }); },
    // Times are seconds since the run began. `buffs` holds when each of your buffs was up, by name.
    done(spec, buffs, end, bosses) {
      if (!spec.kit) return null;
      presses.sort((a, b) => a.t - b.t); hits.sort((a, b) => a.t - b.t);
      const latest = new Map(), pulls = packs(hits, bosses.map((b) => [b.killed_at - (b.fight ?? 0), b.killed_at])); let p = 0;
      for (const h of hits) {
        while (p < presses.length && presses[p].t <= h.t + 0.05) latest.set(presses[p].what, presses[p++]);
        const by = latest.get(h.what); if (by && h.t - by.t <= LANDS) { by.on.add(h.target); by.amount += h.amount; }
      }
      const names = [...new Set(presses.map((x) => x.what))], moments = {};
      const mark = (label, list, most = 1e9) => { const w = (list ?? []).map((x) => [round(x.start, 1), round(x.end ?? end, 1)]).filter(([a, b]) => b > a && b - a <= most); if (w.length) moments[label] = [...(moments[label] ?? []), ...w].sort((a, b) => a[0] - b[0]); };
      if (spec.burst) mark(spec.burst.aura, buffs.get(spec.burst.aura));
      for (const n of names) if (POTIONS.has(n)) mark('Potion', buffs.get(n)); else if (isItem(n, spec)) mark('Trinket', buffs.get(n), 60);
      return {
        cut: 2, names, presses: presses.map((x) => [round(x.t, 1), names.indexOf(x.what), x.stacks, x.on.size, Math.round(x.amount / 1000)]), moments,
        pulls: pulls.filter((x) => x.to - x.from >= 8).map((x) => ({ from: round(x.from, 1), to: round(x.to, 1), amount: Math.round(x.amount / 1000), mobs: [...x.mobs].map(([id, who]) => [id, who.size]) })),
      };
    },
  };
}
