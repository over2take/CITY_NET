import React, { useState } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { FeaturesEditor } from '../FeaturesEditor';
import { GearCell } from '../GearCell';
import { GearCard } from '../GearCard';
import { choiceLists, featureList, type Feature } from '../../sheets/choices';
import { withNamed, withWay, withOwnSaid, withOwnCasting, wayOf, learnsWords, spellsToName, LEARN_LIMITS, SPELLS_SHOWN } from '../../sheets/learnsSpells';
import { withPreset, withShape, withCasting, type CastingPool } from '../../sheets/castingPools';
import { hasCastMod } from '../../sheets/castMod';
import { insertGroups } from '../../sheets/formulaBox';
import { learnedLine, type LearnWorked } from '../../sheets/learning';
import { workedOn } from '../../sheets/choicesShown';
import { withSpellsSaid, type ItemsShown, type ItemWorked } from '../../sheets/gearItems';
import { lineColumns, diceRead, withCastMod } from '../../sheets/gearTypes';
import type { InventoryItem } from '../../sheets/inventory';
import type { Definition } from '../../sheets/systemsApi';

/**
 * Spells a feature gives by name, or casts with ITS OWN, and a caster's MODIFIER as @cast_mod (approved mockup features-and-dice, part 4,
 * 2026-12-28): picked in the builder, and read on the sheet.
 */

afterEach(() => cleanup());

const GAME = {
  format: 1, name: 'Giftfall', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [
    { id: 'gift', label: 'Gift', learns: { count: 2, least: 1 }, pool: { name: 'SPELL SLOTS', shape: 'level', levels: { 1: '2' } } }] }] }],
  items: { types: [{ id: 'gear', label: 'GEAR' }, { id: 'spells', label: 'SPELLS', cast: 'pools' }],
    list: [{ id: 'light', label: 'Light', type: 'spells' }, { id: 'spark', label: 'Spark', type: 'spells' }, { id: 'rope', label: 'Rope', type: 'gear' }] },
} as unknown as Definition;
const open = async (start: Definition = GAME) => {
  const edits: Definition[] = [start];
  const Harness = () => {
    const [def, setDef] = useState(start);
    const list = choiceLists(def)[0];
    return <FeaturesEditor definition={def} edit={(next) => { edits.push(next); setDef(next); }} list={list} option={list.options[0]} />;
  };
  render(<Harness />);
  await userEvent.click(screen.getByRole('button', { name: /GIFT/ }));
  return { feature: (): Feature => featureList(choiceLists(edits[edits.length - 1])[0].options[0])[0] };
};
const panel = () => within(screen.getByRole('group', { name: 'Learns spells' }));
const words = () => panel().getByRole('note', { name: 'What it teaches' }).textContent;

