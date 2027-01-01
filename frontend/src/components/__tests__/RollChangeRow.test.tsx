import React, { useState } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { FeaturesEditor } from '../FeaturesEditor';
import { choiceLists, featureList, type Feature } from '../../sheets/choices';
import { insertGroups, sampleLine, serverKind, shapesOf, wordsOf, writeShape, type FormulaRead } from '../../sheets/formulaBox';
import type { Definition, systemsApi } from '../../sheets/systemsApi';

/** A feature's CHANGES A ROLL: a change the roll has, or COUNTS AT LEAST (approved mockup features-and-dice, part 7, 2026-12-28). */

afterEach(() => cleanup());

const GAME = (rolls: object[], feature: object = {}) => ({
  format: 1, name: 'Steadfall', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'eyes', label: 'Eyes' }] }], rolls,
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'scout', label: 'Scout', features: [{ id: 'steady', label: 'Steady', ...feature }] }] }],
}) as unknown as Definition;
const CHECK = { id: 'check', label: 'Check', by: ['abilities'], dice: [{ count: '1', sides: 20 }], changes: [{ id: 'advantage', label: 'Advantage', extra: { dice: 1, keep: 'highest' } }] };
const PAIR = { id: 'pair', label: 'Pair', dice: [{ count: '2', sides: 6 }] };

const open = async (def: Definition) => {
  let now = def;
  const previewFormulas = vi.fn(async (_d: Definition, asked: { kind: string }[]) => ({ ok: true as const, value: { results: asked.map(() => ({ ok: true, value: 1, reads: [{ id: 'this', label: 'rolled stat', value: 3 }], rolling: 'Eyes' }) as FormulaRead), sampleLevel: 3 } }));
  const Harness = () => {
    const [d, setD] = useState(def);
    const list = choiceLists(d)[0];
    return <FeaturesEditor definition={d} edit={(next) => { now = next; setD(next); }} list={list} option={list.options[0]} api={{ previewFormulas } as unknown as ReturnType<typeof systemsApi>} />;
  };
  render(<Harness />);
  await userEvent.click(screen.getByRole('button', { name: /STEADY/ }));
  return { changes: () => (featureList(choiceLists(now)[0].options[0])[0] as Feature).changes, previewFormulas };
};
const row = (n: number) => within(screen.getByRole('group', { name: `Change ${n}` }));

