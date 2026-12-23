import React, { useState } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RuleLibraryPage } from '../RuleLibraryPage';
import type { Definition } from '../../sheets/systemsApi';

/** The RULE LIBRARY's STRESS, SANITY AND THE LIKE card (approved mockup docs/mockups/stress.html, 2026-12-23): its boxes, each writing its own part. */

afterEach(cleanup);

const H: Definition = { format: 1, name: 'Hearth', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'willpower', label: 'Willpower' }] }] };
const open = (start: Definition = H) => {
  let def = start;
  const Harness = () => {
    const [now, setNow] = useState(start);
    return <RuleLibraryPage definition={now} edit={(next) => { def = next; setNow(next); }} />;
  };
  render(<Harness />);
  return () => (def.gauges as { on?: boolean; list: Record<string, unknown>[] } | undefined);
};
const card = () => within(screen.getByRole('region', { name: 'Stress, sanity and the like' }));
const turnOn = () => userEvent.click(card().getByRole('switch', { name: 'Stress, sanity and the like' }));
const press = (name: string) => userEvent.click(card().getByRole('button', { name }));

describe('the card', () => {
  it('off to start with nothing to fill in; on is STRESS, its preset pressed', async () => {
    const saved = open();
    expect(card().queryByRole('button', { name: '+ ADD ANOTHER' })).toBeNull();
    await turnOn();
    expect(within(card().getByRole('group', { name: 'STRESS presets' })).getByRole('button', { name: 'STRESS' }).getAttribute('aria-pressed')).toBe('true');
    expect(saved()?.list).toHaveLength(1);
    await turnOn();
    expect(saved()?.on).toBe(false);
    expect(card().queryByLabelText('Point 1 at')).toBeNull();
  });

  it('a preset fills every box in', async () => {
    const saved = open();
    await turnOn();
    await press('SANITY');
    expect((card().getByLabelText('The most SANITY') as HTMLInputElement).value).toBe('@willpower * 5');
    expect(card().getByText('formulas read it as @sanity')).toBeTruthy();
    expect((card().getByLabelText('Point 1 puts on') as HTMLSelectElement).value).toBe('reeling');
    expect(card().getByText('or more at once, for the worse')).toBeTruthy();
    // Only a point it REACHES can take its condition off again.
    expect(card().getAllByRole('button', { name: 'COMES OFF WHEN IT GOES BACK' })).toHaveLength(1);
    expect(card().getAllByRole('button', { name: 'THEN START OVER AT THE MOST' })).toHaveLength(2);
    expect(saved()?.list[0]).toMatchObject({ id: 'sanity', way: 'down' });
  });

  it('each box writes its own part', async () => {
    const saved = open();
    await turnOn();
    fireEvent.change(card().getByLabelText('CALLED'), { target: { value: 'HEAT' } });
    await press('READ IT AS @heat');
    fireEvent.change(card().getByLabelText('The most HEAT'), { target: { value: '20' } });
    fireEvent.change(card().getByLabelText('Point 1 at'), { target: { value: '15' } });
    fireEvent.change(card().getByLabelText('Point 1 puts on'), { target: { value: 'stunned' } });
    fireEvent.change(card().getByLabelText('Point 1 says'), { target: { value: 'They know.' } });
    fireEvent.change(card().getByLabelText('Rest 1'), { target: { value: 'short_rest' } });
    fireEvent.change(card().getByLabelText('Rest 1 gives back'), { target: { value: '2' } });
    await press('NPCS HAVE IT TOO');
    expect(saved()?.list).toEqual([{
      id: 'heat', name: 'HEAT', most: '20', points: [{ at: 15, put: 'stunned', say: 'They know.', again: true }], rests: [{ rest: 'short_rest', by: '2' }], npcs: true,
    }]);
    await press('DOWN FROM THE MOST');
    expect(saved()?.list[0]).toMatchObject({ way: 'down' });
  });

  it('a point\'s number is written only whole and in its range, a box cleared left as it was', async () => {
    const saved = open();
    await turnOn();
    const at = card().getByLabelText('Point 1 at') as HTMLInputElement;
    fireEvent.change(at, { target: { value: '' } });
    expect(at.value).toBe('');
    expect((saved()?.list[0].points as { at: number }[])[0].at).toBe(9);
    fireEvent.change(at, { target: { value: '0' } });
    expect((saved()?.list[0].points as { at: number }[])[0].at).toBe(1);
    fireEvent.blur(at);
    expect(at.value).toBe('1');
  });

  it('a new point says it does nothing until it does; points and rests come off again', async () => {
    const saved = open();
    await turnOn();
    await press('+ POINT');
    expect(card().getByText('Does nothing yet: pick a condition or write what to say.')).toBeTruthy();
    fireEvent.change(card().getByLabelText('Point 2 says'), { target: { value: 'Breathe.' } });
    expect(card().queryByText('Does nothing yet: pick a condition or write what to say.')).toBeNull();
    await press('Take off point 1');
    expect(saved()?.list[0].points).toEqual([{ at: 9, say: 'Breathe.' }]);
    await press('+ REST');
    expect(card().getByText('blank: all of it, down to 0')).toBeTruthy();
    await press('Take off rest 1');
    expect(saved()?.list[0].rests).toEqual([{ rest: 'short_rest' }]);
  });

  it('another beside it, up to three, each deleted by its own name', async () => {
    const saved = open();
    await turnOn();
    await press('+ ADD ANOTHER');
    await press('+ ADD ANOTHER');
    expect((card().getByRole('button', { name: '+ ADD ANOTHER' }) as HTMLButtonElement).disabled).toBe(true);
    await press('Delete SANITY');
    expect(saved()?.list.map((g) => g.id)).toEqual(['stress', 'humanity']);
    await press('Delete STRESS');
    await press('Delete HUMANITY');
    expect(saved()).toBeUndefined();
    expect(card().getByRole('switch', { name: 'Stress, sanity and the like' }).getAttribute('aria-checked')).toBe('false');
  });
});
