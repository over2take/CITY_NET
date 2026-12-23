import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import {
  levelsAt, parseLevels, atWords, givesOf, givesWords, improvementsOf, onOf, pickLists, picksHere, classesOf, classLevels, eachClassWords,
  withNewImprovement, withImprovement, withGives, withoutImprovement, withClassLevels, LIMITS, copiesOf, copiesWords, withTurnedIntoImprovement,
} from '../improvements';
import { choiceLists, takenIds, increaseGroups } from '../choices';
import type { Definition } from '../systemsApi';

/**
 * The builder's improvements (8L2a; approved mockup docs/mockups/feature-at-levels.html, 2026-12-02): made once on LEVELS,
 * placed ON EACH CLASS or ONE FOR ALL, their levels LISTED or EVERY n FROM m, read as the server reads them.
 */

const require_ = createRequire(import.meta.url);
const server = require_('../../../../backend/systemBuilder/improvements.js');
const { checkDefinition } = require_('../../../../backend/systemBuilder/definition.js');
const problems = (def: Definition) => checkDefinition(def).problems;

const ASI = { id: 'asi', label: 'Ability Score Improvement', increase: { points: 2, stats: 'abilities', cap: 20, instead: 'feats' } };
const DEF = (over: Partial<Definition> = {}): Definition => ({
  format: 1, name: 'Improved', levels: { top: 20, improvements: [ASI] },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  choices: [
    { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [
      { id: 'fighter', label: 'Fighter', improvements: { asi: [4, 6, 8] } }, { id: 'rogue', label: 'Rogue', improvements: { asi: { every: 4, from: 4 } } }, { id: 'mage', label: 'Mage' },
    ] },
    { id: 'feats', one: 'Feat', many: 'Feats', picked: 'features', options: [{ id: 'tough', label: 'Tough' }] },
    { id: 'styles', one: 'Style', many: 'Styles', options: [{ id: 'defense', label: 'Defense' }] },
  ],
  ...over,
});
const imp = (def: Definition, id = 'asi') => improvementsOf(def).find((i) => i.id === id)!;

describe('levels, as the server reads them', () => {
  it('LISTED and EVERY n FROM m, the same on both sides', () => {
    const cases: [unknown, number?][] = [[[8, 4, 4, 19]], [[0, 4, 31, 2.5, '6']], [{ every: 4, from: 4 }], [{ every: 1, from: 1 }, 3], [{ every: 5, from: 5 }, 20], [{ every: 0, from: 1 }], [{ every: 2 }], [null], ['every 4'], [[]]];
    for (const [at, top] of cases) expect(levelsAt(at, top), JSON.stringify(at)).toEqual(server.levelsAt(at, top));
    expect(levelsAt({ every: 4, from: 4 }, 20)).toEqual([4, 8, 12, 16, 20]);
    expect(LIMITS).toEqual(server.LIMITS);
  });

  it('LISTED as typed: whole levels from 1 to 30, each once, among any commas and spaces', () => {
    expect(parseLevels('4, 8,12  16;19')).toEqual([4, 8, 12, 16, 19]);
    expect(parseLevels('19, 4, 4, 0, 31, 2.5')).toEqual([2, 4, 5, 19]);
    expect(parseLevels('none')).toEqual([]);
  });

  it('in words, up to the highest level', () => {
    expect(atWords([4, 8, 12, 16, 19], 20)).toBe('At levels 4, 8, 12, 16 and 19: 5 times by level 20.');
    expect(atWords([4], 20, 'Fighter ')).toBe('At Fighter level 4, once.');
    expect(atWords({ every: 4, from: 4 }, 20, 'Rogue ')).toBe('Every 4 levels from Rogue level 4: 5 times by level 20 (4, 8, 12, 16 and 20).');
    expect(atWords({ every: 1, from: 18 }, 20)).toBe('Every level from level 18: 3 times by level 20 (18, 19 and 20).');
    expect(atWords({ every: 5, from: 20 }, 20)).toBe('Every 5 levels from level 20: 1 time by level 20 (20).');
    expect(atWords({ every: 2, from: 25 }, 20)).toBe('From level 25: past the highest level, 20.');
    expect(atWords([], 20)).toBe('No levels yet.');
  });
});

