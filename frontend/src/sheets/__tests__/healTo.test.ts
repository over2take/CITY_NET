import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { healOf, healReady, healSends, healTargets, healedWords, healthSaid, spareOf, spentUp, withHealNews, withPick, wouldBe, type HealPerson, type RollHeal } from '../healTo';
import { typeOf, withHeals, withItemType, withoutColumn } from '../itemTypes';
import { exampleItemsFile, itemsListFile } from '../itemsImport';
import { keptFeature, kindsOf, type Feature } from '../choices';
import type { Definition } from '../systemsApi';

const require_ = createRequire(import.meta.url);
const { readItemsFile } = require_('../../../../backend/systemBuilder/itemsImport');
const { HOWS } = require_('../../../../backend/systemBuilder/healing');

// HEAL ▾ as logic (2026-12-15; approved mockup docs/mockups/healing-spells.html, all A), and who an item heals in the builder's files.

const heal = (over: Partial<RollHeal> = {}): RollHeal => ({ rollId: 3, what: 'Grace', from: 'Mira', total: 20, how: 'split', left: 20, healed: [], ...over });
const person = (locationId: number, over: Partial<HealPerson> = {}): HealPerson => ({ locationId, name: `P${locationId}`, current: 5, max: 24, state: null, healed: false, ...over });

describe('picking', () => {
  it('ONE: a pick takes the other\'s place; the GM may pick more; picked again, let go', () => {
    const one = heal({ how: 'one' });
    expect(withPick(one, { 1: '' }, person(2), false)).toEqual({ 2: '' });
    expect(withPick(one, { 1: '' }, person(2), true)).toEqual({ 1: '', 2: '' });
    expect(withPick(one, { 1: '' }, person(1), false)).toEqual({});
    expect(withPick(heal({ how: 'each' }), { 1: '' }, person(2), false)).toEqual({ 1: '', 2: '' });
  });

  it('SPLIT: starts at what they are missing, as far as it goes; nothing left, blank', () => {
    expect(withPick(heal(), {}, person(1), false)).toEqual({ 1: '19' });
    expect(withPick(heal(), { 1: '19' }, person(2), false)).toEqual({ 1: '19', 2: '1' });
    expect(withPick(heal(), { 1: '20' }, person(2), false)[2]).toBe('');
    expect(withPick(heal(), {}, person(1, { current: 24 }), false)).toEqual({ 1: '' });
    expect(withPick(heal({ left: 6 }), {}, person(1, { max: 0 }), false)).toEqual({ 1: '6' });
  });

  it('its foot, and when it can go', () => {
    expect(healReady(heal(), { 1: '12', 2: '4' })).toEqual({ said: '4 OF 20 LEFT', over: false, ok: true });
    expect(healReady(heal(), { 1: '12', 2: '9' })).toEqual({ said: '1 MORE THAN IS LEFT', over: true, ok: false });
    expect(healReady(heal(), { 1: '12', 2: '' }).ok).toBe(false);
    expect(healReady(heal(), {}).ok).toBe(false);
    expect(spareOf(heal({ left: 8 }), { 1: '3' })).toBe(5);
    expect(healReady(heal({ how: 'each' }), {})).toEqual({ said: 'Pick who it heals.', over: false, ok: false });
    expect(healReady(heal({ how: 'each' }), { 1: '', 2: '' })).toEqual({ said: '2 picked', over: false, ok: true });
  });

  it('what each would come to, and their health', () => {
    expect(wouldBe(heal({ how: 'one', total: 7 }), person(1), '')).toBe('5 → 12');
    expect(wouldBe(heal(), person(1, { current: 0, max: 18, state: 'down' }), '8')).toBe('BACK UP, 0 → 8');
    expect(wouldBe(heal({ how: 'each', total: 7 }), person(1, { current: 20 }), '')).toBe('20 → 24 · FULL, 3 OVER');
    expect(wouldBe(heal(), person(1), '')).toBe('How much?');
    expect([healthSaid(person(1)), healthSaid(person(1, { state: 'down' })), healthSaid(person(1, { state: 'dead' }))]).toEqual(['5 / 24', 'DOWN', 'DEAD']);
  });

  it('what is sent, and what its line says after', () => {
    expect(healSends(heal(), { 2: '4', 1: '8' }, [person(1), person(2), person(3)])).toEqual([{ locationId: 1, amount: 8 }, { locationId: 2, amount: 4 }]);
    expect(healSends(heal({ how: 'one' }), { 2: '' }, [person(1), person(2)])).toEqual([{ locationId: 2 }]);
    const healed = [{ name: 'KES', amount: 8 }, { name: 'SAM', amount: 4 }];
    expect(healedWords(heal({ healed }))).toBe('HEALED → KES 8, SAM 4');
    expect(healedWords(heal({ how: 'each', healed }))).toBe('HEALED → KES, SAM');
    expect(healedWords(heal())).toBe('');
    expect(spentUp(heal({ left: 0 }), true)).toBe(true);
    expect(spentUp(heal({ left: 1, healed }), false)).toBe(false);
    expect(spentUp(heal({ how: 'one', healed }), false)).toBe(true);
    expect(spentUp(heal({ how: 'one', healed }), true)).toBe(false);
    expect(spentUp(heal({ how: 'each', healed }), false)).toBe(false);
  });

  it('the line it is on, and its news', () => {
    const lines = [{ historyString: 'a' }, { historyString: 'b', heal: heal() }];
    expect(lines.map((l) => !!healOf(l))).toEqual([false, true]);
    const next = withHealNews(lines, heal({ left: 2 }));
    expect(healOf(next[1])!.left).toBe(2);
    expect(next[0]).toBe(lines[0]);
    expect(withHealNews(lines, heal({ rollId: 9 }))[1]).toBe(lines[1]);
  });

  it('who is offered: those here; enemies the GM\'s alone', () => {
    const at = { battleMapId: null, floorIndex: null };
    const tokens = [{ id: 1, name: 'kes', shape: 'rhombus', owner: 'kes' }, { id: 2, name: 'Bran', shape: 'friendly_rhombus' }, { id: 3, name: 'Goblin', shape: 'enemy_rhombus' }, { id: 4, name: 'Far', shape: 'friendly_rhombus', battle_map_id: 2 }];
    expect(healTargets(tokens, at, false, ['kes']).map((t) => t.id)).toEqual([1, 2]);
    expect(healTargets(tokens, at, true, ['kes']).map((t) => t.id)).toEqual([1, 2, 3]);
  });
});

