import React, { useState } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { FeaturesEditor } from '../FeaturesEditor';
import type { Definition } from '../../sheets/systemsApi';
import { HINTS } from '../../sheets/builderHelp';
import { choiceLists, featureList, LIMITS } from '../../sheets/choices';

/**
 * An option's features on the CHOICES page (7a2b2). Approved mockup builder-choices (2026-10-27): grouped
 * by the level each unlocks at, each tagged with what it does; the open one with its name, level,
 * words, modifiers, uses and their rest, rolls it gives, roll changes and a list it opens. DELETE asks.
 */

afterEach(() => cleanup());

const HEARTH = {
  format: 1, name: 'Hearth',
  core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'con', label: 'Constitution' }] }],
  derived: [{ id: 'defense', label: 'Defense', formula: '10' }],
  rests: { vigil: { name: 'Vigil' } },
  rolls: [
    { id: 'spark', label: 'Spark', dice: [{ count: '1', sides: 10 }] },
    { id: 'mind_save', label: 'Mind save', dice: [{ count: '1', sides: 20 }], changes: [{ id: 'advantage', label: 'Advantage', extra: { dice: 1, keep: 'highest' } }] },
    { id: 'body_save', label: 'Body save', dice: [{ count: '1', sides: 20 }], changes: [{ id: 'brace', label: 'Brace', add: '2' }] },
  ],
  choices: [
    { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [
      { id: 'soldier', label: 'Soldier', features: [
        { id: 'guard', label: 'Guard Stance', modifiers: [{ target: 'defense', amount: '1' }] },
        { id: 'rally', label: 'Rally', uses: { count: '1', refill: 'short_rest' }, text: 'Catch your breath.' },
        { id: 'specialty', label: 'Specialty', at: 3, choice: 'paths' },
      ] },
    ] },
    { id: 'paths', one: 'Path', many: 'Paths', options: [{ id: 'duelist', label: 'Duelist' }] },
  ],
} as unknown as Definition;

const open = (start: Definition = HEARTH, listId = 'classes', optionId = 'soldier') => {
  const edits: Definition[] = [];
  const Harness = () => {
    const [def, setDef] = useState(start);
    const list = choiceLists(def).find((c) => c.id === listId)!;
    const option = list.options.find((o) => o.id === optionId)!;
    return <FeaturesEditor definition={def} edit={(next) => { edits.push(next); setDef(next); }} list={list} option={option} />;
  };
  render(<Harness />);
  const features = () => featureList(choiceLists(edits[edits.length - 1]).find((c) => c.id === listId)!.options.find((o) => o.id === optionId)!);
  return { edits, features };
};
const row = (name: RegExp) => screen.getByRole('button', { name });
const form = (name: string) => within(screen.getByRole('group', { name: `Feature ${name}` }));

