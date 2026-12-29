import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gearLevel, isItem, packs, meleeLog, meleeUptime } from './coach.mjs';
import { fields, readLog, SPECS, timeOf, buildOf } from './parser.mjs';
import { codeOf, scramble } from './party.mjs';

const ME = 'Player-1-A,"Testy-Realm-US",0x511,0x80000000', PAL = 'Player-1-B,"Other-Realm-US",0x512,0x80000000', MOB = 'Creature-0-1,"Mob, the Big",0xa48,0x80000000';
const at = (s) => { const m = Math.floor(s / 60); return `12/24/2026 14:${String(m).padStart(2, '0')}:${(s % 60).toFixed(3).padStart(6, '0')}-7`; };
const hit = (s, amount = 1000) => `${at(s)}  SPELL_DAMAGE,${ME},${MOB},1,"Zap",0x8,${Array(19).fill(0).join(',')},${amount},${amount},-1,8,0,0,0,nil,nil,nil,ST`;
const cast = (s, name) => `${at(s)}  SPELL_CAST_SUCCESS,${ME},${MOB},1,"${name}",0x8`;
const mw = (s, ev, extra = '') => `${at(s)}  ${ev},${ME},${ME},344179,"Maelstrom Weapon",0x1,BUFF${extra}`;
const info = (s) => `${at(s)}  COMBATANT_INFO,Player-1-A,0,1,2,3,263,[(1,2,3)]`;
async function run(lines) { const f = path.join(mkdtempSync(path.join(tmpdir(), 'wc-')), 'log.txt'); writeFileSync(f, lines.join('\r\n') + '\r\n'); const out = []; for await (const r of readLog(f)) out.push(r); return out; }

test('commas inside names do not split fields', () => assert.deepEqual(fields('A,"b, c",3'), ['A', 'b, c', '3']));
test('times use the offset in the log', () => assert.equal(new Date(timeOf('8/26/2026 05:31:55.097-6')).toISOString(), '2026-08-26T11:31:55.097Z'));

test('a finished key', async () => {
  const lines = [`${at(0)}  CHALLENGE_MODE_START,"Murder Row",2813,587,14,[10,9]`, info(0)];
  for (let s = 0; s < 200; s++) lines.push(hit(s), cast(s, 'Stormstrike'));
  lines.push(cast(5, 'Ascendance'), mw(10, 'SPELL_AURA_APPLIED'), mw(10, 'SPELL_AURA_APPLIED_DOSE', ',10'), mw(10, 'SPELL_AURA_REFRESH'), mw(11, 'SPELL_AURA_REFRESH'), mw(12, 'SPELL_AURA_REFRESH'));
  lines.push(`${at(100)}  UNIT_DIED,0000,nil,0x80000000,0x80000000,${PAL},0`, `${at(1500)}  CHALLENGE_MODE_END,2813,1,14,1500000,404.7,3157.2`);
  const [r, ...more] = await run(lines);
  assert.equal(more.length, 0); assert.equal(r.character, 'Testy'); assert.equal(r.result, 'Timed'); assert.equal(r.spec_id, 263); assert.equal(r.rating, 3157);
  assert.equal(r.resource_wasted, 50); assert.equal(r.active, 100); assert.equal(r.group_deaths, 1); assert.deepEqual(r.cooldowns, [{ ability: 'Ascendance', used: 1, possible: 2 }]);
});
test('a key over the timer', async () => {
  const [r] = await run([`${at(0)}  CHALLENGE_MODE_START,"Murder Row",2813,587,14,[]`, cast(1, 'Zap'), hit(1), `${at(2100)}  CHALLENGE_MODE_END,2813,1,14,2100000,300,3000`]);
  assert.equal(r.result, 'Over time');
});
test('raid wipes and kills count, old raids do not', async () => {
  const pull = (s, inst, ok) => [`${at(s)}  ENCOUNTER_START,3492,"Ula'tek",15,20,${inst}`, cast(s + 1, 'Zap'), hit(s + 1), `${at(s + 60)}  ENCOUNTER_END,3492,"Ula'tek",15,20,${ok},60000`];
  const out = await run([...pull(0, 3004, 0), ...pull(100, 3004, 1), ...pull(200, 2522, 1)]);
  assert.deepEqual(out.map((r) => [r.mode, r.result, r.level]), [['raid', 'Wipe', 15], ['raid', 'Kill', 15]]);
});

