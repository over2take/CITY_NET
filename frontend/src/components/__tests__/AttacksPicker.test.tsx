import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { AnimationPicker } from '../AttacksPicker';
import type { ItemType } from '../../sheets/itemTypes';
import type { Item } from '../../sheets/items';
import type { Definition } from '../../sheets/systemsApi';

vi.mock('../AttackPreview', () => ({ AttackPreview: ({ damageType }: { damageType?: string | null }) => <output>{damageType ?? 'none'}</output> }));

/** The PREVIEW is in the color the table will see (approved mockup weapon-animations, answer 2 A, 2026-12-22): its weapon's first damage type. */
const TYPE = { id: 'guns', label: 'GUNS', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage', usual: 'cold' }] } as unknown as ItemType;
const drawn = (damage?: string, item = true) => {
  cleanup();
  const own = { id: 'pistol', label: 'Pistol', type: 'guns', values: damage ? { damage } : {} } as unknown as Item;
  render(<AnimationPicker definition={{} as Definition} type={TYPE} item={item ? own : undefined} name="Pistol" id="a" onChange={() => {}} />);
  return screen.getByRole('status').textContent;
};
afterEach(cleanup);

describe('the preview\'s damage type', () => {
  it('a type\'s MOST LINES ARE; an item\'s first said, a word that is no type or none said having none', () => {
    expect(drawn(undefined, false)).toBe('cold');
    expect([drawn('1d8 + 1d6 FIRE + 1d4 ACID'), drawn('1d8 MADEUP + 1d6 FIRE'), drawn('1d8'), drawn()]).toEqual(['fire', 'none', 'none', 'none']);
  });
});
