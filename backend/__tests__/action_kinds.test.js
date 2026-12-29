import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

// KINDS OF ACTION (approved mockup docs/mockups/actions-tab.html, 2026-12-16): the GM's own kinds, what a type, an item and a feature
// TAKES, and TAKES through the ITEMS and CHOICES files.
const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { buildFile, readFile } = require_('../systemBuilder/citysys');
const { readItemsFile } = require_('../systemBuilder/itemsImport');
const { readChoicesFile } = require_('../systemBuilder/choicesImport');
const { typesShown } = require_('../systemBuilder/itemTypes');
const { itemsRenderedOf, choicesShown, workedOf } = require_('../systemBuilder/choices');
const { actionsShown } = require_('../systemBuilder/moves');
const { COLORS } = require_('../systemBuilder/actionKinds');

const KINDS = [{ id: 'action', label: 'ACTION', count: '1' }, { id: 'bonus', label: 'BONUS ACTION' }, { id: 'reaction', label: 'REACTION', back: 'round' }];
const GAME = ({ kinds = { list: KINDS }, type, item, feature, pick } = {}) => ({
  format: 1, name: 'Acts', stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'grace', label: 'Grace', min: 0, max: 20 }] }],
  ...(kinds ? { action_kinds: kinds } : {}),
  choices: [{ id: 'calling', one: 'Calling', many: 'Callings', picks: 1, levelled: true, options: [{ id: 'fighter', label: 'Fighter', features: [{ id: 'wind', label: 'Second Wind', ...pick }] }] }],
  items: {
    types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }], ...type }, { id: 'potions', label: 'POTIONS', one: 'Potion', columns: [] }],
    list: [{ id: 'sword', label: 'Sword', type: 'weapons', ...item, features: [{ id: 'flare', label: 'Flare', ...feature }] }],
  },
});
const problems = (def) => checkDefinition(def).problems.map((p) => `${p.where}: ${p.message}`);
const kind = (over) => GAME({ kinds: { list: [{ id: 'action', label: 'ACTION', ...over }] } });

describe('the kinds', () => {
  it('a game without them, or with them on or off, is sound', () => {
    for (const kinds of [null, { list: KINDS }, { on: false, list: KINDS }, { list: [] }]) expect(problems(GAME({ kinds }))).toEqual([]);
  });

  it('how many A TURN is a number or a formula of the character\'s, 0 for a tag alone', () => {
    for (const count of ['0', '3', '1 + @grace']) expect(problems(kind({ count }))).toEqual([]);
    expect(problems(kind({ count: '1d4' }))).toEqual(['action_kinds, action, count: A number or a formula, not dice']);
    expect(problems(kind({ count: ' ' }))).toEqual(['action_kinds, action, count: Needs a number or a formula']);
    expect(problems(kind({ count: '@luck' }))).toEqual(['action_kinds, action, count: @luck isn\'t one of this system\'s names']);
    expect(problems(kind({ count: 1 }))).toEqual(['action_kinds, action, count: A number or a formula']);
    expect(problems(kind({ count: `1${' '.repeat(200)}` }))).toEqual(['action_kinds, action, count: A number or a formula']);
  });

  it('says what is wrong with one', () => {
    expect(problems(GAME({ kinds: 'x' }))).toEqual(['action_kinds: Must say the kinds of action']);
    expect(problems(GAME({ kinds: {} }))).toEqual(['action_kinds, list: Must be a list of kinds']);
    expect(problems(GAME({ kinds: { on: 1, list: [], more: 1 } }))).toEqual(['action_kinds, more: Not part of the kinds of action', 'action_kinds, on: On or off']);
    expect(problems(GAME({ kinds: { list: [null] } }))).toEqual(['action_kinds, kind 1: Must be a kind of action']);
    expect(problems(kind({ back: 'never' }))).toEqual(['action_kinds, action, back: turn or round']);
    expect(problems(kind({ shape: 'round' }))).toEqual(['action_kinds, action, shape: Not part of a kind of action']);
    for (const color of ['red', '#fc0', '#ffcc00;', 7]) expect(problems(kind({ color }))).toEqual(['action_kinds, action, color: A color, like #ffcc00']);
    expect(problems(kind({ color: '#FFcc00' }))).toEqual([]);
    expect(problems(kind({ label: ' ' }))).toEqual(['action_kinds, action, label: Needs a name, at most 20 characters']);
    expect(problems(kind({ label: 'A'.repeat(21) }))).toEqual(['action_kinds, action, label: Needs a name, at most 20 characters']);
    expect(problems(kind({ label: 'none' }))).toEqual(['action_kinds, action, label: NONE is what takes no action: call it something else']);
    expect(problems(kind({ id: 'none' }))).toEqual(['action_kinds, none: none is what takes no action: call it something else']);
    expect(problems(kind({ id: 'Big One' }))).toEqual(['action_kinds, Big One: Ids use lowercase letters, digits and _, starting with a letter']);
    expect(problems(GAME({ kinds: { list: [KINDS[0], { ...KINDS[0], label: 'Action ' }] } }))).toEqual(['action_kinds, action: Another kind has this id already', 'action_kinds, action, label: Another kind is called that already']);
    expect(problems(GAME({ kinds: { list: Array.from({ length: 11 }, (_, i) => ({ id: `k${i}`, label: `K${i}` })) } }))).toEqual(['action_kinds, list: At most 10 kinds of action']);
  });
});