const buff = (s, on, name) => `${at(s)}  SPELL_AURA_${on ? 'APPLIED' : 'REMOVED'},${ME},${ME},9,"${name}",0x1,BUFF`;
// A hit on you: health is logged after the hit.
const ouch = (s, amount, left, max = 1000) => `${at(s)}  SPELL_DAMAGE,${MOB},${ME},7,"Smash",0x1,Player-1-A,0,${left},${max},${Array(15).fill(0).join(',')},${amount},${amount},-1,8,0,0,0,nil,nil,nil,ST`;
const key = (lines) => run([`${at(0)}  CHALLENGE_MODE_START,"Murder Row",2813,587,14,[]`, info(0), ...lines, `${at(1500)}  CHALLENGE_MODE_END,2813,1,14,1500000,404.7,3157.2`]);

test('a burst window counts strikes, not the spells they fire for free', async () => {
  const lines = [cast(10, 'Ascendance'), buff(10, true, 'Ascendance')];
  for (let i = 1; i <= 10; i++) lines.push(cast(10 + i, 'Windstrike'), cast(10 + i, 'Lightning Bolt'));
  lines.push(cast(21, 'Voltaic Blaze'), cast(22, 'Ghost Wolf'), cast(23, 'Windstrike'), cast(23.2, 'Wind Shear'), cast(24, 'Crash Lightning'), buff(25, false, 'Ascendance'));
  const [r] = await key(lines);
  assert.deepEqual(r.coach.burst, { windows: 1, short: 0, full: 1, strikes: 12, presses: 14, idle: 0, other: { 'Ghost Wolf': 1 } });
});
test('spenders count as full only at the cap, and free casts are left out', async () => {
  const [r] = await key([mw(1, 'SPELL_AURA_APPLIED'), mw(2, 'SPELL_AURA_APPLIED_DOSE', ',10'), cast(3, 'Tempest'), mw(3, 'SPELL_AURA_REMOVED'), cast(4, 'Chain Lightning'), mw(5, 'SPELL_AURA_APPLIED_DOSE', ',6'), mw(6, 'SPELL_AURA_REMOVED'), cast(6.05, 'Lightning Bolt')]);
  assert.deepEqual(r.coach.spend, { casts: 2, full: 1 });
});
test('a death says how fast it was and what was ready', async () => {
  const die = (s) => `${at(s)}  UNIT_DIED,0000,nil,0x80000000,0x80000000,${ME},0`;
  const [r] = await key([cast(1, 'Astral Shift'), buff(20, true, 'Overflowing Maelstrom'), ouch(30, 100, 900), ouch(34, 500, 400), ouch(35, 400, 0), die(35), ouch(200, 1000, 0), die(200)]);
  const [slow, fast] = r.death_log;
  assert.equal(slow.fell_in, 1); assert.equal(slow.last_hit_from, 40); assert.equal(slow.heal_ready, true); assert.equal(slow.defensives[0].state, 'recharging');
  assert.equal(fast.fell_in, 0); assert.equal(fast.last_hit_from, 100); assert.equal(fast.defensives[0].state, 'ready');
  assert.deepEqual(slow.taken, [{ what: 'Smash', share: 100 }]);
});

test('item level skips the shirt and tabard and counts a two-hander twice', () => {
  const gear = Array(18).fill(300); gear[3] = 1; gear[17] = 1;
  assert.equal(gearLevel(gear), 300); gear[16] = 0; gear[15] = 316; assert.equal(gearLevel(gear), 302); assert.equal(gearLevel([1, 2]), null);
});

test('the timeline counts different enemies every 5 seconds', async () => {
  const other = hit(6, 500).replace('Creature-0-1', 'Creature-0-2');
  const [r] = await key([hit(1), hit(2), hit(6), other, cast(7, 'Ascendance')]);
  assert.deepEqual(r.timeline.enemies.slice(0, 3), [1, 2, 0]); assert.deepEqual(r.timeline.damage.slice(0, 2), [2, 2]); assert.deepEqual(r.timeline.marks, [7]); assert.equal(r.timeline.enemies.length, 300);
  assert.deepEqual(r.damage, [{ what: 'Zap', ids: [1], amount: 3500 }]);
});

