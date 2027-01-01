import React, { useState } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { FeaturesEditor, ItemFeaturesEditor } from '../FeaturesEditor';
import type { Definition } from '../../sheets/systemsApi';
import { HINTS } from '../../sheets/builderHelp';
import { choiceLists, featureList, type Feature } from '../../sheets/choices';
import { itemList, itemFeatures } from '../../sheets/items';

/**
 * A feature's CASTING POOL on CHOICES (9d2a; approved mockup docs/mockups/magic-pools.html, 2026-12-08): off until the GM
 * turns it on, then PRESETS sized by the class's level, CALLED, a SHAPE with its size boxes, which rests refill it and how
 * much, said in words. Off again takes it away. An item's feature has one too.
 */

afterEach(() => cleanup());

const EMBER = {
  format: 1, name: 'Emberfall',
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'int', label: 'Intellect' }] }],
  choices: [
    { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [
      { id: 'wizard', label: 'Wizard', features: [{ id: 'spellcasting', label: 'Spellcasting' }] },
      { id: 'fighter', label: 'Fighter', features: [{ id: 'second_wind', label: 'Second Wind', uses: { count: '1' } }] },
    ] },
    { id: 'feats', one: 'Feat', many: 'Feats', options: [{ id: 'magic_initiate', label: 'Magic Initiate', features: [{ id: 'spark', label: 'Spark' }] }] },
  ],
  items: { list: [{ id: 'staff', label: 'Staff of Embers', features: [{ id: 'embers', label: 'Embers' }] }] },
} as unknown as Definition;

const open = async (listId = 'classes', optionId = 'wizard', name = 'Spellcasting', start: Definition = EMBER) => {
  const edits: Definition[] = [];
  const Harness = () => {
    const [def, setDef] = useState(start);
    const list = choiceLists(def).find((c) => c.id === listId)!;
    const option = list.options.find((o) => o.id === optionId)!;
    return <FeaturesEditor definition={def} edit={(next) => { edits.push(next); setDef(next); }} list={list} option={option} />;
  };
  render(<Harness />);
  await userEvent.click(screen.getByRole('button', { name: new RegExp(name.toUpperCase()) }));
  const feature = (): Feature => featureList(choiceLists(edits[edits.length - 1]).find((c) => c.id === listId)!.options.find((o) => o.id === optionId)!)[0];
  return { edits, feature, form: within(screen.getByRole('group', { name: `Feature ${name}` })) };
};
const pool = () => within(screen.getByRole('group', { name: 'Casting pool' }));

