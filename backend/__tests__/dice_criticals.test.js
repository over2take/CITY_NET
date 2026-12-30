/**
 * A critical from the damage's own dice (approved mockup docs/mockups/rolls-that-change-things.html, part 3, all A, 2026-12-29): enough of them
 * showing their highest face, and the damage does more, past the armor or into it; beside the critical made on the HIT; at the table, sent by the
 * GM, waiting for APPLY, and in TRY IT.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'module';
import { get } from './helpers/testDb.js';
import { until } from './helpers/until.js';
import { makeTable, TROLL } from './helpers/rollTable.js';

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { criticalFromDice, diceCriticalOf } = require_('../systemBuilder/diceCriticals');
const { damageTaken, takenWords, seenBy } = require_('../systemBuilder/damageTaken');
const { guardOf } = require_('../systemBuilder/armorTakes');
const { rollGear } = require_('../systemBuilder/gearRolls');
const { withHouseRules } = require_('../systemBuilder/houseRules');
const { hitBack } = require_('../systemBuilder/tryHits');
const { trySheet } = require_('../systemBuilder/trySheet');

const ID = 'sys_00000000000000fe';
const INJURY = 'The GM rolls on the injury table';
const ON = { on: true, many: 2, adds: '5', says: INJURY };
const ARMOR = { is: 'armor.plate', wears: 'crit', soak: 'shield.left' };
const SYSTEM = {
  format: 1, name: 'Gore', core: { health: { model: 'pool' } },
  stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'might', label: 'Might' }] }],
  house_rules: [{ id: 'gore', name: 'GORE', starts: true }],
  damage: { types: { fire: {}, cold: {} }, critical: { is: 'face', at: '20', does: 'twice' }, armor: ARMOR, dice_critical: ON },
  items: {
    types: [
      { id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'heal', label: 'HEALING', kind: 'heal' }] },
      { id: 'armor', label: 'ARMOR', one: 'Armor', columns: [{ id: 'plate', label: 'PLATE', kind: 'count', button: 'ABLATE' }] },
      { id: 'shield', label: 'SHIELDS', one: 'Shield', columns: [{ id: 'left', label: 'SHIELD', kind: 'count', button: 'USE' }] },
    ],
    list: [{ id: 'rifle', label: 'Rifle', type: 'weapons', values: { hit: '1d20 + 99', damage: '4d6', heal: '4d6' } }, { id: 'vest', label: 'Vest', type: 'armor', values: { plate: 40 } }],
  },
};
const copy = (fn = () => {}) => { const s = JSON.parse(JSON.stringify(SYSTEM)); fn(s); return s; };
const line = (name, more = {}) => ({ name, qty: 1, carry: 'readied', ...more });
const SHEET = { might: 3, inventory: JSON.stringify([line('Rifle'), line('Vest')]), _worn: { vest: { worn: true } } };
/** Dice that come up as told, each a d6's face. */
const faces = (...list) => { let i = 0; return () => { const v = list[i % list.length]; i += 1; return (v - 1) / 6 + 0.01; }; };
const damage = (definition, rng, more = {}) => rollGear(definition, SHEET, 0, 'damage', { rng, who: 'KES', ...more });

describe('the definition', () => {
  const said = (dice_critical, more = () => {}) => checkDefinition(copy((s) => { s.damage.dice_critical = dice_critical; more(s); })).problems.map((p) => `${p.where}: ${p.message}`);
  it('is taken as written, and says what a blank one is', () => {
    expect(said(ON)).toEqual([]);
    expect(said({ on: true, many: 1, face: 5, adds: '1d6 + @might', armor: 'stops', says: 'x', only_with: 'gore' })).toEqual([]);
    expect(diceCriticalOf(copy((s) => { s.damage.dice_critical = { on: true }; }))).toEqual({ many: 2, face: null, adds: null, past: true, says: null });
  });
  it('is nothing while it is off, or its house rule is', () => {
    expect(diceCriticalOf(copy((s) => { s.damage.dice_critical = { ...ON, on: false }; }))).toBe(null);
    expect(diceCriticalOf(copy((s) => { delete s.damage.dice_critical; }))).toBe(null);
    const ruled = copy((s) => { s.damage.dice_critical.only_with = 'gore'; });
    expect(diceCriticalOf(withHouseRules(ruled, new Set()))).toBe(null);
    expect(diceCriticalOf(withHouseRules(ruled, new Set(['gore'])))).toMatchObject({ many: 2 });
    expect(withHouseRules(ruled, new Set()).damage.critical).toEqual(SYSTEM.damage.critical);
  });
  it.each([
    [5, 'Must say when'], [{ x: 1 }, 'x: Not part'], [{ on: 'yes' }, 'on: true or false'], [{ many: 0 }, 'many: A whole number from 1 to 20'], [{ many: 21 }, 'many: A whole'],
    [{ face: 0 }, 'face: A whole number from 1 to 100'], [{ face: 101 }, 'face: A whole'], [{ armor: 'no' }, 'armor: stops'], [{ says: 'x'.repeat(201) }, 'says: Words'], [{ says: 5 }, 'says: Words'],
    [{ adds: 5 }, 'adds: How much'], [{ adds: '1 +'.padEnd(201, ' 1') }, 'adds: How much'], [{ adds: '@nobody' }, 'adds: @nobody'], [{ only_with: 'nope' }, 'only_with: Not one'],
  ])('refuses %j', (c, words) => { expect(said(c).join('\n')).toContain(words); });
});

