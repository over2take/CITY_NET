// @vitest-environment jsdom
import React, { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { AfterRollStep } from '../AfterRollStep';
import { RollEditor } from '../RollsTab';
import { CriticalHits } from '../CriticalHits';
import { SheetRenderer } from '../SheetRenderer';
import { rollList, type Roll } from '../../sheets/rolls';
import { templateFromRender, type CustomRender } from '../../sheets/customTemplates';
import type { Definition } from '../../sheets/systemsApi';

/** The builder's two new parts and the sheet's box (approved mockup rolls-that-change-things, 2026-12-29), as a GM and a player press them. */

afterEach(cleanup);
const GAME = (roll: object = {}): Definition => ({
  format: 1, name: 'Moving', stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'might', label: 'Might' }] }], gauges: { list: [{ id: 'hunger', name: 'Hunger', most: '5' }] },
  house_rules: [{ id: 'gore', name: 'GORE' }], rolls: [{ id: 'one', label: 'One', dice: [{ count: '1', sides: 20 }], against: '10', ...roll }],
}) as unknown as Definition;
const held = (start: Definition, draw: (def: Definition, edit: (d: Definition) => void) => React.ReactNode) => {
  const edits = [start];
  const Harness = () => { const [def, setDef] = useState(start); return <>{draw(def, (next) => { edits.push(next); setDef(next); })}</>; };
  render(<Harness />);
  return () => edits[edits.length - 1];
};
const pick = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('step 6 on ROLLS', () => {
  const step = (start = GAME()) => held(start, (d, edit) => <AfterRollStep definition={d} edit={edit} roll={rollList(d)[0] as Roll} />);
  it('a number moved: when, which way, how much and what, said in words', () => {
    const now = step();
    expect(screen.getByRole('status', { name: 'What it moves in words' }).textContent).toBe('Nothing: the roll only says what it came to.');
    press('+ MOVE A NUMBER');
    expect(screen.getByRole('status', { name: 'What it moves in words' }).textContent).toContain('when KES fails, HUNGER goes up by 1');
    pick('Moves 1: when', 'critical_success');
    pick('Moves 1: which way', 'takes');
    pick('Moves 1: how much, a number or dice', '1d4');
    pick('Moves 1: what', 'might');
    expect((rollList(now())[0] as Roll).after).toEqual([{ when: 'critical_success', way: 'takes', amount: '1d4', to: 'might' }]);
    expect(within(screen.getByLabelText('Moves 1: what')).getAllByRole('option').map((o) => o.textContent)).toEqual(['FROM HUNGER', 'FROM MIGHT']);
    expect(screen.getByText(/Nothing makes this roll critical/)).toBeTruthy();
    press('Remove moves 1');
    expect(rollList(now())[0]).not.toHaveProperty('after');
  });
  it('one of the roll\'s own results; what is gone still shown, to change', () => {
    const now = step(GAME({ bands: [{ upTo: 6, label: 'Miss' }, { label: 'Hit' }], after: [{ when: 'band', band: 'Lost', way: 'adds', amount: '1', to: 'nobody' }] }));
    expect(screen.getByRole('option', { name: 'ON LOST (GONE)' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'NOBODY (GONE)' })).toBeTruthy();
    pick('Moves 1: when', 'band:Miss');
    expect((rollList(now())[0] as Roll).after![0]).toMatchObject({ when: 'band', band: 'Miss' });
  });
  it('nothing to move yet says where to add one', () => {
    step({ ...GAME(), stats: [], gauges: undefined } as Definition);
    expect((screen.getByRole('button', { name: '+ MOVE A NUMBER' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/NOTHING TO MOVE YET/)).toBeTruthy();
  });
  it('is in the roll\'s editor, under the five', () => {
    render(<RollEditor definition={GAME()} edit={vi.fn()} roll={rollList(GAME())[0] as Roll} onRemoved={vi.fn()} />);
    expect(screen.getByText(/WHAT IT MOVES/)).toBeTruthy();
    expect(screen.getByRole('button', { name: '+ MOVE A NUMBER' })).toBeTruthy();
  });
});

it('FROM THE DAMAGE DICE under CRITICAL HITS: its settings once it is on', () => {
  const now = held(GAME(), (d, edit) => <CriticalHits definition={d} edit={edit} />);
  const said = () => (now().damage as { dice_critical?: object } | undefined)?.dice_critical;
  expect(screen.queryByLabelText('How many dice')).toBeNull();
  fireEvent.click(within(screen.getByRole('group', { name: 'From the damage dice' })).getByRole('button', { name: 'ON' }));
  pick('How many dice', '3');
  pick('How many dice', '');
  pick('Which face', 'number');
  pick('This number or more', '4');
  pick('How much damage it adds', '1d6');
  press('STOPS IT TOO');
  pick('IT SAYS', 'Ouch');
  pick('ONLY WITH', 'gore');
  expect(said()).toEqual({ on: true, many: 3, face: 4, adds: '1d6', armor: 'stops', says: 'Ouch', only_with: 'gore' });
  expect(screen.getByRole('status', { name: 'A critical from the damage dice in words' }).textContent).toContain('If 3 or more of those dice show 4 or more');
  press('DOESN\'T STOP IT');
  pick('Which face', 'top');
  expect(said()).toEqual({ on: true, many: 3, adds: '1d6', says: 'Ouch', only_with: 'gore' });
  expect(screen.queryByLabelText('This number or more')).toBeNull();
});

describe('points a pick gives, on the sheet', () => {
  const INC = { points: 1, most: 1, stats: [{ id: 'might', label: 'Might' }] };
  const render_ = (levels: object | null) => ({
    id: 'sys_00000000000000pt', name: 'Points', words: {}, parts: {}, derived: [], ...(levels ? { levels } : {}),
    sheet: { tabs: ['CHOICES'], sections: [{ id: 'picks', label: 'CHOICES', layout: 'choices', tab: 'CHOICES', fields: [] }] },
    choices: [{ id: 'bloods', one: 'Blood', many: 'Bloods', picks: 1, again: false, levelled: false, options: [{ id: 'clever', label: 'Clever', features: [{ id: 'clever_blood', label: 'Clever Blood', increase: INC }] }] }],
  }) as unknown as CustomRender;
  const DATA = { might: 3, _worked: { picks: [{ list: 'bloods', option: 'clever' }], increasesOpen: ['clever_blood'] } };
  const show = (levels: object | null, readOnly: boolean, onLevel = vi.fn()) => {
    render(<SheetRenderer template={templateFromRender(render_(levels))} data={DATA as never} readOnly={readOnly} onFieldChange={() => {}} onChoices={vi.fn()} onLevel={onLevel} />);
    return onLevel;
  };
  it('are asked for by the pick, where nobody goes up a level', () => {
    const onLevel = show(null, false);
    press('More Might');
    press('SPEND');
    expect(onLevel).toHaveBeenCalledWith({ kind: 'spendIncrease', feature: 'clever_blood', spread: { might: 1 } });
  });
  it('and left to LEVEL UP, unsaid here, where they do', () => {
    show({ on: true, top: 20 }, false);
    expect(screen.getByText('Clever Blood')).toBeTruthy();
    expect(screen.queryByText(/TO SPEND|POINTS? SPENT/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'SPEND' })).toBeNull();
  });
  it('and only said where the sheet can\'t be changed', () => {
    show(null, true);
    expect(screen.getByText('1 POINT TO SPEND')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'SPEND' })).toBeNull();
  });
});