describe('a feature\'s casting pool', () => {
  it('none until turned on, with a hint; on, a FULL CASTER\'s slots by the class\'s own level, tagged on the feature\'s row', async () => {
    const { form, feature } = await open();
    expect(screen.queryByRole('group', { name: 'Casting pool' })).toBeNull();
    expect(HINTS['choices.pool']).toMatch(/Only a feature given one has a pool/);
    await userEvent.click(form.getByRole('switch', { name: 'HAS A CASTING POOL' }));
    expect(feature().pool).toMatchObject({ name: 'SPELL SLOTS', shape: 'level', refill: { rests: ['long_rest'] } });
    expect(feature().pool!.levels!['1']).toBe('if(@wizard_level >= 3, 4, if(@wizard_level >= 2, 3, if(@wizard_level >= 1, 2, 0)))');
    expect(Object.keys(feature().pool!.levels!)).toHaveLength(9);
    expect(screen.getByRole('button', { name: /SPELLCASTING/ }).textContent).toContain('CASTING POOL');
    expect(pool().getByRole('status', { name: 'Refill in words' }).textContent).toBe('All back at a LONG REST.');
  });

  it('a preset writes its whole pool; CALLED renames it', async () => {
    const { feature } = await open();
    await userEvent.click(screen.getByRole('switch', { name: 'HAS A CASTING POOL' }));
    await userEvent.click(pool().getByRole('button', { name: 'PACT MAGIC' }));
    expect(feature().pool).toEqual({ name: 'PACT MAGIC', shape: 'one', count: expect.stringContaining('@wizard_level'), at: 'min(5, ceil(@wizard_level / 2))', refill: { rests: ['short_rest', 'long_rest'] } });
    expect(pool().getByRole('button', { name: 'ONE LEVEL' }).getAttribute('aria-pressed')).toBe('true');
    expect(pool().getByRole('textbox', { name: 'The level every slot is cast at' })).toBeTruthy();
    await userEvent.click(pool().getByRole('button', { name: 'MANA' }));
    expect(feature().pool).toEqual({ name: 'MANA', shape: 'points', count: '@wizard_level * 4', refill: { rests: ['long_rest'] } });
    expect(pool().queryByRole('textbox', { name: 'The level every slot is cast at' })).toBeNull();
    expect(pool().getByRole('textbox', { name: 'How many points' })).toBeTruthy();
    fireEvent.change(pool().getByRole('textbox', { name: 'CALLED' }), { target: { value: 'FOCUS' } });
    expect(feature().pool!.name).toBe('FOCUS');
    fireEvent.change(pool().getByRole('textbox', { name: 'CALLED' }), { target: { value: '' } });
    expect(pool().getByRole('textbox', { name: 'CALLED' }).getAttribute('aria-invalid')).toBe('true');
  });

  it('BY SPELL LEVEL: a box a level, + SPELL LEVEL, × on each while there are two', async () => {
    const start = { ...EMBER, choices: [{ ...(EMBER.choices as object[])[0] as object, options: [{ id: 'wizard', label: 'Wizard', features: [
      { id: 'spellcasting', label: 'Spellcasting', pool: { name: 'SLOTS', shape: 'level', levels: { 1: '2' } } }] }] }] } as unknown as Definition;
    const { feature } = await open('classes', 'wizard', 'Spellcasting', start);
    expect(pool().queryByRole('button', { name: 'Remove spell level 1' })).toBeNull();
    await userEvent.click(pool().getByRole('button', { name: '+ SPELL LEVEL' }));
    expect(feature().pool!.levels).toEqual({ 1: '2', 2: '1' });
    fireEvent.change(pool().getByRole('textbox', { name: 'Slots at spell level 2' }), { target: { value: '@wizard_level' } });
    expect(feature().pool!.levels).toEqual({ 1: '2', 2: '@wizard_level' });
    await userEvent.click(pool().getByRole('button', { name: 'Remove spell level 1' }));
    expect(feature().pool!.levels).toEqual({ 2: '@wizard_level' });
    await userEvent.click(pool().getByRole('button', { name: 'POINTS' }));
    expect(feature().pool).toEqual({ name: 'SLOTS', shape: 'points', count: '2' });
    fireEvent.change(pool().getByRole('textbox', { name: 'How many points' }), { target: { value: '10' } });
    expect(feature().pool!.count).toBe('10');
  });

  it('+ SPELL LEVEL stops at the tenth', async () => {
    const start = { ...EMBER, choices: [{ ...(EMBER.choices as object[])[0] as object, options: [{ id: 'wizard', label: 'Wizard', features: [
      { id: 'spellcasting', label: 'Spellcasting', pool: { name: 'SLOTS', shape: 'level', levels: { 9: '1', 10: '1' } } }] }] }] } as unknown as Definition;
    await open('classes', 'wizard', 'Spellcasting', start);
    expect(pool().getByRole('button', { name: '+ SPELL LEVEL' })).toHaveProperty('disabled', true);
    await userEvent.click(pool().getByRole('button', { name: 'Remove spell level 10' }));
    expect(pool().getByRole('button', { name: '+ SPELL LEVEL' })).toHaveProperty('disabled', false);
  });

  it('ONE LEVEL: how many, and the level they are all cast at; a "?" beside every setting', async () => {
    const { feature } = await open();
    expect(screen.getByRole('note', { name: HINTS['choices.pool'] })).toBeTruthy();
    await userEvent.click(screen.getByRole('switch', { name: 'HAS A CASTING POOL' }));
    await userEvent.click(pool().getByRole('button', { name: 'ONE LEVEL' }));
    for (const k of ['choices.poolPresets', 'choices.poolName', 'choices.poolShape', 'choices.poolCount', 'choices.poolAt', 'choices.poolRefill'] as (keyof typeof HINTS)[]) {
      expect(pool().getByRole('note', { name: HINTS[k] }), k).toBeTruthy();
    }
    fireEvent.change(pool().getByRole('textbox', { name: 'How many slots' }), { target: { value: '3' } });
    fireEvent.change(pool().getByRole('textbox', { name: 'The level every slot is cast at' }), { target: { value: '5' } });
    expect(feature().pool).toMatchObject({ shape: 'one', count: '3', at: '5' });
  });

  it('the rests that refill it, and how much: HALF, BY an amount with its own box; none ticked, only the GM', async () => {
    const { feature } = await open();
    await userEvent.click(screen.getByRole('switch', { name: 'HAS A CASTING POOL' }));
    await userEvent.click(pool().getByRole('checkbox', { name: /SHORT REST/ }));
    expect(feature().pool!.refill).toEqual({ rests: ['long_rest', 'short_rest'] });
    await userEvent.click(pool().getByRole('button', { name: 'HALF' }));
    expect(pool().getByRole('status', { name: 'Refill in words' }).textContent).toBe('Half the most (at least 1) back at a LONG REST or a SHORT REST.');
    expect(pool().queryByRole('textbox', { name: 'How much comes back' })).toBeNull();
    await userEvent.click(pool().getByRole('button', { name: 'BY AN AMOUNT' }));
    fireEvent.change(pool().getByRole('textbox', { name: 'How much comes back' }), { target: { value: '1d4' } });
    expect(feature().pool!.refill).toEqual({ rests: ['long_rest', 'short_rest'], how: 'by', by: '1d4' });
    await userEvent.click(pool().getByRole('checkbox', { name: /LONG REST/ }));
    await userEvent.click(pool().getByRole('checkbox', { name: /SHORT REST/ }));
    expect(pool().getByRole('status', { name: 'Refill in words' }).textContent).toBe('No rest ticked: only the GM\'s REFILL puts it back.');
  });

  it('off again takes it away', async () => {
    const { feature } = await open();
    await userEvent.click(screen.getByRole('switch', { name: 'HAS A CASTING POOL' }));
    await userEvent.click(screen.getByRole('switch', { name: 'HAS A CASTING POOL' }));
    expect(feature()).not.toHaveProperty('pool');
    expect(screen.queryByRole('group', { name: 'Casting pool' })).toBeNull();
  });

  it('a list without levels sizes its presets by the classes\' level', async () => {
    const { feature } = await open('feats', 'magic_initiate', 'Spark');
    await userEvent.click(screen.getByRole('switch', { name: 'HAS A CASTING POOL' }));
    await userEvent.click(pool().getByRole('button', { name: 'MANA' }));
    expect(feature().pool!.count).toBe('@classes_level * 4');
  });
});

