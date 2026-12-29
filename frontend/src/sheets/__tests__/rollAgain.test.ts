import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { DAMAGE_ROLLS, damageColumns, damageValue, doesOf, isAgain, isDamageAgain, isOffer, madeForDamage, madeTo, withSaid, type Does, type RollAgain } from '../rollAgain';
import { offerNow, offerWords } from '../rollOffers';
import { choiceLists, hasLevels, keptFeature, LIMITS, withList, type Feature } from '../choices';
import { criticalOf, withCritical } from '../criticals';
import { learnsWords, withKnown, withPaid, withWay, type LearnsSpells } from '../learnsSpells';
import { learnedLine, type LearnWorked } from '../learning';
import { tickState, canToggle } from '../levelUpSpells';
import { featureDoes, pickShown, workedOn, type ChoiceListShown, type FeatureShown } from '../choicesShown';
import { withSpellsSaid, type ItemsShown, type ItemWorked } from '../gearItems';
import { sampleLine, serverKind, shapesOf, wordsOf } from '../formulaBox';
import type { Definition } from '../systemsApi';

/** Dice that roll again, and the rest of the third part of docs/mockups/spells-attacks-rerolls.html (2026-12-29), as the builder and the sheet read them. */

const req = createRequire(import.meta.url);
const server = req('../../../../backend/systemBuilder/rollAgain.js');

const GAME = {
  format: 1, name: 'Againfall', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage' }] }],
  items: { types: [
    { id: 'weapons', label: 'WEAPONS', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'two_hands', label: 'TWO HANDS', kind: 'damage' }] },
    { id: 'bombs', label: 'BOMBS', columns: [{ id: 'blast', label: 'BLAST', kind: 'damage' }] }, { id: 'rope', label: 'ROPE' }, { id: 'spells', label: 'SPELLS', cast: 'pools' }] },
} as unknown as Definition;

describe('a change, as its boxes write it', () => {
  it('what each does', () => {
    const all: [object, Does | null][] = [[{ roll: 'a', change: 'b' }, null], [{ roll: 'a', least: '1' }, 'least'], [{ roll: 'a', again: '1' }, 'again'], [{ damage: 'any', again: '1' }, 'again'], [{ roll: 'a', offer: 'again' }, 'offer'], [{ roll: 'a', offer: 'die', add: '1d4' }, 'die']];
    expect(all.map(([c]) => doesOf(c))).toEqual(all.map(([, d]) => d));
    // As the server tells them apart.
    for (const [c] of all) expect([isAgain(c), isDamageAgain(c), isOffer(c)]).toEqual([server.isAgain(c), server.isDamage(c), server.isOffer(c)]);
  });
  it('one made another keeps what still means something', () => {
    const was = { roll: 'a', again: '2', keep: 'better', if: '@this > 0' } as RollAgain;
    expect(madeTo('least', 'a', was)).toEqual({ roll: 'a', least: '', if: '@this > 0' });
    expect(madeTo('again', 'b', was)).toEqual({ ...was, roll: 'b' });
    expect(madeTo('offer', 'a', was)).toEqual({ roll: 'a', offer: 'again', keep: 'better', if: '@this > 0' });
    expect(madeTo('die', 'a', was)).toEqual({ roll: 'a', offer: 'die', add: '1d6', if: '@this > 0' });
    expect(madeTo('die', 'a', { add: '1d8' })).toEqual({ roll: 'a', offer: 'die', add: '1d8' });
    expect(madeTo('again', 'a')).toEqual({ roll: 'a', again: '1' });
    expect(madeTo('least', 'a', { least: '10' })).toEqual({ roll: 'a', least: '10' });
    expect(madeForDamage('melee', was)).toEqual({ damage: 'melee', again: '2', keep: 'better', if: '@this > 0' });
    expect(madeForDamage('any', { column: 'weapons' })).toEqual({ damage: 'any', again: '1', column: 'weapons' });
  });
  it('a part said, or blank and gone', () => {
    const c = { roll: 'a', again: '1' } as RollAgain;
    expect(withSaid(c, 'if', '@this > 0')).toEqual({ ...c, if: '@this > 0' });
    expect(withSaid({ ...c, if: 'x', keep: 'better' }, 'if', ' ')).toEqual({ ...c, keep: 'better' });
    expect(withSaid({ ...c, keep: 'better' }, 'keep', undefined)).toEqual(c);
  });
  it('DAMAGE\'s ways, and whose: as the server names them', () => {
    expect(DAMAGE_ROLLS.map(([, w]) => w)).toEqual(server.WAYS);
    expect(DAMAGE_ROLLS.map(([v, w]) => damageValue(w) === v)).toEqual([true, true, true]);
    expect(damageColumns(GAME)).toEqual([{ id: 'weapons', label: 'WEAPONS' }, { id: 'weapons.damage', label: 'WEAPONS: DAMAGE' }, { id: 'weapons.two_hands', label: 'WEAPONS: TWO HANDS' }, { id: 'bombs', label: 'BOMBS' }]);
    for (const c of damageColumns(GAME)) expect(server.damageColumns(GAME)).toContain(c.id);
  });
  it('its box in words, and what the server reads it as', () => {
    expect(wordsOf('again', '2')).toBe('a die showing 2 or less');
    expect(wordsOf('again_damage', '@might', [{ id: 'might', label: 'Might', value: 1 }])).toBe('a die showing as much as your Might, or less');
    expect(sampleLine('again', { ok: true, value: 2, reads: [] })).toBe('2 or less');
    expect([serverKind('again'), serverKind('again_damage')]).toEqual(['add', 'formula']);
    expect([shapesOf(GAME, 'again'), shapesOf(GAME, 'again_damage')].map((s) => s.map((x) => x.id))).toEqual([['number'], ['number']]);
  });
});

