import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

/**
 * THE WHOLE LIST and ALWAYS PREPARED (9d4b3a; approved mockup learning-spells, answers 1A and 7A; the user, 2026-12-09): a
 * class that knows every spell of its list within its levels, a line of the book for each on every save, nothing to pick;
 * spells a feature gives always ready, outside the slot's count; and a subclass with a spell list of its own.
 */

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { learningsOf, learningsShown, learnAction, withSpellsSet, withWholeLists, grantedOf, LEARNED_KEY } = require_('../systemBuilder/learning');
const { learnsOf } = require_('../systemBuilder/learns');
const { classesOf } = require_('../systemBuilder/itemTypes');
const { PICKS_KEY, workedOf, effectiveData } = require_('../systemBuilder/choices');
const { WORN_KEY, itemAction, itemsShown, slotUsed, workingItems } = require_('../systemBuilder/items');
const { castAction } = require_('../systemBuilder/casting');
const { levelAction, OWED_KEY } = require_('../systemBuilder/levelUp');
const { readItemsFile } = require_('../systemBuilder/itemsImport');
const { buildFile, readFile } = require_('../systemBuilder/citysys');
const { metaOf } = require_('../systemBuilder/runtime');

const SPELLS = { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', prepared: 'prepared', columns: [
  { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' },
] };
const spell = (id, label, level, classes) => ({ id, label, type: 'spells', values: { level, classes } });
const UP_TO = 'ceil(@priest_level / 2)';
const FAITH = {
  format: 1, name: 'Faith', core: { advancement: ['milestone'] }, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wis', label: 'Wisdom' }] }],
  choices: [
    { id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, options: [
      { id: 'priest', label: 'Priest', features: [
        { id: 'devotion', label: 'Devotion', learns: { all: true, least: 1, most: UP_TO }, pool: { name: 'SPELL SLOTS', shape: 'level', levels: { 1: '2', 2: '2', 3: '1' }, prepares: true } },
        { id: 'calling', label: 'Calling', choice: 'domains' },
      ] },
      { id: 'fighter', label: 'Fighter' },
    ] },
    { id: 'domains', one: 'Domain', many: 'Domains', picked: 'features', spell_lists: true, options: [
      { id: 'war', label: 'War Domain', features: [{ id: 'war_spells', label: 'War Domain', learns: { all: true, always: true, least: 1, most: UP_TO } }] },
    ] },
    { id: 'feats', one: 'Feat', many: 'Feats', options: [{ id: 'blessed', label: 'Blessed', features: [{ id: 'gift', label: 'Divine Gift', learns: { count: 1, always: true, classes: ['priest'] } }] }] },
  ],
  items: {
    slots: [{ id: 'prepared', label: 'PREPARED', count: 2 }],
    types: [SPELLS, { id: 'gear', label: 'GEAR', columns: [] }],
    list: [
      spell('glow', 'Glow', 0, ['priest']), spell('bless', 'Bless', 1, ['priest']), spell('heal', 'Mend Flesh', 1, ['priest']), spell('silence', 'Silence', 2, ['priest']),
      spell('revive', 'Revive', 3, ['priest']), spell('favor', 'Divine Favor', 1, ['war']), spell('hammer', 'Spirit Hammer', 2, ['war']), { id: 'rope', label: 'Rope', type: 'gear' },
    ],
  },
};
const line = (name, more = {}) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', ...more });
const PRIEST = (level = 1, more = {}) => ({ wis: 3, inventory: JSON.stringify([line('Rope', { type: 'gear' })]), [PICKS_KEY]: { classes: [{ option: 'priest', level }], domains: [{ option: 'war', from: 'calling' }] }, ...more });
const names = (data) => JSON.parse(data.inventory).map((l) => l.name);
const said = (def) => checkDefinition(def).problems.map((p) => `${p.where}: ${p.message}`);
const withFeature = (learns) => ({ ...FAITH, choices: [{ ...FAITH.choices[0], options: [{ id: 'priest', label: 'Priest', features: [{ id: 'f', label: 'F', learns }, FAITH.choices[0].options[0].features[1]] }, FAITH.choices[0].options[1]] }, FAITH.choices[1], FAITH.choices[2]] });
const act = (data, action, gm = false) => itemAction(FAITH, data, action, { gm });