describe('an improvement as the section shows it', () => {
  it('where its levels are set, and what it gives', () => {
    expect(onOf(imp(DEF()))).toBe('class');
    expect(onOf({ id: 'x', label: 'X', on: 'all' })).toBe('all');
    expect(givesOf(imp(DEF()))).toBe('either');
    expect(givesOf({ id: 'x', label: 'X', increase: { points: 1 } })).toBe('points');
    expect(givesOf({ id: 'x', label: 'X', choice: 'feats' })).toBe('pick');
  });

  it('in words: its points, or its pick; each class\'s levels', () => {
    const def = DEF();
    const groups = increaseGroups(def);
    expect(givesWords(def, imp(def), groups)).toBe('2 points across Abilities, up to 20, or a Feat instead.');
    expect(givesWords(def, { id: 'x', label: 'X', increase: { points: 4, most: 1 } }, groups)).toBe('4 points across any stat, at most 1 on one.');
    expect(givesWords(def, { id: 'x', label: 'X', increase: { points: 1 } }, groups)).toBe('1 point across any stat.');
    expect(givesWords(def, { id: 'x', label: 'X', choice: 'feats' }, groups)).toBe('A pick from Feats.');
    expect(givesWords(def, { id: 'x', label: 'X', choice: 'feats', choice_count: 2 }, groups)).toBe('2 picks from Feats.');
    expect(eachClassWords(def, imp(def), 20)).toBe('FIGHTER 4 6 8 · ROGUE 4 8 12 16 20');
    expect(eachClassWords(DEF({ choices: [] }), imp(def), 20)).toBe('No class places it yet: set its levels on each class on CHOICES, under HIT DIE.');
  });

  it('the lists it may pick from: any without levels of its own; those picked through features give one', () => {
    expect(pickLists(DEF()).map((c) => c.id)).toEqual(['feats', 'styles']);
    expect(pickLists(DEF()).map(picksHere)).toEqual([true, false]);
    expect(picksHere({ ...pickLists(DEF())[1], picked: 'both' })).toBe(true);
    expect(classesOf(DEF()).map((c) => c.option.id)).toEqual(['fighter', 'rogue', 'mage']);
    const [fighter, , mage] = classesOf(DEF()).map((c) => c.option);
    expect(classLevels(fighter, 'asi')).toEqual([4, 6, 8]);
    expect(classLevels(mage, 'asi')).toBeNull();
  });
});