describe('the features', () => {
  it('grouped by the level each unlocks at, each tagged with what it does', () => {
    open();
    expect(within(screen.getByRole('region', { name: 'Level 1' })).getAllByRole('button').map((b) => b.textContent))
      .toEqual(['▸ GUARD STANCEMODIFIER', '▸ RALLYUSES']);
    expect(within(screen.getByRole('region', { name: 'Level 3' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['▸ SPECIALTYCHOICE']);
  });

  it('a list that isn\'t levelled shows them all together; none says what a feature is', () => {
    open(HEARTH, 'paths', 'duelist');
    expect(screen.getByText(/None yet\. A feature is what this pick gives a character/)).toBeTruthy();
    expect(screen.queryByRole('region', { name: /^Level/ })).toBeNull();
  });

  it('levels in order, whatever order the features were made in', () => {
    const late = { ...HEARTH, choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'soldier', label: 'Soldier', features: [
      { id: 'a', label: 'A', at: 3 }, { id: 'b', label: 'B' }, { id: 'c', label: 'C', at: 2 }] }] }] } as unknown as Definition;
    open(late);
    expect(screen.getAllByRole('region', { name: /^Level/ }).map((r) => r.getAttribute('aria-label'))).toEqual(['Level 1', 'Level 2', 'Level 3']);
  });

  it('+ FEATURE makes one at the highest level there is, opened', async () => {
    const { features } = open();
    await userEvent.click(screen.getByRole('button', { name: '+ FEATURE' }));
    expect(features().at(-1)).toEqual({ id: 'new_feature', label: 'NEW FEATURE', at: 3 });
    expect(form('NEW FEATURE').getByRole('textbox', { name: 'NAME' })).toHaveProperty('value', 'NEW FEATURE');
  });

  it('one open at a time; a click closes it again', async () => {
    open();
    await userEvent.click(row(/GUARD STANCE/));
    expect(row(/GUARD STANCE/).getAttribute('aria-expanded')).toBe('true');
    await userEvent.click(row(/RALLY/));
    expect(screen.queryByRole('group', { name: 'Feature Guard Stance' })).toBeNull();
    await userEvent.click(row(/RALLY/));
    expect(screen.queryByRole('group', { name: 'Feature Rally' })).toBeNull();
  });

  it('stops at the limit', () => {
    open({ ...HEARTH, choices: [{ id: 'paths', one: 'Path', many: 'Paths', options: [{ id: 'duelist', label: 'D', features: Array.from({ length: LIMITS.features }, (_, i) => ({ id: `f${i}`, label: 'F' })) }] }] } as unknown as Definition, 'paths', 'duelist');
    expect(screen.getByRole('button', { name: '+ FEATURE' })).toHaveProperty('disabled', true);
  });
});

