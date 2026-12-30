/**
 * What reads a token's hit points reads what it has (approved mockup docs/mockups/rolls-that-change-things.html, part 1, 2026-12-29): a penalty
 * while under half is on for one who is hurt and off for one who isn't, in a check, a HIT, a DAMAGE and on the sheet, a player's or an NPC's,
 * at the table and in TRY IT; and nothing of the token is ever kept on the sheet.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'module';
import { until } from './helpers/until.js';
import { makeTable, KES, TROLL } from './helpers/rollTable.js';

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const runtime = require_('../systemBuilder/runtime');
const { trySheet } = require_('../systemBuilder/trySheet');
const { shownWith, numbersIn, readsHealth, unhurt } = require_('../sheets/tokenNumbers');
const { noticeHealth } = require_('../tokens/dyingTable');

const ID = 'sys_00000000000000fc';
const SYSTEM = {
  format: 1, name: 'Hurting', core: { health: { model: 'pool' } },
  stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'con', label: 'Con' }] }],
  derived: [{ id: 'wounded', label: 'Wounded', formula: 'if(@hp <= @hp_max / 2, 0 - 2, 0)' }],
  rolls: [{ id: 'check', label: 'Check', by: ['con'], dice: [{ count: '1', sides: 2 }], add: '@this * 10 + @wounded' }],
  choices: [{ id: 'paths', one: 'Path', many: 'Paths', options: [{ id: 'bold', label: 'Bold', features: [{ id: 'grit', label: 'Grit', uses: { count: '9', refill: 'long_rest' }, healing: { dice: '@hp_max - @hp' } }] }] }],
  items: { types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
    list: [{ id: 'club', label: 'Club', type: 'weapons', values: { hit: '50 + @wounded', damage: '20 + @wounded' } }] },
};
const SHEET = { con: 1, inventory: JSON.stringify([{ name: 'Club', qty: 1, carry: 'readied' }]), _choices: { paths: [{ option: 'bold' }] } };
const change = (fn) => { const s = JSON.parse(JSON.stringify(SYSTEM)); fn(s); return s; };

let t;
const setUp = async (how = {}) => { t = await makeTable({ id: ID, system: SYSTEM, sheet: SHEET, ...how }); return t; };
afterEach(async () => { if (t) await t.close(); t = null; });

const check = async (who) => (await t.rolls({ fieldId: 'con', ...(who === TROLL ? { location_id: TROLL } : {}) }, who === TROLL ? t.gm : t.kes)).gm.total;
const club = async (who, column) => (await t.rolls({ gear: { line: 0, column }, ...(who === TROLL ? { location_id: TROLL } : {}) }, who === TROLL ? t.gm : t.kes)).gm.total;

describe.each([['a player', KES], ['an NPC', TROLL]])('%s at the table', (_, who) => {
  it('is rolled for as hurt only while they are', async () => {
    await setUp();
    expect([11, 12]).toContain(await check(who));
    expect([await club(who, 'hit'), await club(who, 'damage')]).toEqual([50, 20]);
    await t.hurt(who, 10);
    expect([9, 10]).toContain(await check(who));
    expect([await club(who, 'hit'), await club(who, 'damage')]).toEqual([48, 18]);
    const kept = await t.sheetNow(who === KES ? t.kesSheet : t.trollSheet);
    expect(Object.keys(kept).filter((k) => ['hp', 'hp_max', '_own_numbers', '_hp_temp'].includes(k))).toEqual([]);
  });
  it('heals by what they are missing, and keeps none of it on the sheet', async () => {
    await setUp();
    await t.hurt(who, 13);
    const asked = { kind: 'heal', feature: 'grit', ...(who === TROLL ? { npc_id: t.trollSheet, location_id: TROLL } : {}) };
    const said = await t.heardAfter(async () => (who === TROLL ? t.gm : t.kes).handlers.choicesAction(asked));
    expect(said.gm.total).toBe(7);
    const kept = await t.sheetNow(who === KES ? t.kesSheet : t.trollSheet);
    expect(Object.keys(kept).filter((k) => ['hp', 'hp_max', '_own_numbers'].includes(k))).toEqual([]);
    expect(kept.wounded).toBe(-2);
  });
});

describe('what is typed on a weapon', () => {
  it('reads them too, on its line and while it is typed', async () => {
    const plain = change((s) => { s.derived = []; s.rolls[0].add = '@this'; s.choices = []; s.items.list[0].values = { hit: '50', damage: '20' }; });
    await setUp({ system: plain, sheet: { con: 1, inventory: JSON.stringify([{ name: 'Club', type: 'weapons', qty: 1, carry: 'readied', values: { damage: '@hp' } }]) } });
    await t.hurt(KES, 7);
    expect(await club(KES, 'damage')).toBe(7);
    const read = await new Promise((ok) => t.kes.handlers.readGearDice({ text: '@hp + 1' }, ok));
    expect(JSON.stringify(read)).toContain('8');
  });
});

describe('the sheet as it is shown', () => {
  it('is worked out with its token\'s, and with none as unhurt where the most can be told', async () => {
    await setUp();
    const data = await t.sheetNow();
    const shown = (token, more = {}) => { const s = shownWith(runtime, ID, { ...data, ...more }, token); return [s.wounded, s.hp ?? null, s.hp_max ?? null, '_own_numbers' in s]; };
    expect(shown({ hp_current: 20, hp_max: 20 })).toEqual([0, 20, 20, false]);
    expect(shown({ hp_current: 3, hp_max: 20 })).toEqual([-2, 3, 20, false]);
    expect(shown(null, { hp_max: 12 })).toEqual([0, null, null, false]);
    expect(shown(null)[1]).toBe(null);
  });
  it('one that nothing reads is left as it is, the very same sheet', async () => {
    await setUp({ system: change((s) => { s.derived[0].formula = '0 - 2'; s.choices = []; }), sheet: { con: 1 } });
    const data = await t.sheetNow();
    expect(numbersIn(runtime, ID, { hp_current: 3, hp_max: 20 }).wear(data)).toBe(data);
    expect(readsHealth(runtime.definitionOf(ID), runtime.meta(ID).linkedFields)).toBe(false);
  });
  it('taken off, a sheet has back what it held itself', async () => {
    await setUp();
    const worn = numbersIn(runtime, ID, { hp_current: 3, hp_max: 20, hp_temp: 4 });
    const data = { ...await t.sheetNow(), hp_max: 9 };
    const on = worn.wear(data);
    expect([on.hp, on.hp_max, on._hp_temp]).toEqual([3, 20, 4]);
    const off = worn.bare(on);
    expect([off.hp_max, 'hp' in off, '_hp_temp' in off, '_own_numbers' in off]).toEqual([9, false, false, false]);
  });
});

describe('what an attack must beat, from the sheet', () => {
  const guarded = change((s) => { s.derived.push({ id: 'guard', label: 'Guard', formula: '15 + @wounded' }); s.damage = { defense: { is: 'guard' } }; });
  it('follows their hit points as they change, each NPC\'s token its own', async () => {
    await setUp({ system: guarded });
    for (const who of [KES, TROLL]) {
      await t.hurt(who, 4);
      await noticeHealth(t.db, { runtime, locationId: who, hurt: true });
      expect((await t.tokenNow(who)).melee_ac).toBe(13);
      await t.hurt(who, 20);
      await noticeHealth(t.db, { runtime, locationId: who });
      expect((await t.tokenNow(who)).melee_ac).toBe(15);
    }
    await until(() => t.shared.some((e) => e.event === 'sheetUpdated' && e.data.username === 'kes'), { label: 'their sheet told' });
  });
});

describe('TRY IT', () => {
  const sheet = { name: 'Kes', ...SHEET };
  const tried = (action, health) => trySheet(SYSTEM, { sheet, action, health }, { rng: () => 0 });
  it.each([['roll', { act: 'roll', fieldId: 'con' }, 11, 9], ['HIT', { act: 'gear', line: 0, column: 'hit' }, 50, 48], ['DAMAGE', { act: 'gear', line: 0, column: 'damage' }, 20, 18]])('a %s reads the pretend token\'s', (_, action, well, hurt) => {
    const [a, b] = [tried(action, { current: 20, max: 20, temp: 0 }), tried(action, { current: 10, max: 20, temp: 0 })];
    expect([a.made.total, b.made.total]).toEqual([well, hurt]);
    expect([a.sheet.wounded, b.sheet.wounded]).toEqual([0, -2]);
    expect(Object.keys(b.sheet).filter((k) => ['hp', 'hp_max', '_own_numbers'].includes(k))).toEqual([]);
  });
});

describe('the builder\'s sample character', () => {
  it('is unhurt, as TRY IT\'s starts, unless its samples say', () => {
    expect(unhurt(SYSTEM, { con: 3 })).toEqual({ hp: 10, hp_max: 10, con: 3 });
    expect(unhurt(SYSTEM, { hp: 2 })).toEqual({ hp: 2, hp_max: 10 });
    expect(unhurt({ core: { health: { model: 'wounds', count: 3 } } }, {})).toEqual({ wounds: 3, wounds_max: 3 });
    const { previewFormulas } = require_('../systemBuilder/formulaPreview');
    expect(JSON.stringify(previewFormulas(SYSTEM, [{ id: 'a', text: '@wounded + 100' }]))).toContain('100');
  });
});
