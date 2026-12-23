import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { createRequire } from 'module';
import { SheetRenderer } from '../SheetRenderer';
import { ChoicesSection } from '../ChoicesSection';
import { WORKED_KEY, type ChoiceListShown } from '../../sheets/choicesShown';
import { stepAnswered } from '../../sheets/newCharacterFlow';
import type { SheetTemplate } from '../../sheets';
import type { ItemShown } from '../../sheets/gearItems';

/**
 * The spell picker under the feature that teaches (9d4b1; approved mockup learning-spells, all A): on the sheet's CHOICES and
 * in the creator, drawn from what the server works out (backend learning.js, loaded here as the CHOICES tests load
 * choices.js). LEARN and × ask the server; the creator's NEXT waits for every spell on offer.
 */

afterEach(cleanup);

const req = createRequire(import.meta.url);
const backend = req('../../../../backend/systemBuilder/choices.js');

const SPELLS = { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', prepared: 'prepared', columns: [
  { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'classes', label: 'CLASSES', kind: 'classes' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' },
] };
const spell = (id: string, label: string, level: number, more: Record<string, unknown> = {}) => ({ id, label, type: 'spells', values: { level, classes: ['mage'], ...more } });
const ARCANE = {
  format: 1, name: 'Arcane', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'int', label: 'Intellect' }] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, options: [
    { id: 'mage', label: 'Mage', features: [
      { id: 'cantrips', label: 'Cantrips', learns: { count: 1, most: 0 } },
      { id: 'grimoire', label: 'Grimoire', learns: { count: 2, least: 1, most: 'ceil(@mage_level / 2)' } },
    ] },
  ] }],
  items: {
    slots: [{ id: 'prepared', label: 'PREPARED', count: 3 }],
    types: [SPELLS],
    list: [spell('spark', 'Spark', 0, { damage: '1d10 FIRE' }), spell('glow', 'Glow', 0), spell('bolt', 'Arc Bolt', 1), spell('ward', 'Glass Ward', 1), spell('blink', 'Blink Step', 2)],
  },
};
const lists = backend.choicesShown(ARCANE) as ChoiceListShown[];
const items = (backend.itemsRenderedOf(ARCANE) as { list: ItemShown[] }).list;
const sheet = (data: Record<string, unknown>) => ({ ...data, [WORKED_KEY]: backend.workedOf(ARCANE, data) });
const MAGE = (more: Record<string, unknown> = {}) => sheet({ int: 2, inventory: '[]', _choices: { classes: [{ option: 'mage', level: 1 }] }, ...more });
const template = { id: 'sys_arcanepicker1234', name: 'Arcane', choices: lists, items: backend.itemsRenderedOf(ARCANE),
  sections: [{ id: 'choices', label: 'CLASSES', layout: 'choices', fields: [] }] } as unknown as SheetTemplate;
const picker = (label: string) => within(screen.getByRole('group', { name: `${label}: learn spells` }));