describe('TAKES', () => {
  it('a type, an item and any feature say a kind, or several of it; an item may say none', () => {
    expect(problems(GAME({ type: { takes: 'action' }, item: { takes: { kind: 'action', count: 2 } }, feature: { takes: 'reaction' }, pick: { takes: 'bonus' } }))).toEqual([]);
    expect(problems(GAME({ type: { takes: 'action' }, item: { takes: 'none' } }))).toEqual([]);
    // Kept while the rule is switched off.
    expect(problems(GAME({ kinds: { on: false, list: KINDS }, type: { takes: 'action' } }))).toEqual([]);
  });

  it('refuses a kind the game hasn\'t got, none on a type or a feature, and how many past its range', () => {
    expect(problems(GAME({ type: { takes: 'swift' }, item: { takes: 'swift' } }))).toEqual(['type weapons, takes: No kind of action is called swift', 'item sword, takes: No kind of action is called swift']);
    expect(problems(GAME({ kinds: null, type: { takes: 'action' } }))).toEqual(['type weapons, takes: No kind of action is called action']);
    expect(problems(GAME({ type: { takes: 'none' } }))).toEqual(['type weapons, takes: No kind of action is called none']);
    expect(problems(GAME({ pick: { takes: 'none' } }))[0]).toMatch(/takes: No kind of action is called none$/);
    expect(problems(GAME({ feature: { takes: 'swift' } }))[0]).toMatch(/flare, takes: No kind of action is called swift$/);
    expect(problems(GAME({ type: { takes: 1 }, item: { takes: 1 } }))).toEqual(['type weapons, takes: A kind of action, or nothing', 'item sword, takes: A kind of action, none, or nothing']);
    for (const count of [0, 21, 1.5, undefined]) expect(problems(GAME({ type: { takes: { kind: 'action', count } } }))).toEqual(['type weapons, takes: How many it takes: 1 to 20']);
    for (const count of [1, 20]) expect(problems(GAME({ type: { takes: { kind: 'action', count } } }))).toEqual([]);
    expect(problems(GAME({ type: { takes: { kind: 'action', count: 2, each: 1 } } }))).toEqual(['type weapons, takes: A kind of action, or nothing']);
  });

  it('RELOAD says its own, on a COUNT alone', () => {
    const guns = (over) => GAME({ type: { columns: [{ id: 'ammo', label: 'AMMO', kind: 'count', reload: ['sword'], ...over }] } });
    expect(problems(guns({ reload_takes: 'bonus' }))).toEqual([]);
    expect(problems(guns({ reload_takes: { kind: 'bonus', count: 2 } }))).toEqual([]);
    expect(problems(guns({ reload_takes: 'swift' }))).toEqual(['type weapons, column ammo, reload_takes: No kind of action is called swift']);
    expect(problems(GAME({ type: { columns: [{ id: 'range', label: 'RANGE', kind: 'text', reload_takes: 'bonus' }] } }))[0]).toMatch(/^type weapons, column range.*reload_takes/);
    expect(typesShown(guns({ reload_takes: 'bonus' }), [{ id: 'sword', label: 'Sword' }])[0].columns[0]).toEqual({ id: 'ammo', label: 'AMMO', kind: 'count', button: 'USE', reload: ['Sword'], reload_takes: { kind: 'bonus', count: 1 } });
  });

  it('a system file carries it all, and says the kinds beside the definition for an older builder', () => {
    const def = GAME({ type: { takes: 'action' }, item: { takes: 'none' }, pick: { takes: 'bonus' } });
    const file = buildFile({ definition: def, version: 1, origin: 'sys_0123456789abcdef' });
    expect(JSON.stringify(file.definition)).not.toContain('action_kinds');
    expect(readFile(JSON.stringify(file)).file.definition).toEqual(def);
  });
});

