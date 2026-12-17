import { describe, it, expect } from 'vitest';
import { actionChecks, actionFeatures, actionGear, hasActions, takesOfLine, takesTag, withActionsTab } from '../actionsTab';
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
    for (const f of [{ uses: { refill: null } }, { healing: { how: 'one' } }, { takes: { kind: 'a', count: 1 } }]) {
      expect(hasActions(game({ choices: feature(f) }))).toBe(true);
      expect(hasActions(game({ items: shown([], [{ id: 'i', label: 'I', features: [{ id: 'f', label: 'F', ...f }] }]) }))).toBe(true);
    }
    for (const [kind, has] of [['damage', true], ['dice', true], ['heal', true], ['count', true], ['number', false], ['text', false]] as const) expect(hasActions(game({ items: shown([type('t', kind)]) })), kind).toBe(has);
    expect(hasActions(game({ items: shown([type('t', 'damage', { cast: 'pools' })]) }))).toBe(false);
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
