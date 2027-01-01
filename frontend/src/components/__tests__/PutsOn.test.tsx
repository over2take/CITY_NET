import React, { useState } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';

import { SheetRenderer } from '../SheetRenderer';
import { FeaturesEditor } from '../FeaturesEditor';
import { HealTo } from '../HealTo';
import type { SheetData, SheetTemplate } from '../../sheets/types';
import type { Definition } from '../../sheets/systemsApi';
import { hasActions } from '../../sheets/actionsTab';
import { choiceLists, featureList } from '../../sheets/choices';
import { healedWords, wouldBe, type HealPerson, type RollHeal } from '../../sheets/healTo';
import { checkHeal, draftHeals, healedLine, type TryHealing } from '../../sheets/tryHeal';

/**
 * A feature that PUTS ON a condition, and HEALS as temporary health or THEMSELVES (approved mockup docs/mockups/features-and-dice.html, 2026-12-28,
 * part 3): on the sheet, from the dice tray, and in the builder.
 */
afterEach(cleanup);

const RAGING = { id: 'raging', name: 'Raging', picked: false };
const BLESSED = { id: 'blessed', name: 'Blessed', picked: true };
const FEATURES = [
  { id: 'fury', label: 'Fury', uses: { refill: 'Long rest' }, putsOn: RAGING },
  { id: 'bless', label: 'Bless', putsOn: BLESSED },
  { id: 'vigor', label: 'Vigor', healing: { how: 'self', temp: true }, putsOn: RAGING },
  { id: 'wind', label: 'Wind', healing: { how: 'self' } },
];
const template = (features: object[]) => ({
  id: 'sys_0123456789abcdef', name: 'Acts', tabs: ['CHARACTER'], header: { nameField: 'name' }, actions: { kinds: [], moves: [] },
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', picks: 1, again: false, levelled: true, options: [{ id: 'barb', label: 'Barb', features }] }],
  sections: [{ id: 'picks', label: 'CLASSES', layout: 'choices', tab: 'CHARACTER', fields: [] }],
}) as unknown as SheetTemplate;
const open = (tab: string, spent = 0) => {
  const onChoices = vi.fn();
  const data = { name: 'Bram', _worked: { picks: [{ list: 'classes', option: 'barb', level: 5 }], uses: { fury: { max: 2, spent } }, heals: { vigor: { text: '1d10' }, wind: { text: '1d10' } }, acts: ['bless'] } } as unknown as SheetData;
  render(<SheetRenderer template={template(FEATURES)} data={data} onChoices={onChoices} onFieldChange={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: tab }));
  return onChoices;
};

