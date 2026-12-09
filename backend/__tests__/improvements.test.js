/**
 * Improvements (8L1; approved mockup docs/mockups/feature-at-levels.html, 2026-12-02): made once on LEVELS, placed on
 * each class at its levels (LISTED or EVERY n FROM m) or by character level for everyone, and run as features, one for
 * each time it comes, each spent or picked under on its own: LEVEL UP's increase, OR A FEAT INSTEAD, has(asi).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { createRequire } from 'module';
import { makeTestDb, run } from './helpers/testDb.js';

const require_ = createRequire(import.meta.url);
const { levelsAt, withImprovements, improvementsOf, ALL_LIST, improvementsText, improvementsFrom } = require_('../systemBuilder/improvements');
const { checkDefinition } = require_('../systemBuilder/definition');
const { PICKS_KEY, INCREASES_KEY, heldOf, unlockedOf, picksOf, effectiveData, workedOf, ownableOf } = require_('../systemBuilder/choices');
const { pickAction } = require_('../systemBuilder/picking');
const { levelAction, OWED_KEY } = require_('../systemBuilder/levelUp');
const citysys = require_('../systemBuilder/citysys');
const { readChoicesFile } = require_('../systemBuilder/choicesImport');
const runtime = require_('../systemBuilder/runtime');

const ASI = { id: 'asi', label: 'Ability Score Improvement', text: 'Raise two, or take a feat.', increase: { points: 2, most: 2, stats: 'abilities', cap: 20, instead: 'feats' } };
const TALENT = { id: 'talent', label: 'Talent', choice: 'feats', on: 'all', at: { every: 2, from: 2 } };
const SYSTEM = (over = {}) => ({
  format: 1, name: 'Improved', core: { advancement: ['milestone'] },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }, { id: 'wits', label: 'Wits' }] }],
  levels: { improvements: [ASI, TALENT] },
  choices: [
    { id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, options: [
      { id: 'fighter', label: 'Fighter', improvements: { asi: [4, 6, 8] }, features: [{ id: 'second_wind', label: 'Second Wind', at: 1 }] },
      { id: 'rogue', label: 'Rogue', improvements: { asi: { every: 4, from: 4 } } },
    ] },
    { id: 'feats', one: 'Feat', many: 'Feats', picks: 'any', picked: 'features', options: [{ id: 'tough', label: 'Tough' }, { id: 'alert', label: 'Alert' }] },
  ],
  ...over,
});
const RUN = withImprovements(SYSTEM());
const at = (...classes) => ({ might: 12, wits: 10, [PICKS_KEY]: { classes: classes.map(([option, level]) => ({ option, level })) } });
const ids = (def, data) => unlockedOf(picksOf(def, data)).map((u) => u.feature.id);

describe('an improvement\'s levels', () => {
  it('LISTED, each once, low to high, within the levels; EVERY n FROM m, up to the highest', () => {
    expect(levelsAt([8, 4, 4, 19])).toEqual([4, 8, 19]);
    expect(levelsAt([0, 4, 31, 2.5, '6'])).toEqual([4]);
    expect(levelsAt({ every: 4, from: 4 })).toEqual([4, 8, 12, 16, 20, 24, 28]);
    expect(levelsAt({ every: 1, from: 1 }, 3)).toEqual([1, 2, 3]);
    expect(levelsAt({ every: 5, from: 5 }, 20)).toEqual([5, 10, 15, 20]);
    for (const nothing of [{ every: 0, from: 1 }, { every: 2 }, { from: 2 }, null, 'every 4', {}]) expect(levelsAt(nothing)).toEqual([]);
  });
});

describe('as the game runs it', () => {
  it('a feature on each class at each of its levels, with its own id; ONE FOR ALL on a list everyone has', () => {
    const [classes, feats, all] = RUN.choices;
    const fighter = classes.options[0];
    expect(fighter.features.map((f) => [f.id, f.at])).toEqual([['second_wind', 1], ['asi@fighter@4', 4], ['asi@fighter@6', 6], ['asi@fighter@8', 8]]);
    expect(fighter.features[1]).toEqual({ id: 'asi@fighter@4', label: 'Ability Score Improvement', text: 'Raise two, or take a feat.', at: 4, improvement: 'asi', increase: ASI.increase });
    expect(classes.options[1].features.map((f) => f.id)).toEqual(['asi@rogue@4', 'asi@rogue@8', 'asi@rogue@12', 'asi@rogue@16', 'asi@rogue@20', 'asi@rogue@24', 'asi@rogue@28']);
    expect(feats).toEqual(SYSTEM().choices[1]);
    expect(all).toEqual({ id: ALL_LIST, one: 'Improvement', many: 'Improvements', picked: 'everyone', options: [{ id: ALL_LIST, label: 'Level',
      features: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30].map((n) => ({ id: `talent@${n}`, label: 'Talent', at: n, improvement: 'talent', choice: 'feats' })) }] });
    // Untouched where there are none, and never written back into the system as made.
    const plain = SYSTEM({ levels: {} });
    expect(withImprovements(plain)).toBe(plain);
    expect(SYSTEM().choices[0].options[0].features).toHaveLength(1);
    // A class's placing of an improvement ONE FOR ALL, or of none, adds nothing.
    const odd = withImprovements(SYSTEM({ choices: [{ ...SYSTEM().choices[0], options: [{ id: 'fighter', label: 'Fighter', improvements: { talent: [2], gone: [2] } }] }, SYSTEM().choices[1]] }));
    expect(odd.choices[0].options[0].features).toBeUndefined();
    // Only a class places one: an option of a list without levels gets nothing.
    const flat = withImprovements(SYSTEM({ choices: [{ ...SYSTEM().choices[0], levelled: false }, SYSTEM().choices[1]] }));
    expect(flat.choices[0].options[0].features.map((f) => f.id)).toEqual(['second_wind']);
    // No list everyone has when nothing is ONE FOR ALL.
    expect(withImprovements(SYSTEM({ levels: { improvements: [ASI] } })).choices.map((c) => c.id)).toEqual(['classes', 'feats']);
    // Several ONE FOR ALL, in the order of their levels.
    const two = withImprovements(SYSTEM({ levels: { improvements: [ASI, { ...TALENT, at: [2, 6] }, { id: 'boost', label: 'Boost', increase: { points: 1 }, on: 'all', at: [5] }] } }));
    expect(two.choices[2].options[0].features.map((f) => f.id)).toEqual(['talent@2', 'boost@5', 'talent@6']);
  });

  it('each time unlocked by its own level: the class\'s, and the character\'s total for ONE FOR ALL', () => {
    expect(ids(RUN, at(['fighter', 5]))).toEqual(['second_wind', 'asi@fighter@4', 'talent@2', 'talent@4']);
    // Multiclassed: each class's own times, never mixed up; the talents by the total, 8.
    expect(ids(RUN, at(['fighter', 4], ['rogue', 4]))).toEqual(['second_wind', 'asi@fighter@4', 'asi@rogue@4', 'talent@2', 'talent@4', 'talent@6', 'talent@8']);
  });

  it('has(asi) once it has come at least once, and asi is a name has() may read', () => {
    const reads = SYSTEM();
    reads.choices[0].options[0].features = [{ id: 'second_wind', label: 'Second Wind', at: 1, modifiers: [{ target: 'wits', amount: 'if(has(asi), 100, 0)' }] }];
    expect(checkDefinition(reads).problems).toEqual([]);
    expect(effectiveData(withImprovements(reads), at(['fighter', 3])).wits).toBe(10);
    expect(effectiveData(withImprovements(reads), at(['fighter', 4])).wits).toBe(110);
    expect(ownableOf(SYSTEM()).get('asi')).toBe('Ability Score Improvement');
    expect(heldOf(RUN, at(['fighter', 4])).map((p) => p.option.id)).toEqual(['fighter', ALL_LIST]);
  });
});

describe('at the table: each time spent or picked on its own', () => {
  it('LEVEL UP to 8 asks for that time\'s points; the time before keeps its own', () => {
    const before = { ...at(['fighter', 7]), [INCREASES_KEY]: { 'asi@fighter@4': { might: 2 }, 'asi@fighter@6': { wits: 2 } }, [OWED_KEY]: 1 };
    expect(levelAction(RUN, before, { kind: 'up', list: 'classes', option: 'fighter' }).error).toBe('Spend Ability Score Improvement\'s points, or pick a Feat, first');
    const up = levelAction(RUN, before, { kind: 'up', list: 'classes', option: 'fighter', increases: { 'asi@fighter@8': { might: 1, wits: 1 } } });
    expect(up.ok).toBe(true);
    expect(up.data[INCREASES_KEY]).toEqual({ 'asi@fighter@4': { might: 2 }, 'asi@fighter@6': { wits: 2 }, 'asi@fighter@8': { might: 1, wits: 1 } });
    expect(effectiveData(RUN, up.data).might).toBe(12 + 2 + 1);
    expect(effectiveData(RUN, up.data).wits).toBe(10 + 2 + 1);
    expect(workedOf(RUN, up.data).from.might).toEqual([{ feature: 'Ability Score Improvement', amount: 2 }, { feature: 'Ability Score Improvement', amount: 1 }]);
  });

  it('OR A FEAT INSTEAD at one time, the points at another; a talent under each of its times', () => {
    const data = { ...at(['fighter', 6]), [INCREASES_KEY]: { 'asi@fighter@4': { might: 2 } } };
    const feat = pickAction(RUN, data, { kind: 'pick', list: 'feats', option: 'tough', from: 'asi@fighter@6' }, {});
    expect(feat.ok).toBe(true);
    expect(picksOf(RUN, feat.data).filter((p) => p.list.id === 'feats').map((p) => [p.option.id, p.from])).toEqual([['tough', 'asi@fighter@6']]);
    // Its time is taken: no second feat there.
    expect(pickAction(RUN, feat.data, { kind: 'pick', list: 'feats', option: 'alert', from: 'asi@fighter@6' }, {}).ok).toBe(false);
    // A talent at character level 2, another at 4: each its own pick.
    const t2 = pickAction(RUN, feat.data, { kind: 'pick', list: 'feats', option: 'alert', from: 'talent@2' }, {});
    expect(t2.ok).toBe(true);
    expect(workedOf(RUN, t2.data).opens.filter((o) => o.feature.startsWith('talent@')).map((o) => [o.feature, o.used])).toEqual([['talent@2', 1], ['talent@4', 0], ['talent@6', 0]]);
  });
});

describe('checked as the system is saved', () => {
  const problems = (over) => checkDefinition(SYSTEM(over)).problems;
  // The improvements alone, with classes that place none.
  const plain = SYSTEM().choices.map((c) => ({ ...c, options: c.options.map(({ improvements, ...o }) => o) }));
  const with_ = (imps) => problems({ levels: { improvements: imps }, choices: plain });
  it('a good system has none', () => {
    expect(problems()).toEqual([]);
    expect(with_([{ id: 'boost', label: 'Boost', increase: { points: 1 } }])).toEqual([]);
  });

  it('what it gives, checked as a feature\'s, and its id shared with options and features', () => {
    expect(with_([{ id: 'asi', label: 'ASI' }])).toEqual([{ where: 'levels, improvement asi', message: 'Gives points, a pick, or points or a pick, or spells to learn' }]);
    expect(with_([{ ...ASI, choice: 'feats' }])).toEqual([{ where: 'levels, improvement asi', message: 'Points or a pick: a pick in place of the points is its OR INSTEAD' }]);
    expect(with_([{ ...ASI, increase: { points: 0 } }])).toEqual([{ where: 'levels, improvement asi, increase, points', message: 'From 1 to 10 points' }]);
    expect(with_([{ ...ASI, id: 'tough' }])).toEqual([{ where: 'levels, improvement tough', message: 'Another option or feature has this id already' }]);
    expect(with_([ASI, { ...ASI, label: 'Again' }])).toEqual([{ where: 'levels, improvement asi', message: 'Another option or feature has this id already' }]);
    expect(with_([{ ...ASI, label: '' }])).toEqual([{ where: 'levels, improvement asi, label', message: 'Cannot be blank' }]);
    expect(with_([{ ...ASI, colour: 'red' }])).toEqual([{ where: 'levels, improvement asi, colour', message: 'Not part of an improvement' }]);
    expect(with_({})).toEqual([{ where: 'levels, improvements', message: 'Must be a list of improvements' }]);
    expect(with_([...Array.from({ length: 31 }, (_, i) => ({ id: `i${i}`, label: 'I', increase: { points: 1 } }))])).toEqual([{ where: 'levels, improvements', message: 'At most 30 improvements' }]);
    expect(with_(['junk'])).toEqual([{ where: 'levels, improvement 1', message: 'Must be an improvement' }]);
  });

  it('a pick from a list like feats, picked through features; never a class', () => {
    expect(with_([{ id: 't', label: 'T', choice: 'classes' }])).toEqual([{ where: 'levels, improvement t, choice', message: 'CLASSES has levels of its own: an improvement gives a pick from a list like feats or talents' }]);
    expect(with_([{ ...ASI, increase: { points: 2, instead: 'classes' } }])).toContainEqual({ where: 'levels, improvement asi, increase, instead', message: 'CLASSES has levels of its own: an improvement gives a pick from a list like feats or talents' });
    const own = SYSTEM().choices.map((c) => (c.id === 'feats' ? { ...c, picked: 'own' } : c));
    expect(problems({ choices: own, levels: { improvements: [ASI, { id: 't', label: 'T', choice: 'feats' }] } })).toEqual([
      { where: 'levels, improvement asi, increase, instead', message: 'FEATS is picked on its own: set it to THROUGH FEATURES or BOTH' },
      { where: 'levels, improvement t, choice', message: 'FEATS is picked on its own: set it to THROUGH FEATURES or BOTH' },
    ]);
    expect(with_([{ id: 't', label: 'T', choice: 'gone' }])).toEqual([{ where: 'levels, improvement t, choice', message: 'Not one of this system\'s lists' }]);
  });

  it('where its levels are set: ONE FOR ALL here, with a character level; ON EACH CLASS on each class', () => {
    expect(with_([ASI, { ...TALENT, at: undefined }])).toEqual([{ where: 'levels, improvement talent, at', message: 'Needs its levels: ONE FOR ALL sets them here' }]);
    expect(with_([ASI, { ...TALENT, at: [] }])).toEqual([{ where: 'levels, improvement talent, at', message: 'Needs a level' }]);
    expect(with_([ASI, { ...TALENT, at: [2, 2] }])).toEqual([{ where: 'levels, improvement talent, at', message: 'Each level once' }]);
    expect(with_([ASI, { ...TALENT, at: [0, 31] }])).toEqual([{ where: 'levels, improvement talent, at', message: 'Levels from 1 to 30' }]);
    expect(with_([ASI, { ...TALENT, at: Array.from({ length: 31 }, (_, i) => i + 1) }])).toContainEqual({ where: 'levels, improvement talent, at', message: 'At most 30 levels' });
    expect(with_([ASI, { ...TALENT, at: { every: 0, from: 31, by: 1 } }])).toEqual([
      { where: 'levels, improvement talent, at, by', message: 'Not part of every so many levels' },
      { where: 'levels, improvement talent, at, every', message: 'Every 1 to 30 levels' },
      { where: 'levels, improvement talent, at, from', message: 'From a level of 1 to 30' },
    ]);
    expect(with_([ASI, { ...TALENT, at: 'every 2' }])).toEqual([{ where: 'levels, improvement talent, at', message: 'Its levels: a list of levels, or every so many from one' }]);
    expect(with_([ASI, { ...TALENT, on: 'some' }])).toEqual([{ where: 'levels, improvement talent, on', message: 'class (on each class) or all (one for all, by character level)' }]);
    expect(with_([{ ...ASI, at: [4] }, TALENT])).toEqual([{ where: 'levels, improvement asi, at', message: 'ON EACH CLASS: each class sets its levels' }]);
    // No character level: no list with levels, no stat called level.
    const flat = SYSTEM({ choices: [SYSTEM().choices[1]], levels: { improvements: [TALENT] } });
    expect(checkDefinition(flat).problems).toEqual([{ where: 'levels, improvement talent', message: 'There is no character level here: a list with levels, or a stat called level' }]);
    // A stat called level is one.
    const ownLevel = { ...flat, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }, { id: 'wits', label: 'Wits' }, { id: 'level', label: 'Level' }] }] };
    expect(checkDefinition(ownLevel).problems).toEqual([]);
  });

  it('a class places one ON EACH CLASS, at its own levels; only a class does', () => {
    const classes = (improvements, levelled = true) => [{ ...SYSTEM().choices[0], levelled, options: [{ id: 'fighter', label: 'Fighter', improvements }] }, SYSTEM().choices[1]];
    expect(problems({ choices: classes({ gone: [4] }) })).toEqual([{ where: 'list classes, option fighter, improvements, gone', message: 'Not one of this system\'s improvements' }]);
    expect(problems({ choices: classes({ talent: [4] }) })).toEqual([{ where: 'list classes, option fighter, improvements, talent', message: 'ONE FOR ALL: its levels are set on LEVELS, by character level' }]);
    expect(problems({ choices: classes({ asi: [4, 4] }) })).toEqual([{ where: 'list classes, option fighter, improvements, asi', message: 'Each level once' }]);
    expect(problems({ choices: classes([4]) })).toEqual([{ where: 'list classes, option fighter, improvements', message: 'Must name improvements and their levels' }]);
    expect(problems({ choices: classes({ asi: [4] }, false) })).toContainEqual({ where: 'list classes, option fighter, improvements', message: 'Only a class, an option of a levelled list, places improvements at its levels' });
  });
});

describe('carried out and back', () => {
  it('the system file keeps improvements and each class\'s levels unchanged', () => {
    const definition = SYSTEM();
    const file = citysys.buildFile({ definition, version: 1, origin: 'sys_improvedimproved1' });
    const read = citysys.readFile(JSON.stringify(file));
    expect(read.problems).toEqual([]);
    expect(read.file.definition.levels.improvements).toEqual([ASI, TALENT]);
    expect(read.file.definition.choices[0].options.map((o) => o.improvements)).toEqual([{ asi: [4, 6, 8] }, { asi: { every: 4, from: 4 } }]);
    expect(improvementsOf(read.file.definition).map((i) => i.id)).toEqual(['asi', 'talent']);
  });

  it('CHOICES\' IMPORT keeps a class\'s improvements, set in the builder, as it updates the class', () => {
    const r = readChoicesFile(SYSTEM(), 'classes', ['[options]', 'name, description', 'Fighter, "A trained hand."', 'Monk, "Still."'].join('\n'));
    expect(r.ok).toBe(true);
    expect(r.list.options.map((o) => [o.id, o.description, o.improvements])).toEqual([
      ['fighter', 'A trained hand.', { asi: [4, 6, 8] }], ['rogue', undefined, { asi: { every: 4, from: 4 } }], ['monk', 'Still.', undefined],
    ]);
  });
});

describe('the running game', () => {
  const ID = 'sys_improvedimproved1';
  let db;
  beforeEach(async () => {
    db = await makeTestDb();
    const def = JSON.stringify(SYSTEM());
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Improved', def, def]);
  });

  it('loads a system with its improvements as features, and the sheet\'s lists show them', async () => {
    await new Promise((resolve) => runtime.load(db, resolve));
    const fighter = runtime.definitionOf(ID).choices[0].options[0];
    expect(fighter.features.map((f) => f.id)).toEqual(['second_wind', 'asi@fighter@4', 'asi@fighter@6', 'asi@fighter@8']);
    const shown = runtime.render(ID).choices.find((c) => c.id === 'classes').options.find((o) => o.id === 'fighter');
    expect(shown.features.map((f) => [f.id, f.at, f.improvement])).toEqual([['second_wind', 1, undefined], ['asi@fighter@4', 4, 'asi'], ['asi@fighter@6', 6, 'asi'], ['asi@fighter@8', 8, 'asi']]);
    // ONE FOR ALL's under IMPROVEMENTS, every character's (8L3).
    expect(runtime.render(ID).choices.find((c) => c.id === ALL_LIST)).toMatchObject({ one: 'Improvement', many: 'Improvements', picked: 'everyone' });
  });
});

describe('CHOICES\' IMPORT\'s improvements column (8L2b)', () => {
  const file = (...rows) => ['[options]', 'name, improvements', ...rows].join('\n');
  const read = (text, def = SYSTEM()) => readChoicesFile(def, 'classes', text);
  const levels = (r) => Object.fromEntries(r.list.options.map((o) => [o.id, o.improvements]));

  it('a cell as written and read: each ON EACH CLASS by name, LISTED or EVERY n FROM m', () => {
    expect(improvementsText(SYSTEM(), { asi: [4, 6, 8] })).toBe('Ability Score Improvement: 4 6 8');
    expect(improvementsText(SYSTEM(), { asi: { every: 4, from: 4 }, talent: [2] })).toBe('Ability Score Improvement: every 4 from 4');
    expect(improvementsText(SYSTEM(), undefined)).toBe('');
    expect(improvementsText(SYSTEM(), {})).toBe('');
    expect(improvementsFrom(SYSTEM(), ' ability score improvement : 4, 8 12 ')).toEqual({ placed: { asi: [4, 8, 12] } });
    expect(improvementsFrom(SYSTEM(), 'Ability Score Improvement: every 4 levels from 2')).toEqual({ placed: { asi: { every: 4, from: 2 } } });
    expect(improvementsFrom(SYSTEM(), 'Ability Score Improvement: Every 1 From 1;')).toEqual({ placed: { asi: { every: 1, from: 1 } } });
    expect(improvementsFrom(SYSTEM(), 'Talent: 2')).toEqual({ error: 'Talent: no improvement ON EACH CLASS is called that' });
    expect(improvementsFrom(SYSTEM(), 'Talents : 2')).toEqual({ error: 'Talents: no improvement ON EACH CLASS is called that' });
    expect(improvementsFrom(SYSTEM(), 'Ability Score Improvement')).toEqual({ error: 'Ability Score Improvement: levels like 4 8 12, or every 4 from 4' });
    expect(improvementsFrom(SYSTEM(), 'Ability Score Improvement: four')).toEqual({ error: 'Ability Score Improvement: levels like 4 8 12, or every 4 from 4' });
    expect(improvementsFrom(SYSTEM(), 'Ability Score Improvement: 4 4')).toEqual({ error: 'Ability Score Improvement: levels like 4 8 12, or every 4 from 4 (each level once)' });
    expect(improvementsFrom(SYSTEM(), 'Ability Score Improvement: every 0 from 4')).toEqual({ error: 'Ability Score Improvement: levels like 4 8 12, or every 4 from 4 (every 1 to 30 levels)' });
    expect(improvementsFrom(SYSTEM(), 'Ability Score Improvement: 4; Ability Score Improvement: 8')).toEqual({ error: 'Ability Score Improvement: named twice' });
  });

  it('a class added with its levels, one changed, one taken away with -; an empty cell leaves them', () => {
    const r = read(file('Fighter, Ability Score Improvement: 4 8', 'Rogue, -', 'Monk, Ability Score Improvement: every 5 from 5', 'Wizard, '));
    expect(r.skipped).toEqual([]);
    expect(levels(r)).toEqual({ fighter: { asi: [4, 8] }, rogue: undefined, monk: { asi: { every: 5, from: 5 } }, wizard: undefined });
    expect(r.changed.options).toEqual([
      { line: 3, option: 'Fighter', parts: [{ part: 'improvements', from: 'Ability Score Improvement: 4 6 8', to: 'Ability Score Improvement: 4 8' }] },
      { line: 4, option: 'Rogue', parts: [{ part: 'improvements', from: 'Ability Score Improvement: every 4 from 4', to: '' }] },
    ]);
    // The same again changes nothing.
    expect(read(file('Fighter, Ability Score Improvement: 4 6 8', 'Rogue,')).changes).toBe(0);
  });

  it('a row with a mistake skipped and named, the rest going in', () => {
    const r = read(file('Fighter, Talent: 2', 'Rogue, Ability Score Improvement: 8'));
    expect(r.skipped).toEqual([{ line: 3, message: 'Fighter: improvements: Talent: no improvement ON EACH CLASS is called that' }]);
    expect(levels(r)).toEqual({ fighter: { asi: [4, 6, 8] }, rogue: { asi: [8] } });
  });

  it('ignored, and said, on a list without levels or in a system with none ON EACH CLASS', () => {
    expect(readChoicesFile(SYSTEM(), 'feats', ['[options]', 'name, improvements', 'Tough, Ability Score Improvement: 4'].join('\n')).notes)
      .toEqual([{ line: 2, message: 'FEATS isn\'t levelled, so the improvements column is ignored' }]);
    const none = read(file('Fighter, Ability Score Improvement: 4'), SYSTEM({ levels: { improvements: [TALENT] } }));
    expect(none.notes).toEqual([{ line: 2, message: 'This system has no improvement ON EACH CLASS, made on LEVELS, so the improvements column is ignored' }]);
    expect(none.changes).toBe(0);
  });
});

describe('TURN INTO AN IMPROVEMENT: the copies\' ids kept (8L4)', () => {
  // As a system was made before improvements: a copy of the same feature at each level.
  const COPIES = SYSTEM({ levels: {}, choices: [
    { ...SYSTEM().choices[0], options: [{ id: 'fighter', label: 'Fighter', features: [
      { id: 'second_wind', label: 'Second Wind', at: 1 },
      { id: 'asi', label: 'Ability Score Improvement', at: 4, increase: ASI.increase },
      { id: 'asi_8', label: 'Ability Score Improvement', at: 8, increase: ASI.increase },
    ] }] },
    SYSTEM().choices[1],
  ] });
  // Turned, as the builder turns it: one improvement on the Fighter at 4 and 8, the copies' ids kept.
  const TURNED = SYSTEM({ levels: { improvements: [{ ...ASI, was: { fighter: { 4: 'asi', 8: 'asi_8' } } }] }, choices: [
    { ...SYSTEM().choices[0], options: [{ id: 'fighter', label: 'Fighter', features: [{ id: 'second_wind', label: 'Second Wind', at: 1 }], improvements: { asi_score: [4, 8, 12] } }] },
    SYSTEM().choices[1],
  ] });
  TURNED.levels.improvements[0].id = 'asi_score';
  const sheet = { ...at(['fighter', 8]), [INCREASES_KEY]: { asi: { might: 2 } }, [PICKS_KEY]: { classes: [{ option: 'fighter', level: 8 }], feats: [{ option: 'tough', from: 'asi_8' }] } };

  it('each time a copy was runs under its id; a new level under the improvement\'s', () => {
    expect(checkDefinition(COPIES).problems).toEqual([]);
    expect(checkDefinition(TURNED).problems).toEqual([]);
    expect(withImprovements(TURNED).choices[0].options[0].features.map((f) => [f.id, f.at, f.improvement]))
      .toEqual([['second_wind', 1, undefined], ['asi', 4, 'asi_score'], ['asi_8', 8, 'asi_score'], ['asi_score@fighter@12', 12, 'asi_score']]);
  });

  it('a character keeps what they spent and picked, before and after: nothing on the sheet moves', () => {
    for (const def of [COPIES, withImprovements(TURNED)]) {
      expect(effectiveData(def, sheet).might).toBe(12 + 2);
      expect(picksOf(def, sheet).filter((p) => p.list.id === 'feats').map((p) => [p.option.id, p.from])).toEqual([['tough', 'asi_8']]);
    }
  });

  it('checked: classes of the system, levels, ids no option or feature has', () => {
    const was = (w) => checkDefinition({ ...TURNED, levels: { improvements: [{ ...TURNED.levels.improvements[0], was: w }] } }).problems;
    expect(was('asi')).toEqual([{ where: 'levels, improvement asi_score, was', message: 'The ids its copies had, by class and level' }]);
    expect(was({ wizard: { 4: 'asi' } })).toEqual([{ where: 'levels, improvement asi_score, was, wizard', message: 'Not one of this system\'s classes' }]);
    expect(was({ fighter: [4] })).toEqual([{ where: 'levels, improvement asi_score, was, fighter', message: 'Must name an id at each level' }]);
    expect(was({ fighter: { 0: 'asi', four: 'asi_8' } })).toEqual([
      { where: 'levels, improvement asi_score, was, fighter, 0', message: 'A level from 1 to 30' },
      { where: 'levels, improvement asi_score, was, fighter, four', message: 'A level from 1 to 30' },
    ]);
    expect(was({ fighter: { 4: 'second_wind' } })).toEqual([{ where: 'levels, improvement asi_score, was, fighter, 4', message: 'Another option or feature has this id already' }]);
    expect(was({ fighter: { 4: 'Not An Id' } })).toEqual([{ where: 'levels, improvement asi_score, was, fighter, 4', message: 'Ids use lowercase letters, digits and _, starting with a letter' }]);
    // Kept while ONE FOR ALL, for switching back; the game reads them on each class only.
    const all = { ...TURNED, levels: { improvements: [{ ...TURNED.levels.improvements[0], on: 'all', at: [4] }] }, choices: [{ ...TURNED.choices[0], options: [{ ...TURNED.choices[0].options[0], improvements: undefined }] }, TURNED.choices[1]] };
    expect(checkDefinition(all).problems).toEqual([]);
    expect(withImprovements(all).choices.find((c) => c.id === ALL_LIST).options[0].features.map((f) => f.id)).toEqual(['asi_score@4']);
  });

  it('carried out and back in the system file', () => {
    const read = citysys.readFile(JSON.stringify(citysys.buildFile({ definition: TURNED, version: 1, origin: 'sys_improvedimproved1' })));
    expect(read.problems).toEqual([]);
    expect(read.file.definition.levels.improvements[0].was).toEqual({ fighter: { 4: 'asi', 8: 'asi_8' } });
  });
});
