import React, { useState } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';

import { SheetRenderer } from '../SheetRenderer';
import { FeaturesEditor } from '../FeaturesEditor';
import type { SheetData, SheetTemplate } from '../../sheets/types';
import type { Definition } from '../../sheets/systemsApi';
import { hasActions } from '../../sheets/actionsTab';
import { templateFromRender, type CustomRender } from '../../sheets/customTemplates';
import { choiceLists, featureList, keptFeature, type Feature } from '../../sheets/choices';
import { rollCost, rolledFor, rollsGiven, slotOfRoll } from '../../sheets/featureRolls';
import { rollAction } from '../../sheets/trySheet';
import { rollsOn } from '../../sheets/playSheet';
import type { FeatureShown, Worked } from '../../sheets/choicesShown';

/** A button for each roll a feature gives (approved mockup docs/mockups/hits-and-defense.html, part 3, 2026-12-28): on ACTIONS, beside the feature, and ROLLING IT in the builder. */
afterEach(cleanup);

const FEATURES = [
  { id: 'trick', label: 'Trick Shot', uses: { refill: 'Short rest' }, takes: { kind: 'action', count: 1 }, rolls: ['Trick die'], rollIds: ['trick_die'] },
  { id: 'keen', label: 'Keen Senses', rolls: ['Notice', 'Check'], rollIds: ['notice', 'check'] },
  { id: 'spare', label: 'Spare Dice', uses: { refill: null }, rolls: ['Trick die'], rollIds: ['trick_die'], rollFree: true },
  { id: 'smite', label: 'Smite', spends: { slot: 2 }, rolls: ['Trick die'], rollIds: ['trick_die'] },
];
const ROLLS = [
  { id: 'trick_die', label: 'Trick die', fields: [], changes: [] },
  { id: 'notice', label: 'Notice', fields: ['eyes'], changes: [{ id: 'push', label: 'Push' }] },
  { id: 'check', label: 'Check', fields: ['eyes', 'might'], changes: [] },
];
const template = (features: object[], rolls: object[] = ROLLS) => ({
  id: 'sys_0123456789abcdef', name: 'Acts', tabs: ['CHARACTER'], header: { nameField: 'name' }, actions: { kinds: [{ id: 'action', label: 'Action', color: 'var(--cyan)' }], moves: [] }, rolls,
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', picks: 1, again: false, levelled: true, options: [{ id: 'ranger', label: 'Ranger', features }] }],
  sections: [{ id: 'picks', label: 'CLASSES', layout: 'choices', tab: 'CHARACTER', fields: [] },
    { id: 'abilities', label: 'ABILITIES', layout: 'grid', tab: 'CHARACTER', fields: [{ id: 'eyes', label: 'Eyes', type: 'number' },
      { id: 'might_rank', label: 'Great Might', type: 'select', worthField: 'might', options: [{ value: '0', label: 'NOT TRAINED' }] }] }],
}) as unknown as SheetTemplate;
const POOLS = [{ feature: 'slots', name: 'Slots', shape: 'level', refill: { rests: [], how: 'all' }, levels: [{ level: 2, max: 3, spent: 1 }] }];
const sheet = (spent = 0, pools: unknown[] = POOLS) => ({ name: 'Wren', _worked: {
  picks: [{ list: 'classes', option: 'ranger', level: 5 }], uses: { trick: { max: 3, spent }, spare: { max: 1, spent: 1 } }, heals: {}, acts: ['trick', 'keen', 'smite'], pools, turn: { action: 1 },
} }) as unknown as SheetData;
const open = (tab: string, data = sheet(), props: object = {}) => {
  const onRoll = vi.fn();
  const onChoices = vi.fn();
  render(<SheetRenderer template={template(FEATURES)} data={data} onChoices={onChoices} onRoll={onRoll} {...props} onFieldChange={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: tab }));
  return { onRoll, onChoices };
};
const button = (roll: string, feature: string) => screen.getByRole('button', { name: `Roll ${roll} with ${feature}` });

