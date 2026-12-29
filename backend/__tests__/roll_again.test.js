/**
 * Dice that roll again (approved mockup docs/mockups/spells-attacks-rerolls.html, parts 13 and 14, 2026-12-29): each die showing so little once
 * more, on a roll, a HIT or DAMAGE; and what a feature offers after a roll is seen, a reroll or a die added, for one of its uses. As rules, and
 * in TRY IT; at the table, roll_offers_table.test.js.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { rollField } = require_('../systemBuilder/tableRolls');
const { rollGear } = require_('../systemBuilder/gearRolls');
const { choicesShown } = require_('../systemBuilder/choices');
const { damageColumns, thrownAgain } = require_('../systemBuilder/rollAgain');
const { createLastRolls, keptRoll, takeOffer, offersShown } = require_('../systemBuilder/rollOffers');
const { trySheet } = require_('../systemBuilder/trySheet');
const { previewFormulas } = require_('../systemBuilder/formulaPreview');
const { readChoicesFile } = require_('../systemBuilder/choicesImport');
const citysys = require_('../systemBuilder/citysys');

const GAME = (changes = [], feature = {}, more = {}) => ({
  format: 1, name: 'Againfall', core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }, { id: 'nerve', label: 'Nerve' }] }],
  rolls: [
    { id: 'attack', label: 'Attack', hits: true, dice: [{ count: '1', sides: 20 }], changes: [{ id: 'advantage', label: 'Advantage', extra: { dice: 1, keep: 'highest' } }] },
    { id: 'save', label: 'Save', by: ['abilities'], dice: [{ count: '1', sides: 20 }], add: '@this', changes: [{ id: 'advantage', label: 'Advantage', extra: { dice: 1, keep: 'highest' } }] },
    { id: 'under', label: 'Under', by: ['might'], dice: [{ count: '1', sides: 20 }], against: '10', under: true },
  ],
  items: {
    types: [
      { id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'two_hands', label: 'TWO HANDS', kind: 'damage' }] },
      { id: 'bombs', label: 'BOMBS', one: 'Bomb', columns: [{ id: 'blast', label: 'BLAST', kind: 'damage' }] },
      { id: 'rope', label: 'ROPE', one: 'Rope', columns: [] }],
    list: [
      { id: 'axe', label: 'Great Axe', type: 'weapons', values: { hit: '1d20 + 7', damage: '3d6 + 4', two_hands: '2d6 + 1d4' } },
      { id: 'bow', label: 'Bow', type: 'weapons', attacks: 'ranged', values: { hit: '1d20', damage: '1d8' } },
      { id: 'flame', label: 'Flame Blade', type: 'weapons', values: { hit: '1d20', damage: '1d6 FIRE + 1d6 SLASHING' } },
      { id: 'pot', label: 'Fire Pot', type: 'bombs', values: { blast: '2d6' } }],
  },
  choices: [{ id: 'paths', one: 'Path', many: 'Paths', levelled: true, options: [{ id: 'bold', label: 'Bold', features: [
    { id: 'stubborn', label: 'Stubborn', ...(changes.length ? { changes } : {}), ...feature },
    { id: 'spare', label: 'Spare', uses: { count: '3', refill: 'long_rest' } }] }] }],
  ...more,
});
const GEAR = JSON.stringify(['Great Axe', 'Bow', 'Flame Blade', 'Fire Pot'].map((name) => ({ name, qty: 1, carry: 'readied' })));
const WREN = { name: 'Wren', might: 2, nerve: 0, _choices: { paths: [{ option: 'bold', level: 3 }] }, inventory: GEAR };
/** Dice that show these in turn, `[face, sides]`, and no more than these. */
const dice = (...faces) => { const left = [...faces]; return () => { if (!left.length) throw new Error('One die too many'); const [n, s] = left.shift(); return (n - 0.5) / s; }; };
const save = (changes, faces, more = {}, data = WREN) => rollField({ definition: GAME(changes), data, fieldId: 'might', rollId: 'save', rng: dice(...faces), who: 'Wren', ...more });
const gear = (changes, line, column, faces, more = {}, data = WREN) => rollGear(GAME(changes), data, line, column, { rng: dice(...faces), who: 'Wren', ...more });
const ONE = { roll: 'save', again: '1' };
const USES = { uses: { count: '2', refill: 'long_rest' } };

