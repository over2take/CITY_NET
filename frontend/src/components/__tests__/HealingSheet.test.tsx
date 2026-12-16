import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { InventorySection } from '../InventorySection';
import { FeatureHeal } from '../FeatureHeal';
import type { Worked } from '../../sheets/choicesShown';
import type { ItemsShown } from '../../sheets/gearItems';
import type { SheetSection } from '../../sheets/types';

/** Healing on the sheet (2026-12-15; approved mockup docs/mockups/healing-spells.html): CAST and USE roll it, and a feature's HEAL. */

afterEach(() => cleanup());
const SHOWN = {
  slots: [], types: [
    { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'healing', label: 'HEALING', kind: 'heal' }] },
    { id: 'potions', label: 'POTIONS', one: 'Potion', on_sheet: 'usable', columns: [{ id: 'uses', label: 'USES', kind: 'count', button: 'USE' }, { id: 'healing', label: 'HEALING', kind: 'heal' }] },
  ],
  list: [
    { id: 'drain', label: 'Drain', needs: 'worn', features: [], type: 'spells', values: { level: 0, damage: '1d6', healing: '1d4' }, heals: 'one' },
    { id: 'draught', label: 'Draught', needs: 'carried', features: [], type: 'potions', values: { uses: 2, healing: '2d4 + 2' }, heals: 'split' },
  ],
} as unknown as ItemsShown;
const line = (name: string, type: string) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type });
const sheet = (rolled: { ok: true; hit: null } = { ok: true, hit: null }, counted: unknown = { ok: true, now: 1, most: 2 }) => {
  const onGearRoll = vi.fn(async () => rolled);
  const onGearCount = vi.fn(async () => counted as never);
  render(<InventorySection section={{ id: 'gear', label: 'GEAR', layout: 'inventory', fields: [] } as unknown as SheetSection} readOnly={false} onFieldChange={vi.fn()} itemsShown={SHOWN}
    data={{ inventory: JSON.stringify([line('Drain', 'spells'), line('Draught', 'potions')]), _worked: { items: [{ id: 'drain', needs: 'worn', spell: true, ready: true }, { id: 'draught', needs: 'carried' }] } } as never}
    onItem={vi.fn()} onChoices={vi.fn()} onGearRoll={onGearRoll as never} onGearCount={onGearCount} onCast={vi.fn(async () => ({ ok: true, above: 2 }) as never)} />);
  return { onGearRoll, onGearCount };
};

describe('a HEALING column', () => {
  it('says who it heals beside its roll', () => {
    sheet();
    expect(screen.getByText('HEALS ONE')).toBeTruthy();
    expect(screen.getByText('SPLIT BETWEEN THEM')).toBeTruthy();
  });

  it('CAST rolls its damage, then its healing, as many levels higher', async () => {
    const { onGearRoll } = sheet();
    fireEvent.click(screen.getByRole('button', { name: /CAST/ }));
    await waitFor(() => expect(onGearRoll).toHaveBeenCalledTimes(2));
    expect(onGearRoll.mock.calls).toEqual([[0, 'damage', 2, true], [0, 'healing', 2]]);
  });

  it('USE spends one, then rolls it; none spent, nothing rolled', async () => {
    const { onGearRoll } = sheet();
    fireEvent.click(screen.getByRole('button', { name: 'USE Item 2 USES' }));
    await waitFor(() => expect(onGearRoll).toHaveBeenCalledWith(1, 'healing'));
    cleanup();
    const none = sheet(undefined, { ok: false, error: 'None left' });
    fireEvent.click(screen.getByRole('button', { name: 'USE Item 2 USES' }));
    await waitFor(() => expect(screen.getByText('None left')).toBeTruthy());
    expect(none.onGearRoll).not.toHaveBeenCalled();
  });
});

describe('a feature that heals', () => {
  const draw = (heals: Worked['heals'], uses: Worked['uses'] = {}, can = true, healing: { how: 'one' | 'split' } | undefined = { how: 'one' }) => {
    const ask = vi.fn();
    render(<FeatureHeal f={{ id: 'wind', label: 'Second Wind', ...(healing ? { healing } : {}) }} worked={{ heals, uses } as unknown as Worked} can={can} ask={ask} />);
    return ask;
  };
  const button = () => screen.getByRole('button', { name: 'Heal with Second Wind' });

  it('HEAL says what it rolls here; none left, or not theirs to press, it is off', () => {
    const ask = draw({ wind: { text: '1d10 + 5' } }, { wind: { max: 1, spent: 0 } });
    expect(button().textContent).toBe('HEAL 1d10 + 5');
    fireEvent.click(button());
    expect(ask).toHaveBeenCalledWith({ kind: 'heal', feature: 'wind' });
    cleanup();
    draw({ wind: { text: '1d10 + 5' } }, { wind: { max: 1, spent: 1 } });
    expect(button()).toHaveProperty('disabled', true);
    cleanup();
    draw({ wind: { text: null } }, {}, false);
    expect(button()).toHaveProperty('disabled', true);
    cleanup();
    draw({});
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('its uses the healing: how much is asked, from 1 to what is left', () => {
    const ask = draw({ wind: { points: true } }, { wind: { max: 25, spent: 5 } }, true, { how: 'split' });
    fireEvent.click(button());
    const box = screen.getByRole('textbox', { name: 'How much of Second Wind' });
    expect(screen.getByText('OF 20')).toBeTruthy();
    const go = () => screen.getByRole('button', { name: 'HEAL' });
    for (const bad of ['', '0', '21']) { fireEvent.change(box, { target: { value: bad } }); expect(go()).toHaveProperty('disabled', true); }
    fireEvent.change(box, { target: { value: '12' } });
    fireEvent.click(go());
    expect(ask).toHaveBeenCalledWith({ kind: 'heal', feature: 'wind', points: 12 });
    expect(button()).toBeTruthy();
  });
});
