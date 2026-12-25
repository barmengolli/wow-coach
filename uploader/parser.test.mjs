import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fields, readLog, timeOf } from './parser.mjs';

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
  assert.ok(!JSON.stringify(r).includes('Other'), 'no other player is named');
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