describe('made and changed', () => {
  it('a new one: D&D\'s 2 points ON EACH CLASS, with an id no option, feature or improvement has', () => {
    const made = withNewImprovement(DEF())!;
    expect(made.id).toBe('improvement');
    expect(imp(made.definition, 'improvement')).toEqual({ id: 'improvement', label: 'IMPROVEMENT', increase: { points: 2 } });
    expect(withNewImprovement(made.definition)!.id).toBe('improvement_2');
    expect(takenIds(DEF())).toContain('asi');
    const full = DEF({ levels: { improvements: Array.from({ length: 30 }, (_, i) => ({ id: `i${i}`, label: 'I', increase: { points: 1 } })) } });
    expect(withNewImprovement(full)).toBeNull();
    // Kept beside what LEVELS already has.
    expect((made.definition.levels as Record<string, unknown>).top).toBe(20);
  });

  it('ONE FOR ALL starts every 4 from 4; ON EACH CLASS keeps no levels of its own; blank words store nothing', () => {
    const all = withImprovement(DEF(), 'asi', { on: 'all' });
    expect(imp(all)).toMatchObject({ on: 'all', at: { every: 4, from: 4 } });
    const listed = withImprovement(all, 'asi', { at: [5, 10] });
    expect(imp(listed).at).toEqual([5, 10]);
    expect(imp(withImprovement(listed, 'asi', { on: 'class' }))).toEqual(ASI);
    expect(imp(withImprovement(DEF(), 'asi', { text: '' }))).toEqual(ASI);
    expect(imp(withImprovement(DEF(), 'asi', { text: 'Raise two.' })).text).toBe('Raise two.');
  });

  it('GIVES switched: the points kept, the list carried between OR INSTEAD and A PICK', () => {
    const pick = withGives(DEF(), 'asi', 'pick');
    expect(imp(pick)).toEqual({ id: 'asi', label: 'Ability Score Improvement', choice: 'feats' });
    const either = withGives(pick, 'asi', 'either');
    expect(imp(either)).toEqual({ id: 'asi', label: 'Ability Score Improvement', increase: { points: 2, instead: 'feats' } });
    expect(imp(withGives(DEF(), 'asi', 'points'))).toEqual({ id: 'asi', label: 'Ability Score Improvement', increase: { points: 2, stats: 'abilities', cap: 20 } });
    // From the points alone: the first list that gives a pick, or any.
    const points = withGives(DEF(), 'asi', 'points');
    expect(imp(withGives(points, 'asi', 'pick')).choice).toBe('feats');
    // The first that gives a pick, past one picked on its own.
    const stylesFirst = DEF({ choices: [DEF().choices![0], DEF().choices![2], DEF().choices![1]] });
    expect(imp(withGives(withGives(stylesFirst, 'asi', 'points'), 'asi', 'pick')).choice).toBe('feats');
    const noFeats = DEF({ choices: DEF().choices!.filter((c) => (c as { id: string }).id !== 'feats') });
    expect(imp(withGives(withGives(noFeats, 'asi', 'points'), 'asi', 'either')).increase).toEqual({ points: 2, stats: 'abilities', cap: 20, instead: 'styles' });
    expect(imp(withGives(withGives(DEF({ choices: [] }), 'asi', 'points'), 'asi', 'pick'))).toEqual({ id: 'asi', label: 'Ability Score Improvement' });
    expect(withGives(DEF(), 'gone', 'pick')).toEqual(DEF());
  });

  it('deleted with every class\'s levels for it; the last one takes improvements away', () => {
    const gone = withoutImprovement(DEF(), 'asi');
    expect(improvementsOf(gone)).toEqual([]);
    expect(gone.levels).toEqual({ top: 20 });
    expect(choiceLists(gone)[0].options.map((o) => o.improvements)).toEqual([undefined, undefined, undefined]);
    expect(withoutImprovement(DEF({ levels: { improvements: [ASI] } }), 'asi').levels).toBeUndefined();
  });

  it('a class\'s levels set, changed, or taken off with NONE', () => {
    const mage = withClassLevels(DEF(), 'classes', 'mage', 'asi', [4, 8]);
    expect(choiceLists(mage)[0].options.map((o) => o.improvements)).toEqual([{ asi: [4, 6, 8] }, { asi: { every: 4, from: 4 } }, { asi: [4, 8] }]);
    const none = withClassLevels(mage, 'classes', 'fighter', 'asi', null);
    expect(choiceLists(none)[0].options[0]).not.toHaveProperty('improvements');
    expect(choiceLists(none)[0].options[2].improvements).toEqual({ asi: [4, 8] });
    // As the server reads it: a system the builder made this way has no problems there.
    expect(server.withImprovements(none).choices[0].options[2].features.map((f: { id: string }) => f.id)).toEqual(['asi@mage@4', 'asi@mage@8']);
  });
});