describe('the settings, checked', () => {
  it('a sound game passes; kept in the system file', () => {
    expect(said(FAITH)).toEqual([]);
    const read = readFile(JSON.stringify(buildFile({ definition: FAITH, version: 1, origin: 'sys_faithfaithfaith1' })));
    expect(read.problems).toEqual([]);
    expect(read.file.definition.choices[0].options[0].features[0].learns).toEqual({ all: true, least: 1, most: UP_TO });
    expect(read.file.definition.choices[1].spell_lists).toBe(true);
  });

  it('THE WHOLE LIST takes no count and no change; each switch true or nothing', () => {
    const at = (learns) => said(withFeature(learns)).filter((p) => p.includes('feature f'));
    expect(at({ all: true })).toEqual([]);
    expect(at({ count: 1, always: true })).toEqual([]);
    expect(at({ all: true, count: 2 })).toEqual(['list classes, option priest, feature f, learns, count: Not with THE WHOLE LIST: there is nothing to pick']);
    expect(at({ all: true, change: 'any' })).toEqual(['list classes, option priest, feature f, learns, change: Not with THE WHOLE LIST: there is nothing to pick']);
    expect(at({ count: 1, all: 'yes' })).toEqual(['list classes, option priest, feature f, learns, all: true, or nothing']);
    expect(at({ count: 1, always: false })).toEqual(['list classes, option priest, feature f, learns, always: true, or nothing']);
    expect(at({ all: 'yes' })).toContain('list classes, option priest, feature f, learns, count: A number from 1 to 20');
  });

  it('read: the whole list counts none of its own; only true switches', () => {
    expect(learnsOf({ learns: { all: true, always: true } })).toEqual({ count: 0, classes: [], least: 0, most: null, change: 'any', all: true, always: true });
    expect(learnsOf({ learns: { count: 2 } })).toMatchObject({ all: false, always: false });
    expect(learnsOf({ learns: { all: 'yes' } })).toBeNull();
  });

  it('a subclass on a spell\'s CLASSES only where its list says so; never on a list with levels', () => {
    expect(classesOf(FAITH).map((c) => c.id)).toEqual(['priest', 'fighter', 'war']);
    const off = { ...FAITH, choices: [FAITH.choices[0], { ...FAITH.choices[1], spell_lists: undefined }, FAITH.choices[2]] };
    expect(classesOf(off).map((c) => c.id)).toEqual(['priest', 'fighter']);
    expect(said(off).some((p) => p.startsWith('item favor, values, classes'))).toBe(true);
    const lists = (change) => said({ ...FAITH, choices: FAITH.choices.map((c, i) => ({ ...c, ...(change[i] || {}) })) });
    expect(lists({ 1: { spell_lists: 'yes' } })).toContain('list domains, spell_lists: true, or nothing');
    expect(lists({ 0: { spell_lists: true } })).toContain('list classes, spell_lists: A list with levels has spell lists already');
  });

  it('an ITEMS file names a subclass as it does a class', () => {
    const r = readItemsFile(FAITH, ['[spells]', 'name, level, classes', 'Battle Cry, 1, War Domain'].join('\n'));
    expect(r.items?.list.find((i) => i.label === 'Battle Cry')?.values.classes).toEqual(['war']);
  });
});

