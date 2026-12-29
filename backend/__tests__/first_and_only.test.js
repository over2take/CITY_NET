/**
 * What only a first class gives, which of a list a feature offers, and a condition's AT LEAST (approved mockup
 * docs/mockups/features-and-dice.html, part 5, 2026-12-28).
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { workedOf, choicesShown, effectiveData, opensTo, PICKS_KEY } = require_('../systemBuilder/choices');
const { pickAction } = require_('../systemBuilder/picking');
const { levelAction } = require_('../systemBuilder/levelUp');
const { withImportedPicks } = require_('../systemBuilder/sheetImport');
const { conditionsOf } = require_('../systemBuilder/conditions');
const { metaOf } = require_('../systemBuilder/runtime');
const citysys = require_('../systemBuilder/citysys');

const GAME = (change = () => {}) => {
  const def = {
    format: 1, name: 'Firstfall',
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'grit', label: 'Grit' }, { id: 'guard', label: 'Guard' }] }],
    derived: [{ id: 'ward', label: 'Ward', formula: '@guard + 1' }],
    conditions: { bark: { name: 'Barkskin', ends: 'rounds', rounds: 3, applied: true, modifiers: [{ target: 'ward', way: 'least', amount: 16 }] } },
    choices: [
      { id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, options: [
        { id: 'fighter', label: 'Fighter', features: [
          { id: 'drill', label: 'Drill', first: true, modifiers: [{ target: 'grit', amount: '2' }] },
          { id: 'fighter_skills', label: 'Fighter Skills', first: true, choice: 'skills', choice_count: 2, only: ['climb', 'swim'] }] },
        { id: 'rogue', label: 'Rogue', features: [
          { id: 'nerve', label: 'Nerve', first: true, modifiers: [{ target: 'grit', amount: '5' }] },
          { id: 'knack', label: 'Knack', modifiers: [{ target: 'guard', amount: '1' }] },
          { id: 'rogue_skills', label: 'Rogue Skills', choice: 'skills' }] }] },
      { id: 'skills', one: 'Skill', many: 'Skills', picked: 'features', table: 'd3', players: 'either', options: [
        { id: 'climb', label: 'Climb', roll: '1' }, { id: 'swim', label: 'Swim', roll: '2' }, { id: 'lore', label: 'Lore', roll: '3' }] },
    ],
  };
  change(def);
  return def;
};
const at = (path) => (value) => checkDefinition(GAME((d) => path(d, value))).problems.map((p) => `${p.where}: ${p.message}`);
const sheet = (classes, skills = [], more = {}) => ({ grit: 10, guard: 10, [PICKS_KEY]: { classes, skills }, ...more });
const F = { option: 'fighter', level: 1 }; const R = { option: 'rogue', level: 1 };
const grit = (data, def = GAME()) => effectiveData(def, data).grit;

describe('checked', () => {
  it('a sound game, kept by its file', () => {
    expect(checkDefinition(GAME()).problems).toEqual([]);
    const read = citysys.readFile(JSON.stringify(citysys.buildFile({ definition: GAME(), version: 1, origin: 'sys_firstfirstfirst1' })));
    expect(read.problems).toEqual([]);
    expect(read.file.definition.choices).toEqual(GAME().choices);
    expect(read.file.definition.conditions).toEqual(GAME().conditions);
  });
  it('ONLY: options of the list it opens, each once', () => {
    const only = at((d, v) => { d.choices[0].options[0].features[1].only = v; });
    const where = 'list classes, option fighter, feature fighter_skills, only';
    expect(only([])).toEqual([`${where}: 1 to 100 of the list's options`.replace('100', String(require_('../systemBuilder/choices').LIMITS.options))]);
    expect(only('climb')).toHaveLength(1);
    expect(only(['climb', 'climb'])).toEqual([`${where}: An option named twice`]);
    expect(only(['climb', 'fly'])).toEqual([`${where}: fly is not one of the Skills`]);
    expect(at((d) => { const f = d.choices[0].options[0].features[0]; f.only = ['climb']; })()).toEqual(['list classes, option fighter, feature drill, only: Only a feature that opens a list says which of it']);
  });
  it('FIRST only on a class\'s feature', () => {
    expect(at((d, v) => { d.choices[0].options[0].features[0].first = v; })(false)).toEqual(['list classes, option fighter, feature drill, first: true, or nothing']);
    expect(at((d) => { d.choices[1].options[0].features = [{ id: 'grip', label: 'Grip', first: true }]; })()).toEqual(['list skills, option climb, feature grip, first: Only a feature of a class, an option of a levelled list, is for their first one only']);
  });
});

describe('only for their first class', () => {
  it('the first they took has it, a later one never; what is for every class as ever', () => {
    expect([grit(sheet([F])), grit(sheet([F, R])), grit(sheet([R, F])), grit(sheet([R]))]).toEqual([12, 12, 15, 15]);
    expect(effectiveData(GAME(), sheet([F, R])).guard).toBe(11);
    // However high it goes.
    expect(grit(sheet([F, { ...R, level: 9 }]))).toBe(12);
  });
  it('a list it opens is closed on a later one, its picks kept waiting; the sheet told which is later', () => {
    const w = workedOf(GAME(), sheet([R, F], [{ option: 'climb', from: 'fighter_skills' }, { option: 'lore', from: 'rogue_skills' }]));
    expect(w.opens.map((o) => o.feature)).toEqual(['rogue_skills']);
    expect(w.picks).toEqual([{ list: 'classes', option: 'rogue', level: 1 }, { list: 'classes', option: 'fighter', level: 1, later: true },
      { list: 'skills', option: 'climb', from: 'fighter_skills', level: null, waiting: true }, { list: 'skills', option: 'lore', from: 'rogue_skills', level: 1 }]
      .map((p) => expect.objectContaining(Object.fromEntries(Object.entries(p).filter(([k]) => k !== 'level')))));
    expect(w.picks[0]).not.toHaveProperty('later');
  });
  it('two lists of classes each have a first', () => {
    const def = GAME((d) => { d.choices.push({ id: 'paths', one: 'Path', many: 'Paths', levelled: true, options: [{ id: 'monk', label: 'Monk', features: [{ id: 'calm', label: 'Calm', first: true, modifiers: [{ target: 'grit', amount: '100' }] }] }] }); });
    expect(grit({ ...sheet([F, R]), [PICKS_KEY]: { classes: [F, R], paths: [{ option: 'monk', level: 1 }] } }, def)).toBe(112);
  });
  it('one a feature gave them isn\'t a class of their own: it takes nobody\'s place as first', () => {
    const def = GAME((d) => { d.choices[0].picked = 'both'; d.choices[0].options[1].features.push({ id: 'dabble', label: 'Dabble' }); d.choices.push({ id: 'gifts', one: 'Gift', many: 'Gifts', options: [{ id: 'squire', label: 'Squire', features: [{ id: 'taught', label: 'Taught', choice: 'classes' }] }] }); });
    const data = { ...sheet([]), [PICKS_KEY]: { gifts: [{ option: 'squire' }], classes: [{ ...R, from: 'taught' }, F] } };
    expect(workedOf(def, data).picks.find((p) => p.option === 'fighter')).not.toHaveProperty('later');
  });
  it('the sheet reads which features, by what the list calls one', () => {
    const [classes] = choicesShown(GAME());
    expect(classes.options[0].features[0].first).toBe('Class');
    expect(classes.options[1].features[1]).not.toHaveProperty('first');
    expect(classes.options[0].features[1]).toMatchObject({ opens: 'skills', opensCount: 2, opensOnly: ['climb', 'swim'] });
    expect(classes.options[1].features[2]).not.toHaveProperty('opensOnly');
  });
  it('raised by LEVEL UP, a second class owes none of its first-only picks', () => {
    const def = GAME((d) => { d.core = { advancement: ['milestone'] }; });
    const done = levelAction(def, sheet([R], [{ option: 'lore', from: 'rogue_skills' }], { _levels_owed: 1 }), { kind: 'up', list: 'classes', option: 'fighter' }, { gm: false });
    expect(done.error).toBeUndefined();
    expect(grit(done.data, def)).toBe(15);
  });
});

describe('ONLY some of a list', () => {
  const pick = (option, from, opts) => pickAction(GAME(), sheet([F, R]), { kind: 'pick', list: 'skills', option, from }, opts);
  it('a player takes one it offers; the GM may give another; where nothing is named, any', () => {
    expect(pick('swim', 'fighter_skills').ok).toBe(true);
    expect(pick('lore', 'fighter_skills')).toEqual({ ok: false, error: 'Fighter Skills doesn\'t offer Lore' });
    expect(pick('lore', 'fighter_skills', { gm: true }).ok).toBe(true);
    expect(pick('lore', 'rogue_skills').ok).toBe(true);
  });
  it('rolled: one it offers is taken, another marked for the GM', () => {
    const roll = (n) => pickAction(GAME(), sheet([F]), { kind: 'roll', list: 'skills', from: 'fighter_skills' }, { rng: () => (n - 1) / 3 + 0.01 });
    expect(roll(1).data[PICKS_KEY].skills).toEqual([{ option: 'climb', from: 'fighter_skills', locked: true, roll: 1 }]);
    expect(roll(3).data[PICKS_KEY].skills).toEqual([]);
    expect(roll(3).rolled.option.id).toBe('lore');
  });
  it('an old pick it no longer offers stays', () => {
    expect(workedOf(GAME(), sheet([F], [{ option: 'lore', from: 'fighter_skills' }])).picks[1]).not.toHaveProperty('waiting');
  });
  it('says so only for the list it opens', () => {
    const f = { choice: 'skills', only: ['climb'] };
    expect([opensTo(f, { id: 'skills' }, { id: 'climb' }), opensTo(f, { id: 'skills' }, { id: 'lore' }), opensTo(f, { id: 'feats' }, { id: 'lore' }), opensTo({ choice: 'skills', only: [] }, { id: 'skills' }, { id: 'lore' }), opensTo(null, { id: 'skills' }, { id: 'lore' })])
      .toEqual([true, false, true, true, true]);
  });
  it('an uploaded sheet\'s skills go under a feature that offers them', () => {
    const place = (names) => withImportedPicks(GAME(), { grit: 1 }, { classes: [F, R], skills: names.map((option) => ({ option })) })[PICKS_KEY].skills;
    expect(place(['lore', 'climb', 'swim'])).toEqual([{ option: 'lore', from: 'rogue_skills' }, { option: 'climb', from: 'fighter_skills' }, { option: 'swim', from: 'fighter_skills' }]);
    // One of a few first, so what is offered by both leaves the open one for the rest.
    const def = GAME((d) => { const [f, r] = d.choices[0].options; delete f.features[1].only; f.features[1].choice_count = 1; r.features[2].only = ['climb']; });
    expect(withImportedPicks(def, { grit: 1 }, { classes: [F, R], skills: [{ option: 'climb' }, { option: 'lore' }] })[PICKS_KEY].skills.map((p) => p.from)).toEqual(['rogue_skills', 'fighter_skills']);
    expect(place(['climb', 'lore']).map((p) => p.from)).toEqual(['fighter_skills', 'rogue_skills']);
  });
});

describe('a condition\'s AT LEAST', () => {
  it('kept with its way', () => {
    expect(conditionsOf(GAME()).find((c) => c.id === 'bark').modifiers).toEqual([{ target: 'ward', amount: 16, way: 'least' }]);
  });
  it('a formula\'s too, and the sheet names it', () => {
    const ward = (guard) => { const data = { ...sheet([]), guard, _conditions_applied: ['bark'] }; metaOf(GAME()).recompute(data); return data; };
    expect([ward(10).ward, ward(20).ward]).toEqual([16, 21]);
    expect(ward(10)._worked.from.ward).toEqual([{ feature: 'Barkskin', amount: 16, got: 5, least: true, condition: true }]);
  });
  it('lifts a lower number, leaves a higher one, and the highest of two counts', () => {
    const stat = (amounts, guard) => effectiveData(GAME((d) => {
      d.conditions = Object.fromEntries(amounts.map((n) => [`c${n}`, { name: `C${n}`, applied: true, modifiers: [{ target: 'guard', way: 'least', amount: n }] }]));
    }), { ...sheet([]), guard, _conditions_applied: amounts.map((n) => `c${n}`) }).guard;
    expect([stat([16], 10), stat([16], 18), stat([13, 16], 10), stat([16, 13], 10)]).toEqual([16, 18, 16, 16]);
  });
});

describe('only for a later class (2026-12-29)', () => {
  const LATER = (change = () => {}) => GAME((d) => { const f = d.choices[0].options[1].features[0]; delete f.first; f.later = true; change(d); });
  it('the first they took never has it, one taken up later does', () => {
    expect(checkDefinition(LATER()).problems).toEqual([]);
    const got = (classes) => effectiveData(LATER(), sheet(classes)).grit;
    // FIGHTER's DRILL gives 2 to a first; ROGUE's NERVE 5 to a later.
    expect([got([R]), got([R, F]), got([F, R]), got([F])]).toEqual([10, 10, 17, 12]);
  });
  it('checked: a class\'s alone, and never both', () => {
    const said = (change) => checkDefinition(LATER(change)).problems.map((p) => p.message);
    expect(said((d) => { d.choices[0].options[1].features[0].first = true; })).toEqual(['For their first one only, or for a later one: not both']);
    expect(said((d) => { d.choices[0].options[1].features[0].later = 'yes'; })).toEqual(['true, or nothing']);
    expect(said((d) => { d.choices[1].options[0].features = [{ id: 'grip', label: 'Grip', later: true }]; })).toEqual(['Only a feature of a class, an option of a levelled list, is for a later one only']);
  });
  it('said on the sheet, and kept by its file', () => {
    expect(choicesShown(LATER())[0].options[1].features[0]).toMatchObject({ later: 'Class' });
    const read = citysys.readFile(JSON.stringify(citysys.buildFile({ definition: LATER(), version: 1, origin: 'sys_laterlaterlater1' })));
    expect([read.problems, read.file.definition.choices]).toEqual([[], LATER().choices]);
  });
});

describe('from the character\'s level (2026-12-29)', () => {
  const WAITS = (level = 3, change = () => {}) => GAME((d) => {
    d.choices.push({ id: 'peoples', one: 'People', many: 'Peoples', options: [{ id: 'stout', label: 'Stout', features: [{ id: 'bones', label: 'Bones', from_level: level, modifiers: [{ target: 'grit', amount: '3' }] }] }] });
    change(d);
  });
  const stout = (classes) => ({ grit: 10, guard: 10, [PICKS_KEY]: { classes, peoples: [{ option: 'stout' }] } });
  const bones = (classes, def = WAITS()) => effectiveData(def, stout(classes)).grit - effectiveData(GAME(), sheet(classes)).grit;
  it('not there until they have that many, of whatever classes', () => {
    expect(checkDefinition(WAITS()).problems).toEqual([]);
    expect([bones([F]), bones([{ ...F, level: 2 }]), bones([{ ...F, level: 3 }]), bones([{ ...F, level: 2 }, R])]).toEqual([0, 0, 3, 3]);
  });
  it('the sheet is told what waits, and at what level', () => {
    const picks = (classes) => workedOf(WAITS(), stout(classes)).picks.find((p) => p.list === 'peoples');
    expect(picks([F]).early).toEqual(['bones']);
    expect(picks([{ ...F, level: 3 }]).early).toBeUndefined();
    expect(choicesShown(WAITS()).find((c) => c.id === 'peoples').options[0].features[0]).toMatchObject({ fromLevel: 3 });
  });
  it('checked: from 2, in a game with levels', () => {
    for (const level of [1, 2.5, '3', 31]) expect(checkDefinition(WAITS(level)).problems, String(level)).toHaveLength(1);
    const flat = WAITS(3, (d) => { d.choices = d.choices.slice(-1); });
    expect(checkDefinition(flat).problems.map((p) => p.message)).toEqual(['A character has no level in this game']);
  });
});
