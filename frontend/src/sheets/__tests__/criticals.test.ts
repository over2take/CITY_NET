import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { criticalOf, criticalConditions, withCritical, criticalWords, criticalHeads, itemsSay, DOES_WORDS, IS_WORDS, START, MOST_TEXT, type Critical } from '../criticals';
import { withCondition } from '../conditions';
import { withHouseRules, withoutHouseRule, waitingOn } from '../houseRules';
import { withItemCritical } from '../itemTypes';
import { exampleItemsFile, itemsHint, itemsListFile } from '../itemsImport';
import type { Definition } from '../systemsApi';

/**
 * Critical hits as the builder reads and writes them (approved mockup hits-and-defense, section 1), held to the server's own reading and
 * checks (backend systemBuilder/criticals.js); and an item's own, through the ITEMS files and back.
 */

const req = createRequire(import.meta.url);
const server = req('../../../../backend/systemBuilder/criticals.js');
const houseRules = req('../../../../backend/systemBuilder/houseRules.js');
const { checkDefinition } = req('../../../../backend/systemBuilder/definition.js');
const { readItemsFile } = req('../../../../backend/systemBuilder/itemsImport.js');

const GAME = {
  format: 1, name: 'Keenblade', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'keen', label: 'Keen' }] }],
  items: {
    types: [{ id: 'blades', label: 'BLADES', one: 'Blade', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }, { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number' }] }],
    list: [{ id: 'saber', label: 'Saber', type: 'blades', values: { hit: '1d20', damage: '1d6' } }, { id: 'rope', label: 'Rope', type: 'gear' }],
  },
} as unknown as Definition;
const said = (def: Definition) => (def.damage as { critical?: object } | undefined)?.critical;

describe('as the server has it', () => {
  it('the same choices and starts; every setting made passes its checks and is read the same', () => {
    expect(IS_WORDS.map(([is]) => is).filter(Boolean)).toEqual(server.IS);
    expect(Object.keys(DOES_WORDS)).toEqual(server.DOES);
    expect(START).toEqual(server.START);
    const patches: Partial<Critical>[] = [{ is: 'face' }, { is: 'face', at: '20 - @keen', does: 'total' }, { is: 'beaten', by: '5', does: 'say' }, { is: 'beaten', highest: true }, { highest: true, lowest: true }];
    for (const patch of patches) {
      const def = withCritical(GAME, patch);
      expect(checkDefinition(def).problems, JSON.stringify(patch)).toEqual([]);
      const { is, at, by, does, highest, lowest } = criticalOf(def);
      expect(server.criticalOf(def), JSON.stringify(patch)).toEqual({ is, at: at || START.at, by: by || START.by, does, highest, lowest });
      expect(itemsSay(def)).toBe(server.itemsSay(def));
      for (const type of (GAME.items as { types: never[] }).types) expect(criticalHeads(def, type)).toEqual(server.criticalHeads(def, type));
    }
    expect(checkDefinition(withCritical(GAME, { is: 'face', at: '1'.repeat(MOST_TEXT) })).problems).toEqual([]);
    expect(checkDefinition(withCritical(GAME, { is: 'face', at: '1'.repeat(MOST_TEXT + 1) })).problems).toHaveLength(1);
  });
});

describe('what is kept', () => {
  it('only what is said: nothing at NONE, the other way\'s box gone, the rest of the damage section left', () => {
    expect(said(withCritical(GAME, { is: 'face', at: ' ' }))).toEqual({ is: 'face' });
    const face = withCritical({ ...GAME, damage: { apply: 'auto' } } as Definition, { is: 'face', at: '19', does: 'highest', lowest: true });
    expect(face.damage).toEqual({ apply: 'auto', critical: { is: 'face', at: '19', does: 'highest', lowest: 'misses' } });
    expect(said(withCritical(face, { is: 'beaten', by: '8' }))).toEqual({ is: 'beaten', by: '8', does: 'highest', lowest: 'misses' });
    expect(said(withCritical(face, { is: null }))).toEqual({ lowest: 'misses' });
    expect(withCritical(face, { is: null, lowest: false }).damage).toEqual({ apply: 'auto' });
    expect(withCritical(withCritical(GAME, { highest: true }), { highest: false })).not.toHaveProperty('damage');
  });

  it('said in words', () => {
    expect(criticalWords(GAME)).toBe('No criticals.');
    expect(criticalWords(withCritical(GAME, { is: 'face' }))).toBe('A hit whose die shows 20 or higher is critical: its damage dice are rolled twice, what is added counting once.');
    expect(criticalWords(withCritical(GAME, { is: 'beaten', by: '8', does: 'say', highest: true, lowest: true })))
      .toBe('A hit that beats the defense by 8 or more is critical: the log says CRITICAL, and the damage is as rolled. The die\'s highest face always hits. Its lowest always misses.');
    expect(criticalWords(withCritical(GAME, { is: 'face', at: '20 - @keen', does: 'total' }))).toContain('shows what the formula comes to on the attacker\'s sheet or higher');
  });
});

describe('more of it (features-and-dice, part 8; 2026-12-29)', () => {
  const RULES = [{ id: 'crits', name: 'CRITICALS', starts: true }, { id: 'more', name: 'MORE' }, { id: 'helpless', name: 'HELPLESS' }];
  const HELD = withCondition(withCondition({ ...GAME, conditions: { held: { name: 'Held' } } } as Definition, 'held', { critical: 'melee' }), 'stunned', { critical: 'any' });
  const WHOLE = withCritical({ ...HELD, house_rules: RULES } as Definition, { is: 'face', more: '@keen', moreMelee: true, with: 'crits', moreWith: 'more', conditionsWith: 'helpless' });

  it('kept as the server reads it; what goes with the dice more goes with them, and all of it at NONE', () => {
    expect(checkDefinition(WHOLE).problems).toEqual([]);
    expect(said(WHOLE)).toEqual({ is: 'face', more: '@keen', more_for: 'melee', only_with: 'crits', more_with: 'more', conditions_with: 'helpless' });
    expect(criticalOf(WHOLE)).toMatchObject({ more: '@keen', moreMelee: true, with: 'crits', moreWith: 'more', conditionsWith: 'helpless' });
    expect(server.criticalOf(WHOLE)).toMatchObject({ more: '@keen', moreFor: 'melee' });
    expect(said(withCritical(WHOLE, { moreMelee: false }))).not.toHaveProperty('more_for');
    expect(said(withCritical(WHOLE, { more: ' ' }))).toEqual({ is: 'face', only_with: 'crits', conditions_with: 'helpless' });
    expect(withCritical(WHOLE, { is: null })).not.toHaveProperty('damage');
  });

  it('a condition\'s A HIT ON THEM: kept, cleared to store nothing, and none while it is off', () => {
    expect(criticalConditions(HELD)).toEqual([{ id: 'stunned', name: 'Stunned', critical: 'any' }, { id: 'held', name: 'Held', critical: 'melee' }]);
    const cleared = withCondition(withCondition(HELD, 'held', { critical: null }), 'stunned', { critical: null });
    expect(cleared.conditions).toEqual({ held: { name: 'Held' } });
    expect(criticalConditions(withCondition(HELD, 'stunned', { on: false })).map((c) => c.id)).toEqual(['held']);
    expect(criticalConditions(GAME)).toEqual([]);
  });

  it('said in words', () => {
    expect(criticalWords(WHOLE)).toMatch(/ A melee one adds as many as the formula comes to more of its first die\. A melee hit on somebody HELD is critical too\. Any hit on somebody STUNNED is critical too\.$/);
    expect(criticalWords(withCritical(GAME, { is: 'beaten', more: '2' }))).toMatch(/ It adds 2 more of its first die\.$/);
    expect(criticalWords(withCritical(GAME, { is: 'beaten', more: '2', moreNotSpells: true }))).toMatch(/ It adds 2 more of its first die, a spell never\.$/);
    expect(criticalWords(HELD)).toBe('No criticals.');
  });

  it('its house rules: run as the server runs them, listed by HOUSE RULES, and always there once deleted', () => {
    const before = JSON.stringify(WHOLE);
    for (const on of [[], ['crits'], ['crits', 'more'], ['more', 'helpless'], ['crits', 'helpless'], ['crits', 'more', 'helpless']]) {
      expect(withHouseRules(WHOLE, new Set(on)), on.join()).toEqual(houseRules.withHouseRules(WHOLE, new Set(on)));
    }
    expect(JSON.stringify(WHOLE)).toBe(before);
    expect(['crits', 'more', 'helpless'].flatMap((id) => waitingOn(WHOLE, id))).toEqual([
      { kind: 'CRITICAL HITS', id: 'is', label: 'Critical hits', page: 'damage' }, { kind: 'CRITICAL HITS', id: 'more', label: 'Its extra dice', page: 'damage' },
      { kind: 'CRITICAL HITS', id: 'conditions', label: 'Critical by a condition', page: 'damage' }]);
    const freed = withoutHouseRule(WHOLE, 'more');
    expect(said(freed)).toEqual({ is: 'face', more: '@keen', more_for: 'melee', only_with: 'crits', conditions_with: 'helpless' });
    expect(checkDefinition(['crits', 'helpless'].reduce(withoutHouseRule, freed)).problems).toEqual([]);
  });
});

describe('an item\'s own', () => {
  const FACE = withCritical(GAME, { is: 'face' });

  it('kept, and gone when blank', () => {
    const own = withItemCritical(FACE, 'saber', '19 - @keen');
    expect((own.items as { list: object[] }).list[0]).toMatchObject({ critical: '19 - @keen' });
    expect(checkDefinition(own).problems).toEqual([]);
    expect((withItemCritical(own, 'saber', ' ').items as { list: object[] }).list[0]).not.toHaveProperty('critical');
  });

  it('the ITEMS files read back: the list unchanged, the example without a mistake; no column where no critical is a face', () => {
    const own = withItemCritical(FACE, 'saber', '19 - @keen');
    const list = itemsListFile(own);
    expect(list).toMatch(/\[blades\]\nname, hit, damage, .*attacks, animation, critical, needs, words\nSaber, .*, 19 - @keen, worn/);
    expect(list).toContain('# critical is the face');
    const back = readItemsFile(own, list);
    expect([back.changes, back.skipped, back.notes]).toEqual([0, [], []]);
    expect(itemsHint(own)).toContain('animation, critical, needs');
    const example = readItemsFile(own, exampleItemsFile(own));
    expect([example.skipped, example.notes]).toEqual([[], []]);
    expect(example.items.list.map((i: { critical?: string }) => i.critical).filter(Boolean)).toEqual(['19 - @keen', '19']);
    for (const def of [GAME, withCritical(GAME, { is: 'beaten' })]) expect(itemsListFile(def) + exampleItemsFile(def) + itemsHint(def)).not.toContain('critical');
  });
});
