import React, { useState } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';

import { SheetRenderer } from '../SheetRenderer';
import { FeaturesEditor } from '../FeaturesEditor';
import { FeatureHeal } from '../FeatureHeal';
import { FeatureUse } from '../FeatureUse';
import type { SheetData, SheetTemplate } from '../../sheets/types';
import type { FeatureShown, Worked } from '../../sheets/choicesShown';
import type { Definition } from '../../sheets/systemsApi';
import { hasActions } from '../../sheets/actionsTab';
import { costOn } from '../../sheets/featureCost';
import { choiceLists, featureList } from '../../sheets/choices';

/**
 * A feature that SPENDS another's uses, or a slot (approved mockup docs/mockups/features-and-dice.html, 2026-12-28, part 2): its tag and
 * USE on ACTIONS and on its card, HEAL paying the same, and SPENDS in the builder.
 */
afterEach(cleanup);

const FEATURES = [
  { id: 'focus', label: 'Focus', uses: { refill: 'Short rest' } },
  { id: 'blow', label: 'Blow', spends: { feature: 'focus', label: 'Focus', count: 2 } },
  { id: 'smite', label: 'Smite', spends: { slot: 2 } },
];
const template = (features: object[]) => ({
  id: 'sys_0123456789abcdef', name: 'Acts', tabs: ['CHARACTER'], header: { nameField: 'name' }, actions: { kinds: [], moves: [] },
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', picks: 1, again: false, levelled: true, options: [{ id: 'monk', label: 'Monk', features }] }],
  sections: [{ id: 'picks', label: 'CLASSES', layout: 'choices', tab: 'CHARACTER', fields: [] }],
}) as unknown as SheetTemplate;
const POOLS = [
  { feature: 'slots', name: 'Slots', shape: 'level', refill: { rests: [], how: 'all' }, levels: [{ level: 1, max: 4, spent: 0 }, { level: 2, max: 3, spent: 1 }, { level: 3, max: 2, spent: 2 }] },
  { feature: 'pact', name: 'Pact', shape: 'one', refill: { rests: [], how: 'all' }, max: 2, spent: 0, at: 4 },
  { feature: 'mana', name: 'Mana', shape: 'points', refill: { rests: [], how: 'all' }, max: 9, spent: 0 },
];
const sheet = (spent: number, pools: unknown[] = POOLS) => ({ name: 'Wren', _worked: {
  picks: [{ list: 'classes', option: 'monk', level: 5 }], uses: { focus: { max: 5, spent } }, heals: {}, acts: ['blow', 'smite'], pools,
} }) as unknown as SheetData;
const open = (data: SheetData, tab: string, props: object = {}) => {
  const onChoices = vi.fn();
  render(<SheetRenderer template={template(FEATURES)} data={data} onChoices={onChoices} {...props} onFieldChange={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: tab }));
  return onChoices;
};
const use = (name: string) => screen.getByRole('button', { name: `Use ${name}` });

