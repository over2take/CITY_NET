import { describe, it, expect } from 'vitest';
import { actionChecks, actionFeatures, actionGear, actionSpells, gearColumns, kindsOn, onlyKind, spellLevels, hasActions, takesOfLine, takesTag, withActionsTab } from '../actionsTab';
import { cellWords, saveParts } from '../gearTypes';
import { workedOn } from '../choicesShown';
import { equippedLine, type ItemsShown } from '../gearItems';
import type { InventoryItem } from '../inventory';
import type { SheetTemplate } from '../types';

/** The sheet's ACTIONS tab as logic (approved mockup actions-tab, 2026-12-16): which games have it and where, and what is on it. */
const NONE = { kinds: [], moves: [] };
const game = (over: object = {}): SheetTemplate => ({ id: 'sys_0123456789abcdef', name: 'G', actions: NONE, sections: [{ id: 'a', label: 'A', layout: 'grid', tab: 'STATS', fields: [{ id: 'might', label: 'Might', type: 'number' }] }, { id: 'inventory', label: 'I', layout: 'inventory', tab: 'GEAR', fields: [] }], ...over }) as unknown as SheetTemplate;
const MOVES = { actions: { kinds: [], moves: [{ id: 'dash', label: 'Dash' }] } };
const TABS = ['CHARACTER', 'STATS', 'GEAR', 'NOTES'];
const type = (id: string, kind: string, more: object = {}) => ({ id, label: id.toUpperCase(), one: id, columns: [{ id: 'c', label: 'C', kind }], ...more });
const shown = (types: object[], list: object[] = []) => ({ slots: [], list, types }) as unknown as ItemsShown;
const line = (name: string, t: string, more: object = {}) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type: t, ...more }) as unknown as InventoryItem;

describe('which sheets have the tab', () => {
  it('a game made in the builder with anything to act with; never a built-in one', () => {
    expect(hasActions(game())).toBe(false);
    expect(hasActions(game(MOVES))).toBe(true);
    expect(hasActions(game({ ...MOVES, actions: undefined }))).toBe(false);
    const feature = (f: object) => [{ id: 'l', one: 'L', many: 'L', options: [{ id: 'o', label: 'O', features: [{ id: 'f', label: 'F', ...f }] }] }];
    expect(hasActions(game({ choices: feature({}) }))).toBe(false);
    for (const f of [{ uses: { refill: null } }, { healing: { how: 'one' } }, { takes: { kind: 'a', count: 1 } }, { pool: true }]) {
      expect(hasActions(game({ choices: feature(f) }))).toBe(true);
      expect(hasActions(game({ items: shown([], [{ id: 'i', label: 'I', features: [{ id: 'f', label: 'F', ...f }] }]) }))).toBe(true);
    }
    for (const [kind, has] of [['damage', true], ['dice', true], ['heal', true], ['count', true], ['number', false], ['text', false]] as const) expect(hasActions(game({ items: shown([type('t', kind)]) })), kind).toBe(has);
    expect(hasActions(game({ items: shown([type('t', 'text', { cast: 'pools' })]) }))).toBe(true);
    expect(hasActions(game({ sections: [{ id: 'a', label: 'A', layout: 'grid', fields: [{ id: 'm', label: 'M', type: 'number', roll: { formula: '', label: 'R' } }] }] }))).toBe(true);
  });

  it('before the gear\'s tab, never first, last with no gear, and the GM\'s own ACTIONS used as it is', () => {
    expect(withActionsTab(TABS, game())).toEqual(TABS);
    expect(withActionsTab(TABS, game(MOVES))).toEqual(['CHARACTER', 'STATS', 'ACTIONS', 'GEAR', 'NOTES']);
    expect(withActionsTab(['GEAR', 'STATS'], game(MOVES))).toEqual(['GEAR', 'ACTIONS', 'STATS']);
    expect(withActionsTab(['SHEET'], game({ ...MOVES, sections: [{ id: 'i', label: 'I', layout: 'inventory', fields: [] }] }))).toEqual(['SHEET', 'ACTIONS']);
    expect(withActionsTab(['ONE', 'TWO'], game({ ...MOVES, sections: [] }))).toEqual(['ONE', 'TWO', 'ACTIONS']);
    expect(withActionsTab(['ACTIONS', 'GEAR'], game(MOVES))).toEqual(['ACTIONS', 'GEAR']);
  });
});

describe('what is equipped', () => {
  it('in hand, or stowed but worn or attuned, or installed wherever it is; nothing else', () => {
    const at = (carry: string, state?: object) => equippedLine(line('X', 'g', { carry }), state && ({ id: 'x', needs: 'worn', ...state } as never));
    expect([at('readied'), at('stowed'), at('stash')]).toEqual([true, false, false]);
    expect([at('stowed', { worn: true }), at('stowed', { attuned: true }), at('stowed', {}), at('stash', { worn: true }), at('stash', { installed: true })]).toEqual([true, true, false, false, true]);
  });
});