describe('on the sheet', () => {
  it('a game with one has ACTIONS; the button rolls at once, saying which feature gives it', () => {
    expect(hasActions(template([FEATURES[1]]))).toBe(true);
    const { onRoll, onChoices } = open('ACTIONS');
    expect(button('Trick die', 'Trick Shot')).toMatchObject({ textContent: 'ROLL TRICK DIE', title: 'Spends one use', disabled: false });
    fireEvent.click(button('Trick die', 'Trick Shot'));
    expect(onRoll.mock.calls).toEqual([['', undefined, undefined, { rollId: 'trick_die', changes: [], given: { feature: 'trick' } }]]);
    // USE is there still, and the roll spends for itself: nothing else is asked but what it takes of the turn.
    expect(within(screen.getByRole('group', { name: 'Trick Shot' })).getByRole('button', { name: 'Use Trick Shot' })).toBeTruthy();
    expect(onChoices.mock.calls.every(([a]) => a.kind === 'turnUse')).toBe(true);
  });

  it('grayed out with why when none is left; one that spends nothing never is', () => {
    open('ACTIONS', sheet(3, []));
    expect(button('Trick die', 'Trick Shot')).toMatchObject({ disabled: true, title: 'None left' });
    expect(button('Trick die', 'Smite')).toMatchObject({ disabled: true, title: 'No slot left that high' });
    expect(button('Trick die', 'Spare Dice')).toMatchObject({ disabled: false, title: 'Spends nothing' });
    expect(button('Notice', 'Keen Senses')).toMatchObject({ disabled: false, title: 'Rolls in the dice tray' });
  });

  it('a slot is picked first, and goes with the roll', () => {
    const { onRoll } = open('ACTIONS');
    fireEvent.click(button('Trick die', 'Smite'));
    expect(onRoll).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('group', { name: 'Pay for Trick die with Smite' })).getByRole('button', { name: 'SLOTS · 2ND (2 LEFT)' }));
    expect(onRoll.mock.calls[0][3]).toEqual({ rollId: 'trick_die', changes: [], given: { feature: 'smite', pool: 'slots', level: 2 } });
  });

  it('a roll with changes asks first; by several, which it is for, named as the sheet names it', () => {
    const { onRoll } = open('ACTIONS');
    fireEvent.click(button('Notice', 'Keen Senses'));
    const chooser = within(screen.getByRole('dialog', { name: 'Roll Notice' }));
    expect(chooser.queryByRole('combobox')).toBeNull();
    fireEvent.click(chooser.getByRole('switch', { name: /PUSH/ }));
    fireEvent.click(chooser.getByRole('button', { name: 'ROLL' }));
    expect(onRoll.mock.calls[0]).toEqual(['eyes', undefined, undefined, { rollId: 'notice', changes: ['push'], given: { feature: 'keen' } }]);
    fireEvent.click(button('Check', 'Keen Senses'));
    const which = screen.getByRole('combobox', { name: 'FOR' });
    expect(within(which).getAllByRole('option').map((o) => o.textContent)).toEqual(['EYES', 'GREAT MIGHT']);
    fireEvent.change(which, { target: { value: 'might' } });
    fireEvent.click(screen.getByRole('button', { name: 'ROLL' }));
    expect(onRoll.mock.calls[1]).toEqual(['might', undefined, undefined, { rollId: 'check', changes: [], given: { feature: 'keen' } }]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('beside the feature on its card, in place of the words; the words where nothing can be rolled', () => {
    open('CHARACTER');
    expect(button('Trick die', 'Trick Shot')).toBeTruthy();
    expect(screen.queryByText('ROLL TRICK DIE', { selector: 'span' })).toBeNull();
    cleanup();
    open('CHARACTER', sheet(), { onRoll: undefined });
    expect(screen.queryByRole('button', { name: 'Roll Trick die with Trick Shot' })).toBeNull();
    expect(screen.getAllByText('ROLL TRICK DIE').length).toBeGreaterThan(0);
  });

  it('a sheet only read rolls nothing that would be spent', () => {
    open('ACTIONS', sheet(), { readOnly: true });
    expect(button('Trick die', 'Trick Shot')).toMatchObject({ disabled: true });
  });

  it('what it takes of a turn is ticked once it is rolled, never by a chooser closed', () => {
    const fight = { ...sheet(), _turn: { fight: true, spent: {} } } as unknown as SheetData;
    const taken = { ...FEATURES[1], takes: { kind: 'action', count: 1 } };
    const onChoices = vi.fn();
    render(<SheetRenderer template={template([taken])} data={fight} onChoices={onChoices} onRoll={() => {}} onFieldChange={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'ACTIONS' }));
    fireEvent.click(button('Notice', 'Keen Senses'));
    fireEvent.click(screen.getByRole('button', { name: 'CANCEL' }));
    expect(onChoices).not.toHaveBeenCalled();
    fireEvent.click(button('Notice', 'Keen Senses'));
    fireEvent.click(screen.getByRole('button', { name: 'ROLL' }));
    expect(onChoices.mock.calls.map(([a]) => a.key)).toEqual(['feature:keen']);
  });
});