describe('checked', () => {
  const said = (c, feature, more) => checkDefinition(GAME([c], feature, more)).problems.map((p) => `${p.where.split(', ').pop()}: ${p.message}`);
  it('dice that roll again, on a roll or on DAMAGE', () => {
    for (const c of [ONE, { ...ONE, keep: 'better', if: '@this > 0' }, { damage: 'any', again: '2' }, { damage: 'melee', again: '@might', column: 'weapons', if: '@might > 1' }, { damage: 'ranged', again: '1', column: 'weapons.two_hands' }]) expect(said(c), JSON.stringify(c)).toEqual([]);
    expect(said({ ...ONE, keep: 'worse' })).toEqual(['keep: better, or nothing for the new one']);
    expect(said({ ...ONE, again: '' })).toEqual(['again: Must be formula text']);
    expect(said({ ...ONE, again: '1'.repeat(201) })).toEqual(['again: At most 200 characters']);
    expect(said({ ...ONE, again: '1 +' })).toHaveLength(1);
    expect(said({ ...ONE, again: 'has(nobody)' })).toEqual(['again: has(nobody): no option or feature is called that']);
    expect(said({ ...ONE, if: 'has(nobody)' })).toEqual(['if: has(nobody): no option or feature is called that']);
    expect(said({ ...ONE, roll: 'gone' })).toEqual(['roll: Not one of this system\'s rolls']);
    expect(said({ ...ONE, column: 'weapons' })).toEqual(['column: Not part of a reroll']);
    expect(said({ damage: 'thrown', again: '1' })).toEqual(['damage: any, melee or ranged']);
    expect(said({ damage: 'any', again: '1', column: 'weapons.hit' })).toEqual(['column: Not one of this system\'s DAMAGE columns']);
    expect(said({ damage: 'any' })).toEqual(['again: Must be formula text']);
    expect(said({ damage: 'any', again: '1', roll: 'save' })).toEqual(['roll: Not part of a reroll']);
    expect(damageColumns(GAME())).toEqual(['weapons', 'weapons.damage', 'weapons.two_hands', 'bombs', 'bombs.blast']);
  });
  it('what is offered: a reroll or dice, and always a use to spend', () => {
    for (const c of [{ roll: 'save', offer: 'again' }, { roll: 'save', offer: 'again', keep: 'better', if: '@might > 1' }, { roll: 'attack', offer: 'die', add: '1d8 + @might' }]) expect(said(c, USES), JSON.stringify(c)).toEqual([]);
    expect(said({ roll: 'save', offer: 'again' }, { spends: { feature: 'spare', count: 2 } })).toEqual([]);
    const NEEDS = 'offer: It spends a use: give the feature USES, or another\'s to spend';
    expect(said({ roll: 'save', offer: 'again' })).toEqual([NEEDS]);
    expect(said({ roll: 'save', offer: 'again' }, { spends: { feature: 'spare', upto: '3' } })).toContain('offer: It spends a set number of uses, never a slot or as many as they pick');
    expect(said({ roll: 'save', offer: 'twice' }, USES)).toEqual(['offer: again or die']);
    expect(said({ roll: 'save', offer: 'again', add: '1d4' }, USES)).toEqual(['add: Only a die added has dice']);
    expect(said({ roll: 'save', offer: 'die' }, USES)).toEqual(['add: Dice, like 1d8']);
    expect(said({ roll: 'save', offer: 'die', add: '1d8', keep: 'better' }, USES)).toEqual(['keep: Only a reroll keeps one']);
    expect(said({ roll: 'save', offer: 'die', add: `1d8 + ${'1'.repeat(200)}` }, USES)).toEqual(['add: At most 200 characters']);
    expect(said({ roll: 'save', offer: 'die', add: '1d8 + @luck' }, USES)).toHaveLength(1);
    expect(said({ roll: 'save', offer: 'again', again: '1' }, USES)).toEqual(['again: Not part of a reroll']);
  });
});

