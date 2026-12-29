// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { SheetRenderer } from '../SheetRenderer';
import { templateFromRender, type CustomRender } from '../../sheets/customTemplates';
import { rollTotal } from '../../sheets/rollTotals';

/** SHOW WHAT EACH ROLLS on the sheet (2026-12-29): what the server worked out, by each stat's ROLL; as it always was where it says nothing. */
const RENDER = (layout: string) => ({
  id: 'sys_0000000000000abc', name: 'Tallymoor', words: {}, parts: {}, derived: [],
  sheet: { tabs: ['STATS'], sections: [{ id: 'skills', label: 'SKILLS', layout, tab: 'STATS', fields: [
    { id: 'sneak', label: 'Sneak', type: 'number' }, { id: 'lore', label: 'Lore', type: 'number' }, { id: 'spot', label: 'Spot', type: 'number' },
  ] }] },
  rolls: [{ id: 'check', label: 'Check', fields: ['sneak', 'lore', 'spot'], changes: [] }],
} as unknown as CustomRender);
const DATA = { sneak: 2, lore: 1, spot: 4, _worked: { rolls: { sneak: 7, lore: -1 } } };
const draw = (layout: string, data: object) => render(<SheetRenderer template={templateFromRender(RENDER(layout))} data={data as never} readOnly={false} onFieldChange={() => {}} onRoll={() => {}} />);
const said = (name: string) => screen.getAllByRole('button', { name }).map((b) => b.textContent!.trim());

afterEach(cleanup);

describe('by each stat\'s ROLL', () => {
  it('in boxes: ROLL +7, and plain ROLL where there is none', () => {
    draw('grid', DATA);
    expect(said('Roll Check')).toEqual(['ROLL+7', 'ROLL-1', 'ROLL']);
    expect(screen.getAllByRole('button', { name: 'Roll Check' }).map((b) => b.title)).toEqual(['Roll Check, +7', 'Roll Check, -1', 'Roll Check']);
    cleanup();
    draw('grid', { sneak: 2, lore: 1, spot: 4 });
    expect(said('Roll Check')).toEqual(['ROLL', 'ROLL', 'ROLL']);
  });

  it('in a list of skills: in place of the stat\'s own number', () => {
    draw('skills', DATA);
    expect(['Sneak', 'Lore', 'Spot'].map((n) => said(`Roll ${n}`)[0])).toEqual(['+7', '-1', '+4']);
  });
});

it('read safely, whatever the sheet holds', () => {
  const at = (rolls: unknown) => rollTotal({ _worked: { rolls } } as never, 'sneak');
  expect([at({ sneak: 0 }), at({ sneak: 2.5 }), at({ sneak: 1 / 3 }), at({ sneak: '7' }), at({ sneak: NaN }), at({}), at(null), rollTotal({}, 'sneak')]).toEqual(['+0', '+2.5', '+0.33', null, null, null, null, null]);
});