describe('THE WHOLE LIST', () => {
  it('known: every spell on its class\'s list within its levels, a subclass\'s its own; nothing to pick, the next level coming', () => {
    const at = (level) => learningsOf(FAITH, PRIEST(level)).map((l) => [l.feature.id, l.classes, l.learned, l.left]);
    expect(at(1)).toEqual([['devotion', ['priest'], ['bless', 'heal'], 0], ['war_spells', ['war'], ['favor'], 0]]);
    expect(at(3)).toEqual([['devotion', ['priest'], ['bless', 'heal', 'silence'], 0], ['war_spells', ['war'], ['favor', 'hammer'], 0]]);
    expect(learningsShown(FAITH, PRIEST(1))[0]).toEqual({ feature: 'devotion', option: 'priest', count: 2, learned: ['bless', 'heal'], left: 0, classes: ['priest'], least: 1, most: 1, change: 'none', all: true, offers: [], past: ['silence'] });
    expect(learningsShown(FAITH, PRIEST(1))[1]).toMatchObject({ all: true, always: true });
  });

  it('a line in the book for each, after what is there; once is enough', () => {
    const booked = withWholeLists(FAITH, PRIEST(1));
    expect(names(booked)).toEqual(['Rope', 'Bless', 'Mend Flesh', 'Divine Favor']);
    expect(JSON.parse(booked.inventory)[1]).toEqual(line('Bless', { type: 'spells' }));
    // Nothing missing: the same sheet, not a copy.
    expect(withWholeLists(FAITH, booked)).toBe(booked);
    // The next level's come with the level; those there stay as they were.
    const up = withWholeLists(FAITH, { ...booked, [PICKS_KEY]: PRIEST(3)[PICKS_KEY] });
    expect(names(up)).toEqual(['Rope', 'Bless', 'Mend Flesh', 'Divine Favor', 'Silence', 'Spirit Hammer']);
  });

  it('one put in the stash stays there; one deleted comes back; a list kept as a list, an unreadable one begun again', () => {
    const stashed = { ...PRIEST(1), inventory: JSON.stringify([line('BLESS ', { carry: 'stash' })]) };
    expect(names(withWholeLists(FAITH, stashed))).toEqual(['BLESS ', 'Mend Flesh', 'Divine Favor']);
    expect(withWholeLists(FAITH, { ...PRIEST(1), inventory: [] }).inventory.map((l) => l.name)).toEqual(['Bless', 'Mend Flesh', 'Divine Favor']);
    expect(names(withWholeLists(FAITH, { ...PRIEST(1), inventory: undefined }))).toEqual(['Bless', 'Mend Flesh', 'Divine Favor']);
  });

  it('a spell learned one at a time isn\'t written back: only the whole list is', () => {
    const gone = { ...PRIEST(1), [PICKS_KEY]: { ...PRIEST(1)[PICKS_KEY], feats: [{ option: 'blessed' }] }, [LEARNED_KEY]: { gift: ['revive'] } };
    expect(names(withWholeLists(FAITH, gone))).toEqual(['Rope', 'Bless', 'Mend Flesh', 'Divine Favor']);
  });

  it('none for a character without it, or a game without it: the same sheet', () => {
    const fighter = { wis: 1, inventory: '[]', [PICKS_KEY]: { classes: [{ option: 'fighter', level: 3 }] } };
    expect(withWholeLists(FAITH, fighter)).toBe(fighter);
    const plain = { ...FAITH, choices: [FAITH.choices[0].options[1]].map(() => ({ ...FAITH.choices[2] })) };
    const data = PRIEST(1);
    expect(withWholeLists(plain, data)).toBe(data);
    expect(withWholeLists(null, data)).toBe(data);
  });

  it('on every save, said as changed; LEVEL UP\'s too', () => {
    const { recompute } = metaOf(FAITH);
    const data = PRIEST(1);
    expect(recompute(data)).toContain('inventory');
    expect(names(data)).toEqual(['Rope', 'Bless', 'Mend Flesh', 'Divine Favor']);
    expect(data._worked.items.filter((i) => i.spell).map((i) => i.id)).toEqual(['bless', 'heal', 'favor']);
    expect(recompute(data)).not.toContain('inventory');
    const up = levelAction(FAITH, { ...PRIEST(2), [OWED_KEY]: 1 }, { kind: 'up', option: 'priest' });
    recompute(up.data);
    expect(names(up.data)).toContain('Silence');
  });

  it('nothing to learn, take back or change through it', () => {
    for (const kind of ['learn', 'unlearn']) expect(learnAction(FAITH, PRIEST(1), { kind, feature: 'devotion', item: 'bless' }, { gm: true }).error).toBe('Devotion gives its whole list: nothing to pick');
    expect(withSpellsSet(FAITH, PRIEST(1), { devotion: ['bless'] }, { gm: true }).error).toBe('Devotion gives its whole list: nothing to pick');
  });
});