describe('a die that rolls again by itself', () => {
  it('once, the new one kept, both said; one over it left alone', () => {
    const made = save([ONE], [[1, 20], [14, 20]]);
    expect(made.historyText).toBe('Wren rolled Save (Might) [1 → 14 + 2 = 16]');
    expect(made.total).toBe(16);
    expect(save([ONE], [[1, 20], [1, 20]]).historyText).toBe('Wren rolled Save (Might) [1 → 1 + 2 = 3]');
    expect(save([ONE], [[2, 20]]).historyText).toBe('Wren rolled Save (Might) [2 + 2 = 4]');
  });
  it('THE BETTER ONE: the first where the new is worse, and low where low is good', () => {
    const FIVE = { roll: 'save', again: '5', keep: 'better' };
    expect(save([FIVE], [[4, 20], [2, 20]]).historyText).toBe('Wren rolled Save (Might) [4 over 2 + 2 = 6]');
    expect(save([FIVE], [[4, 20], [9, 20]]).historyText).toBe('Wren rolled Save (Might) [4 → 9 + 2 = 11]');
    const low = rollField({ definition: GAME([{ roll: 'under', again: '5', keep: 'better' }]), data: WREN, fieldId: 'might', rollId: 'under', rng: dice([4, 20], [9, 20]), who: 'Wren' });
    expect(low.total).toBe(4);
  });
  it('each die of a change picked, and with COUNTS AT LEAST after it', () => {
    expect(save([ONE], [[1, 20], [12, 20], [7, 20]], { chosen: ['advantage'] }).historyText).toBe('Wren rolled Save (Might) (Advantage) [(1 → 12, 7 dropped) | 12 + 2 = 14]');
    expect(save([ONE, { roll: 'save', least: '10' }], [[1, 20], [4, 20]]).total).toBe(12);
  });
  it('only with the feature, on its roll, and if it says so; the one reaching highest of two', () => {
    expect(save([ONE], [[1, 20]], {}, { ...WREN, _choices: {} }).total).toBe(3);
    expect(save([{ ...ONE, roll: 'attack' }], [[1, 20]]).total).toBe(3);
    expect(save([{ ...ONE, if: '@this > 2' }], [[1, 20]]).total).toBe(3);
    expect(save([{ ...ONE, if: '@this > 1' }], [[1, 20], [5, 20]]).total).toBe(7);
    expect(save([ONE, { ...ONE, again: '3' }], [[3, 20], [5, 20]]).total).toBe(7);
    expect(save([ONE, { ...ONE, keep: 'better' }], [[1, 20], [1, 20]]).total).toBe(3);
  });
  it('a HIT, by the roll it is made with', () => {
    const made = gear([{ roll: 'attack', again: '1' }], 0, 'hit', [[1, 20], [14, 20]]);
    expect(made.history).toBe('Wren rolled Great Axe HIT 1d20 + 7 [1 → 14 + 7 = 21]');
    expect([made.value, made.dice[0].rolls]).toEqual([21, [14]]);
    expect(gear([ONE], 0, 'hit', [[1, 20]]).value).toBe(8);
  });
});