describe('a feature open', () => {
  it('its name, level and words; moved to another level, it goes with it', async () => {
    const { features } = open();
    await userEvent.click(row(/RALLY/));
    const f = form('Rally');
    expect(f.getByRole('textbox', { name: 'WORDS' })).toHaveProperty('value', 'Catch your breath.');
    fireEvent.change(f.getByRole('textbox', { name: 'NAME' }), { target: { value: 'Second Wind' } });
    // Typed, the level waits for the box to be left: 1 then 12 never moves it to level 1 on the way.
    const level = form('Second Wind').getByRole('spinbutton', { name: 'AT LEVEL' });
    fireEvent.change(level, { target: { value: '1' } });
    fireEvent.change(level, { target: { value: '12' } });
    expect(features()[1]).not.toHaveProperty('at');
    fireEvent.blur(level);
    expect(features()[1]).toMatchObject({ id: 'rally', label: 'Second Wind', at: 12 });
    expect(within(screen.getByRole('region', { name: 'Level 12' })).getByRole('button', { name: /SECOND WIND/ })).toBeTruthy();
    // Enter sets it too; a box left blank goes back to the level it has.
    const again = form('Second Wind').getByRole('spinbutton', { name: 'AT LEVEL' });
    fireEvent.change(again, { target: { value: '2' } });
    fireEvent.keyDown(again, { key: 'Enter' });
    expect(features()[1].at).toBe(2);
    const blank = form('Second Wind').getByRole('spinbutton', { name: 'AT LEVEL' });
    fireEvent.change(blank, { target: { value: '' } });
    fireEvent.blur(blank);
    expect(blank).toHaveProperty('value', '2');
    expect(within(screen.getByRole('region', { name: 'Level 2' })).getByRole('button', { name: /SECOND WIND/ })).toBeTruthy();
  });

  it('modifiers: what each changes, from the stats, formulas and health, and by how much', async () => {
    const { features } = open();
    await userEvent.click(row(/GUARD STANCE/));
    const f = form('Guard Stance');
    const target = f.getByRole('combobox', { name: 'Modifier 1: changes' });
    expect([...target.querySelectorAll('optgroup')].map((g) => g.getAttribute('label'))).toEqual(['STATS', 'FORMULAS', 'HEALTH']);
    fireEvent.change(target, { target: { value: 'con' } });
    fireEvent.change(f.getByRole('textbox', { name: 'Modifier 1: by' }), { target: { value: '@soldier_level' } });
    await userEvent.click(f.getByRole('button', { name: '+ MODIFIER' }));
    expect(features()[0].modifiers).toEqual([{ target: 'con', amount: '@soldier_level' }, { target: 'con', amount: '1' }]);
    await userEvent.click(f.getByRole('button', { name: 'Remove modifier 1' }));
    expect(features()[0].modifiers).toEqual([{ target: 'con', amount: '1' }]);
  });

  it('RESISTANCES (8b3b): + RESISTANCE, its kind and type, when it counts, no type twice, ×; tagged; held to the server\'s checks', async () => {
    const { features, edits } = open();
    await userEvent.click(row(/GUARD STANCE/));
    const f = form('Guard Stance');
    const rows = within(f.getByRole('group', { name: 'Resistances' }));
    await userEvent.click(rows.getByRole('button', { name: '+ RESISTANCE' }));
    await userEvent.click(rows.getByRole('button', { name: '+ RESISTANCE' }));
    expect(features()[0].resistances).toEqual([{ kind: 'resist', type: 'fire' }, { kind: 'resist', type: 'cold' }]);
    fireEvent.change(rows.getByRole('combobox', { name: 'Resistance 2: kind' }), { target: { value: 'immune' } });
    fireEvent.change(rows.getByRole('combobox', { name: 'Resistance 2: type' }), { target: { value: 'all' } });
    expect(features()[0].resistances).toEqual([{ kind: 'resist', type: 'fire' }, { kind: 'immune', type: 'all' }]);
    // A type another row names can't be picked.
    expect((within(rows.getByRole('combobox', { name: 'Resistance 1: type' })).getByRole('option', { name: 'ALL' }) as HTMLOptionElement).disabled).toBe(true);
    expect((within(rows.getByRole('combobox', { name: 'Resistance 2: type' })).getByRole('option', { name: 'ALL' }) as HTMLOptionElement).disabled).toBe(false);
    // A levelled list's: from its level.
    expect(rows.getAllByText('from level 1')).toHaveLength(2);
    expect(row(/GUARD STANCE/).textContent).toContain('RESISTANCE');
    const { checkDefinition } = (await import('module')).createRequire(import.meta.url)('../../../../backend/systemBuilder/definition.js');
    expect(checkDefinition(edits.at(-1)).problems).toEqual([]);
    await userEvent.click(rows.getByRole('button', { name: 'Remove resistance 1' }));
    await userEvent.click(rows.getByRole('button', { name: 'Remove resistance 1' }));
    // None left: nothing kept, and no tag.
    expect(features()[0]).not.toHaveProperty('resistances');
    expect(row(/GUARD STANCE/).textContent).not.toContain('RESISTANCE');
  });

  it('a row naming a type switched off says it counts for nothing; one named that is no type shows as typed', async () => {
    const start = { ...HEARTH, damage: { types: { necrotic: { on: false } } }, choices: [{ ...HEARTH.choices![0] as object, options: [{ id: 'soldier', label: 'Soldier', features: [
      { id: 'guard', label: 'Guard Stance', resistances: [{ kind: 'resist', type: 'necrotic' }, { kind: 'immune', type: 'lava' }] }] }] }, HEARTH.choices![1]] } as unknown as Definition;
    open(start);
    await userEvent.click(row(/GUARD STANCE/));
    const rows = within(form('Guard Stance').getByRole('group', { name: 'Resistances' }));
    expect(rows.getByText('counts for nothing while its type is off')).toBeTruthy();
    expect(within(rows.getByRole('combobox', { name: 'Resistance 1: type' })).getByRole('option', { name: 'NECROTIC (OFF)' })).toBeTruthy();
    expect((rows.getByRole('combobox', { name: 'Resistance 2: type' }) as HTMLSelectElement).value).toBe('lava');
    expect(within(rows.getByRole('combobox', { name: 'Resistance 2: type' })).getByRole('option', { name: 'LAVA (NOT A TYPE)' })).toBeTruthy();
    expect(within(rows.getByRole('combobox', { name: 'Resistance 1: type' })).queryByRole('option', { name: 'LAVA (NOT A TYPE)' })).toBeNull();
  });

  it('GIVES BACK (2026-12-29): all of them, or some, where a rest refills them', async () => {
    const { features } = open();
    await userEvent.click(row(/RALLY/));
    const f = form('Rally');
    const back = () => within(f.getByRole('group', { name: 'Gives back' }));
    fireEvent.change(f.getByRole('combobox', { name: 'Refilled by' }), { target: { value: 'vigil' } });
    const count = features()[1].uses!.count;
    expect(screen.getByRole('note', { name: HINTS['choices.usesBack'] })).toBeTruthy();
    expect([back().getByRole('button', { name: 'ALL' }).getAttribute('aria-pressed'), back().queryByRole('textbox')]).toEqual(['true', null]);
    await userEvent.click(back().getByRole('button', { name: 'SOME' }));
    expect(features()[1].uses).toEqual({ count, refill: 'vigil', back: '1' });
    fireEvent.change(back().getByRole('textbox', { name: 'How many come back' }), { target: { value: '1d6 + 1' } });
    // SOME again changes nothing; another rest keeps it, and ALL takes it away.
    await userEvent.click(back().getByRole('button', { name: 'SOME' }));
    fireEvent.change(f.getByRole('combobox', { name: 'Refilled by' }), { target: { value: 'short_rest' } });
    expect(features()[1].uses).toEqual({ count, refill: 'short_rest', back: '1d6 + 1' });
    fireEvent.change(f.getByRole('textbox', { name: 'How many uses' }), { target: { value: '3' } });
    expect(features()[1].uses).toEqual({ count: '3', refill: 'short_rest', back: '1d6 + 1' });
    await userEvent.click(back().getByRole('button', { name: 'ALL' }));
    expect(features()[1].uses).toEqual({ count: '3', refill: 'short_rest' });
    fireEvent.change(f.getByRole('combobox', { name: 'Refilled by' }), { target: { value: '' } });
    expect(f.queryByRole('group', { name: 'Gives back' })).toBeNull();
  });

  it('uses: switched on with a count and a rest, the GM\'s to refill with none, switched off', async () => {
    const { features } = open();
    await userEvent.click(row(/RALLY/));
    const f = form('Rally');
    fireEvent.change(f.getByRole('textbox', { name: 'How many uses' }), { target: { value: '@con' } });
    fireEvent.change(f.getByRole('combobox', { name: 'Refilled by' }), { target: { value: 'vigil' } });
    expect(features()[1].uses).toEqual({ count: '@con', refill: 'vigil' });
    fireEvent.change(f.getByRole('combobox', { name: 'Refilled by' }), { target: { value: '' } });
    expect(features()[1].uses).toEqual({ count: '@con' });
    await userEvent.click(f.getByRole('switch', { name: 'HAS USES' }));
    expect(features()[1]).not.toHaveProperty('uses');
    await userEvent.click(f.getByRole('switch', { name: 'HAS USES' }));
    expect(features()[1].uses).toEqual({ count: '1', refill: 'short_rest' });
  });

  it('a CASTING POOL\'s SHARES: only while the game\'s casters share, and never ONE LEVEL; POINTS all or none', async () => {
    open();
    await userEvent.click(row(/RALLY/));
    await userEvent.click(form('Rally').getByRole('switch', { name: 'HAS A CASTING POOL' }));
    expect(form('Rally').queryByRole('group', { name: 'Shares' })).toBeNull();
    cleanup();
    const { features } = open({ ...HEARTH, shared_slots: {} } as unknown as Definition);
    await userEvent.click(row(/RALLY/));
    const f = form('Rally');
    await userEvent.click(f.getByRole('switch', { name: 'HAS A CASTING POOL' }));
    const shares = () => within(f.getByRole('group', { name: 'Shares' }));
    const now = () => shares().getAllByRole('button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);
    expect(now()).toEqual(['ALL ITS LEVELS']);
    await userEvent.click(shares().getByRole('button', { name: 'A THIRD' }));
    expect(features()[1].pool!.shares).toBe('third');
    await userEvent.click(within(f.getByRole('group', { name: 'Presets' })).getByRole('button', { name: 'HALF CASTER' }));
    expect(now()).toEqual(['HALF']);
    await userEvent.click(f.getByRole('button', { name: 'POINTS' }));
    expect(shares().getAllByRole('button').map((b) => b.textContent)).toEqual(['SHARED', 'NOT SHARED']);
    await userEvent.click(shares().getByRole('button', { name: 'NOT SHARED' }));
    expect(features()[1].pool!.shares).toBe('no');
    await userEvent.click(f.getByRole('button', { name: 'ONE LEVEL' }));
    expect(f.queryByRole('group', { name: 'Shares' })).toBeNull();
    expect(features()[1].pool).not.toHaveProperty('shares');
  });

  it('TAKES one of the game\'s kinds of action, asked only where they are on', async () => {
    open();
    await userEvent.click(row(/RALLY/));
    expect(form('Rally').queryByRole('combobox', { name: 'TAKES' })).toBeNull();
    cleanup();
    const { features } = open({ ...HEARTH, action_kinds: { list: [{ id: 'bonus', label: 'BONUS ACTION' }] } } as Definition);
    await userEvent.click(row(/RALLY/));
    await userEvent.selectOptions(form('Rally').getByRole('combobox', { name: 'TAKES' }), 'BONUS ACTION');
    expect(features()[1].takes).toBe('bonus');
    await userEvent.selectOptions(form('Rally').getByRole('combobox', { name: 'TAKES' }), 'NONE');
    expect(features()[1]).not.toHaveProperty('takes');
  });

  it('heals (2026-12-15): its dice and who; its uses the healing, only where it has them', async () => {
    const { features } = open();
    await userEvent.click(row(/RALLY/));
    const f = form('Rally');
    await userEvent.click(f.getByRole('switch', { name: 'HEALS' }));
    expect(features()[1].healing).toEqual({ dice: '1d8' });
    fireEvent.change(f.getByRole('textbox', { name: 'What it heals' }), { target: { value: '1d10 + @con' } });
    await userEvent.click(within(f.getByRole('group', { name: 'Who it heals' })).getByRole('button', { name: 'EACH, IN FULL' }));
    expect(features()[1].healing).toEqual({ dice: '1d10 + @con', how: 'each' });
    expect(f.getByText('HEAL rolls this and spends one use.')).toBeTruthy();
    await userEvent.click(f.getByRole('switch', { name: 'ITS USES ARE THE HEALING' }));
    expect(features()[1].healing).toEqual({ points: true, how: 'each' });
    expect(f.queryByRole('textbox', { name: 'What it heals' })).toBeNull();
    // Its uses taken away: dice again, to write, and nothing to give one for one.
    await userEvent.click(f.getByRole('switch', { name: 'HAS USES' }));
    expect(features()[1].healing).toEqual({ dice: '', how: 'each' });
    expect((f.getByRole('switch', { name: 'ITS USES ARE THE HEALING' }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(f.getByRole('switch', { name: 'HEALS' }));
    expect(features()[1]).not.toHaveProperty('healing');
  });

  it('rolls it gives, and a roll\'s change it lets the character take', async () => {
    const { features } = open();
    await userEvent.click(row(/GUARD STANCE/));
    const f = form('Guard Stance');
    await userEvent.click(within(f.getByRole('group', { name: 'Gives rolls' })).getByRole('button', { name: 'SPARK' }));
    expect(features()[0].rolls).toEqual(['spark']);
    await userEvent.click(f.getByRole('button', { name: '+ CHANGE' }));
    expect(features()[0].changes).toEqual([{ roll: 'mind_save', change: 'advantage' }]);
    expect(f.getByRole('combobox', { name: 'Change 1: which' })).toHaveProperty('value', 'advantage');
    // Another roll: its own first change, never the last roll's.
    fireEvent.change(f.getByRole('combobox', { name: 'Change 1: roll' }), { target: { value: 'body_save' } });
    expect(features()[0].changes).toEqual([{ roll: 'body_save', change: 'brace' }]);
    await userEvent.click(within(f.getByRole('group', { name: 'Gives rolls' })).getByRole('button', { name: 'SPARK' }));
    expect(features()[0]).not.toHaveProperty('rolls');
  });

  it('opens another list, never its own', async () => {
    const { features } = open();
    await userEvent.click(row(/SPECIALTY/));
    const pick = form('Specialty').getByRole('combobox', { name: 'OPENS A LIST' });
    expect([...pick.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['NOTHING', 'PATH']);
    fireEvent.change(pick, { target: { value: '' } });
    expect(features()[2]).not.toHaveProperty('choice');
  });

  it('an INCREASE: switched on as D&D\'s, its points, the most on one, which stats and where they stop, in words (7d6a)', async () => {
    const { features } = open({ ...HEARTH, stats: [...(HEARTH.stats as object[]), { id: 'skills', label: 'SKILLS', stats: [] }] } as unknown as Definition);
    await userEvent.click(row(/RALLY/));
    const f = form('Rally');
    expect(f.queryByRole('spinbutton', { name: 'POINTS' })).toBeNull();
    await userEvent.click(f.getByRole('switch', { name: 'RAISES STATS' }));
    expect(features()[1].increase).toEqual({ points: 2 });
    expect(row(/RALLY/).textContent).toBe('▾ RALLYINCREASEUSES');
    expect(f.getByLabelText('The increase in words').textContent).toBe('2 POINTS · ALL ON ONE IF THEY LIKE · ANY STAT · NO LIMIT');
    fireEvent.change(f.getByRole('spinbutton', { name: 'POINTS' }), { target: { value: '4' } });
    fireEvent.change(f.getByRole('spinbutton', { name: 'AT MOST ON ONE' }), { target: { value: '1' } });
    const from = f.getByRole('combobox', { name: 'FROM' });
    expect([...from.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['ANY STAT', 'ABILITIES']);
    fireEvent.change(from, { target: { value: 'abilities' } });
    fireEvent.change(f.getByRole('spinbutton', { name: 'STOPS AT' }), { target: { value: '20' } });
    expect(features()[1].increase).toEqual({ points: 4, most: 1, stats: 'abilities', cap: 20 });
    expect(f.getByLabelText('The increase in words').textContent).toBe('4 POINTS · AT MOST 1 ON ONE · FROM ABILITIES · STOPS AT 20');
    // A box emptied keeps what it had; STOPS AT emptied is no limit, and any stat again stores no group.
    fireEvent.change(f.getByRole('spinbutton', { name: 'POINTS' }), { target: { value: '' } });
    fireEvent.change(f.getByRole('spinbutton', { name: 'STOPS AT' }), { target: { value: '' } });
    fireEvent.change(from, { target: { value: '' } });
    expect(features()[1].increase).toEqual({ points: 4, most: 1 });
    await userEvent.click(f.getByRole('switch', { name: 'RAISES STATS' }));
    expect(features()[1]).not.toHaveProperty('increase');
  });

  it('OR INSTEAD: another list, never its own or one everyone has; one picked on its own said so (7d6c)', async () => {
    const lists = [...(HEARTH.choices as object[]), { id: 'feats', one: 'Feat', many: 'Feats', picked: 'features', options: [] }, { id: 'commons', one: 'Common', many: 'Commons', picked: 'everyone', options: [] }];
    const { features } = open({ ...HEARTH, choices: lists } as unknown as Definition);
    await userEvent.click(row(/RALLY/));
    const f = form('Rally');
    await userEvent.click(f.getByRole('switch', { name: 'RAISES STATS' }));
    const instead = f.getByRole('combobox', { name: 'OR INSTEAD' });
    expect([...instead.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['NOTHING: THE POINTS ONLY', 'A PATH', 'A FEAT']);
    fireEvent.change(instead, { target: { value: 'feats' } });
    expect(features()[1].increase).toEqual({ points: 2, instead: 'feats' });
    expect(f.getByLabelText('The increase in words').textContent).toBe('2 POINTS · ALL ON ONE IF THEY LIKE · ANY STAT · NO LIMIT · OR A FEAT INSTEAD');
    expect(f.queryByText(/is picked on its own/)).toBeNull();
    fireEvent.change(instead, { target: { value: 'paths' } });
    expect(f.getByText('PATHS is picked on its own, so there is nothing to pick here. Set it to THROUGH FEATURES or BOTH on its page.')).toBeTruthy();
    fireEvent.change(instead, { target: { value: '' } });
    expect(features()[1].increase).toEqual({ points: 2 });
  });

  it('an INCREASE naming a group no longer there still shows it, to be put right', async () => {
    open({ ...HEARTH, choices: [{ ...(HEARTH.choices as object[])[0], options: [{ id: 'soldier', label: 'Soldier', features: [{ id: 'asi', label: 'Boost', increase: { points: 2, stats: 'gone' } }] }] }, (HEARTH.choices as object[])[1]] } as unknown as Definition);
    await userEvent.click(row(/BOOST/));
    const from = form('Boost').getByRole('combobox', { name: 'FROM' });
    expect([...from.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['ANY STAT', 'gone', 'ABILITIES']);
    expect(from).toHaveProperty('value', 'gone');
  });

  it('says where to make what it could name, when the system has none yet', async () => {
    open({ ...HEARTH, stats: [], derived: [], rolls: [], core: { health: { model: 'none' } } } as unknown as Definition);
    await userEvent.click(row(/GUARD STANCE/));
    const f = form('Guard Stance');
    expect(f.getByText(/No stats yet to raise: make them on STATS & RULES\./)).toBeTruthy();
    expect(f.getByRole('switch', { name: 'RAISES STATS' })).toHaveProperty('disabled', true);
    // For the rolls it gives, and those it changes.
    expect(f.getAllByText(/No rolls yet: make them on STATS & RULES' ROLLS tab\./)).toHaveLength(2);
    expect(f.getByRole('button', { name: '+ CHANGE' })).toHaveProperty('disabled', true);
  });

  it('DELETE FEATURE asks first', async () => {
    const { features, edits } = open();
    await userEvent.click(row(/GUARD STANCE/));
    await userEvent.click(form('Guard Stance').getByRole('button', { name: 'DELETE FEATURE' }));
    const ask = within(screen.getByRole('group', { name: 'Delete Guard Stance' }));
    await userEvent.click(ask.getByRole('button', { name: 'KEEP' }));
    expect(edits).toHaveLength(0);
    await userEvent.click(form('Guard Stance').getByRole('button', { name: 'DELETE FEATURE' }));
    await userEvent.click(within(screen.getByRole('group', { name: 'Delete Guard Stance' })).getByRole('button', { name: 'DELETE' }));
    expect(features().map((x) => x.id)).toEqual(['rally', 'specialty']);
  });

  it('a "?" beside every setting', async () => {
    open();
    await userEvent.click(row(/GUARD STANCE/));
    for (const k of ['choices.features', 'choices.featureName', 'choices.at', 'choices.text', 'choices.modifiers', 'choices.resistances', 'choices.increase', 'choices.uses', 'choices.rolls', 'choices.changes', 'choices.choice'] as const) {
      expect(screen.getByRole('note', { name: HINTS[k] }), k).toBeTruthy();
    }
    await userEvent.click(form('Guard Stance').getByRole('switch', { name: 'RAISES STATS' }));
    for (const k of ['choices.increasePoints', 'choices.increaseStats', 'choices.increaseCap', 'choices.increaseInstead'] as const) {
      expect(screen.getByRole('note', { name: HINTS[k] }), k).toBeTruthy();
    }
  });
});