describe('by clicks', () => {
  it('+ CHANGE starts as before; COUNTS AT LEAST asks for a number, what of and when', async () => {
    const { changes, previewFormulas } = await open(GAME([CHECK, PAIR]));
    await userEvent.click(screen.getByRole('button', { name: '+ CHANGE' }));
    expect(changes()).toEqual([{ roll: 'check', change: 'advantage' }]);
    expect(row(1).queryByRole('textbox')).toBeNull();
    await userEvent.selectOptions(row(1).getByRole('combobox', { name: 'Change 1: which' }), 'COUNTS AT LEAST');
    expect(changes()).toEqual([{ roll: 'check', least: '' }]);
    fireEvent.change(row(1).getByRole('textbox', { name: 'Change 1: counts at least' }), { target: { value: '10' } });
    const [die, total] = ['EACH DIE', 'THE TOTAL'].map((name) => row(1).getByRole('button', { name }));
    expect([die, total].map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    await userEvent.click(total);
    expect([die, total].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    fireEvent.change(row(1).getByRole('textbox', { name: 'Change 1: only if' }), { target: { value: '@this > 0' } });
    expect(changes()).toEqual([{ roll: 'check', least: '10', of: 'total', if: '@this > 0' }]);
    await waitFor(() => expect(row(1).getByText(/only with rolled stat over 0/).textContent).toBe('only with rolled stat over 0 · sample, rolling Eyes, rolled stat 3: counts'));
    expect(previewFormulas.mock.calls.some(([, [f]]) => JSON.stringify(f) === JSON.stringify({ text: '@this > 0', kind: 'add', roll: 'check' }))).toBe(true);
    await userEvent.click(die);
    expect(changes()).toEqual([{ roll: 'check', least: '10', if: '@this > 0' }]);
    fireEvent.change(row(1).getByRole('textbox', { name: 'Change 1: only if' }), { target: { value: ' ' } });
    expect(changes()).toEqual([{ roll: 'check', least: '10' }]);
  });
  it('back to a change the roll has, and off', async () => {
    const { changes } = await open(GAME([CHECK], { changes: [{ roll: 'check', least: '10', of: 'total' }, { roll: 'check', change: 'advantage' }] }));
    await userEvent.selectOptions(row(1).getByRole('combobox', { name: 'Change 1: which' }), 'ADVANTAGE');
    expect(changes()![0]).toEqual({ roll: 'check', change: 'advantage' });
    await userEvent.click(screen.getByRole('button', { name: 'Remove change 1' }));
    expect(changes()).toEqual([{ roll: 'check', change: 'advantage' }]);
  });
  it('another roll keeps the number; a roll with no change of its own can still count at least', async () => {
    const { changes } = await open(GAME([CHECK, PAIR], { changes: [{ roll: 'check', least: '10', if: '@this > 0' }, { roll: 'check', change: 'advantage' }] }));
    await userEvent.selectOptions(row(1).getByRole('combobox', { name: 'Change 1: roll' }), 'PAIR');
    await userEvent.selectOptions(row(2).getByRole('combobox', { name: 'Change 2: roll' }), 'PAIR');
    expect(changes()).toEqual([{ roll: 'pair', least: '10', if: '@this > 0' }, { roll: 'pair', least: '' }]);
    await userEvent.selectOptions(row(2).getByRole('combobox', { name: 'Change 2: roll' }), 'CHECK');
    expect(changes()![1]).toEqual({ roll: 'check', least: '' });
  });
  it('+ CHANGE where no roll has a change of its own', async () => {
    const { changes } = await open(GAME([PAIR]));
    await userEvent.click(screen.getByRole('button', { name: '+ CHANGE' }));
    expect(changes()).toEqual([{ roll: 'pair', least: '' }]);
  });
  it('a change that is gone still shows, to be put right', async () => {
    await open(GAME([CHECK], { changes: [{ roll: 'check', change: 'gone' }, { roll: 'lost', least: '10' }] }));
    expect(row(1).getByRole('combobox', { name: 'Change 1: which' })).toHaveProperty('value', 'gone');
    expect(row(2).getByRole('combobox', { name: 'Change 2: roll' })).toHaveProperty('value', 'lost');
    expect(row(2).getByRole('combobox', { name: 'Change 2: which' }).textContent).toBe('COUNTS AT LEASTROLLS AGAINOFFERS A REROLLADDS A DIE');
  });
});

describe('its boxes', () => {
  const read = (value: number, rolling?: string) => ({ ok: true as const, value, reads: [], ...(rolling ? { rolling } : {}) });
  it('read as the roll\'s own, offering the stat rolled', () => {
    expect([serverKind('floor'), serverKind('only_if')]).toEqual(['add', 'add']);
    for (const kind of ['floor', 'only_if'] as const) expect(insertGroups(GAME([CHECK]), kind)[0].title).toBe('THIS ROLL');
    expect(insertGroups(GAME([CHECK]), 'amount').some((g) => g.title === 'THIS ROLL')).toBe(false);
  });
  it('said in words', () => {
    expect([wordsOf('floor', '10'), sampleLine('floor', read(10, 'Eyes'))]).toEqual(['at least 10', 'sample, rolling Eyes: at least 10']);
    expect([wordsOf('only_if', '@this > 0', [{ id: 'this', label: 'rolled stat', value: 0 }]), sampleLine('only_if', read(0))]).toEqual(['only with rolled stat over 0', 'sample: doesn\'t count']);
  });
  it('a shape for each', () => {
    expect(shapesOf(GAME([CHECK]), 'floor').map((s) => s.label)).toEqual(['A NUMBER', 'THE STAT ROLLED']);
    expect(shapesOf(GAME([CHECK]), 'only_if').map((s) => [s.label, writeShape(s.id, 1)])).toEqual([['THE STAT ROLLED OVER 0', '@this > 0']]);
  });
});
