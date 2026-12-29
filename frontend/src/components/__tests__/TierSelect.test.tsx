// @vitest-environment jsdom
import React, { useState } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { TierSelect } from '../TierSelect';

/** The tier picker GENERATE_SHEET and TRY IT share: past ten tiers, FIND narrows it, and what it shows is always what is picked. */
const TIERS = ['Brute', 'Cave Bear', 'Brown Bear', 'Ghoul', 'Guard', 'Knight', 'Ogre', 'Scout', 'Shade', 'Troll', 'Wolf'].map((label) => ({ id: label.toLowerCase().replace(' ', '_'), label }));
let picked = '';
const open = (tiers = TIERS, start = '') => {
  const Harness = () => {
    const [value, setValue] = useState(start);
    picked = value;
    return <TierSelect tiers={tiers} value={value} onChange={setValue} label="NPC tier" style={{}} />;
  };
  render(<Harness />);
};
const list = () => screen.getByRole('combobox', { name: 'NPC tier' }) as HTMLSelectElement;
const shown = () => [...list().options].map((o) => o.textContent);
const find = (text: string) => fireEvent.change(screen.getByRole('searchbox', { name: 'Find a tier' }), { target: { value: text } });
const says = () => screen.queryByRole('status', { name: 'What FIND found' })?.textContent ?? null;

afterEach(cleanup);

describe('a list of tiers to pick from', () => {
  it('ten or fewer: the list alone, the first shown until one is picked', () => {
    open(TIERS.slice(0, 10));
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect([list().value, shown().length, says()]).toEqual(['brute', 10, null]);
    fireEvent.change(list(), { target: { value: 'ogre' } });
    expect([picked, list().value]).toEqual(['ogre', 'ogre']);
  });

  it('more: FIND narrows it by any words, and picks the first found where the picked one isn\'t', () => {
    open();
    expect([shown().length, says()]).toEqual([11, null]);
    find('bear');
    expect([shown(), picked, list().value, says()]).toEqual([['Cave Bear', 'Brown Bear'], 'cave_bear', 'cave_bear', '2 OF 11']);
    fireEvent.change(list(), { target: { value: 'brown_bear' } });
    // Still among what is found: kept.
    find('BEAR b');
    expect([shown(), picked]).toEqual([['Cave Bear', 'Brown Bear'], 'brown_bear']);
    find('  ');
    expect([shown().length, picked, says()]).toEqual([11, 'brown_bear', null]);
  });

  it('none called that: said, and what was picked still picked and shown', () => {
    open(TIERS, 'troll');
    find('dragon');
    expect([shown(), picked, list().value, says()]).toEqual([['Troll'], 'troll', 'troll', 'NONE CALLED THAT']);
  });

  it('no tiers at all: an empty list', () => {
    open([]);
    expect(shown()).toEqual([]);
  });
});
