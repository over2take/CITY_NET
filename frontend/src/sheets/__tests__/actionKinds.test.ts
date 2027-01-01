import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import {
  kindsOn, kindList, kindsOffered, withKindsOn, withNewKind, withKind, withoutKind, takersOf, takesParts, takesFrom, takesWords, kindColor, COLORS, LIMITS, START,
} from '../actionKinds';
import { withType, withItemTakes, withColumn, itemTypes } from '../itemTypes';
import { FANTASY, hasFantasy, moveList, movesOn, withFantasy, withMove, withMovesOn, withNewMove, withoutMove, LIMITS as MOVES } from '../moves';
import { withItemFeature } from '../items';
import { choiceLists, withFeature } from '../choices';
import { exampleItemsFile, itemsHint, itemsListFile } from '../itemsImport';
import { exampleFile, listFile, partText } from '../choicesImport';
import type { Definition } from '../systemsApi';

/** KINDS OF ACTION and TAKES as logic (approved mockup actions-tab, 2026-12-16), held to the server's checks and its file readers. */
const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../../../../backend/systemBuilder/definition.js');
const { LIMITS: SERVER } = require_('../../../../backend/systemBuilder/actionKinds.js');
const { LIMITS: SERVER_MOVES } = require_('../../../../backend/systemBuilder/moves.js');
const { readItemsFile } = require_('../../../../backend/systemBuilder/itemsImport.js');
const { readChoicesFile } = require_('../../../../backend/systemBuilder/choicesImport.js');

const BARE = {
  format: 1, name: 'Acts', stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'grace', label: 'Grace' }] }],
  choices: [{ id: 'calling', one: 'Calling', many: 'Callings', picks: 1, levelled: true, options: [{ id: 'fighter', label: 'Fighter', features: [{ id: 'wind', label: 'Second Wind', uses: { count: '1' } }, { id: 'calm', label: 'Calm' }] }] }],
  items: {
    types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] }, { id: 'potions', label: 'POTIONS', one: 'Potion', columns: [{ id: 'takes', label: 'TAKES', kind: 'text' }] }],
    list: [{ id: 'sword', label: 'Sword', type: 'weapons', features: [{ id: 'flare', label: 'Flare' }] }, { id: 'draught', label: 'Draught', type: 'potions' }],
  },
} as unknown as Definition;
const ON = withKindsOn(BARE, true);
const sound = (def: Definition) => expect(checkDefinition(def).problems).toEqual([]);
/** Everything taking something: a type, an item, its feature, a class's feature. */
const TAKING = withFeature(withItemFeature(withItemTakes(withType(ON, 'weapons', { takes: 'action' }), 'sword', { kind: 'action', count: 2 }), 'sword', 'flare', { takes: 'reaction' }),
  'calling', 'fighter', 'wind', { takes: 'bonus_action' });

describe('the kinds', () => {
  it('mirrors the server\'s limits', () => expect(LIMITS).toEqual(SERVER));

  it('on, the three it starts with; off, kept but offered nowhere; on again, its own', () => {
    expect([kindsOn(BARE), kindsOffered(BARE)]).toEqual([false, []]);
    expect(kindList(ON)).toEqual(START);
    const own = withKind(ON, 'action', { label: 'PRIMARY' });
    const off = withKindsOn(own, false);
    expect([kindsOn(off), kindsOffered(off), kindList(off).length]).toEqual([false, [], 3]);
    expect(withKindsOn(off, true)).toEqual(own);
    [ON, off].forEach(sound);
  });

  it('a new one gets a name and an id of its own, up to the most', () => {
    const gap = withoutKind(withNewKind(withNewKind(ON)), 'kind_4');
    expect(kindList(withNewKind(gap)).map((k) => k.id)).toEqual(['action', 'bonus_action', 'reaction', 'kind_5', 'kind_6']);
    // A name taken by hand is passed over too.
    expect(kindList(withNewKind(withKind(ON, 'action', { label: 'Kind 4' }))).at(-1)).toMatchObject({ id: 'kind_5', label: 'KIND 5' });
    let def = ON;
    for (let i = 0; i < 12; i += 1) def = withNewKind(def);
    expect(kindList(def)).toHaveLength(LIMITS.kinds);
    sound(def);
  });

  it('stores nothing for one a turn and their own turn', () => {
    const changed = withKind(ON, 'action', { count: '3', back: 'round' });
    expect(kindList(changed)[0]).toEqual({ id: 'action', label: 'ACTION', color: COLORS[0], count: '3', back: 'round' });
    expect(withKind(changed, 'action', { count: '1', back: 'turn' })).toEqual(ON);
  });
});