describe('MOVES (section 3)', () => {
  const DASH = { id: 'dash', label: 'DASH', text: 'Move again.', takes: 'action' };
  const moves = (m, kinds = { list: KINDS }) => problems({ ...GAME({ kinds }), moves: m });
  const one = (over) => moves({ list: [{ ...DASH, ...over }] });

  it('on or off, a name and, if it likes, words and what it TAKES', () => {
    for (const m of [{ list: [] }, { list: [DASH] }, { on: false, list: [DASH] }, { list: [{ id: 'hide', label: 'HIDE' }] }]) expect(moves(m)).toEqual([]);
    expect(one({ takes: { kind: 'reaction', count: 2 } })).toEqual([]);
    expect(one({ label: 'A'.repeat(40), text: 'x'.repeat(1000) })).toEqual([]);
  });

  it('says what is wrong with one', () => {
    expect(moves('x')).toEqual(['moves: Must say the moves']);
    expect(moves({})).toEqual(['moves, list: Must be a list of moves']);
    expect(moves({ on: 1, list: [null], more: 1 })).toEqual(['moves, more: Not part of the moves', 'moves, on: On or off', 'moves, move 1: Must be a move']);
    expect(one({ id: 'Big Dash' })).toEqual(['moves, Big Dash: Ids use lowercase letters, digits and _, starting with a letter']);
    expect(moves({ list: [DASH, DASH] })).toEqual(['moves, dash: Another move has this id already']);
    for (const label of [' ', 'A'.repeat(41), 7]) expect(one({ label })).toEqual(['moves, dash, label: Needs a name, at most 40 characters']);
    for (const text of ['x'.repeat(1001), 7]) expect(one({ text })).toEqual(['moves, dash, text: Words, at most 1000 characters']);
    expect(one({ roll: '1d20' })).toEqual(['moves, dash, roll: Not part of a move']);
    expect(one({ takes: 'swift' })).toEqual(['moves, dash, takes: No kind of action is called swift']);
    expect(moves({ list: [DASH] }, null)).toEqual(['moves, dash, takes: No kind of action is called action']);
    const many = (n) => moves({ list: Array.from({ length: n }, (_, i) => ({ id: `m${i}`, label: `M${i}` })) });
    expect([many(30), many(31)]).toEqual([[], ['moves, list: At most 30 moves']]);
  });

  it('a system file carries them beside the definition', () => {
    const def = { ...GAME(), moves: { list: [DASH] } };
    const file = buildFile({ definition: def, version: 1, origin: 'sys_0123456789abcdef' });
    expect(file.definition).not.toHaveProperty('moves');
    expect(readFile(JSON.stringify(file)).file.definition).toEqual(def);
  });
});