describe('ALWAYS PREPARED', () => {
  const booked = (more = {}) => ({ ...withWholeLists(FAITH, PRIEST(1)), ...more });

  it('ready without preparing, named by the feature that gives it; the rest wait', () => {
    const shown = itemsShown(FAITH, booked()).items.filter((i) => i.spell);
    expect(shown).toEqual([
      { id: 'bless', needs: 'prepared', spell: true }, { id: 'heal', needs: 'prepared', spell: true },
      { id: 'favor', needs: 'carried', spell: true, ready: true, granted: 'War Domain', working: true },
    ]);
    expect(act(booked(), { kind: 'attune', item: 'favor' }, true).error).toBe('Divine Favor is always ready: nothing to prepare');
    expect(castAction(FAITH, booked(), { item: 'favor', feature: 'devotion', level: 1 }).ok).toBe(true);
    expect(castAction(FAITH, booked(), { item: 'bless', feature: 'devotion', level: 1 }).error).toBe('Bless isn\'t prepared');
    expect(workingItems(FAITH, booked()).map((i) => i.id)).toEqual(['favor']);
  });

  it('outside the slot\'s count, even one prepared before it was given', () => {
    const data = booked({ [WORN_KEY]: { favor: { attuned: true }, bless: { attuned: true } } });
    expect(slotUsed(FAITH, data, 'prepared')).toBe(1);
    expect(act(data, { kind: 'attune', item: 'heal' }).ok).toBe(true);
  });

  it('a spell picked through one too, and none without the switch or the feature', () => {
    const picked = { wis: 1, inventory: JSON.stringify([line('Bless', { type: 'spells' })]), [PICKS_KEY]: { feats: [{ option: 'blessed' }] }, [LEARNED_KEY]: { gift: ['bless'] } };
    expect([...grantedOf(FAITH, picked)]).toEqual([['bless', 'Divine Gift']]);
    expect(workedOf(FAITH, picked).items[0]).toMatchObject({ id: 'bless', ready: true, granted: 'Divine Gift' });
    expect(grantedOf(FAITH, { ...picked, [PICKS_KEY]: {} }).size).toBe(0);
    expect(grantedOf({ ...FAITH, choices: [FAITH.choices[0]] }, PRIEST(1)).size).toBe(0);
    expect(grantedOf(FAITH, null).size).toBe(0);
  });

  it('read again when the sheet\'s picks change, and never round and round where a spell changes the number it reads', () => {
    const data = booked();
    expect([...grantedOf(FAITH, data).keys()]).toEqual(['favor']);
    data[PICKS_KEY] = PRIEST(3)[PICKS_KEY];
    expect([...grantedOf(FAITH, data).keys()]).toEqual(['favor', 'hammer']);
    data[PICKS_KEY] = { ...data[PICKS_KEY], feats: [{ option: 'blessed' }] };
    expect([...grantedOf(FAITH, data).keys()]).toEqual(['favor', 'hammer']);
    // The learned spells alone changed.
    data[LEARNED_KEY] = { gift: ['bless'] };
    expect([...grantedOf(FAITH, data).keys()]).toEqual(['favor', 'hammer', 'bless']);
    // Its highest level from Wisdom, which the spell itself raises while it works.
    const round = { ...FAITH,
      choices: [FAITH.choices[0], { ...FAITH.choices[1], options: [{ id: 'war', label: 'War Domain', features: [{ id: 'war_spells', label: 'War Domain', learns: { all: true, always: true, least: 1, most: '@wis - 2' } }] }] }, FAITH.choices[2]],
      items: { ...FAITH.items, list: FAITH.items.list.map((i) => (i.id === 'favor' ? { ...i, features: [{ id: 'favored', label: 'Favored', modifiers: [{ target: 'wis', amount: '1' }] }] } : i)) } };
    expect(checkDefinition(round).problems).toEqual([]);
    expect(itemsShown(round, booked()).items.find((i) => i.id === 'favor')).toMatchObject({ ready: true });
    expect(effectiveData(round, booked()).wis).toBe(4);
  });
});