describe('the dice', () => {
  it('two showing their highest face add it, once, said on its line', () => {
    const made = damage(SYSTEM, faces(6, 1, 6, 2));
    expect(made.history).toBe(`KES rolled Rifle DAMAGE 4d6 [(6, 1, 6, 2) = 15] · CRITICAL, 2 DICE: 5 MORE = 20 · ${INJURY}`);
    expect(made).toMatchObject({ value: 20, add: 5, parts: [{ value: 15, critical: true }, { value: 5, past: true, critical: true }] });
    expect(damage(SYSTEM, faces(6)).value).toBe(29);
    const stops = copy((s) => { s.damage.dice_critical.armor = 'stops'; });
    expect(damage(stops, faces(6, 1, 6, 2)).parts).toEqual([{ value: 15, critical: true, label: null, type: null }, { value: 5, critical: true, label: null, type: null }]);
  });
  it('one alone doesn\'t; a DAMAGE is then as ever', () => {
    const made = damage(SYSTEM, faces(6, 1, 5, 2));
    expect([made.value, made.parts, made.history]).toEqual([14, undefined, 'KES rolled Rifle DAMAGE 4d6 [(6, 1, 5, 2) = 14]']);
  });
  it('a number or more, of dice of any size together, each its own highest where none is said', () => {
    const of = (c, dice) => criticalFromDice(copy((s) => { s.damage.dice_critical = { ...ON, ...c }; }), dice, 10, { values: {}, names: { known: () => false }, rng: () => 0 });
    expect(of({}, [{ sides: 6, rolls: [6] }, { sides: 8, rolls: [8] }])).not.toBe(null);
    expect(of({}, [{ sides: 6, rolls: [6] }, { sides: 8, rolls: [6, 7] }])).toBe(null);
    expect(of({ face: 5 }, [{ sides: 8, rolls: [5, 6] }])).not.toBe(null);
    expect(of({ face: 5 }, [{ sides: 8, rolls: [5, 4] }])).toBe(null);
    expect(of({ many: 1, adds: undefined, says: undefined }, [{ sides: 6, rolls: [6] }])).toEqual({ value: 0, dice: [], past: true, words: ['CRITICAL, 1 DIE'] });
  });
  it('adds dice, or a formula read on whoever rolls', () => {
    const more = copy((s) => { s.damage.dice_critical = { ...ON, adds: '1d6 + @might', says: undefined }; });
    const made = damage(more, faces(6, 6, 1, 1, 4));
    expect(made.history).toMatch(/= 14\] · CRITICAL, 2 DICE: 7 MORE \(1d6 \+ @might\) = 21$/);
    expect([made.value, made.add, made.dice.length]).toEqual([21, 3, 2]);
  });
  it('each part of a typed one, what it adds with no type of its own', () => {
    const typed = copy((s) => { s.items.list[0].values.damage = '2d6 fire + 2d6 cold'; });
    const made = damage(typed, faces(6, 1, 6, 1));
    expect(made.parts.map(({ value, type, past }) => [value, type, past])).toEqual([[7, 'fire', undefined], [7, 'cold', undefined], [5, null, true]]);
  });
  it('beside a critical HIT\'s: every die of it counts, and both are said', () => {
    const made = damage(SYSTEM, faces(6, 1, 1, 1, 6, 1, 1, 1), { critical: 'twice' });
    expect(made.history).toMatch(/CRITICAL DAMAGE \(DICE TWICE\).*· CRITICAL, 2 DICE: 5 MORE = 23/);
  });
  it('never of a HEALING', () => {
    expect(rollGear(SYSTEM, SHEET, 0, 'heal', { rng: faces(6), who: 'KES' })).toMatchObject({ value: 24 });
  });
});

describe('against armor', () => {
  const guard = (armor = {}, inventory = [line('Vest')]) => guardOf(copy((s) => { s.damage.armor = { ...ARMOR, wears: undefined, ...armor }; }), { ...SHEET, inventory: JSON.stringify(inventory) }, { critical: true });
  const take = (parts, g) => damageTaken(parts, {}, { worksOut: {}, workOut: true }, g);
  const parts = [{ value: 15 }, { value: 5, past: true }];
  it('lands past it, said so, whatever it stops', () => {
    const taken = take(parts, guard());
    expect([taken.rolled, taken.taken]).toEqual([20, 5]);
    expect(takenWords('Guard', taken)).toBe('GUARD · ARMOR STOPS 15 (UP TO 40) · 5 PAST ARMOR · TAKES 5 OF 20');
    // Players who don't know its armor hear nothing of either.
    expect(takenWords('Guard', seenBy(taken, {}).taken, { total: false })).toBe('GUARD');
  });
  it('stopped too, where the game says so', () => {
    expect(take([{ value: 15 }, { value: 5 }], guard()).taken).toBe(0);
  });
  it('nor does what soaks first take it, and it wears nothing down by getting through', () => {
    const shielded = copy((s) => { s.damage.armor = { ...ARMOR, wears: 'through', by: 1 }; s.items.list.push({ id: 'panel', label: 'Panel', type: 'shield', values: { left: 30 } }); });
    const g = guardOf(shielded, { inventory: JSON.stringify([line('Panel'), line('Vest')]), _worn: { panel: { worn: true }, vest: { worn: true } } });
    const taken = take(parts, g);
    expect([taken.taken, taken.spend]).toEqual([5, [{ item: 'panel', column: 'left', by: 15 }]]);
    const alone = take(parts, guardOf(shielded, { inventory: JSON.stringify([line('Vest')]), _worn: { vest: { worn: true } } }));
    expect(alone.spend).toEqual([]);
  });
});