describe('what a line offers its roller', () => {
  const offer = (id: number) => ({ id, offers: [{ feature: 'stubborn', label: 'Stubborn', does: 'again' as const, left: 1 }] });
  it('the last line\'s, until they roll again; others\' rolls and lines that rolled nothing change nothing', () => {
    const mine = { account: 'kes', offer: offer(3) };
    expect(offerNow([])).toBeNull();
    expect(offerNow([{ account: 'kes' }])).toBeNull();
    expect(offerNow([{ account: 'kes', offer: offer(2) }, mine])).toEqual(offer(3));
    expect(offerNow([mine, { account: 'wren' }, { account: 'kes', quiet: true }])).toEqual(offer(3));
    expect(offerNow([mine, { account: 'kes' }, { account: 'wren' }])).toBeNull();
    expect(offerNow([null, { account: 'kes', offer: { id: 'x' } }, { offer: 5 }])).toBeNull();
  });
  it('its button\'s words', () => {
    expect(offerWords(offer(1).offers[0])).toBe('STUBBORN: ROLL AGAIN · 1 LEFT');
    expect(offerWords({ feature: 'g', label: 'Guided', does: 'die', add: '1d8', left: 2 })).toBe('GUIDED: ADD 1d8 · 2 LEFT');
  });
});

describe('who a feature is for, and from when', () => {
  const F = { id: 'f', label: 'F' } as Feature;
  it('FIRST or LATER, the one just asked for', () => {
    expect(keptFeature(F, { later: true }, true)).toMatchObject({ later: true });
    expect(keptFeature({ ...F, first: true }, { later: true }, true)).toEqual({ ...F, later: true });
    expect(keptFeature({ ...F, later: true }, { first: true }, true)).toEqual({ ...F, first: true });
    expect(keptFeature({ ...F, later: true }, { later: null }, true)).toEqual(F);
  });
  it('FROM LEVEL: from 2 to the most, else from the start', () => {
    const at = (n: unknown) => keptFeature(F, { from_level: n as number }, false).from_level;
    expect([at(3), at(2), at(1), at(null), at(2.5), at(500)]).toEqual([3, 2, undefined, undefined, undefined, LIMITS.level]);
  });
  it('a game with levels: a list with them, or a stat called level', () => {
    expect(hasLevels(GAME)).toBe(true);
    expect(hasLevels({ ...GAME, choices: [] })).toBe(false);
    expect(hasLevels({ ...GAME, choices: [], derived: [{ id: 'level', label: 'Level', formula: '1' }] } as Definition)).toBe(true);
  });
  it('on the sheet: hidden until then, said as the next to come', () => {
    const f = (id: string, more: object = {}) => ({ id, label: id, ...more }) as FeatureShown;
    const list = { id: 'peoples', one: 'People', many: 'Peoples', picks: 1, again: false, levelled: false, options: [{ id: 'stout', label: 'Stout', features: [f('grip'), f('bones', { fromLevel: 5 }), f('skin', { fromLevel: 3 })] }] } as unknown as ChoiceListShown;
    const worked = workedOn({ _worked: { picks: [{ list: 'peoples', option: 'stout', early: ['bones', 'skin'] }] } });
    const shown = (p: object) => pickShown(list, { ...worked.picks[0], ...p } as never, worked)!;
    expect(shown({}).unlocked.map((x) => x.id)).toEqual(['grip']);
    expect(shown({}).next).toMatchObject({ id: 'skin', at: 3 });
    expect(shown({ early: ['bones'] }).next).toMatchObject({ id: 'bones', at: 5 });
    expect(shown({ early: undefined }).unlocked.map((x) => x.id)).toEqual(['grip', 'bones', 'skin']);
    expect(shown({ early: undefined }).next).toBeNull();
  });
  it('what only a later class gives isn\'t on their first', () => {
    const list = { id: 'classes', one: 'Class', many: 'Classes', picks: 'any', again: true, levelled: false, options: [{ id: 'rogue', label: 'Rogue', features: [{ id: 'nerve', label: 'Nerve', first: 'Class' }, { id: 'knack', label: 'Knack', later: 'Class' }] }] } as unknown as ChoiceListShown;
    const ids = (p: object) => pickShown(list, { list: 'classes', option: 'rogue', ...p } as never, workedOn({}))!.unlocked.map((x) => x.id);
    expect([ids({}), ids({ later: true })]).toEqual([['nerve'], ['knack']]);
    expect(featureDoes({ id: 'k', label: 'K', later: 'Class', fromLevel: 3 } as FeatureShown)).toEqual(expect.arrayContaining(['A LATER CLASS ONLY', 'FROM LEVEL 3']));
  });
});