describe('what the sheet is told, for its ACTIONS tab', () => {
  const DASH = { id: 'dash', label: 'DASH', text: 'Move again.', takes: { kind: 'reaction', count: 2 } };
  const def = (over = {}) => ({ ...GAME({ type: { takes: 'action' }, feature: { takes: 'reaction' }, pick: { takes: 'bonus' }, ...over }), moves: { list: [DASH, { id: 'hide', label: 'HIDE', text: ' ' }] } });
  const takes = (d) => ({ item: itemsRenderedOf(d).list[0].takes, type: itemsRenderedOf(d).types[0].takes, its: itemsRenderedOf(d).list[0].features[0].takes, pick: choicesShown(d)[0].options[0].features[0].takes });
  const one = (kind) => ({ kind, count: 1 });

  it('the kinds by name and color, its own or its place\'s, and the moves', () => {
    const kinds = KINDS.map((k, i) => ({ ...k, ...(i === 1 ? { color: '#abcdef' } : {}) }));
    expect(actionsShown(def({ kinds: { list: kinds } }))).toEqual({
      kinds: [{ id: 'action', label: 'ACTION', color: COLORS[0] }, { id: 'bonus', label: 'BONUS ACTION', color: '#abcdef' }, { id: 'reaction', label: 'REACTION', color: COLORS[2] }],
      moves: [DASH, { id: 'hide', label: 'HIDE' }] });
    expect(actionsShown({ ...GAME({ kinds: null }) })).toEqual({ kinds: [], moves: [] });
    expect(actionsShown({ ...def(), moves: { on: false, list: [DASH] } }).moves).toEqual([]);
  });

  it('what each thing takes: an item its own, else its type\'s; NONE nothing', () => {
    expect(takes(def())).toEqual({ item: one('action'), type: one('action'), its: one('reaction'), pick: one('bonus') });
    expect(takes(def({ item: { takes: { kind: 'bonus', count: 3 } } })).item).toEqual({ kind: 'bonus', count: 3 });
    expect(takes(def({ item: { takes: 'none' } })).item).toBeUndefined();
  });

  it('nothing of it while the rule is switched off; the moves stay, taking nothing', () => {
    const off = def({ kinds: { on: false, list: KINDS } });
    expect(takes(off)).toEqual({ item: undefined, type: undefined, its: undefined, pick: undefined });
    expect(actionsShown(off)).toEqual({ kinds: [], moves: [{ id: 'dash', label: 'DASH', text: 'Move again.' }, { id: 'hide', label: 'HIDE' }] });
  });

  it('each feature a character has that takes a kind, a class\'s and a worn item\'s, uses or not', () => {
    const data = { _choices: { calling: [{ option: 'fighter', level: 1 }] }, inventory: JSON.stringify([{ name: 'Sword', qty: 1, carry: 'readied' }]), _worn: { sword: { worn: true } } };
    expect(workedOf(def(), data).acts).toEqual(['wind', 'flare']);
    expect(workedOf(def(), { ...data, _worn: {} }).acts).toEqual(['wind']);
    expect(workedOf(def(), {})).not.toHaveProperty('acts');
    expect(workedOf(def({ kinds: { on: false, list: KINDS } }), data)).not.toHaveProperty('acts');
  });
});