describe('the rules under it', () => {
  it('its rolls by name, an id where the name is missing; what each costs', () => {
    expect(rollsGiven({ id: 'x', label: 'X', rolls: ['One'], rollIds: ['one', 'two'] })).toEqual([{ id: 'one', label: 'One' }, { id: 'two', label: 'two' }]);
    expect(rollsGiven({ id: 'x', label: 'X' })).toEqual([]);
    const worked = { uses: { focus: { max: 2, spent: 1 } } } as unknown as Worked;
    const spends = { id: 'x', label: 'X', spends: { feature: 'focus', label: 'Focus', count: 2 } } as FeatureShown;
    expect(rollCost(spends, worked, [])).toMatchObject({ short: 'Only 1 FOCUS left', says: 'Spends 2 FOCUS' });
    expect(rollCost({ ...spends, rollFree: true }, worked, [])).toEqual({ cost: null, short: null, says: 'Spends nothing' });
  });
  it('what it is rolled for is named as the sheet names it, by its id where it has no name; nothing to ask for one alone', () => {
    const roll = { id: 'check', label: 'Check', fields: ['str', 'dex'], changes: [] };
    expect(rolledFor(roll, (id) => ({ str: 'Strength' } as Record<string, string>)[id])).toEqual([{ id: 'str', label: 'Strength' }, { id: 'dex', label: 'dex' }]);
    expect(rolledFor({ ...roll, fields: ['str'] }, () => 'Strength')).toEqual([]);
  });
  it('the same roll is asked of TRY IT and of an NPC\'s sheet, with the feature that gives it', () => {
    const pick = { rollId: 'trick_die', changes: [], given: { feature: 'trick' } };
    expect(rollAction('', undefined, pick)).toEqual({ act: 'roll', fieldId: '', ...pick });
    expect(rollAction('eyes', 1, { rollId: 'notice', changes: ['push'] })).toEqual({ act: 'roll', fieldId: 'eyes', luck: 1, rollId: 'notice', changes: ['push'] });
    const emit = vi.fn();
    rollsOn({ emit } as never, { location_id: 7 } as never).onRoll('', undefined, undefined, pick);
    expect(emit.mock.calls).toEqual([['requestSheetRoll', { fieldId: '', location_id: 7, ...pick }]]);
  });
  it('the game\'s rolls reach the player\'s layout and an NPC\'s', () => {
    const made = templateFromRender({ id: 'sys_1', name: 'A', sheet: { sections: [] }, npc: { sheet: { sections: [] } }, rolls: ROLLS } as unknown as CustomRender);
    expect(made.rolls).toEqual(ROLLS);
    expect(made.npcLayout?.rolls).toEqual(ROLLS);
  });
});

const GAME = {
  format: 1, name: 'Trickfall', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'eyes', label: 'Eyes' }] }],
  rolls: [{ id: 'trick_die', label: 'Trick die', dice: [{ count: '1', sides: 8 }] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'ranger', label: 'Ranger', features: [{ id: 'trick', label: 'Trick Shot' }] }] }],
} as unknown as Definition;
describe('in the builder', () => {
  it('ROLLING IT is asked only where there is a roll and something to spend', () => {
    let last = GAME;
    const Harness = () => {
      const [def, setDef] = useState(GAME);
      last = def;
      const list = choiceLists(def)[0];
      return <FeaturesEditor definition={def} edit={setDef} list={list} option={list.options[0]} />;
    };
    render(<Harness />);
    const feature = () => featureList(choiceLists(last)[0].options[0])[0];
    fireEvent.click(screen.getByRole('button', { name: /TRICK SHOT/ }));
    const rolling = () => screen.queryByRole('group', { name: 'Rolling it' });
    fireEvent.click(within(screen.getByRole('group', { name: 'Gives rolls' })).getByRole('button', { name: 'TRICK DIE' }));
    expect(rolling()).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: 'HAS USES' }));
    expect(within(rolling()!).getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['SPENDS A USE', 'true'], ['SPENDS NOTHING', 'false']]);
    fireEvent.click(within(rolling()!).getByRole('button', { name: 'SPENDS NOTHING' }));
    expect(feature().roll_free).toBe(true);
    fireEvent.click(within(rolling()!).getByRole('button', { name: 'SPENDS A USE' }));
    expect(feature()).not.toHaveProperty('roll_free');
    // Uses alone, with no roll given: nothing to ask.
    fireEvent.click(within(screen.getByRole('group', { name: 'Gives rolls' })).getByRole('button', { name: 'TRICK DIE' }));
    expect(rolling()).toBeNull();
  });
  it('SPENDS NOTHING goes with the roll, or with what it would spend', () => {
    const f = { id: 'x', label: 'X', rolls: ['a'], roll_free: true, uses: { count: '1' } } as Feature;
    expect(keptFeature(f, {}, false).roll_free).toBe(true);
    expect(keptFeature(f, { spends: { slot: 1 } }, false)).toMatchObject({ roll_free: true, spends: { slot: 1 } });
    expect(keptFeature(f, { rolls: [] }, false)).not.toHaveProperty('roll_free');
    expect(keptFeature(f, { uses: null }, false)).not.toHaveProperty('roll_free');
  });
  it('a roll\'s boxes offer @slot where a feature that spends one gives it, an item\'s too', () => {
    const given = (feature: object, item: object = {}) => slotOfRoll({ ...GAME, items: { list: [{ id: 'rod', label: 'Rod', features: [{ id: 'zap', label: 'Zap', ...item }] }] },
      choices: [{ id: 'classes', one: 'Class', many: 'Classes', options: [{ id: 'ranger', label: 'Ranger', features: [{ id: 'trick', label: 'Trick', ...feature }] }] }] } as unknown as Definition, 'trick_die');
    const rolls = ['trick_die'];
    expect(given({ rolls, spends: { slot: 3 } })).toBe(3);
    expect(given({ rolls, spends: { slot: 3 } }, { rolls, spends: { slot: 2 } })).toBe(2);
    for (const f of [{ rolls }, { spends: { slot: 3 } }, { rolls, spends: { slot: 3 }, roll_free: true }, { rolls, spends: { feature: 'x' } }]) expect(given(f)).toBeUndefined();
  });
});