describe('on the sheet', () => {
  it('ACTIONS says what it puts on; one USE spends its own use and does it', () => {
    expect(hasActions(template([FEATURES[1]]))).toBe(true);
    const asked = open('ACTIONS');
    const row = within(screen.getByRole('group', { name: 'Fury' }));
    expect(row.getByText('PUTS ON RAGING')).toBeTruthy();
    const use = row.getAllByRole('button', { name: 'Use Fury' });
    expect(use).toHaveLength(1);
    expect(use[0].title).toBe('Spends one use, puts RAGING on');
    fireEvent.click(use[0]);
    expect(asked.mock.calls).toEqual([[{ kind: 'useFeature', feature: 'fury' }]]);
    expect(screen.getByRole('button', { name: 'Use Bless' })).toMatchObject({ disabled: false, title: 'Puts BLESSED on who you pick, from the dice tray' });
  });

  it('grayed out once its uses are gone', () => {
    open('ACTIONS', 2);
    expect(screen.getByRole('button', { name: 'Use Fury' })).toMatchObject({ disabled: true, title: 'None left' });
  });

  it('HEAL says it is temporary, and whose; no USE beside it', () => {
    open('ACTIONS');
    const row = within(screen.getByRole('group', { name: 'Vigor' }));
    expect(row.getByText('TEMPORARY HEALTH')).toBeTruthy();
    expect(row.getByText('THEMSELVES')).toBeTruthy();
    expect(row.queryByRole('button', { name: 'Use Vigor' })).toBeNull();
    expect(row.getByRole('button', { name: 'Heal with Vigor' }).title).toBe('Roll it, for themselves');
    expect(within(screen.getByRole('group', { name: 'Wind' })).getByText('HEALS THEMSELVES')).toBeTruthy();
  });

  it('on its card too', () => {
    const asked = open('CHARACTER');
    expect(screen.getAllByText('PUTS ON RAGING').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Use Fury' }));
    expect(asked).toHaveBeenCalledWith({ kind: 'useFeature', feature: 'fury' });
  });
});

const KES: HealPerson = { locationId: 1, name: 'KES', current: 5, max: 24, temp: 3, state: null, healed: false };
const BLESS: RollHeal = { rollId: 7, what: 'Bless', from: 'Bram', total: 0, how: 'each', left: 0, healed: [], putsOn: 'Blessed' };
const WARD: RollHeal = { rollId: 8, what: 'Ward', from: 'Bram', total: 6, how: 'each', left: 6, healed: [], temp: true };

describe('sent from the tray', () => {
  const pick = async (heal: RollHeal, name: string, heading: string) => {
    const emit = vi.fn((event: string, _p: unknown, ack: (a: unknown) => void) => ack(event === 'healPreview' ? { ok: true, targets: [KES] } : { ok: true, healed: ['KES'] }));
    const socketRef = { current: { emit, on: vi.fn(), off: vi.fn() } } as never;
    const Line = () => { const [o, setO] = useState(false); return <HealTo heal={heal} targets={[{ id: 1, name: '', inFight: false }] as never} socketRef={socketRef} gm={false} open={o} onOpen={() => setO(true)} onClose={() => setO(false)} />; };
    render(<Line />);
    fireEvent.click(screen.getByRole('button', { name }));
    return { box: within(screen.getByRole('group', { name: heading })), sent: () => emit.mock.calls.filter((c) => c[0] === 'healRoll').map((c) => c[1]) };
  };
  it('a condition: PUT ON, on each picked, in its own words', async () => {
    const { box, sent } = await pick(BLESS, 'Put Blessed on, from Bless', 'PUT BLESSED ON');
    expect(box.getByText('ON EACH PICKED')).toBeTruthy();
    expect(box.getByRole('status').textContent).toBe('Pick who it goes on.');
    fireEvent.click(box.getByRole('checkbox', { name: 'KES' }));
    expect(box.getByTestId('heal-would').textContent).toBe('BLESSED ON');
    fireEvent.click(box.getByRole('button', { name: 'PUT ON' }));
    await vi.waitFor(() => expect(sent()).toEqual([{ rollId: 7, targets: [{ locationId: 1 }] }]));
  });
  it('temporary health: GIVE, and the higher of the two', async () => {
    const { box } = await pick(WARD, 'Give Ward', 'TEMPORARY HEALTH FROM WARD (6)');
    fireEvent.click(box.getByRole('checkbox', { name: 'KES' }));
    expect(box.getByTestId('heal-would').textContent).toBe('6 TEMPORARY, FOR THEIR 3');
    expect(wouldBe(WARD, { ...KES, temp: 6 }, '')).toBe('KEEPS 6 TEMPORARY');
    expect(wouldBe({ ...WARD, putsOn: 'Blessed' }, { ...KES, temp: 0 }, '')).toBe('6 TEMPORARY · BLESSED ON');
    expect(wouldBe({ ...WARD, temp: undefined, putsOn: 'Blessed' }, KES, '')).toBe('5 → 11 · BLESSED ON');
  });
  it('under the line, who it went to', () => {
    const healed = [{ name: 'KES', amount: 0 }];
    expect(healedWords({ ...BLESS, healed })).toBe('BLESSED ON → KES');
    expect(healedWords({ ...WARD, healed })).toBe('GIVEN → KES');
  });
  it('on TRY IT, said as the table says it', () => {
    expect(healedLine(BLESS, KES, KES)).toBe('BRAM · Bless → KES · BLESSED ON');
    expect(healedLine(BLESS, KES, KES, 0, true)).toBe('BRAM · Bless → KES · BLESSED ON ALREADY');
    expect(healedLine(WARD, KES, KES)).toBe('BRAM · Ward → KES · 6 TEMPORARY HEALTH');
    expect(healedLine(WARD, { ...KES, temp: 9 }, KES)).toBe('BRAM · Ward → KES · KEEPS THE 9 TEMPORARY HEALTH THEY HAVE');
    expect(checkHeal({ ...BLESS, to: [] } as TryHealing, [{ locationId: 1 }], [KES], false)).toMatchObject({ picks: [{ amount: 0 }] });
  });
});

const GAME = (more: object = {}, core: object = { health: { model: 'pool' } }) => ({
  format: 1, name: 'Furyfall', core, conditions: { raging: { name: 'Raging', ends: 'removed' }, blessed: { name: 'Blessed', ends: 'removed' } },
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'barb', label: 'Barb', features: [{ id: 'fury', label: 'Fury', uses: { count: '2' }, ...more }] }] }],
}) as unknown as Definition;