describe('DAMAGE that rolls again', () => {
  const TWO = { damage: 'any', again: '2' };
  it('each die, once, both numbers in the log', () => {
    const made = gear([TWO], 0, 'damage', [[2, 6], [5, 6], [1, 6], [1, 6], [6, 6]]);
    expect(made.history).toBe('Wren rolled Great Axe DAMAGE 3d6 + 4 [(2 → 5, 1 → 1, 6) + 4 = 16]');
    expect(made.value).toBe(16);
  });
  it('typed, each part its own', () => {
    const made = gear([TWO], 2, 'damage', [[1, 6], [4, 6], [6, 6]]);
    expect(made.parts.map((p) => [p.type, p.value])).toEqual([['fire', 4], ['slashing', 6]]);
    expect(made.history).toContain('1 → 4');
  });
  it('MELEE or RANGED only, one type\'s, or one column\'s', () => {
    const value = (c, line, column, sides) => gear([{ ...TWO, ...c }], line, column, [[1, sides], [6, sides], [5, sides], [5, sides]]).value;
    expect([value({ damage: 'melee' }, 1, 'damage', 8), value({ damage: 'ranged' }, 1, 'damage', 8)]).toEqual([1, 6]);
    expect([value({ column: 'weapons' }, 1, 'damage', 8), value({ column: 'bombs' }, 1, 'damage', 8)]).toEqual([6, 1]);
    const hands = (c) => gear([{ ...TWO, ...c }], 0, 'two_hands', [[1, 6], [6, 6], [6, 6], [4, 4]]).value;
    expect(hands({ column: 'weapons.two_hands' })).toBe(16);
    expect(() => hands({ column: 'weapons.damage' })).not.toThrow();
    expect(gear([{ ...TWO, column: 'weapons.two_hands' }], 1, 'damage', [[1, 8]]).value).toBe(1);
  });
  it('IF, and a critical\'s dice too', () => {
    expect(gear([{ ...TWO, if: '@might > 5' }], 1, 'damage', [[1, 8]]).value).toBe(1);
    expect(gear([TWO], 1, 'damage', [[1, 8], [3, 8], [2, 8], [7, 8]], { critical: 'twice' }).value).toBe(10);
  });
  it('THE BETTER ONE keeps a first that beats it', () => {
    expect(gear([{ ...TWO, keep: 'better' }], 1, 'damage', [[2, 8], [1, 8]]).value).toBe(2);
    expect(gear([TWO], 1, 'damage', [[2, 8], [1, 8]]).value).toBe(1);
  });
});

describe('said on the sheet, in the builder\'s boxes, and kept by a file', () => {
  const shown = (c, feature) => choicesShown(GAME([c], feature))[0].options[0].features[0].changes;
  it('in words, never a formula\'s workings', () => {
    expect(shown(ONE)).toEqual(['Dice showing 1 or less roll again on Save']);
    expect(shown({ damage: 'melee', again: '2', keep: 'better', column: 'weapons.two_hands' })[0]).toMatch(/^Dice showing 2 or less roll again, keeping the better on melee damage \(Weapons, Two hands\)$/i);
    expect(shown({ damage: 'any', again: '1' })).toEqual(['Dice showing 1 or less roll again on damage']);
    expect(shown({ roll: 'save', offer: 'again', keep: 'better' }, USES)).toEqual(['Roll again, keeping the better, after seeing it, on Save']);
    expect(shown({ roll: 'save', offer: 'die', add: '1d8 + @might' }, USES)).toEqual(['Add 1d8 + MIGHT, after seeing it, on Save']);
  });
  it('a system file carries every kind', () => {
    const def = GAME([ONE, { damage: 'melee', again: '2', column: 'weapons.two_hands' }, { roll: 'save', offer: 'again', keep: 'better' }, { roll: 'attack', offer: 'die', add: '1d8' }], USES);
    const read = citysys.readFile(JSON.stringify(citysys.buildFile({ definition: def, version: 1, origin: 'sys_againagainagain1' })));
    expect(read.problems).toEqual([]);
    expect(read.file.definition.choices).toEqual(def.choices);
  });
  it('a CHOICES upload that rewords the feature keeps them, and says so', () => {
    const def = GAME([ONE], USES);
    const read = readChoicesFile(def, 'paths', '[features]\noption,feature,words\nBold,Stubborn,Never gives in');
    expect(JSON.stringify(read)).toContain('the roll changes it allows');
  });
  it('its number is read as a roll\'s box is', () => {
    expect(previewFormulas(GAME(), [{ text: '@this', kind: 'add', roll: 'save' }])[0]).toMatchObject({ ok: true, rolling: 'Might' });
  });
});