describe('spells', () => {
  const ONE: LearnsSpells = { count: 1, least: 1, most: 1 };
  it('SPELLS THEY KNOW, on a number alone; A SLOT AND A USE kept only with uses', () => {
    expect(withKnown(ONE, true)).toEqual({ ...ONE, known: true });
    expect(withKnown({ ...ONE, known: true }, false)).toEqual(ONE);
    expect(withWay({ ...ONE, known: true }, 'all', '@mage_level')).not.toHaveProperty('known');
    const f = { id: 'f', label: 'F', uses: { count: '1' }, learns: withPaid(ONE, 'both') } as unknown as Feature;
    expect(keptFeature(f, {}, true).learns!.paid).toBe('both');
    expect(keptFeature(f, { uses: null }, true).learns).not.toHaveProperty('paid');
    expect(keptFeature({ ...f, learns: withPaid(ONE, 'free') }, { uses: null }, true).learns!.paid).toBe('free');
  });
  it('in words', () => {
    const said = (l: LearnsSpells) => learnsWords(GAME, l, 'Mage');
    expect(said({ ...ONE, known: true, paid: 'free', change: 'none' })).toMatch(/^They pick 1 of the spells they know, on .*; kept as picked at a level up/);
    expect(said({ ...ONE, paid: 'both' })).toContain('Casting one takes a slot and one of its uses.');
    expect(said(ONE)).toMatch(/^Teaches 1 spell/);
  });
  it('on the sheet: PICKED, not LEARNED', () => {
    const learn = workedOn({ _worked: { learns: [{ feature: 'mastery', count: 1, learned: ['bolt'], left: 0, classes: [], least: 1, most: 1, offers: [], past: [], known: true }] } }).learns[0] as LearnWorked;
    expect(learnedLine(learn, [])).toBe('PICKED 1 OF 1 · BOLT');
    expect(learnedLine({ ...learn, known: undefined }, [])).toBe('LEARNED 1 OF 1 · BOLT');
    expect(tickState(learn, ['bolt'], (id) => id).line).toBe('PICKED 1 OF 1');
    expect(canToggle({ ...learn, offers: ['dart'] }, ['bolt'], 'dart', false).why).toBe('1 picked: untick one first');
  });
  it('whose use CAST takes goes with its spell', () => {
    const shown = { list: [{ id: 'bolt', label: 'Bolt', needs: 'worn', features: [] }, { id: 'dart', label: 'Dart', needs: 'worn', features: [] }] } as unknown as ItemsShown;
    const also = { feature: 'thief', name: 'Thief', left: 1 };
    const said = withSpellsSaid(shown, { items: [{ id: 'bolt', needs: 'worn', spell: true, also }] as ItemWorked[] });
    expect(said.list.map((i) => i.also)).toEqual([also, undefined]);
  });
  it('NOT SPELLS, with the dice and gone with them', () => {
    const def = withCritical(GAME, { is: 'face', more: '1', moreNotSpells: true });
    expect(def.damage).toEqual({ critical: { is: 'face', more: '1', more_spells: false } });
    expect(criticalOf(def).moreNotSpells).toBe(true);
    expect(criticalOf(GAME).moreNotSpells).toBe(false);
    expect((withCritical(def, { more: ' ' }).damage as { critical: object }).critical).toEqual({ is: 'face' });
  });
});

describe('a list that loses its levels', () => {
  it('has no later class: what only one gave is given as any feature is', () => {
    const def = { choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [{ id: 'taken_up', label: 'Taken Up', later: true }] }] }] } as unknown as Definition;
    expect(choiceLists(withList(def, 'classes', { levelled: false }))[0].options[0].features).toEqual([{ id: 'taken_up', label: 'Taken Up' }]);
  });
});