describe('on the sheet', () => {
  it('a game with one has ACTIONS; the feature says what it spends, and USE asks', () => {
    expect(hasActions(template([FEATURES[1]]))).toBe(true);
    const asked = open(sheet(3), 'ACTIONS');
    const row = within(screen.getByRole('group', { name: 'Blow' }));
    expect(row.getByText('SPENDS 2 FOCUS')).toBeTruthy();
    expect(within(screen.getByRole('group', { name: 'Smite' })).getByText('SPENDS A SLOT OF 2ND LEVEL OR HIGHER')).toBeTruthy();
    fireEvent.click(row.getByRole('button', { name: 'Use Blow' }));
    expect(asked.mock.calls).toEqual([[{ kind: 'useFeature', feature: 'blow' }]]);
  });

  it('grayed out with why when there is not enough, or no slot', () => {
    open(sheet(4, POOLS.slice(2)), 'ACTIONS');
    expect(use('Blow')).toMatchObject({ disabled: true, title: 'Only 1 FOCUS left' });
    expect(use('Smite')).toMatchObject({ disabled: true, title: 'No slot left that high' });
    cleanup();
    open(sheet(5), 'ACTIONS');
    expect(use('Blow').title).toBe('No FOCUS left');
    cleanup();
    open(sheet(0), 'ACTIONS', { readOnly: true });
    expect(use('Blow')).toMatchObject({ disabled: true });
  });

  it('a slot is picked first: each that could pay, never points, a lower one or one spent', () => {
    const asked = open(sheet(0), 'ACTIONS');
    fireEvent.click(use('Smite'));
    const pay = within(screen.getByRole('group', { name: 'Pay for Smite' }));
    expect(pay.getAllByRole('button').map((b) => b.textContent)).toEqual(['SLOTS · 2ND (2 LEFT)', 'PACT · 4TH (2 LEFT)', 'NOT NOW']);
    fireEvent.click(pay.getByText('NOT NOW'));
    expect(screen.queryByRole('group', { name: 'Pay for Smite' })).toBeNull();
    fireEvent.click(use('Smite'));
    fireEvent.click(screen.getByText('SLOTS · 2ND (2 LEFT)'));
    fireEvent.click(use('Smite'));
    fireEvent.click(screen.getByText('PACT · 4TH (2 LEFT)'));
    expect(asked.mock.calls).toEqual([[{ kind: 'useFeature', feature: 'smite', pool: 'slots', level: 2 }], [{ kind: 'useFeature', feature: 'smite', pool: 'pact' }]]);
  });

  it('points never pay for a slot, even of the 1st level', () => {
    const worked = { uses: {} } as unknown as Worked;
    expect(costOn({ id: 'smite', label: 'Smite', spends: { slot: 1 } } as FeatureShown, worked, POOLS.slice(2) as never)).toEqual({ words: 'A SLOT', ways: [], short: 'No slot left that high' });
  });

  it('on its card too', () => {
    const asked = open(sheet(0), 'CHARACTER');
    expect(screen.getByText('SPENDS 2 FOCUS')).toBeTruthy();
    fireEvent.click(use('Blow'));
    expect(asked).toHaveBeenCalledWith({ kind: 'useFeature', feature: 'blow' });
  });

  it('HEAL pays the same, with no USE beside it', () => {
    render(<FeatureUse f={{ id: 'mend', label: 'Mend', healing: { how: 'one' }, spends: { slot: 1 } } as FeatureShown} worked={{ uses: {} } as unknown as Worked} pools={POOLS as never} can ask={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Use Mend' })).toBeNull();
    const draw = (f: object, spent: number) => {
      const ask = vi.fn();
      render(<FeatureHeal f={{ label: 'Mend', id: 'mend', healing: { how: 'one' }, ...f } as FeatureShown} pools={POOLS as never} can ask={ask}
        worked={{ heals: { mend: { text: '1d6' } }, uses: { focus: { max: 5, spent } } } as unknown as Worked} />);
      return ask;
    };
    const heal = () => screen.getByRole('button', { name: 'Heal with Mend' });
    const ask = draw({ spends: { feature: 'focus', label: 'Focus', count: 2 } }, 3);
    fireEvent.click(heal());
    expect(ask).toHaveBeenCalledWith({ kind: 'heal', feature: 'mend' });
    cleanup();
    draw({ spends: { feature: 'focus', label: 'Focus', count: 2 } }, 4);
    expect(heal()).toMatchObject({ disabled: true, title: 'Only 1 FOCUS left' });
    cleanup();
    const slot = draw({ spends: { slot: 2 } }, 0);
    fireEvent.click(heal());
    fireEvent.click(screen.getByText('PACT · 4TH (2 LEFT)'));
    expect(slot).toHaveBeenCalledWith({ kind: 'heal', feature: 'mend', pool: 'pact' });
  });
});

describe('in the builder', () => {
  const GAME = (more: object[] = []) => ({ format: 1, name: 'Focal', choices: [{ id: 'classes', one: 'Class', many: 'Classes', options: [{ id: 'monk', label: 'Monk', features: [
    { id: 'blow', label: 'Blow', uses: { count: '1' } }, ...more] }] }], items: { list: [{ id: 'wand', label: 'Wand', features: [{ id: 'charges', label: 'Charges', uses: { count: '3' } }] }] } }) as unknown as Definition;
  const FOCUS = { id: 'focus', label: 'Focus', uses: { count: '5' } };
  const SLOTS = { id: 'slots', label: 'Slots', pool: { name: 'Slots', shape: 'level', levels: { 1: '2' } } };
  const build = (start: Definition) => {
    let now = start;
    const Page = () => {
      const [def, setDef] = useState(start);
      const list = choiceLists(def)[0];
      return <FeaturesEditor definition={def} edit={(next) => { now = next; setDef(next); }} list={list} option={list.options[0]} />;
    };
    render(<Page />);
    fireEvent.click(screen.getByRole('button', { name: /BLOW/ }));
    return () => featureList(choiceLists(now)[0].options[0])[0];
  };
  const press = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: 'Spends' })).getByRole('button', { name }));

  it('another\'s uses in place of its own: whose and how many; HAS USES takes it back', () => {
    const feature = build(GAME([FOCUS]));
    expect(screen.getByRole('button', { name: 'ITS OWN USES' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'A SPELL SLOT' })).toMatchObject({ disabled: true });
    press('ANOTHER\'S USES');
    expect(feature()).toEqual({ id: 'blow', label: 'Blow', spends: { feature: 'focus' } });
    const whose = screen.getByRole('combobox', { name: 'Whose uses' });
    expect(within(whose).getAllByRole('option').map((o) => o.textContent)).toEqual(['FOCUS (MONK)', 'CHARGES (WAND)']);
    fireEvent.change(whose, { target: { value: 'charges' } });
    const many = screen.getByRole('spinbutton', { name: 'How many it spends' });
    fireEvent.change(many, { target: { value: '3' } });
    expect(feature().spends).toEqual({ feature: 'charges', count: 3 });
    fireEvent.change(many, { target: { value: '1' } });
    expect(feature().spends).toEqual({ feature: 'charges' });
    fireEvent.change(many, { target: { value: '500' } });
    expect(feature().spends).toEqual({ feature: 'charges', count: 99 });
    fireEvent.click(screen.getByRole('switch', { name: 'HAS USES' }));
    expect(feature()).not.toHaveProperty('spends');
    expect(feature().uses).toEqual({ count: '1', refill: expect.anything() });
  });

  it('a slot of a level or higher, where a class gives slots; ITS OWN USES takes it back', () => {
    const feature = build(GAME([SLOTS]));
    press('A SPELL SLOT');
    fireEvent.change(screen.getByRole('combobox', { name: 'The least slot it takes' }), { target: { value: '3' } });
    expect(feature()).toEqual({ id: 'blow', label: 'Blow', spends: { slot: 3 } });
    fireEvent.click(screen.getByRole('switch', { name: 'HEALS' }));
    expect(screen.getByText(/@slot reads as the level of the slot spent/)).toBeTruthy();
    press('ITS OWN USES');
    expect(feature()).not.toHaveProperty('spends');
  });

  it('one naming a feature that is gone says so, and is kept until another is picked', () => {
    const def = GAME([FOCUS]) as unknown as { choices: { options: { features: object[] }[] }[] };
    def.choices[0].options[0].features[0] = { id: 'blow', label: 'Blow', spends: { feature: 'lost' } };
    build(def as unknown as Definition);
    expect((screen.getByRole('combobox', { name: 'Whose uses' }) as HTMLSelectElement).value).toBe('lost');
    expect(screen.getByRole('option', { name: 'GONE, OR WITHOUT USES: PICK ANOTHER' })).toBeTruthy();
  });

  it('a pool of points gives no slot to spend', () => {
    build(GAME([{ id: 'mana', label: 'Mana', pool: { name: 'Mana', shape: 'points', count: '9' } }]));
    expect(screen.getByRole('button', { name: 'A SPELL SLOT' })).toMatchObject({ disabled: true });
  });

  it('with nothing else to spend, it says what to make', () => {
    const def = GAME() as unknown as { items?: object };
    delete def.items;
    build(def as unknown as Definition);
    expect(screen.getByText(/Nothing else to spend yet/)).toBeTruthy();
  });
});