describe('offered after it is seen', () => {
  const OFFER = { roll: 'save', offer: 'again' };
  const made = (changes, faces, feature = USES, data = WREN) => {
    const definition = GAME(changes, feature);
    const remake = (rng, how = {}) => { const r = rollField({ definition, data, fieldId: 'might', rollId: 'save', rng, who: 'Wren', ...how }); return { ok: true, ...r }; };
    const drew = []; const from = dice(...faces);
    const first = remake(() => { const n = from(); drew.push(n); return n; });
    return { definition, last: keptRoll(first, remake, drew), data };
  };
  const take = ({ definition, last, data }, faces, id = 'stubborn', sheet = data) => takeOffer(definition, sheet, last, id, dice(...faces));

  it('only to a character with the feature, on its roll, with a use left', () => {
    const one = made([OFFER], [[4, 20]]);
    expect(offersShown(one.definition, WREN, one.last)).toEqual([{ feature: 'stubborn', label: 'Stubborn', does: 'again', left: 2 }]);
    expect(offersShown(one.definition, { ...WREN, _uses: { stubborn: 2 } }, one.last)).toEqual([]);
    expect(made([OFFER], [[4, 20]], USES, { ...WREN, _choices: {} }).last).toBeNull();
    expect(made([{ ...OFFER, roll: 'attack' }], [[4, 20]]).last).toBeNull();
    expect(made([{ ...OFFER, if: '@might > 5' }], [[4, 20]]).last).toBeNull();
    expect(offersShown(one.definition, WREN, null)).toEqual([]);
  });
  it('a reroll: the new one, a use spent, once', () => {
    const one = made([OFFER], [[14, 20]]);
    const took = take(one, [[3, 20]]);
    expect(took.made.historyText).toBe('Wren rolled again, STUBBORN: Save (Might) [3 + 2 = 5]');
    expect([took.counts, took.data._uses]).toEqual([true, { stubborn: 1 }]);
    expect(took.words.join(' ')).toMatch(/1 LEFT/);
    expect(offersShown(one.definition, took.data, took.last)).toEqual([]);
    expect(takeOffer(one.definition, took.data, took.last, 'stubborn', dice([9, 20]))).toEqual({ ok: false, error: 'That isn\'t offered on this roll any more' });
  });
  it('THE BETTER ONE stands, the log saying which', () => {
    const one = made([{ ...OFFER, keep: 'better' }], [[14, 20]]);
    const worse = take(one, [[3, 20]]);
    expect([worse.counts, worse.words[0]]).toEqual([false, 'KEPT 16']);
    expect(worse.last.made.total).toBe(16);
    expect(take(one, [[19, 20]])).toMatchObject({ counts: true, last: { made: { total: 21 } } });
  });
  it('a die added: the same dice, and one more', () => {
    const one = made([{ roll: 'save', offer: 'die', add: '1d8' }], [[14, 20]]);
    const took = take(one, [[5, 8]]);
    expect(took.made.total).toBe(21);
    expect(took.made.historyText).toBe('Wren added STUBBORN to Save (Might) [14 + 2 + 5 (STUBBORN) = 21]');
    expect(took.extra.dice).toMatchObject([{ sides: 8, rolls: [5] }]);
  });
  it('what isn\'t theirs, isn\'t offered or can\'t be paid is refused, nothing rolled', () => {
    const one = made([OFFER], [[4, 20]]);
    expect(take(one, [], 'spare').ok).toBe(false);
    expect(take(one, [], 'stubborn', { ...WREN, _choices: {} }).ok).toBe(false);
    expect(take(one, [], 'stubborn', { ...WREN, _uses: { stubborn: 2 } }).ok).toBe(false);
    expect(takeOffer(one.definition, WREN, null, 'stubborn', dice()).ok).toBe(false);
  });
  it('another\'s uses, as many as it spends', () => {
    const one = made([OFFER], [[4, 20]], { spends: { feature: 'spare', count: 2 } });
    expect(offersShown(one.definition, WREN, one.last)[0].left).toBe(3);
    expect(take(one, [[9, 20]]).data._uses).toEqual({ spare: 2 });
    expect(offersShown(one.definition, { ...WREN, _uses: { spare: 2 } }, one.last)).toEqual([]);
  });
  it('one person\'s last roll at a time, by its own number', () => {
    const rolls = createLastRolls();
    const [a, b] = [rolls.keep('wren', { made: 1 }), rolls.keep('bram', { made: 2 })];
    expect([rolls.of('wren', a).made, rolls.of('bram', b).made, rolls.of('wren', b)]).toEqual([1, 2, null]);
    const c = rolls.keep('wren', { made: 3 });
    expect([rolls.of('wren', a), rolls.of('wren', c).made]).toEqual([null, 3]);
    expect([rolls.keep('wren', null), rolls.of('wren', c)]).toEqual([null, null]);
    rolls.drop('bram');
    expect(rolls.of('bram', b)).toBeNull();
  });
});