const DEF = {
  format: 1, name: 'Gracefall', stats: [], items: {
    types: [{ id: 'potions', label: 'POTIONS', one: 'Potion', columns: [{ id: 'healing', label: 'HEALING', kind: 'heal' }] }, { id: 'tools', label: 'TOOLS', columns: [] }],
    list: [{ id: 'salve', label: 'Salve', type: 'potions', values: { healing: '2d4' }, heals: 'split' }, { id: 'balm', label: 'Balm', type: 'potions', values: { healing: '1d4' } }],
  },
} as unknown as Definition;
const itemIn = (def: Definition, id: string) => (def.items as { list: Record<string, unknown>[] }).list.find((i) => i.id === id)!;

describe('who an item heals, in the builder', () => {
  it('set: ONE says nothing; gone with the column, or another type with none', () => {
    expect(itemIn(withHeals(DEF, 'balm', 'each'), 'balm').heals).toBe('each');
    expect(itemIn(withHeals(DEF, 'salve', 'one'), 'salve')).not.toHaveProperty('heals');
    expect(itemIn(withItemType(DEF, 'salve', 'tools'), 'salve')).not.toHaveProperty('heals');
    expect(itemIn(withoutColumn(DEF, 'potions', 'healing'), 'salve')).not.toHaveProperty('heals');
    expect(typeOf(DEF, 'potions').columns[0].kind).toBe('heal');
    expect(HOWS).toEqual(['one', 'each', 'split']);
  });

  it('DOWNLOAD THIS LIST read back changes nothing; the example has each way, none skipped', () => {
    const file = itemsListFile(DEF);
    expect(file).toContain('name, healing, price, in shops, buy back, heals, needs, words');
    const back = readItemsFile(DEF, file);
    expect(back.skipped).toEqual([]);
    expect(back.changes).toBe(0);
    const example = readItemsFile(DEF, exampleItemsFile(DEF));
    expect(example.skipped).toEqual([]);
    expect(example.items.list.filter((i: { label: string }) => /^Sample Potion/.test(i.label)).map((i: { heals?: string }) => i.heals)).toEqual([undefined, 'split']);
    expect(exampleItemsFile(DEF)).toContain('heals is who gets it');
  });
});

describe('a feature that heals, in the builder', () => {
  const f = { id: 'hands', label: 'Lay on Hands', uses: { count: '5' }, healing: { points: true, how: 'split' } } as Feature;
  it('kept and taken away; its uses gone, dice to write again', () => {
    expect(kindsOf(f)).toEqual(['uses', 'healing']);
    expect(keptFeature(f, { healing: null }, false)).not.toHaveProperty('healing');
    expect(keptFeature(f, { uses: null }, false).healing).toEqual({ dice: '', how: 'split' });
    expect(keptFeature(f, { label: 'X' }, false).healing).toEqual({ points: true, how: 'split' });
  });
});