describe('on the sheet\'s CHOICES', () => {
  it('under its feature: what it taught, what it offers with LEARN, the next level faint and why', () => {
    const onChoices = vi.fn();
    render(<SheetRenderer template={template} data={MAGE() as never} onFieldChange={() => {}} onChoices={onChoices} />);
    const book = picker('Grimoire');
    expect(book.getByRole('status', { name: 'Grimoire: learned' }).textContent).toBe('LEARNED 0 OF 2');
    expect(book.getByTestId('learn-grimoire-bolt').textContent).toContain('ARC BOLT');
    expect(book.getByTestId('learn-grimoire-blink').style.opacity).toBe('0.5');
    expect(book.getByTestId('learn-grimoire-blink').textContent).toContain('NOT YET: GRIMOIRE TEACHES UP TO 1ST');
    expect(within(book.getByTestId('learn-grimoire-blink')).queryByRole('button')).toBeNull();
    fireEvent.click(book.getByRole('button', { name: 'Learn Arc Bolt' }));
    expect(onChoices).toHaveBeenLastCalledWith({ kind: 'learn', feature: 'grimoire', item: 'bolt' });
    expect(picker('Cantrips').getByTestId('learn-cantrips-spark').textContent).toContain('CANTRIP · 1d10 FIRE');
  });

  it('full: LEARN held and why; the player can\'t take back once made, the GM can', () => {
    const data = sheet({ ...MAGE(), _learned: { grimoire: ['bolt', 'ward'] }, inventory: JSON.stringify([{ name: 'Arc Bolt', qty: 1, carry: 'stowed', type: 'spells' }, { name: 'Glass Ward', qty: 1, carry: 'stowed', type: 'spells' }]) });
    const { unmount } = render(<SheetRenderer template={template} data={data as never} onFieldChange={() => {}} onChoices={vi.fn()} />);
    // Nothing left and nothing to take back: what it taught, in a line.
    expect(picker('Grimoire').getByRole('status').textContent).toBe('LEARNED 2 OF 2 · ARC BOLT, GLASS WARD');
    expect(picker('Grimoire').queryByRole('button')).toBeNull();
    unmount();
    const onChoices = vi.fn();
    render(<SheetRenderer template={template} data={data as never} onFieldChange={() => {}} onChoices={onChoices} gm />);
    fireEvent.click(picker('Grimoire').getByRole('button', { name: 'Take back Arc Bolt' }));
    expect(onChoices).toHaveBeenLastCalledWith({ kind: 'unlearn', feature: 'grimoire', item: 'bolt' });
  });

  it('read-only: what it taught, nothing to press', () => {
    render(<SheetRenderer template={template} data={MAGE() as never} onFieldChange={() => {}} readOnly />);
    expect(picker('Grimoire').getByRole('status').textContent).toBe('LEARNED 0 OF 2');
    expect(picker('Grimoire').queryByRole('button')).toBeNull();
  });

  it('a class that knows its whole list (9d4b3): said in a line, nothing to press, the GM\'s neither', () => {
    const whole = { ...ARCANE, choices: [{ ...ARCANE.choices[0], options: [{ ...ARCANE.choices[0].options[0], features: [{ id: 'all', label: 'Devotion', learns: { all: true, least: 1 } }] }] }] };
    const data = { int: 2, inventory: '[]', _choices: { classes: [{ option: 'mage', level: 1 }] } };
    render(<ChoicesSection lists={backend.choicesShown(whole)} data={{ ...data, [WORKED_KEY]: backend.workedOf(whole, data) }} readOnly={false} onChoices={vi.fn()} spells={items} gm takeBack />);
    expect(picker('Devotion').getByRole('status').textContent).toBe('KNOWS THE WHOLE LIST · 3 SPELLS IN THE BOOK');
    expect(picker('Devotion').queryByRole('button')).toBeNull();
  });

  it('FIND and the level filter', () => {
    const wide = { ...ARCANE, choices: [{ ...ARCANE.choices[0], options: [{ ...ARCANE.choices[0].options[0], features: [{ id: 'any', label: 'Any', learns: { count: 3 } }] }] }] };
    const data = { int: 2, inventory: '[]', _choices: { classes: [{ option: 'mage', level: 1 }] }, [WORKED_KEY]: backend.workedOf(wide, { int: 2, inventory: '[]', _choices: { classes: [{ option: 'mage', level: 1 }] } }) };
    render(<ChoicesSection lists={backend.choicesShown(wide)} data={data} readOnly={false} onChoices={vi.fn()} spells={items} />);
    const any = picker('Any');
    expect(within(any.getByRole('group', { name: 'Any: level' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['ANY', 'CANTRIP', '1ST', '2ND']);
    fireEvent.click(any.getByRole('button', { name: '1ST' }));
    expect(any.getAllByTestId(/^learn-any-/).map((r) => r.dataset.testid)).toEqual(['learn-any-bolt', 'learn-any-ward']);
    fireEvent.change(any.getByRole('searchbox', { name: 'Find a spell for Any' }), { target: { value: 'ward' } });
    expect(any.getAllByTestId(/^learn-any-/).map((r) => r.dataset.testid)).toEqual(['learn-any-ward']);
    fireEvent.change(any.getByRole('searchbox', { name: 'Find a spell for Any' }), { target: { value: 'zzz' } });
    expect(any.getByText('Nothing matches.')).toBeTruthy();
  });
});

describe('in the creator', () => {
  it('a player making their character takes one back with ×; NEXT waits until every spell on offer is learned', () => {
    const making = (more: Record<string, unknown> = {}) => MAGE({ _creating: { at: 'list:classes' }, ...more });
    const onChoices = vi.fn();
    render(<ChoicesSection lists={lists} data={making({ _learned: { cantrips: ['spark'] }, inventory: JSON.stringify([{ name: 'Spark', qty: 1, carry: 'stowed', type: 'spells' }]) })} readOnly={false} onChoices={onChoices} only="classes" takeBack spells={items} creation="going" />);
    fireEvent.click(picker('Cantrips').getByRole('button', { name: 'Take back Spark' }));
    expect(onChoices).toHaveBeenLastCalledWith({ kind: 'unlearn', feature: 'cantrips', item: 'spark' });
    expect((picker('Cantrips').getByRole('button', { name: 'Learn Glow' }) as HTMLButtonElement).disabled).toBe(true);
    const tpl = { ...template, creation: { on: true, steps: ['list:classes'] } } as unknown as SheetTemplate;
    expect(stepAnswered(tpl, 'list:classes', making())).toBe(false);
    const learnedAll = making({ _learned: { cantrips: ['spark'], grimoire: ['bolt', 'ward'] }, inventory: JSON.stringify(['Spark', 'Arc Bolt', 'Glass Ward'].map((name) => ({ name, qty: 1, carry: 'stowed', type: 'spells' }))) });
    expect(stepAnswered(tpl, 'list:classes', learnedAll)).toBe(true);
  });
});