describe('a kind\'s color', () => {
  it('its own, else the one of its place; a new one gets one no other has, and one gone leaves the rest as they were', () => {
    const plain = { ...BARE, action_kinds: { list: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C', color: '#123456' }] } } as Definition;
    const colors = (def: Definition) => kindList(def).map((k) => kindColor(def, k));
    expect(colors(plain)).toEqual([COLORS[0], COLORS[1], '#123456']);
    expect(colors(withNewKind(plain)).at(-1)).toBe(COLORS[2]);
    expect(colors(withoutKind(plain, 'a'))).toEqual([COLORS[1], '#123456']);
    expect(colors(withKind(plain, 'b', { color: '#abcdef' }))[1]).toBe('#abcdef');
    expect(new Set(COLORS).size).toBe(LIMITS.kinds);
    expect(kindList(ON).map((k) => k.color)).toEqual(COLORS.slice(0, 3));
  });
});

describe('RELOAD TAKES', () => {
  it('kept on a COUNT while it reloads from something, and gone with its kind', () => {
    const guns = withColumn(withColumn(withType(ON, 'weapons', { takes: 'action' }), 'weapons', 'damage', { kind: 'count', reload: ['draught'] }), 'weapons', 'damage', { reload_takes: 'bonus_action' });
    const of = (def: Definition) => itemTypes(def)[0].columns[0];
    expect(of(guns).reload_takes).toBe('bonus_action');
    sound(guns);
    expect(takersOf(guns, 'bonus_action')).toBe(1);
    expect(of(withoutKind(guns, 'bonus_action'))).not.toHaveProperty('reload_takes');
    expect(itemTypes(withoutKind(guns, 'bonus_action'))[0].takes).toBe('action');
    expect(of(withColumn(guns, 'weapons', 'damage', { reload: [] }))).not.toHaveProperty('reload_takes');
    expect(of(withColumn(guns, 'weapons', 'damage', { reload_takes: undefined }))).not.toHaveProperty('reload_takes');
  });
});

describe('MOVES (section 3)', () => {
  it('mirrors the server\'s limits; on with none, off kept', () => {
    expect(MOVES).toEqual(SERVER_MOVES);
    expect(movesOn(BARE)).toBe(false);
    const on = withMovesOn(BARE, true);
    expect([movesOn(on), on.moves]).toEqual([true, { list: [] }]);
    const off = withMovesOn(withNewMove(on), false);
    expect([movesOn(off), moveList(off).length, off.moves]).toEqual([false, 1, { on: false, list: [{ id: 'new_move', label: 'NEW MOVE' }] }]);
    expect(withMovesOn(off, true).moves).toEqual({ list: [{ id: 'new_move', label: 'NEW MOVE' }] });
  });

  it('the fantasy ones after the GM\'s own, none twice by name, each an ACTION where the game has one', () => {
    const mine = withMove(withNewMove(withMovesOn(ON, true)), 'new_move', { label: 'Dodge', text: 'Mine.' });
    expect(hasFantasy(mine)).toBe(false);
    const all = withFantasy(mine);
    expect(moveList(all)).toHaveLength(FANTASY.length);
    expect(moveList(all)[0]).toEqual({ id: 'new_move', label: 'Dodge', text: 'Mine.' });
    expect(moveList(all)[1]).toEqual({ id: 'dash', ...FANTASY[0], takes: 'action' });
    expect(hasFantasy(all)).toBe(true);
    sound(all);
    expect(moveList(withFantasy(withMovesOn(BARE, true))).some((m) => m.takes)).toBe(false);
    sound(withFantasy(withMovesOn(BARE, true)));
  });

  it('changed, its id kept; nothing stored for no words or nothing taken; deleted; up to the most', () => {
    let def = withNewMove(withNewMove(withMovesOn(ON, true)));
    expect(moveList(def).map((m) => m.id)).toEqual(['new_move', 'new_move_2']);
    def = withMove(def, 'new_move', { text: 'Run.', takes: 'reaction' });
    expect(moveList(def)[0]).toEqual({ id: 'new_move', label: 'NEW MOVE', text: 'Run.', takes: 'reaction' });
    expect(moveList(withMove(def, 'new_move', { text: ' ', takes: undefined }))[0]).toStrictEqual({ id: 'new_move', label: 'NEW MOVE' });
    // A kind gone is gone from it too.
    expect(takersOf(def, 'reaction')).toBe(1);
    expect(moveList(withoutKind(def, 'reaction'))[0]).not.toHaveProperty('takes');
    expect(moveList(withoutMove(def, 'new_move')).map((m) => m.id)).toEqual(['new_move_2']);
    for (let i = 0; i < 40; i += 1) def = withNewMove(def);
    expect(moveList(def)).toHaveLength(MOVES.moves);
    expect(moveList(withFantasy(def))).toHaveLength(MOVES.moves);
    sound(def);
  });
});

describe('TAKES', () => {
  it('in parts and back: one of a kind is its name alone', () => {
    expect([takesParts(undefined), takesParts('action'), takesParts({ kind: 'action', count: 3 })]).toEqual([{ kind: '', count: 1 }, { kind: 'action', count: 1 }, { kind: 'action', count: 3 }]);
    expect([takesFrom('', 3), takesFrom('action', 1), takesFrom('action', 3), takesFrom('none', 3)]).toEqual([undefined, 'action', { kind: 'action', count: 3 }, 'none']);
    expect([undefined, 'none', 'bonus_action', { kind: 'action', count: 2 }, 'gone'].map((t) => takesWords(ON, t))).toEqual(['', 'NONE', 'BONUS ACTION', 'ACTION x2', 'gone']);
  });

  it('set on a type, an item and features, and nothing stored once cleared', () => {
    sound(TAKING);
    const cleared = withFeature(withItemFeature(withItemTakes(withType(TAKING, 'weapons', { takes: undefined }), 'sword', undefined), 'sword', 'flare', { takes: undefined }), 'calling', 'fighter', 'wind', { takes: undefined });
    expect(JSON.stringify(cleared)).not.toContain('"takes":"');
    expect(JSON.stringify(cleared)).not.toContain('"takes":{');
    // Another change leaves it.
    expect(choiceLists(withFeature(TAKING, 'calling', 'fighter', 'wind', { text: 'Breathe' }))[0].options[0].features![0]).toMatchObject({ takes: 'bonus_action', text: 'Breathe' });
  });

  it('a kind gone is gone from everything that took it, and from nothing else', () => {
    expect(['action', 'bonus_action', 'reaction', 'other'].map((id) => takersOf(TAKING, id))).toEqual([2, 1, 1, 0]);
    const less = withoutKind(TAKING, 'action');
    sound(less);
    expect([takersOf(less, 'action'), takersOf(less, 'bonus_action'), takersOf(less, 'reaction')]).toEqual([0, 1, 1]);
    expect(kindList(less).map((k) => k.id)).toEqual(['bonus_action', 'reaction']);
    // A game with no items or choices at all.
    expect(withoutKind(withKindsOn({ format: 1, name: 'Bare' }, true), 'action')).toEqual({ format: 1, name: 'Bare', action_kinds: { list: START.slice(1) } });
  });
});

describe('TAKES in the files', () => {
  it('a game without kinds has no such column', () => {
    for (const text of [itemsListFile(BARE).replace(/TAKES|\[potions\][\s\S]*?\n\n/g, ''), exampleFile(BARE, choiceLists(BARE)[0]), listFile(BARE, choiceLists(BARE)[0])]) expect(text).not.toContain('takes is what');
    expect(listFile(BARE, choiceLists(BARE)[0])).toContain('option, feature, level, words, uses, refill\n');
    expect(itemsListFile(BARE)).toContain('item, feature, words, uses, refill\n');
  });

  it('the items\' list reads back unchanged, and says each', () => {
    const text = itemsListFile(withItemTakes(TAKING, 'draught', 'reaction'));
    expect(text).toContain('# takes is what using it takes of a turn: ACTION, BONUS ACTION, REACTION, several like ACTION x2, or NONE.');
    expect(text).toContain('name, damage, price, in shops, buy back, takes, attacks, animation, needs, words\n');
    expect(text).toMatch(/^Sword, .*ACTION x2, , , worn/m);
    expect(text).toMatch(/^Sword, Flare, , , , REACTION$/m);
    // Its type has a TAKES column of its own, so the item's isn't said.
    expect(text).toContain('[potions]\nname, takes, price, in shops, buy back, needs, words\n');
    const read = readItemsFile(TAKING, itemsListFile(TAKING));
    expect([read.changes, read.skipped, read.notes]).toEqual([0, [], []]);
  });

  it('both examples are read without a mistake, taking something', () => {
    const items = readItemsFile(ON, exampleItemsFile(ON));
    expect([items.skipped, items.notes]).toEqual([[], []]);
    expect(items.items.list.filter((i: { label: string }) => /Weapon/.test(i.label)).map((i: { takes?: string }) => i.takes)).toEqual(['action', 'none']);
    expect(items.items.list.find((i: { label: string }) => i.label === 'Sample Weapon').features[0].takes).toBe('action');
    const list = choiceLists(ON)[0];
    const choices = readChoicesFile(ON, 'calling', exampleFile(ON, list));
    expect([choices.skipped, choices.notes]).toEqual([[], []]);
    expect(choices.list.options.find((o: { label: string }) => o.label === 'Scholar').features[0].takes).toBe('action');
    expect(itemsHint(ON)).toContain('[features]\nitem, feature, words, uses, refill, takes');
  });

  it('the choices\' list reads back unchanged; a change is said as TAKES', () => {
    const text = listFile(TAKING, choiceLists(TAKING)[0]);
    expect(text).toMatch(/^Fighter, Second Wind, 1, , 1, , BONUS ACTION$/m);
    const read = readChoicesFile(TAKING, 'calling', text);
    expect([read.changes, read.skipped, read.notes]).toEqual([0, [], []]);
    expect(partText(TAKING, { part: 'takes', from: '', to: 'ACTION x2' })).toBe('TAKES nothing → ACTION x2');
  });
});