describe('in the builder', () => {
  it('THESE SPELLS: named by finding them, each off by its ×; a list\'s settings gone', async () => {
    const { feature } = await open();
    await userEvent.click(panel().getByRole('button', { name: 'THESE SPELLS' }));
    expect(feature().learns).toEqual({ these: [] });
    expect(words()).toBe('No spells named yet.');
    for (const gone of ['From the lists of', 'Change at level up']) expect(panel().queryByRole('group', { name: gone })).toBeNull();
    expect(panel().queryByText('PREPARED')).toBeNull();
    await userEvent.click(panel().getByRole('button', { name: '+ SPELL' }));
    const add = within(panel().getByRole('group', { name: 'Add a spell' }));
    expect(add.getAllByRole('button').map((b) => b.textContent)).toEqual(['LIGHT', 'SPARK']);
    await userEvent.type(add.getByRole('searchbox', { name: 'Find a spell' }), 'spa');
    await userEvent.click(add.getByRole('button', { name: 'SPARK' }));
    expect(feature().learns).toEqual({ these: ['spark'] });
    expect(words()).toBe('Gives SPARK: always ready, not counted.');
    expect(add.getByText('No other spell matches.')).toBeTruthy();
    await userEvent.click(panel().getByRole('button', { name: 'Take off Spark' }));
    expect(feature().learns).toEqual({ these: [] });
  });
  it('MORE TO PICK FROM keeps those named, and has no CAST WITH: its class\'s', async () => {
    const { feature } = await open({ ...GAME, choices: [{ ...choiceLists(GAME)[0], options: [{ id: 'mage', label: 'Mage', features: [{ id: 'gift', label: 'Gift', learns: { these: ['light'], with: { mod: '2' } } }] }] }] } as unknown as Definition);
    await userEvent.click(panel().getByRole('button', { name: 'MORE TO PICK FROM' }));
    expect(feature().learns).toEqual({ more: ['light'] });
    expect(words()).toBe('Its class\'s other features that teach spells offer LIGHT too, within their levels.');
    expect(panel().queryByRole('group', { name: 'Cast with' })).toBeNull();
    await userEvent.click(panel().getByRole('button', { name: 'PICK A NUMBER' }));
    expect(feature().learns).toEqual({ count: 2 });
  });
  it('CAST WITH ITS OWN: its HIT, DC and MODIFIER; ITS CLASS\'S keeps none', async () => {
    const { feature } = await open();
    expect(panel().getByRole('button', { name: 'ITS CLASS\'S' }).getAttribute('aria-pressed')).toBe('true');
    expect(panel().queryByRole('textbox', { name: 'Its own hit' })).toBeNull();
    await userEvent.click(panel().getByRole('button', { name: 'ITS OWN' }));
    await userEvent.type(panel().getByRole('textbox', { name: 'Its own hit' }), '1d20');
    await userEvent.type(panel().getByRole('textbox', { name: 'Its own DC' }), '12');
    await userEvent.type(panel().getByRole('textbox', { name: 'Its own modifier' }), '3');
    expect(feature().learns?.with).toEqual({ hit: '1d20', dc: '12', mod: '3' });
    expect(words()).toContain('Cast with its own HIT, DC, MODIFIER.');
    await userEvent.click(panel().getByRole('button', { name: 'ITS CLASS\'S' }));
    expect(feature().learns).toEqual({ count: 2, least: 1 });
  });
  it('a casting pool\'s MODIFIER, kept through a preset and a shape; blank, none', async () => {
    const { feature } = await open();
    await userEvent.type(within(screen.getByRole('group', { name: 'Casting pool' })).getByRole('textbox', { name: 'Modifier' }), '4');
    expect((feature().pool as CastingPool).mod).toBe('4');
    const pool: CastingPool = { name: 'X', shape: 'level', levels: { 1: '1' }, mod: '@wits' };
    expect(withPreset(pool, 'mana', '@level', []).mod).toBe('@wits');
    expect(withShape(pool, 'points').mod).toBe('@wits');
    expect(withCasting(pool, { mod: ' ' })).not.toHaveProperty('mod');
  });
});

describe('what it writes', () => {
  const many = { ...GAME, items: { types: (GAME as unknown as { items: { types: unknown[] } }).items.types, list: Array.from({ length: 50 }, (_, i) => ({ id: `s${i}`, label: `Spell ${i}`, type: 'spells' })) } } as unknown as Definition;
  it('at most so many, each once; the first few shown and how many more', () => {
    expect(withNamed({ these: ['a'] }, 'a', true)).toEqual({ these: ['a'] });
    const full = { these: Array.from({ length: LEARN_LIMITS.named }, (_, i) => `s${i}`) };
    expect(withNamed(full, 'zz', true).these).toHaveLength(LEARN_LIMITS.named);
    expect(spellsToName(many, { more: ['s0'] }, '')).toMatchObject({ more: 49 - SPELLS_SHOWN });
    expect(spellsToName(many, { more: ['s0'] }, '').shown[0].id).toBe('s1');
    expect(spellsToName(many, {}, 'spell 4').shown).toHaveLength(SPELLS_SHOWN);
  });
  it('ways there and back; ITS OWN kept between those that have it', () => {
    expect(wayOf(withWay({ all: true, with: { mod: '1' } }, 'these'))).toBe('these');
    expect(withWay({ all: true, with: { mod: '1' } }, 'these').with).toEqual({ mod: '1' });
    expect(withWay({ more: ['a'] }, 'all')).toEqual({ all: true });
    expect(wayOf({ more: [] })).toBe('more');
    expect(withOwnSaid({ count: 1, with: { hit: '1d20', dc: '9' } }, { hit: ' ' })).toEqual({ count: 1, with: { dc: '9' } });
    expect(withOwnCasting({ count: 1, with: { dc: '9' } }, true)).toEqual({ count: 1, with: { dc: '9' } });
    expect(learnsWords(GAME, { these: ['gone'], with: {} }, 'x')).toBe('Gives GONE: always ready, not counted. Cast with its own HIT and DC, once you say them.');
  });
  it('INSERT offers @cast_mod in an item\'s dice, where a class or a feature says one', () => {
    const offers = (def: Definition, kind: 'damage' | 'refill', cast?: boolean) => insertGroups(def, kind, false, false, cast).some((g) => g.items.some((i) => i.token === '@cast_mod'));
    const said = { ...GAME, choices: [{ ...choiceLists(GAME)[0], options: [{ id: 'mage', label: 'Mage', features: [{ id: 'gift', label: 'Gift', pool: { mod: '@wits' } }] }] }] } as unknown as Definition;
    expect(hasCastMod(GAME)).toBe(false);
    expect(hasCastMod({ ...GAME, levels: { improvements: [{ id: 'x', label: 'X', learns: { these: [], with: { mod: '1' } } }] } } as unknown as Definition)).toBe(true);
    expect([offers(GAME, 'damage'), offers(said, 'damage'), offers(said, 'refill', true), offers(said, 'refill')]).toEqual([false, true, true, false]);
  });
});

