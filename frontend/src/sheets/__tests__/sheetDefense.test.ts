import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import {
  ADJUST_KEY, MINE, defenseRule, withDefenseRule, defenseChoices, defenseRuleWords, sheetDefenseOf, onToken, withArmorTyped, withDefenseShown, byWords, sheetWords,
} from '../sheetDefense';
import type { Definition } from '../systemsApi';

/** What an attack must beat, FROM THE SHEET (approved mockup hits-and-defense, section 2), held to the server's (backend systemBuilder/sheetDefense.js). */
const req = createRequire(import.meta.url);
const server = req('../../../../backend/systemBuilder/sheetDefense.js');
const { checkDefinition } = req('../../../../backend/systemBuilder/definition.js');

const GAME = {
  format: 1, name: 'Guarded', stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'dodge', label: 'Dodge' }] }],
  derived: [{ id: 'guard', label: 'Guard', formula: '10 + @dodge' }], damage: { apply: 'auto' },
} as unknown as Definition;
const FROM = withDefenseRule(GAME, { is: 'guard', ranged: 'dodge' });
const on = (melee: number, ranged: number, by?: object) => ({ _worked: { defense: { melee, ranged }, luck: 1 }, ...(by ? { [ADJUST_KEY]: { [MINE]: by } } : {}) });

describe('the rule', () => {
  it('stores only what is said, passes the server\'s checks, and is read the same there', () => {
    expect(defenseRule(GAME)).toBeNull();
    expect(FROM.damage).toEqual({ apply: 'auto', defense: { is: 'guard', ranged: 'dodge' } });
    expect(withDefenseRule(GAME, { is: 'guard', ranged: '' }).damage).toEqual({ apply: 'auto', defense: { is: 'guard' } });
    expect(withDefenseRule(FROM, null)).toEqual(GAME);
    expect(withDefenseRule({ ...GAME, damage: { defense: { is: 'guard' } } } as Definition, null)).not.toHaveProperty('damage');
    expect(checkDefinition(FROM).problems).toEqual([]);
    expect(server.defenseRuleOf(FROM)).toEqual(defenseRule(FROM));
    expect([ADJUST_KEY, MINE]).toEqual([server.ADJUST_KEY, server.MINE]);
  });
  it('offers the formulas, then the stats, and says what it comes to', () => {
    expect(defenseChoices(GAME)).toEqual([{ group: 'FORMULAS', items: [{ id: 'guard', label: 'Guard' }] }, { group: 'STATS', items: [{ id: 'dodge', label: 'Dodge' }] }]);
    expect(defenseChoices({ format: 1, name: 'Bare' } as unknown as Definition)).toEqual([]);
    expect(defenseRuleWords(GAME)).toBe('As today: typed on each token, or in the box on its sheet.');
    expect(defenseRuleWords(withDefenseRule(GAME, { is: '', ranged: '' }))).toBe('Pick the stat or formula it is.');
    expect(defenseRuleWords(FROM)).toBe('Each token with a sheet has what this comes to on it, and follows it. A token with no sheet keeps the number typed on it.');
  });
});

describe('on a sheet', () => {
  it('its own, with what the GM typed over it; null where it is typed on the token', () => {
    expect(sheetDefenseOf({})).toBeNull();
    expect(sheetDefenseOf({ _worked: { defense: { melee: '3' } } })).toBeNull();
    expect(sheetDefenseOf(on(14, 12))).toEqual({ sheet: { melee: 14, ranged: 12 }, by: { melee: 0, ranged: 0 } });
    expect(sheetDefenseOf(on(14, 12, { melee: 2, ranged: 0 }))?.by).toEqual({ melee: 2, ranged: 0 });
  });
  it('the token has what the server puts on it, and one typed is kept as the server keeps it', () => {
    for (const [guard, dodge] of [[14, 4], [14, 14], [98, 1], [0, 0]]) {
      const data = { ...on(guard, dodge), guard, dodge };
      for (const typed of [{ melee: 16, ranged: null }, { melee: 16, ranged: 2 }, { melee: guard, ranged: dodge }, { melee: guard, ranged: dodge + 1 }, null]) {
        const kept = withArmorTyped(data, typed);
        const said = `${guard} ${dodge} ${JSON.stringify(typed)}`;
        expect(kept[ADJUST_KEY], said).toEqual(server.withTyped(FROM, data, MINE, typed)[ADJUST_KEY]);
        for (const moved of [0, 3]) {
          const next = { ...kept, ...on(guard + moved, dodge), guard: guard + moved } as Record<string, unknown>;
          if (guard + moved > 99) continue;
          expect(onToken(sheetDefenseOf(next)!), said).toEqual(server.tokenDefense(FROM, next, MINE));
        }
      }
    }
    expect(withArmorTyped({ a: 1 }, { melee: 5, ranged: null })).toEqual({ a: 1 });
  });
  it('the preview\'s made-up character has it too, off its numbers', () => {
    expect(sheetDefenseOf(withDefenseShown(FROM, { guard: 14.5, dodge: 4, _worked: { luck: 1 } }))?.sheet).toEqual({ melee: 14, ranged: 4 });
    expect(withDefenseShown(FROM, { guard: 14, _worked: { luck: 1 } })._worked).toEqual({ luck: 1, defense: { melee: 14, ranged: 0 } });
    const data = { guard: 14 };
    expect(withDefenseShown(GAME, data)).toBe(data);
    expect(withDefenseShown(withDefenseRule(GAME, { is: '', ranged: '' }), data)).toBe(data);
  });
  it('is said: what is on the sheet, and how far the GM\'s is from it', () => {
    const say = (by: object, melee = 14, ranged = 14) => byWords(sheetDefenseOf(on(melee, ranged, by))!, 'Keeper');
    expect(say({ melee: 0, ranged: 0 })).toBeNull();
    expect(say({ melee: 2, ranged: 2 })).toBe('+2 BY THE KEEPER');
    expect(say({ melee: -3, ranged: -3 })).toBe('−3 BY THE KEEPER');
    expect(say({ melee: 2, ranged: 0 })).toBe('+2 MELEE, +0 RANGED BY THE KEEPER');
    expect(sheetWords(sheetDefenseOf(on(14, 14))!)).toBe('14');
    expect(sheetWords(sheetDefenseOf(on(14, 4))!)).toBe('14 MELEE, 4 RANGED');
  });
});
