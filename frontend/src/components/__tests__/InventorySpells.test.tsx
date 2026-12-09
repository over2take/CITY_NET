import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup, waitFor } from '@testing-library/react';
import { InventorySection } from '../InventorySection';
import type { SheetSection } from '../../sheets/types';
import type { ItemsShown } from '../../sheets/gearItems';
import type { CastAction, CastAnswer } from '../../sheets/casting';

/**
 * Spells on the GEAR tab (9d3c; approved mockup spells-at-the-table): the CASTING band over the gear, PREPARE and UNPREPARE
 * in place of WEAR, and CAST: free for a cantrip, else PAY WITH the pools that can, then the spell's DAMAGE rolled once
 * the server has the cast. What each says is sheets/casting.ts's and gearItems.ts's, tested there.
 */

afterEach(cleanup);

const SECTION: SheetSection = { id: 'gear', label: 'GEAR', layout: 'inventory', fields: [] };
const ITEMS: ItemsShown = {
  slots: [{ id: 'prepared', label: 'PREPARED', count: 2 }],
  list: [
    { id: 'spark', label: 'Spark', needs: 'worn', features: [], type: 'spells', values: { level: 0, damage: '1d6 FIRE' } },
    { id: 'bolt', label: 'Arc Bolt', needs: 'worn', features: [], type: 'spells', values: { level: 1, damage: '2d6 FIRE', cost: 2 } },
    { id: 'ward', label: 'Glass Ward', needs: 'worn', features: [], type: 'spells', values: { level: 2 } },
  ],
  types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'cost', label: 'COST', kind: 'number' }] }],
};
const line = (name: string) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '', type: 'spells' });
const POOLS = [
  { feature: 'spellcasting', name: 'Spell Slots', shape: 'level', refill: { rests: ['long'], how: 'all' }, levels: [{ level: 1, max: 2, spent: 1 }, { level: 2, max: 1, spent: 1 }] },
  { feature: 'mana', name: 'Mana', shape: 'points', refill: { rests: [], how: 'all' }, max: 5, spent: 4 },
];
const WORKED = {
  items: [{ id: 'spark', needs: 'carried', spell: true, ready: true, working: true }, { id: 'bolt', needs: 'prepared', spell: true, attuned: true, working: true }, { id: 'ward', needs: 'prepared', spell: true }],
  slots: [{ id: 'prepared', count: 2, used: 1 }],
  pools: POOLS,
};

const show = ({ answer = { ok: true } as CastAnswer | null, readOnly = false, worked = WORKED as object, cast = true } = {}) => {
  const onItem = vi.fn();
  const onGearRoll = vi.fn();
  const onCast = vi.fn((action: CastAction) => { void action; return Promise.resolve(answer); });
  const data = { inventory: JSON.stringify([line('Spark'), line('Arc Bolt'), line('Glass Ward')]), _worked: worked };
  render(<InventorySection section={SECTION} data={data as never} readOnly={readOnly} onFieldChange={() => {}} itemsShown={ITEMS} onItem={onItem}
    onGearRoll={onGearRoll} onCast={cast ? onCast : undefined} rests={[{ id: 'long', name: 'Long rest' }]} />);
  return { onItem, onGearRoll, onCast };
};
const spell = (id: string) => within(screen.getByTestId(`gear-item-${id}`));

describe('the CASTING band', () => {
  it('each pool over the gear: slots by level as pips, points, when it comes back', () => {
    show();
    const band = within(screen.getByRole('group', { name: 'Casting' }));
    const slots = band.getByRole('group', { name: 'SPELL SLOTS pool' });
    expect(slots.textContent).toBe('SPELL SLOTS1ST●○2ND○· LONG REST');
    expect(within(slots).getByLabelText('SPELL SLOTS 1ST: 1 of 2 left')).toBeTruthy();
    expect(band.getByRole('group', { name: 'MANA pool' }).textContent).toBe('MANA●○○○○');
  });

  it('none without pools', () => {
    show({ worked: { ...WORKED, pools: undefined } });
    expect(screen.queryByRole('group', { name: 'Casting' })).toBeNull();
  });
});