let t;
// Every die counts, so each DAMAGE is one: 4d6 and 5 past the armor. Its HIT on a d2, so never a critical of its own.
const SURE = (fn = () => {}) => copy((s) => { s.damage.dice_critical.face = 1; Object.assign(s.items.list[0].values, { hit: '1d2 + 99', damage: '4d6' }); fn(s); });
const setUp = async (how = {}) => { t = await makeTable({ id: ID, system: SURE(), sheet: SHEET, ...how }); return t; };
afterEach(async () => { if (t) await t.close(); t = null; });
const attack = async (targetId) => {
  await t.aim(t.kes, targetId);
  await t.rolls({ gear: { line: 0, column: 'hit' } });
  return t.rolls({ gear: { line: 0, column: 'damage' } });
};
const hp = async (token) => (await t.tokenNow(token)).hp_current;

describe('at the table', () => {
  it('its target takes what it adds past the armor, which wears down as on any critical', async () => {
    await setUp({ settings: { hit_totals_gm_only: '0' } });
    const { gm } = await attack(TROLL);
    expect(gm.historyString).toMatch(/· CRITICAL, 4 DICE: 5 MORE = \d+ · The GM rolls on the injury table .*TROLL · ARMOR STOPS \d+ \(UP TO 40\) · 5 PAST ARMOR .*TAKES 5 OF \d+ · PLATE WEARS DOWN 40 → 39/);
    await until(async () => await hp(TROLL) === 15, { label: 'the hit taken' });
  });
  it('kept for APPLY, and applied the same', async () => {
    await setUp({ settings: { apply_damage: 'confirm' } });
    await attack(TROLL);
    const waiting = await get(t.db, 'SELECT * FROM waiting_hits');
    expect(waiting.taken).toBe(5);
    await t.heardAfter(() => new Promise((ok) => t.gm.handlers.waitingHitAct({ locationId: TROLL, act: 'apply', hitId: waiting.id }, ok)));
    expect(await hp(TROLL)).toBe(15);
  });
  it('sent by the GM, the same', async () => {
    await setUp();
    const { gm } = await t.rolls({ gear: { line: 0, column: 'damage' } });
    const kept = await get(t.db, 'SELECT * FROM sendable_rolls ORDER BY roll_id DESC');
    expect(JSON.parse(kept.parts).at(-1)).toMatchObject({ value: 5, past: true });
    expect(gm.total).toBe(kept.total);
    await t.heardAfter(() => new Promise((ok) => t.gm.handlers.sendRoll({ rollId: kept.roll_id, targets: [{ locationId: TROLL }] }, ok)));
    expect(await hp(TROLL)).toBe(15);
  });
});

describe('TRY IT', () => {
  it('an attack\'s parts go on to who it hits as the table\'s do', () => {
    const { made } = trySheet(SYSTEM, { sheet: { name: 'Kes', ...SHEET }, action: { act: 'gear', line: 0, column: 'damage' } }, { rng: faces(6, 1, 6, 2) });
    expect(made.parts).toEqual([{ value: 15, critical: true }, { value: 5, critical: true, past: true }]);
    const taken = trySheet(SYSTEM, { sheet: { name: 'Kes', ...SHEET }, action: { act: 'taken', parts: made.parts } }, { rng: faces(1) });
    expect(taken.hit.taken).toBe(5);
    expect(JSON.stringify(taken.hit)).toContain('PLATE WEARS DOWN 40 → 39');
  });
  it('and IT HITS BACK\'s, on the character\'s armor', () => {
    const attack = { name: 'Orc', toHit: 50, damage: '4d6', guard: 10, apply: 'auto' };
    const back = hitBack(copy((s) => { s.damage.critical = undefined; }), SHEET, { attack, who: 'Kes', rng: faces(6) });
    expect(back.rolls[1].line).toMatch(/= 24\] · CRITICAL, 4 DICE: 5 MORE = 29 · The GM rolls on the injury table → KES · ARMOR STOPS 24 \(UP TO 40\) · 5 PAST ARMOR · TAKES 5 OF 29/);
    expect([back.taken, back.rolls[1].value]).toEqual([5, 29]);
  });
});
