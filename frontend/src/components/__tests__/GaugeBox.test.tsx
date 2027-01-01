import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SheetRenderer } from '../SheetRenderer';
import { SheetPreview } from '../SheetPreview';
import { templateFromRender, npcTemplateOf, type CustomRender } from '../../sheets/customTemplates';
import { amountTyped, gaugesNowOf, type GaugeShown } from '../../sheets/gaugeBox';

/** Stress, sanity and the like on the sheet (approved mockup docs/mockups/stress.html, section 2): each where it is, its points on the bar, − and + by an amount. */

afterEach(cleanup);

const STRESS: GaugeShown = { id: 'stress', name: 'STRESS', up: true, npcs: false, marks: [9] };
const SANITY: GaugeShown = { id: 'sanity', name: 'SANITY', up: false, npcs: true, marks: [0, 10] };
const WORKED = { gauges: { stress: { current: 3, most: 9 }, sanity: { current: 8, most: 40 } } };
const RENDER = (gauges: GaugeShown[] | null): CustomRender => ({
  id: 'sys_00000000000gauge', name: 'Nervous', words: {}, parts: {}, derived: [],
  sheet: { sections: [{ id: 'stats', label: 'STATS', layout: 'grid', fields: [{ id: 'aim', label: 'Aim', type: 'number' }] }] },
  npc: { sheet: { sections: [{ id: 'stats', label: 'STATS', layout: 'grid', fields: [{ id: 'aim', label: 'Aim', type: 'number' }] }] }, tiers: [] },
  gauges,
});
const template = templateFromRender(RENDER([STRESS, SANITY]));
const draw = (props: Record<string, unknown> = {}, t = template) => {
  const onChoices = vi.fn();
  render(<SheetRenderer template={t} data={{ aim: 2, _worked: WORKED } as never} onFieldChange={vi.fn()} onChoices={onChoices} {...props} />);
  return onChoices;
};
const box = (name: string) => within(screen.getByRole('group', { name }));

describe('as logic', () => {
  it('where each is and which points it has reached, up or down', () => {
    expect(gaugesNowOf([STRESS, SANITY], WORKED, false)).toEqual([
      { id: 'stress', name: 'STRESS', up: true, current: 3, most: 9, marks: [{ at: 9, share: 1, reached: false }] },
      { id: 'sanity', name: 'SANITY', up: false, current: 8, most: 40, marks: [{ at: 0, share: 0, reached: false }, { at: 10, share: 0.25, reached: true }] },
    ]);
  });
  it('a point past the most isn\'t on the bar; nothing where the server hasn\'t worked it out, or its most is 0', () => {
    expect(gaugesNowOf([STRESS], { gauges: { stress: { current: 0, most: 5 } } }, false)[0].marks).toEqual([]);
    for (const worked of [null, {}, { gauges: 3 }, { gauges: { stress: { current: -1, most: 9 } } }, { gauges: { stress: { current: 0, most: 0 } } }]) expect(gaugesNowOf([STRESS], worked, false)).toEqual([]);
    expect(gaugesNowOf(null, WORKED, false)).toEqual([]);
  });
  it('an amount: a whole number over 0, or dice; nothing typed is 1', () => {
    expect(['', ' 2 ', '03', '1d6', 'D6', '2d6+1', '1d4 - 1'].map(amountTyped)).toEqual(['1', '2', '3', '1d6', 'd6', '2d6+1', '1d4-1']);
    for (const bad of ['0', '-2', 'x', '1d', '1.5', '@aim', '6+']) expect(amountTyped(bad), bad).toBeNull();
  });
});

describe('on the sheet', () => {
  it('shows each: where it is, its most, and its marks along the bar', () => {
    draw();
    expect(box('STRESS').getByText('/ 9').parentElement?.textContent).toBe('3 / 9');
    const bar = box('SANITY').getByRole('meter');
    expect([bar.getAttribute('aria-valuenow'), bar.getAttribute('aria-valuemax')]).toEqual(['8', '40']);
    expect([...bar.querySelectorAll('[data-mark]')].map((m) => m.getAttribute('title'))).toEqual(['0', '10, reached']);
  });

  it('− and + ask the server by what is typed, 1 to start; nothing for what isn\'t an amount', async () => {
    const onChoices = draw();
    await userEvent.click(box('STRESS').getByRole('button', { name: 'STRESS up' }));
    fireEvent.change(box('SANITY').getByLabelText('SANITY by'), { target: { value: '1d6' } });
    await userEvent.click(box('SANITY').getByRole('button', { name: 'SANITY down' }));
    expect(onChoices.mock.calls.map((c) => c[0])).toEqual([
      { kind: 'gauge', gauge: 'stress', way: 'more', amount: '1' }, { kind: 'gauge', gauge: 'sanity', way: 'less', amount: '1d6' },
    ]);
    fireEvent.change(box('SANITY').getByLabelText('SANITY by'), { target: { value: 'lots' } });
    expect((box('SANITY').getByRole('button', { name: 'SANITY down' }) as HTMLButtonElement).disabled).toBe(true);
    expect((box('SANITY').getByRole('button', { name: 'SANITY up' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('read-only it shows, with nothing to press; one played but not owned, an NPC given to a player, can be', () => {
    draw({ readOnly: true });
    expect(box('STRESS').queryByRole('button')).toBeNull();
    cleanup();
    draw({ readOnly: true, useOnly: true });
    expect(box('STRESS').getAllByRole('button')).toHaveLength(2);
    cleanup();
    draw({ onChoices: undefined });
    expect(box('STRESS').queryByRole('button')).toBeNull();
  });

  it('an NPC\'s, its own layout too, shows only what NPCs have', () => {
    draw({ npc: true }, npcTemplateOf(template));
    expect(screen.queryByRole('group', { name: 'STRESS' })).toBeNull();
    expect(screen.getByRole('group', { name: 'SANITY' })).toBeTruthy();
  });

  it('a game without any has no box', () => {
    draw({}, templateFromRender(RENDER(null)));
    expect(screen.queryByRole('meter')).toBeNull();
  });
});

describe('the CHARACTER SHEET page\'s preview', () => {
  const sheet = RENDER(null).sheet;
  const at = { stress: { current: 0, most: 9 }, sanity: { current: 40, most: 40 } };
  const preview = (gmOnly: boolean) => render(<SheetPreview definition={{ format: 1, name: 'Nervous' } as never} sheet={sheet} render={{ gauges: [STRESS, SANITY] }} values={{}} gauges={at} gmOnly={gmOnly} />);

  it('shows each where a new character starts, played on TRY IT', async () => {
    preview(false);
    expect(box('SANITY').getByText('/ 40').parentElement?.textContent).toBe('40 / 40');
    await userEvent.click(box('STRESS').getByRole('button', { name: 'STRESS up' }));
    expect(screen.getByRole('status', { name: 'Played on TRY IT' })).toBeTruthy();
  });
  it('an NPC\'s, only what NPCs have', () => {
    preview(true);
    expect(screen.queryByRole('group', { name: 'STRESS' })).toBeNull();
    expect(screen.getByRole('group', { name: 'SANITY' })).toBeTruthy();
  });
});