describe('on the sheet', () => {
  const shown = { slots: [], types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'level', label: 'LEVEL', kind: 'number' }] }],
    list: [{ id: 'spark', label: 'Spark', needs: 'carried', features: [], type: 'spells', values: { damage: '1d8 + @cast_mod', level: 1 } }] } as unknown as ItemsShown;
  const line = (name: string, more = {}) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'spells', ...more }) as unknown as InventoryItem;
  const cellOf = (mod: number | undefined, l = line('Spark'), id = 'spark') => lineColumns(withSpellsSaid(shown, { items: [{ id, needs: 'carried', spell: true, ...(mod === undefined ? {} : { mod }) } as ItemWorked] }), l)!.cells[0];
  it('dice read with the number the server said for that spell, below 0 in brackets', () => {
    expect(diceRead(cellOf(3))).toBe('1d8 + 3');
    expect(diceRead(cellOf(-1))).toBe('1d8 + (-1)');
    expect(diceRead(cellOf(undefined))).toBe('1d8 + @cast_mod');
    expect(withCastMod('@cast_mod_two + @cast_mod', 2)).toBe('@cast_mod_two + 2');
    // One written by hand has its own.
    expect(diceRead(cellOf(4, line('My Bolt', { values: { damage: '1d6 + @cast_mod' } }), 'own:my bolt'))).toBe('1d6 + 4');
  });
  it('its button says it worked out; ✎ asks the same', async () => {
    const cell = cellOf(3);
    const reads = new Map([['1d8 + 3', { ok: true as const, low: 4, high: 11, used: [], names: [], worked: [{ dice: [{ count: 1, sides: 8 }], add: 3, type: null }] }]]);
    render(<GearCell cell={cell} line={line('Spark')} index={0} items={[line('Spark')]} label="Spark DAMAGE" withWord={false} reads={reads} onRoll={async () => null} />);
    expect(screen.getByRole('button', { name: 'Roll Spark DAMAGE' }).textContent).toContain('1d8+3');
    cleanup();
    const onRead = vi.fn(async () => null);
    const said = withSpellsSaid(shown, { items: [{ id: 'spark', needs: 'carried', spell: true, mod: 3 } as ItemWorked] });
    render(<GearCard line={line('Spark')} index={0} columns={lineColumns(said, line('Spark'))!} itemsShown={said} lines={[line('Spark')]} onLine={() => {}} onRemove={() => {}} onClose={() => {}} onReadDice={onRead} />);
    await vi.waitFor(() => expect(onRead).toHaveBeenCalledWith('1d8 + 3'));
  });
  it('the feature says which it gives', () => {
    const learn = workedOn({ _worked: { learns: [{ feature: 'gift', count: 1, learned: ['spark'], left: 0, classes: [], least: 0, most: null, offers: [], past: [], all: true, these: true, always: true }] } }).learns[0] as LearnWorked;
    expect(learn.these).toBe(true);
    expect(learnedLine(learn, shown.list)).toBe('GIVES SPARK · ALWAYS PREPARED');
    expect(learnedLine({ ...learn, learned: [] }, shown.list)).toBe('GIVES NO SPELLS · ALWAYS PREPARED');
  });
});