describe('a spell\'s line', () => {
  it('PREPARE in place of WEAR, asking the server; UNPREPARE once it is', () => {
    const { onItem } = show();
    expect(spell('ward').queryByRole('button', { name: /^WEAR/ })).toBeNull();
    fireEvent.click(spell('ward').getByRole('button', { name: 'PREPARE Glass Ward' }));
    expect(onItem).toHaveBeenLastCalledWith({ kind: 'attune', item: 'ward' });
    fireEvent.click(spell('bolt').getByRole('button', { name: 'PREPARED · UNPREPARE Arc Bolt' }));
    expect(onItem).toHaveBeenLastCalledWith({ kind: 'end', item: 'bolt' });
    // Not prepared: nothing to CAST yet.
    expect(spell('ward').queryByRole('button', { name: 'CAST Glass Ward' })).toBeNull();
  });

  it('a cantrip casts at once, nothing to pay; its DAMAGE rolled after', async () => {
    const { onCast, onGearRoll } = show();
    expect(spell('spark').getByText('CANTRIP · ALWAYS READY')).toBeTruthy();
    fireEvent.click(spell('spark').getByRole('button', { name: 'CAST Spark' }));
    expect(onCast).toHaveBeenCalledWith({ item: 'spark' });
    await waitFor(() => expect(onGearRoll).toHaveBeenCalledWith(0, 'damage'));
    expect(screen.queryByRole('group', { name: 'Pay for Spark' })).toBeNull();
  });

  it('PAY WITH the pools that can, then the DAMAGE of its own line', async () => {
    const { onCast, onGearRoll } = show();
    const castBolt = spell('bolt').getByRole('button', { name: 'CAST Arc Bolt' });
    fireEvent.click(castBolt);
    expect(castBolt.getAttribute('aria-expanded')).toBe('true');
    const pay = within(screen.getByRole('group', { name: 'Pay for Arc Bolt' }));
    expect(pay.getByText('CAST ARC BOLT (1ST) · PAY WITH')).toBeTruthy();
    // The 2nd-level slot is spent, the MANA short of its COST of 2: only the 1st.
    expect(pay.getAllByRole('button').map((b) => b.textContent)).toEqual(['SPELL SLOTS · 1ST (1 LEFT)', 'NOT NOW']);
    expect(onCast).not.toHaveBeenCalled();
    fireEvent.click(pay.getByRole('button', { name: 'SPELL SLOTS · 1ST (1 LEFT)' }));
    expect(onCast).toHaveBeenCalledWith({ item: 'bolt', feature: 'spellcasting', level: 1 });
    expect(screen.queryByRole('group', { name: 'Pay for Arc Bolt' })).toBeNull();
    await waitFor(() => expect(onGearRoll).toHaveBeenCalledWith(1, 'damage'));
  });

  it('refused, or no answer: no DAMAGE rolled', async () => {
    for (const answer of [{ ok: false, error: 'No 1st-level Spell Slots left' } as CastAnswer, null]) {
      const { onCast, onGearRoll } = show({ answer });
      fireEvent.click(spell('spark').getByRole('button', { name: 'CAST Spark' }));
      await waitFor(() => expect(onCast).toHaveBeenCalled());
      await Promise.resolve();
      expect(onGearRoll).not.toHaveBeenCalled();
      cleanup();
    }
  });

  it('nothing that can pay says so; NOT NOW closes it, CAST again toggles it', () => {
    show({ worked: { ...WORKED, pools: [{ ...POOLS[0], levels: [{ level: 1, max: 2, spent: 2 }] }] } });
    const castBolt = spell('bolt').getByRole('button', { name: 'CAST Arc Bolt' });
    fireEvent.click(castBolt);
    const pay = within(screen.getByRole('group', { name: 'Pay for Arc Bolt' }));
    expect(pay.getByRole('note').textContent).toBe('NOTHING LEFT THAT CAN PAY: REST, OR ASK THE GM');
    fireEvent.click(pay.getByRole('button', { name: 'NOT NOW' }));
    expect(screen.queryByRole('group', { name: 'Pay for Arc Bolt' })).toBeNull();
    fireEvent.click(castBolt);
    fireEvent.click(castBolt);
    expect(screen.queryByRole('group', { name: 'Pay for Arc Bolt' })).toBeNull();
  });

  it('too high for any pool (9d3d): marked, and CAST says a rest won\'t help', () => {
    show({ worked: { ...WORKED, items: WORKED.items.map((i) => (i.id === 'bolt' ? { ...i, high: true } : i)), pools: [{ ...POOLS[0], levels: [] }] } });
    expect(spell('bolt').getByText('1ST LEVEL: NO SLOT THAT HIGH YET')).toBeTruthy();
    fireEvent.click(spell('bolt').getByRole('button', { name: 'CAST Arc Bolt' }));
    expect(within(screen.getByRole('group', { name: 'Pay for Arc Bolt' })).getByRole('note').textContent).toBe('NO SLOT THAT HIGH YET: ASK THE GM');
  });

  it('read-only, or nothing to cast with: no CAST', () => {
    show({ readOnly: true });
    expect(screen.queryByRole('button', { name: /^CAST / })).toBeNull();
    cleanup();
    show({ cast: false });
    expect(screen.queryByRole('button', { name: /^CAST / })).toBeNull();
  });
});