describe('TURN INTO AN IMPROVEMENT (8L4)', () => {
  const INC = { points: 2, stats: 'abilities', instead: 'feats' };
  const COPIES = DEF({ levels: { top: 20 }, choices: [
    { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [
      { id: 'fighter', label: 'Fighter', features: [
        { id: 'grit', label: 'Grit', at: 1 },
        { id: 'asi', label: 'Ability Score Improvement', at: 4, text: 'Raise two.', increase: INC },
        { id: 'asi_8', label: 'ability score improvement ', at: 8, increase: { ...INC, most: 2 } },
        { id: 'asi_8b', label: 'Ability Score Improvement', at: 8, increase: INC },
        { id: 'asi_12', label: 'Ability Score Improvement', at: 12, increase: INC, modifiers: [{ target: 'might', amount: '1' }] },
      ] },
      { id: 'rogue', label: 'Rogue', features: [
        { id: 'asi_r4', label: 'Ability Score Improvement', at: 4, increase: INC },
        { id: 'asi_r10', label: 'Ability Score Improvement', at: 10, increase: { points: 1 } },
      ] },
    ] },
    DEF().choices![1],
    // A feat's feature of the same name isn't a class's: not a copy.
    { id: 'boons', one: 'Boon', many: 'Boons', picked: 'features', options: [{ id: 'blessed', label: 'Blessed', features: [{ id: 'asi_boon', label: 'Ability Score Improvement', increase: INC }] }] },
  ] });

  it('the copies of the same name and increase in every class; those that differ left, with why', () => {
    const found = copiesOf(COPIES, 'asi')!;
    expect(found.turned.map((c) => [c.option, c.feature, c.at])).toEqual([['fighter', 'asi', 4], ['fighter', 'asi_8', 8], ['rogue', 'asi_r4', 4]]);
    expect(found.left).toEqual([
      { name: 'FIGHTER', at: 8, why: 'a second at that level' },
      { name: 'FIGHTER', at: 12, why: 'it also has modifiers' },
      { name: 'ROGUE', at: 10, why: 'another increase' },
    ]);
    expect(copiesWords(found.turned)).toBe('FIGHTER 4 8 · ROGUE 4');
    // Only a class's feature with an increase.
    expect(copiesOf(COPIES, 'grit')).toBeNull();
    expect(copiesOf(COPIES, 'asi_boon')).toBeNull();
    expect(copiesOf(COPIES, 'gone')).toBeNull();
  });

  it('turned: one improvement ON EACH CLASS at the copies\' levels, the copies gone, their ids kept; the server runs it under them', () => {
    const made = withTurnedIntoImprovement(COPIES, 'asi')!;
    expect(made.id).toBe('ability_score_improvement');
    expect(improvementsOf(made.definition)).toEqual([{ id: 'ability_score_improvement', label: 'Ability Score Improvement', text: 'Raise two.', increase: INC,
      was: { fighter: { 4: 'asi', 8: 'asi_8' }, rogue: { 4: 'asi_r4' } } }]);
    const [fighter, rogue] = choiceLists(made.definition)[0].options;
    expect(fighter.features!.map((f) => (f as { id: string }).id)).toEqual(['grit', 'asi_8b', 'asi_12']);
    expect(fighter.improvements).toEqual({ ability_score_improvement: [4, 8] });
    expect(rogue.features!.map((f) => (f as { id: string }).id)).toEqual(['asi_r10']);
    expect(rogue.improvements).toEqual({ ability_score_improvement: [4] });
    expect(problems(made.definition)).toEqual([]);
    expect(server.withImprovements(made.definition).choices[0].options[0].features.map((f: { id: string }) => f.id)).toEqual(['grit', 'asi_8b', 'asi_12', 'asi', 'asi_8']);
    // At the most improvements, nothing.
    const full = { ...COPIES, levels: { improvements: Array.from({ length: 30 }, (_, i) => ({ id: `i${i}`, label: 'I', increase: { points: 1 } })) } } as Definition;
    expect(withTurnedIntoImprovement(full, 'asi')).toBeNull();
    expect(withTurnedIntoImprovement(COPIES, 'grit')).toBeNull();
  });
});

describe('an improvement\'s LEARNS SPELLS kept through the builder (9d4a; its own setting comes in 9d4c)', () => {
  it('its words or what it gives changed, what it teaches stays', () => {
    const learns = { count: 2, least: 1, most: 'ceil(@mage_level / 2)' };
    const def = { levels: { improvements: [{ id: 'pages', label: 'New Pages', learns }] } } as never;
    const imps = (d: unknown) => ((d as { levels: { improvements: { learns?: unknown }[] } }).levels.improvements);
    expect(imps(withImprovement(def, 'pages', { text: 'Two more.' }))[0].learns).toEqual(learns);
    expect(imps(withGives(def, 'pages', 'points'))[0].learns).toEqual(learns);
  });
});