describe('an item\'s', () => {
  it('a staff\'s pool, by @level in a game without levels', async () => {
    const plain = { ...EMBER, choices: [] } as unknown as Definition;
    const edits: Definition[] = [];
    const Harness = () => {
      const [def, setDef] = useState(plain);
      return <ItemFeaturesEditor definition={def} edit={(next) => { edits.push(next); setDef(next); }} item={itemList(def)[0]} />;
    };
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: /EMBERS/ }));
    await userEvent.click(screen.getByRole('switch', { name: 'HAS A CASTING POOL' }));
    await userEvent.click(pool().getByRole('button', { name: 'MANA' }));
    expect(itemFeatures(itemList(edits[edits.length - 1])[0])[0].pool!.count).toBe('@level * 4');
  });
});

describe('THIS CLASS PREPARES (9d3b1; approved mockup spells-at-the-table, answer 2A)', () => {
  it('off to start, said so; on, kept through a preset and a shape; off again, nothing stored', async () => {
    const { form, feature } = await open();
    await userEvent.click(form.getByRole('switch', { name: 'HAS A CASTING POOL' }));
    const toggle = () => pool().getByRole('switch', { name: 'THIS CLASS PREPARES' });
    expect(toggle().getAttribute('aria-checked')).toBe('false');
    expect(pool().getByText(/always ready once known/)).toBeTruthy();
    await userEvent.click(toggle());
    expect(feature().pool!.prepares).toBe(true);
    expect(pool().getByText(/wait in the book until PREPARED/)).toBeTruthy();
    await userEvent.click(pool().getByRole('button', { name: 'PACT MAGIC' }));
    expect(feature().pool).toMatchObject({ name: 'PACT MAGIC', prepares: true });
    await userEvent.click(pool().getByRole('button', { name: 'POINTS' }));
    expect(feature().pool).toMatchObject({ shape: 'points', prepares: true });
    await userEvent.click(toggle());
    expect(feature().pool).not.toHaveProperty('prepares');
    expect(HINTS['choices.poolPrepares']).toMatch(/Warlock/);
  });
});

describe('SPELL HIT and SAVE DC (9d6e2a; approved mockup class-spell-hit, answer 3A)', () => {
  it('a box each with its "?", blank to start; typed, kept through a preset and a shape; emptied, nothing stored', async () => {
    const { form, feature } = await open();
    await userEvent.click(form.getByRole('switch', { name: 'HAS A CASTING POOL' }));
    const hit = () => pool().getByRole('textbox', { name: 'Spell hit' }) as HTMLInputElement;
    const dc = () => pool().getByRole('textbox', { name: 'Save DC' }) as HTMLInputElement;
    for (const k of ['choices.poolHit', 'choices.poolDc'] as (keyof typeof HINTS)[]) expect(pool().getByRole('note', { name: HINTS[k] }), k).toBeTruthy();
    expect([hit().value, dc().value]).toEqual(['', '']);
    expect([hit().maxLength, dc().maxLength]).toEqual([200, 200]);
    fireEvent.change(hit(), { target: { value: '1d20 + @int' } });
    fireEvent.change(dc(), { target: { value: '8 + @int' } });
    expect(feature().pool).toMatchObject({ hit: '1d20 + @int', dc: '8 + @int' });
    await userEvent.click(pool().getByRole('button', { name: 'PACT MAGIC' }));
    expect(feature().pool).toMatchObject({ name: 'PACT MAGIC', hit: '1d20 + @int', dc: '8 + @int' });
    await userEvent.click(pool().getByRole('button', { name: 'POINTS' }));
    expect(feature().pool).toMatchObject({ shape: 'points', hit: '1d20 + @int', dc: '8 + @int' });
    fireEvent.change(hit(), { target: { value: '' } });
    fireEvent.change(dc(), { target: { value: '' } });
    expect(feature().pool).not.toHaveProperty('hit');
    expect(feature().pool).not.toHaveProperty('dc');
  });
});