describe('in the builder', () => {
  const build = (start: Definition) => {
    let now = start;
    const Page = () => {
      const [def, setDef] = useState(start);
      const list = choiceLists(def)[0];
      return <FeaturesEditor definition={def} edit={(next) => { now = next; setDef(next); }} list={list} option={list.options[0]} />;
    };
    render(<Page />);
    fireEvent.click(screen.getByRole('button', { name: /FURY/ }));
    return () => featureList(choiceLists(now)[0].options[0])[0];
  };
  const pick = (name: string, value: string) => fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });

  it('PUTS ON: a condition the game has, on themselves or who they pick; NOTHING takes it off', () => {
    const feature = build(GAME());
    const names = [...(screen.getByRole('combobox', { name: 'Puts on' }) as HTMLSelectElement).options].map((o) => o.textContent);
    expect(names[0]).toBe('NOTHING');
    expect(names).toContain('RAGING');
    expect(screen.queryByRole('combobox', { name: 'On whom' })).toBeNull();
    pick('Puts on', 'raging');
    expect(feature().puts_on).toEqual({ condition: 'raging' });
    pick('On whom', 'picked');
    expect(feature().puts_on).toEqual({ condition: 'raging', who: 'picked' });
    pick('Puts on', 'blessed');
    expect(feature().puts_on).toEqual({ condition: 'blessed', who: 'picked' });
    pick('On whom', 'self');
    expect(feature().puts_on).toEqual({ condition: 'blessed' });
    pick('Puts on', '');
    expect(feature()).not.toHaveProperty('puts_on');
  });

  it('one whose condition is gone says so', () => {
    build(GAME({ puts_on: { condition: 'lost' } }));
    expect((screen.getByRole('combobox', { name: 'Puts on' }) as HTMLSelectElement).selectedOptions[0].textContent).toBe('GONE FROM CONDITIONS: PICK ANOTHER');
  });

  it('HEALS: AS TEMPORARY HEALTH, kept as who it heals changes; THEMSELVES', () => {
    const feature = build(GAME({ healing: { dice: '1d8' } }));
    fireEvent.click(screen.getByRole('button', { name: 'TEMPORARY HEALTH' }));
    fireEvent.click(screen.getByRole('button', { name: 'THEMSELVES' }));
    expect(feature().healing).toEqual({ dice: '1d8', how: 'self', temp: true });
    fireEvent.click(screen.getByRole('switch', { name: 'ITS USES ARE THE HEALING' }));
    expect(feature().healing).toEqual({ points: true, how: 'self', temp: true });
    fireEvent.click(screen.getByRole('switch', { name: 'HAS USES' }));
    expect(feature().healing).toEqual({ dice: '', how: 'self', temp: true });
    fireEvent.click(screen.getByRole('button', { name: 'HEALTH' }));
    expect(feature().healing).toEqual({ dice: '', how: 'self' });
  });

  it('only where health is hit points', () => {
    build(GAME({ healing: { dice: '1d8' } }, { health: { model: 'typed' } }));
    expect(screen.queryByRole('button', { name: 'TEMPORARY HEALTH' })).toBeNull();
  });

  it('TRY IT has allies for one put on who they pick, whatever the health', () => {
    expect(draftHeals(GAME({ puts_on: { condition: 'raging' } }), 'harm')).toBe(false);
    expect(draftHeals(GAME({ puts_on: { condition: 'raging', who: 'picked' } }), 'harm')).toBe(true);
    expect(draftHeals(GAME({ healing: { dice: '1' } }), 'harm')).toBe(false);
    expect(draftHeals(GAME({ healing: { dice: '1' } }), 'pool')).toBe(true);
  });
});
