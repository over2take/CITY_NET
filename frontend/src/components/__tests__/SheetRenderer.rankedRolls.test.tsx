// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { SheetRenderer } from '../SheetRenderer';
import { templateFromRender, type CustomRender } from '../../sheets/customTemplates';
import { quickRolls } from '../../sheets/quickRolls';

/**
 * A ranked stat rolls (2026-12-29). Its box is its rank's field, `sneak_rank`, and its rolls are the stat's, `sneak`: before, no ranked stat
 * had a ROLL anywhere. On STATS, on ACTIONS, asked first where a roll has changes, for a feature's roll, and from its token.
 */
const ranked = (id: string, label: string) => ({ id: `${id}_rank`, label, type: 'select', options: [{ value: '0', label: 'NOT TRAINED' }, { value: '1', label: 'TRAINED' }], worthField: id });
const RENDER = (changes: object[] = [], fields: object[] = [ranked('sneak', 'Sneak'), ranked('lore', 'Lore'), { id: 'might', label: 'Might', type: 'number' }]) => ({
  id: 'sys_0000000000000abd', name: 'Rankmoor', words: {}, parts: {}, derived: [], actions: { kinds: [], moves: [] },
  sheet: { tabs: ['STATS', 'NOTES'], sections: [{ id: 'skills', label: 'SKILLS', layout: 'grid', tab: 'STATS', fields }] },
  rolls: [{ id: 'check', label: 'Check', fields: ['sneak', 'might', 's0', 's1', 's2', 's3', 's4', 's5', 's6'], changes }],
} as unknown as CustomRender);
const DATA = { sneak_rank: '1', sneak: 2, lore_rank: '0', lore: 0, might: 3, _worked: { rolls: { sneak: 7 } } };
const draw = (render_ = RENDER()) => {
  const onRoll = vi.fn();
  render(<SheetRenderer template={templateFromRender(render_)} data={DATA as never} readOnly={false} onFieldChange={() => {}} onRoll={onRoll} />);
  return onRoll;
};

afterEach(cleanup);

describe('a ranked stat rolls', () => {
  it('from its box: the stat asked for, what it adds said, and none for a stat no roll is rolled by', () => {
    const onRoll = draw();
    const buttons = screen.getAllByRole('button', { name: 'Roll Check' });
    expect(buttons.map((b) => b.textContent!.trim())).toEqual(['ROLL+7', 'ROLL']);
    fireEvent.click(buttons[0]);
    expect(onRoll).toHaveBeenCalledWith('sneak', undefined, undefined);
    fireEvent.click(buttons[1]);
    expect(onRoll).toHaveBeenLastCalledWith('might', undefined, undefined);
  });

  it('from ACTIONS, by its name', () => {
    const onRoll = draw();
    fireEvent.click(screen.getByRole('button', { name: 'ACTIONS' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll Sneak' }));
    expect(onRoll).toHaveBeenCalledWith('sneak', undefined, undefined);
    expect(screen.queryByRole('button', { name: 'Roll Lore' })).toBeNull();
  });

  it('asked first where the roll has changes, and the stat still asked for', () => {
    const onRoll = draw(RENDER([{ id: 'advantage', label: 'Advantage', keep: 'highest' }]));
    fireEvent.click(screen.getAllByRole('button', { name: 'Roll Check' })[0]);
    expect(onRoll).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /^ROLL$/ }));
    expect(onRoll.mock.calls[0][0]).toBe('sneak');
  });
});

describe('from its token', () => {
  const rolls = (r: CustomRender) => quickRolls(templateFromRender(r));
  it('each by its stat, not by the roll they share', () => {
    expect(rolls(RENDER())).toEqual({ checks: [{ fieldId: 'sneak', label: 'SNEAK' }, { fieldId: 'might', label: 'MIGHT' }], skills: [] });
  });
  it('a group of six a button each, one of more in the picker', () => {
    const many = (n: number) => RENDER([], Array.from({ length: n }, (_, i) => ranked(`s${i}`, `Skill ${i}`)));
    expect([rolls(many(6)).checks.length, rolls(many(6)).skills.length]).toEqual([6, 0]);
    const seven = rolls(many(7));
    expect([seven.checks.length, seven.skills.map((g) => [g.label, g.rolls.length, g.rolls[6].fieldId])]).toEqual([0, [['SKILLS', 7, 's6']]]);
  });
});