describe('what a die shows', () => {
  it('a face with nothing on it stays', () => {
    const faces = [{ blank: true, value: 0 }, { value: 6 }];
    expect(thrownAgain({ upTo: 2 }, () => faces.shift())).toEqual({ blank: true, value: 0 });
    expect(faces).toHaveLength(1);
  });
});

describe('in TRY IT', () => {
  const play = (definition, sheet, action, faces) => trySheet(definition, { sheet, action }, { rng: dice(...faces) });
  const ROLL = { act: 'roll', fieldId: 'might', rollId: 'save' };
  it('a save rolled again, paid off its sheet, and not twice', () => {
    const def = GAME([{ roll: 'save', offer: 'again' }], USES);
    const first = play(def, WREN, ROLL, [[4, 20]]);
    expect(first.offer.offers).toMatchObject([{ feature: 'stubborn', does: 'again', left: 2 }]);
    const again = play(def, first.sheet, { act: 'offer', feature: 'stubborn', redo: first.offer.redo }, [[17, 20]]);
    expect(again.rolls[0]).toMatchObject({ total: 19 });
    expect(again.rolls[0].historyString).toMatch(/^Wren rolled again, STUBBORN: Save \(Might\) \[17 \+ 2 = 19\] · .*1 LEFT/);
    expect(again.sheet._uses).toEqual({ stubborn: 1 });
    expect(again.offer).toBeUndefined();
    expect(play(def, first.sheet, { act: 'offer', feature: 'stubborn' }, [])).toEqual({ ok: false, error: 'That isn\'t offered on this roll any more' });
    expect(play(GAME([ONE], USES), WREN, ROLL, [[4, 20]]).offer).toBeUndefined();
  });
  it('a die added that a formula picks is offered as it would fall, "1d8", and on the sheet only as dice', () => {
    const def = (add) => GAME([{ roll: 'save', offer: 'die', add }], USES);
    const offers = (add, data = WREN) => play(def(add), data, ROLL, [[4, 20]]).offer.offers.map((o) => o.add);
    const BIG = 'if(@might >= 5, 1d12, if(@might >= 2, 1d8, 1d6))';
    expect([offers(BIG), offers(BIG, { ...WREN, might: 0 }), offers('1d4 + @might'), offers('10')]).toEqual([['1d8'], ['1d6'], ['1d4 + 2'], ['10']]);
    const said = (add) => choicesShown(def(add))[0].options[0].features[0].changes;
    expect([said(BIG), said('1d8')]).toEqual([['Add dice, after seeing it, on Save'], ['Add 1d8, after seeing it, on Save']]);
  });
  it('where low is good, THE BETTER ONE is the lower', () => {
    const def = GAME([{ roll: 'under', offer: 'again', keep: 'better' }], USES);
    const again = (first, second) => {
      const made = play(def, WREN, { act: 'roll', fieldId: 'might', rollId: 'under' }, [[first, 20]]);
      return play(def, made.sheet, { act: 'offer', feature: 'stubborn', redo: made.offer.redo }, [[second, 20]]).rolls[0].historyString;
    };
    expect(again(4, 9)).toMatch(/KEPT 4/);
    expect(again(9, 4)).not.toMatch(/KEPT/);
  });
  it('a HIT added to is judged against the same target anew', () => {
    const def = GAME([{ roll: 'attack', offer: 'die', add: '1d8' }], USES);
    const hit = { act: 'gear', line: 0, column: 'hit', against: 18 };
    const first = play(def, WREN, hit, [[6, 20]]);
    expect(first.made).toMatchObject({ kind: 'hit', total: 13 });
    const more = play(def, first.sheet, { act: 'offer', feature: 'stubborn', redo: first.offer.redo }, [[8, 8]]);
    expect(more.made).toMatchObject({ kind: 'hit', total: 21, again: true });
    // Only the die added is thrown.
    expect(Object.values(more.rolls[0].results).flat()).toEqual([8]);
  });
});