describe('TAKES in the ITEMS file', () => {
  const read = (text, def = GAME({ type: { takes: 'action' } })) => readItemsFile(def, text);
  const sword = (r) => r.items.list.find((i) => i.id === 'sword');
  const row = (takes, def) => read(`[weapons]\nname, takes\nSword, ${takes}`, def);

  it('a kind by its name or id, several of one, NONE, and - for its type\'s', () => {
    expect(sword(row('bonus action')).takes).toBe('bonus');
    expect(sword(row('reaction')).takes).toBe('reaction');
    expect(sword(row('Action x2')).takes).toEqual({ kind: 'action', count: 2 });
    expect(sword(row('actionx2')).takes).toEqual({ kind: 'action', count: 2 });
    expect(sword(row('ACTION x1')).takes).toBe('action');
    expect(sword(row('none')).takes).toBe('none');
    const was = GAME({ item: { takes: 'bonus' } });
    expect(sword(row('', was)).takes).toBe('bonus');
    expect(sword(row('-', was))).not.toHaveProperty('takes');
    expect(row('-', was).changed.items[0].parts).toEqual([{ part: 'takes', from: 'BONUS ACTION', to: '' }]);
    expect(row('none', was).changed.items[0].parts).toEqual([{ part: 'takes', from: 'BONUS ACTION', to: 'NONE' }]);
    expect(row('action x3', was).changed.items[0].parts).toEqual([{ part: 'takes', from: 'BONUS ACTION', to: 'ACTION x3' }]);
    expect(row('bonus action', was)).toMatchObject({ changes: 0, same: 1 });
  });

  it('a new item and a feature too; NONE on a feature is nothing said', () => {
    const r = read('[weapons]\nname, takes\nKnife, bonus action\n\n[features]\nitem, feature, takes\nKnife, Flick, reaction\nSword, Flare, action x2\nKnife, Calm, none');
    expect(r.skipped).toEqual([]);
    expect(r.items.list.at(-1)).toMatchObject({ label: 'Knife', takes: 'bonus', features: [{ label: 'Flick', takes: 'reaction' }, { label: 'Calm' }] });
    expect(r.items.list.at(-1).features[1]).not.toHaveProperty('takes');
    expect(sword(r).features[0].takes).toEqual({ kind: 'action', count: 2 });
    expect(r.changed.features[0].parts).toEqual([{ part: 'takes', from: '', to: 'ACTION x2' }]);
    expect(checkDefinition({ ...GAME(), items: r.items }).problems).toEqual([]);
  });

  it('a kind it hasn\'t got skips the row whole, saying the kinds', () => {
    const r = read('[weapons]\nname, damage, takes\nSword, 1d6, swift\nSword, 1d6, action x21\n\n[features]\nitem, feature, words, takes\nSword, Flare, Bright, swift');
    expect(r.skipped).toEqual([
      { line: 3, message: 'Sword: takes is ACTION, BONUS ACTION, REACTION, NONE, not swift' },
      { line: 4, message: 'Sword: takes is 1 to 20 of ACTION, not 21' },
      { line: 8, message: 'Flare: takes is ACTION, BONUS ACTION, REACTION, NONE, not swift' },
    ]);
    expect(r.changes).toBe(0);
  });

  it('a kind whose name ends like a count is itself', () => {
    const def = GAME({ kinds: { list: [{ id: 'max', label: 'MAX 2' }, { id: 'big', label: 'BIG x2' }] } });
    expect(sword(row('max 2', def)).takes).toBe('max');
    expect(sword(row('big x2', def)).takes).toBe('big');
    expect(sword(row('big x2 x3', def)).takes).toEqual({ kind: 'big', count: 3 });
  });

  it('not read in a game without kinds, nor over a column of the type\'s own called TAKES', () => {
    const none = row('action', GAME({ kinds: null }));
    expect(none.notes[0].message).toMatch(/^The takes column isn't one of WEAPONS's/);
    expect(sword(none)).not.toHaveProperty('takes');
    const own = row('a while', GAME({ type: { columns: [{ id: 'time', label: 'Takes', kind: 'text' }] } }));
    expect(sword(own)).toMatchObject({ values: { time: 'a while' } });
    expect(sword(own)).not.toHaveProperty('takes');
    expect(read('[features]\nitem, feature, takes\nSword, Flare, action', GAME({ kinds: null })).notes[0].message).toBe('The takes column isn\'t read in [features]: only item, feature, words, uses, refill, back, also, also back');
  });
});

describe('TAKES in the CHOICES file', () => {
  const read = (rows, def = GAME()) => readChoicesFile(def, 'calling', `[features]\noption, feature, level, takes\n${rows}`);
  const features = (r) => r.list.options[0].features;

  it('set, changed, cleared, and on a new feature', () => {
    expect(features(read('Fighter, Second Wind, 1, bonus action'))[0].takes).toBe('bonus');
    const was = GAME({ pick: { takes: 'bonus' } });
    expect(read('Fighter, Second Wind, 1, bonus action', was)).toMatchObject({ changes: 0, same: 1 });
    expect(read('Fighter, Second Wind, 1, action x2', was).changed.features[0].parts).toEqual([{ part: 'takes', from: 'BONUS ACTION', to: 'ACTION x2' }]);
    for (const clear of ['-', 'none']) expect(features(read(`Fighter, Second Wind, 1, ${clear}`, was))[0]).not.toHaveProperty('takes');
    expect(features(read('Fighter, Second Wind, 1,', was))[0].takes).toBe('bonus');
    expect(features(read('Fighter, Parry, 2, reaction'))[1]).toMatchObject({ label: 'Parry', at: 2, takes: 'reaction' });
  });

  it('a kind it hasn\'t got skips the row; a game without kinds says the column isn\'t read', () => {
    expect(read('Fighter, Parry, 2, swift')).toMatchObject({ changes: 0, skipped: [{ line: 3, message: 'Parry: takes is ACTION, BONUS ACTION, REACTION, NONE, not swift' }] });
    expect(read('Fighter, Second Wind, 1, action', GAME({ kinds: null })).notes[0].message).toBe('The takes column isn\'t read: only option, feature, level, words, uses, refill, back, also, also back');
  });
});