test('a melee death right after the tank dies is told apart, until the tank is back up', async () => {
  const TANK = 'Player-1-T,"Shield-Realm-US",0x512,0x80000000', dead = (s, who) => `${at(s)}  UNIT_DIED,0000,nil,0x80000000,0x80000000,${who},0`;
  const tank = info(0).replace(/Player-1-[A-Z]/, 'Player-1-T').replace(/,263,\[/, ',66,[');
  const [r] = await key([tank, cast(1, 'Stormstrike'), ouch(29, 1000, 0), dead(30, TANK), dead(34, ME), `${at(60)}  SPELL_RESURRECT,${ME},${TANK},20484,"Rebirth",0x8`, ouch(100, 1000, 0), dead(100, ME), dead(200, TANK), `${at(230)}  SPELL_CAST_SUCCESS,${TANK},${MOB},1,"Taunt",0x1`, dead(231, ME)]);
  assert.deepEqual(r.death_log.map((d) => d.tank_down), [4, null, null]);
});
test('casts the group stopped are remembered, and whether your interrupt was ready', async () => {
  const starts = (s, spell) => `${at(s)}  SPELL_CAST_START,${MOB},0000000000000000,nil,0x80000000,0x80000000,7,"${spell}",0x1`, die = (s) => `${at(s)}  UNIT_DIED,0000,nil,0x80000000,0x80000000,${ME},0`;
  const [r] = await key([`${at(5)}  SPELL_INTERRUPT,${ME},${MOB},57994,"Wind Shear",0x8,7,"Smash",4`, cast(20, 'Wind Shear'), starts(25, 'Smash'), ouch(27, 1000, 0), die(27), starts(60, 'Smash'), ouch(62, 1000, 0), die(62)]);
  assert.deepEqual(r.coach.stopped, ['Smash']); assert.deepEqual(r.death_log.map((d) => d.kick_ready), [false, true]);
});
test('the group is remembered, a pet\'s interrupt is its owner\'s, and names are scrambled before sending', async () => {
  const PET = 'Pet-0-1,"Rex",0x1112,0x80000000', other = info(0).replace('Player-1-A', 'Player-1-B').replace(',263,[', ',266,['), says = (who, spell) => `SPELL_CAST_SUCCESS,${who},${MOB},1,"${spell}",0x8`;
  const [r] = await key([other, cast(1, 'Zap'), `${at(2)}  ${says(PAL, 'Bolt')}`, `${at(3)}  ${says(PET, 'Spell Lock')},Pet-0-1,Player-1-B`, `${at(3)}  SPELL_INTERRUPT,${PET},${MOB},19647,"Spell Lock",0x20,7,"Smash",4`, `${at(9)}  UNIT_DIED,0000,nil,0x80000000,0x80000000,${PAL},0`]);
  assert.deepEqual(r.party, [{ guid: 'Player-1-B', name: 'Other', realm: 'Realm', spec_id: 266, deaths: 1, kicks: 1 }]); assert.equal(r.kicks, 0);
  const sent = scramble(r.party, 'token'), text = JSON.stringify({ ...r, party: sent });
  assert.ok(!text.includes('Other') && !text.includes('Player-1-B'), 'no other player is named'); assert.equal(sent[0].n, codeOf('oTHER', 'token')); assert.notEqual(sent[0].n, codeOf('Other', 'another'));
});
test('every press knows its stacks, enemies and damage, and hits group into pulls', async () => {
  const many = Array.from({ length: 10 }, (_, i) => hit(20 + i)), [r] = await key([buff(10, true, 'Ascendance'), cast(20, 'Zap'), ...many, buff(25, false, 'Ascendance'), cast(60, 'Some Trinket'), hit(60, 5000)]);
  const b = r.buttons, press = b.presses.find((p) => b.names[p[1]] === 'Zap');
  assert.deepEqual(press.slice(2), [0, 1, 2]); // hits more than 1.2 seconds later aren't this press
  assert.deepEqual(b.moments, { Ascendance: [[10, 25]] }); assert.equal(b.pulls.length, 1); assert.equal(b.pulls[0].amount, 10); assert.ok(isItem('Some Trinket', SPECS[263]) && !isItem('Stormstrike', SPECS[263]) && !isItem('Liquid Luster', SPECS[263]));
});
test('a raid after a key you walked out of still counts', async () => {
  const boss = (s) => [`${at(s)}  ENCOUNTER_START,3492,"Ula'tek",15,20,3004`, cast(s + 1, 'Zap'), hit(s + 1), `${at(s + 60)}  ENCOUNTER_END,3492,"Ula'tek",15,20,1,60000`];
  const out = await run([`${at(0)}  CHALLENGE_MODE_START,"Murder Row",2813,587,14,[]`, info(0), cast(1, 'Zap'), hit(1), hit(150), ...boss(600)]);
  assert.deepEqual(out.map((r) => [r.mode, r.result, r.bosses.length]), [['mplus', 'Not finished', 0], ['raid', 'Kill', 0]]);
});
test('a trinket pressed with the burst shows up and costs no turn', async () => {
  const [r] = await key([cast(10, 'Ascendance'), buff(10, true, 'Ascendance'), cast(10.3, 'Empowering Venom'), buff(10.3, true, 'Empowering Venom'), ...Array.from({ length: 12 }, (_, i) => cast(11.2 + i * 1.1, 'Windstrike')), hit(12), hit(24), buff(25, false, 'Ascendance'), buff(25.3, false, 'Empowering Venom')]);
  assert.deepEqual(r.buttons.moments.Trinket, [[10.3, 25.3]]); assert.equal(r.coach.burst.presses, 12); assert.deepEqual(r.coach.burst.other, {});
});
test('chained packs are cut apart, and a boss stays one pull with its adds', () => {
  const beat = (target, from, to, amount = 100) => Array.from({ length: to - from + 1 }, (_, i) => ({ t: from + i, target, mob: target[0].charCodeAt(0), amount }));
  const hits = [...beat('a1', 0, 20), ...beat('a2', 0, 21), ...beat('b1', 21, 40), ...beat('b2', 30, 41), ...beat('c1', 50, 100, 1000), ...beat('d1', 60, 65), ...beat('d2', 98, 100), ...beat('e1', 102, 115)].sort((x, y) => x.t - y.t);
  const cut = packs(hits, [[50, 100]]); assert.deepEqual(cut.map((p) => [p.from, p.to, [...p.mobs.values()].reduce((n, w) => n + w.size, 0)]), [[0, 21, 2], [21, 41, 2], [50, 100, 3], [102, 115, 1]]);
  assert.equal(cut.reduce((n, p) => n + p.amount, 0), hits.reduce((n, h) => n + h.amount, 0));
});

test('melee uptime counts long gaps, reads Ascendance hits, skips time dead, and follows the others in the group', () => {
  const log = meleeLog(), every = (g, from, to, by) => { for (let t = from; t <= to; t += by) log.swing(g, t); };
  every('me', 0, 100, 1); every('me', 120, 200, 1); every('arms', 0, 200, 3); // 20 seconds away from the pack. The slow two-hander never left.
  const m = meleeUptime(log, 'me', [[0, 200]], [['Boss', 100, 200]], [[71, 'arms'], [70, 'absent']]);
  assert.deepEqual([m.up, m.boss, m.trash], [91, 81, 100]); assert.deepEqual(m.others, []); // 67 swings are too few to go by
  every('arms', 201, 400, 3); assert.deepEqual(meleeUptime(log, 'me', [[0, 200]], [['Boss', 100, 200]], [[71, 'arms']]).bosses, [['Boss', 81, [100]]]);
  log.died('me', 200); log.acted('me', 260); every('me', 262, 300, 1); assert.deepEqual(log.during('me', [[190, 300]]), { all: 50, out: 0 });
});
test('swings, misses and Windlash all count as melee uptime', async () => {
  const swing = (s) => `${at(s)}  SWING_MISSED,${ME},${MOB},DODGE,nil`, lash = (s) => hit(s).replace('"Zap"', '"Windlash"'), n = (from, f) => Array.from({ length: 60 }, (_, i) => f(from + i));
  const [r] = await key([cast(1, 'Zap'), ...n(10, swing), ...n(10, (s) => hit(s).replace('Player-1-A', 'Player-1-B')), ...n(70, lash), ...n(130, (s) => hit(s)).slice(0, 30)]);
  assert.ok(r.coach.melee.up > 78 && r.coach.melee.up < 86, `${r.coach.melee.up}`); // the last 30 of 150 seconds are spells only
});

test('stats, talents and gear come out of the line written when a key begins', () => {
  const b = buildOf('12/28/2026 17:08:39.188-7  COMBATANT_INFO,Player-1-A,0,270,2926,50956,637,0,0,0,0,1181,1181,1181,0,72,1620,1620,1620,167,1210,16,16,16,1629,263,[(103642,101799,1),(80950,101814,2)],(0,0,0,0),[(271483,334,(8017,0,0),(6652,12854),(240967,295)),(251234,341,(),(41,13668),(240900,295,240901,295)),(0,0,(),(),())],[Player-1-A,1235108,1],2,0,0,0');
  assert.deepEqual(b.stats, { main: 2926, crit: 1181, haste: 1620, mastery: 1210, versatility: 16 });
  assert.deepEqual(b.talents, [[101799, 1], [101814, 2]]);
  assert.deepEqual(b.gear, [[0, 271483, 334, 8017, [240967]], [1, 251234, 341, 0, [240900, 240901]]]);
  assert.equal(buildOf(''), null);
});