describe('what is on it', () => {
  it('carried gear with something to press: EQUIPPED types to ATTACKS, the rest to ITEMS; only what is equipped, no spells, only filled columns', () => {
    const types = [{ ...type('guns', 'damage', { on_sheet: 'equipped' }), columns: [{ id: 'c', label: 'C', kind: 'damage' }, { id: 'n', label: 'N', kind: 'text' }, { id: 'e', label: 'E', kind: 'dice' }] }, type('kits', 'count', { on_sheet: 'usable' }), type('spells', 'damage', { cast: 'pools' })];
    const v = (c: unknown, more: object = {}) => ({ values: { c }, ...more });
    const { attacks, items } = actionGear(shown(types), [line('Stowed', 'guns', v('1d4', { carry: 'stowed' })), line('Held', 'guns', { values: { c: '1d6', n: 'loud' } }), line('Stashed', 'guns', v('1d8', { carry: 'stash' })), line('Plain', 'guns', { values: { n: 'quiet' } }),
      line('Kit', 'kits', v(3)), line('Empty', 'kits', v(0)), line('Bolt', 'spells', v('1d10'))], (i) => i !== 0 && i !== 2);
    expect(attacks.map((g) => g.rows.map((r) => [r.line.name, r.index]))).toEqual([[['Held', 1]]]);
    expect(attacks[0].type.columns.map((c) => c.id)).toEqual(['c', 'n']);
    expect(items.map((g) => g.rows.map((r) => r.line.name))).toEqual([['Kit']]);
    expect(actionGear(undefined, [line('X', 'guns')], () => true)).toEqual({ attacks: [], items: [] });
  });

  it('what a thing costs and weighs is GEAR\'s to say', () => {
    const cols = [{ id: 'c', label: 'C', kind: 'damage' }, { id: 'price', label: 'COST', kind: 'number' }, { id: 'w', label: 'Weight', kind: 'number' }, { id: 'range', label: 'RANGE', kind: 'number' }];
    const { attacks } = actionGear(shown([{ ...type('guns', 'damage', { on_sheet: 'equipped' }), columns: cols }]), [line('G', 'guns', { values: { c: '1d6', price: 5, w: 2, range: 30 } })], () => true);
    expect(attacks[0].type.columns.map((c) => c.id)).toEqual(['c', 'range']);
  });

  it('spells ready to cast, by level: carried, always ready or prepared; the rest counted; each column where it is drawn', () => {
    const cols = [['level', 'LEVEL', 'number'], ['hit', 'HIT', 'dice'], ['save', 'SAVE', 'text'], ['damage', 'DAMAGE', 'damage'], ['heal', 'HEALING', 'heal'], ['charges', 'CHARGES', 'count'], ['range', 'RANGE', 'text'], ['price', 'PRICE', 'number']].map(([id, label, kind]) => ({ id, label, kind }));
    const item = (id: string, values: object) => ({ id, label: id, type: 'spells', features: [], values });
    const s = shown([{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: cols }, type('guns', 'damage')], [item('Bolt', { level: 2, hit: '1d20', save: 'GRACE', damage: '1d6', heal: '1d4', charges: 2, range: '30 m', price: 5 }), item('Glow', { level: 0 }), item('Wait', { level: 1 }), item('High', { level: 1 }), item('Stashed', { level: 0 })]);
    const states = [{ attuned: true }, { ready: true }, {}, { attuned: true, high: true }, { ready: true }, undefined, undefined];
    const { spells, waiting } = actionSpells(s, [...['Bolt', 'Glow', 'Wait', 'High'].map((n) => line(n, 'spells', { carry: 'stowed' })), line('Stashed', 'spells', { carry: 'stash' }), line('By hand', 'spells', { values: { level: 3 } }), line('Gun', 'guns', { values: { c: '1d6' } })],
      (i) => states[i] && ({ id: 'x', needs: 'carried', spell: true, ...states[i] } as never));
    expect(spells.map((x) => [x.row.line.name, x.level, !!x.item, x.high])).toEqual([['Glow', 0, true, false], ['High', 1, true, true], ['Bolt', 2, true, false], ['By hand', 3, false, false]]);
    expect(waiting).toBe(1);
    // Not worked out yet: shown, with nothing to cast.
    expect(actionSpells(s, [line('Glow', 'spells')], () => undefined).spells.map((x) => [x.level, x.item])).toEqual([[0, undefined]]);
    const bolt = spells[2];
    expect([bolt.hit?.column.id, bolt.save?.column.id, bolt.rolls.map((c) => c.column.id), bolt.words.map((c) => c.column.id)]).toEqual(['hit', 'save', ['damage', 'heal', 'charges'], ['range']]);
  });

  it('a COST of 0 is left off a spell, any other said', () => {
    const s = shown([{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'cost', label: 'COST', kind: 'number' }] }],
      [['Free', 0], ['Dear', 2]].map(([id, cost]) => ({ id: id as string, label: id as string, type: 'spells', features: [], values: { level: 0, cost } })));
    const { spells } = actionSpells(s, ['Free', 'Dear'].map((n) => line(n, 'spells')), () => undefined);
    expect(spells.map((x) => x.words.map((c) => c.value))).toEqual([[], [2]]);
  });

  it('a SAVE\'s parts: what to roll with its DC, then the rest', () => {
    expect(saveParts('WITS · HALF', 31)).toEqual({ roll: 'WITS · DC 31', rest: 'HALF' });
    expect(saveParts(' DEX ')).toEqual({ roll: 'DEX', rest: '' });
    expect(saveParts('WITS · DC 19 · HALF')).toEqual({ roll: 'WITS · DC 19', rest: 'HALF' });
    const says = (value: string, dc?: number) => cellWords({ column: { id: 'save', label: 'SAVE', kind: 'text' }, value, dc } as never);
    expect([says('WITS · HALF', 31), says('WITS', 31), says('WITS · HALF')]).toEqual(['WITS · DC 31 · HALF', 'WITS · DC 31', 'WITS · HALF']);
  });

  it('a spell written by hand (2026-12-17): its own item, cast at its LEVEL once ready; not prepared, waiting in the book', () => {
    const s = shown([{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }] }]);
    const mine = [line('Moth Light', 'spells', { values: { level: 2 } })];
    const at = (state: object) => actionSpells(s, mine, () => ({ id: 'own:moth light', needs: 'prepared', spell: true, ...state }) as never);
    expect(at({})).toEqual({ spells: [], waiting: 1 });
    expect(at({ attuned: true }).spells.map((x) => [x.item?.id, x.level])).toEqual([['own:moth light', 2]]);
  });

  it('only what takes a kind: a gun under its own and its RELOAD\'s, a spell, a feature, a move; a type with none left gone', () => {
    const guns = { ...type('guns', 'damage', { on_sheet: 'equipped', takes: { kind: 'a', count: 1 } }), columns: [{ id: 'c', label: 'C', kind: 'damage' }, { id: 'ammo', label: 'AMMO', kind: 'count', reload: ['Rounds'], reload_takes: { kind: 'b', count: 1 } }] };
    const { attacks, items } = actionGear(shown([guns, type('potions', 'heal', { takes: { kind: 'b', count: 2 } }), type('traps', 'damage', { on_sheet: 'equipped' })]),
      [line('Gun', 'guns', { values: { c: '1d6', ammo: 6 } }), line('Club', 'guns', { values: { c: '1d4' } }), line('Draught', 'potions', { values: { c: '1d4' } }), line('Trap', 'traps', { values: { c: '1d8' } })], () => true);
    const on = { attacks, items, spells: [{ row: { line: {}, columns: { cells: [] } }, type: { id: 's', takes: { kind: 'a', count: 1 } } }], features: [{ feature: { id: 'wind', takes: { kind: 'b', count: 1 } } }, { feature: { id: 'calm' } }], moves: [{ id: 'dash', label: 'Dash', takes: { kind: 'a', count: 1 } }, { id: 'shout', label: 'Shout' }] } as never;
    const said = (kind: string | null) => { const o = onlyKind(on, kind); return [[...o.attacks, ...o.items].flatMap((g) => g.rows.map((r) => r.line.name)), o.spells.length, o.features.map((f) => f.feature.id), o.moves.map((m) => m.id)]; };
    expect(said('a')).toEqual([['Gun', 'Club'], 1, [], ['dash']]);
    expect(said('b')).toEqual([['Gun', 'Draught'], 0, ['wind'], []]);
    expect(onlyKind(on, 'b').attacks).toHaveLength(1);
    expect(said(null)).toEqual([['Gun', 'Club', 'Trap', 'Draught'], 1, ['wind', 'calm'], ['dash', 'shout']]);
    expect([...kindsOn(on)].sort()).toEqual(['a', 'b']);
    // Each alone gives its kind a button to press.
    const none = { attacks: [], items: [], spells: [], features: [], moves: [] };
    for (const part of ['attacks', 'items', 'spells', 'features', 'moves'] as const) expect(kindsOn({ ...none, [part]: (on as Record<string, never>)[part] }).size, part).toBeGreaterThan(0);
    expect(kindsOn(none).size).toBe(0);
  });

  it('the spells by level, cantrips first, each level with the slots left at it; only levels with something to cast', () => {
    const at = (...levels: number[]) => levels.map((level) => ({ level }) as never);
    const pools = [{ feature: 'a', name: 'Spell Slots', shape: 'level', levels: [{ level: 1, max: 3, spent: 1 }, { level: 2, max: 1, spent: 0 }, { level: 3, max: 1, spent: 1 }] }, { feature: 'b', name: 'Pact', shape: 'one', at: 2, max: 2, spent: 2 }, { feature: 'c', name: 'Mana', shape: 'points', max: 9, spent: 0 }] as never;
    expect(spellLevels(at(2, 0, 1, 1, 5), pools).map((l) => [l.label, l.spells.length, l.slots])).toEqual([['CANTRIPS', 1, ''], ['1ST LEVEL', 2, '2 OF 3 SPELL SLOTS'], ['2ND LEVEL', 1, '1 OF 1 SPELL SLOTS · 0 OF 2 PACT'], ['5TH LEVEL', 1, '']]);
    expect(spellLevels([], pools)).toEqual([]);
  });

  it('a type as GEAR lists it: no dice, counts or the SAVE with them; one with nothing to press, as it is', () => {
    const cols = [['hit', 'HIT', 'dice'], ['damage', 'DAMAGE', 'damage'], ['heal', 'HEALING', 'heal'], ['ammo', 'AMMO', 'count'], ['save', 'SAVE', 'text'], ['range', 'RANGE', 'text'], ['weight', 'WEIGHT', 'number']].map(([id, label, kind]) => ({ id, label, kind }));
    const listed = (over: object) => gearColumns({ id: 't', label: 'T', one: 'T', columns: cols, ...over } as never).columns.map((c) => c.id);
    expect(listed({})).toEqual(['range', 'weight']);
    // A trap with a SAVE and no dice is never on ACTIONS, so GEAR still says it.
    expect(listed({ columns: cols.slice(4) })).toEqual(['save', 'range', 'weight']);
  });

  it('a line takes what its item says, or its type where it is made by hand or made another type', () => {
    const a = { kind: 'a', count: 1 }, b = { kind: 'b', count: 2 };
    const s = shown([type('guns', 'damage', { on_sheet: 'equipped', takes: a }), type('kits', 'damage', { takes: { kind: 'c', count: 1 } })], [{ id: 'p', label: 'P', type: 'guns', features: [], takes: b }, { id: 'q', label: 'Q', type: 'guns', features: [] }]);
    const took = (l: InventoryItem) => { const g = actionGear(s, [l], () => true); const one = [...g.attacks, ...g.items][0]; return takesOfLine(one.rows[0], one.type); };
    const values = { values: { c: '1d6' } };
    expect([took(line('P', 'guns', values)), took(line('By hand', 'guns', values)), took(line('Q', 'guns', values)), took(line('P', 'kits', values))]).toEqual([b, a, undefined, { kind: 'c', count: 1 }]);
  });

  it('the features they have: with uses, healing or a kind they take; a working item\'s after a class\'s', () => {
    const f = (id: string) => ({ id, label: id });
    const t = game({ choices: [{ id: 'l', one: 'L', many: 'L', options: [{ id: 'o', label: 'O', features: ['a', 'b', 'c', 'd', 'e'].map(f) }] }], items: shown([], [{ id: 'i', label: 'Ring', features: [f('x'), f('y')] }]) });
    const worked = workedOn({ _worked: { uses: { a: { max: 1, spent: 1 }, b: { max: 0, spent: 0 }, x: { max: 1, spent: 0 } }, heals: { c: { text: '1d8' } }, acts: ['d', 7] } });
    expect(actionFeatures(t, worked).map((x) => `${x.item?.label ?? ''}${x.feature.id}`)).toEqual(['a', 'c', 'd', 'Ringx']);
  });

  it('every field with a roll, by its section', () => {
    const field = (id: string, roll?: object) => ({ id, label: id, type: 'number', ...(roll ? { roll } : {}) });
    const t = game({ sections: [{ id: 's', label: 'S', layout: 'grid', fields: [field('a', { formula: '', label: 'R' }), field('b')] }, { id: 't', label: 'T', layout: 'list', fields: [field('c')] }] });
    expect(actionChecks(t).map((s) => [s.label, s.fields.map((x) => x.id)])).toEqual([['S', ['a']]]);
  });

  it('a TAKES as its tag', () => {
    const kinds = [{ id: 'a', label: 'Action', color: '#123456' }];
    expect([takesTag(kinds, { kind: 'a', count: 1 }), takesTag(kinds, { kind: 'a', count: 3 })]).toEqual([{ text: 'ACTION', color: '#123456' }, { text: 'ACTION ×3', color: '#123456' }]);
    expect([takesTag(kinds, undefined), takesTag(kinds, { kind: 'gone', count: 1 })]).toEqual([null, null]);
  });
});
