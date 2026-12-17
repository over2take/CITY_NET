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
  const onChoices = vi.fn();
  const data = { inventory: JSON.stringify([line('Spark'), line('Arc Bolt'), line('Glass Ward')]), _worked: worked };
  render(<InventorySection section={SECTION} data={data as never} readOnly={readOnly} onFieldChange={() => {}} itemsShown={ITEMS} onItem={onItem}
    onGearRoll={onGearRoll} onCast={cast ? onCast : undefined} onChoices={onChoices} rests={[{ id: 'long', name: 'Long rest' }]} />);
  return { onItem, onGearRoll, onCast, onChoices };
};
const spell = (id: string) => within(screen.getByTestId(`gear-item-${id}`));

describe('the CASTING band', () => {
  it('each pool over the gear: slots by level as pips, points, when it comes back', () => {
    show();
    const band = within(screen.getByRole('group', { name: 'Casting' }));
    const slots = band.getByRole('group', { name: 'SPELL SLOTS pool' });
    expect(slots.textContent).toBe('SPELL SLOTS1ST2ND· LONG REST');
    expect(within(slots).getByRole('group', { name: 'SPELL SLOTS 1ST: 1 of 2 left' })).toBeTruthy();
    // A pip each, spent ones first (as a feature's uses): 1ST one spent of two, 2ND its one spent.
    expect(within(slots).getAllByRole('button').map((b) => [b.getAttribute('aria-label'), b.getAttribute('aria-pressed')])).toEqual([
      ['SPELL SLOTS 1ST slot 1', 'true'], ['SPELL SLOTS 1ST slot 2', 'false'], ['SPELL SLOTS 2ND slot 1', 'true'],
    ]);
    expect(band.getByRole('group', { name: 'MANA: 1 of 5 left' })).toBeTruthy();
  });

  it('a pip clicked: a slot spent by mistake put back, or one spent, through the pool action (2026-12-09)', () => {
    const { onChoices } = show();
    fireEvent.click(screen.getByRole('button', { name: 'SPELL SLOTS 1ST slot 1' }));
    expect(onChoices).toHaveBeenLastCalledWith({ kind: 'pool', feature: 'spellcasting', level: 1, spent: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'SPELL SLOTS 1ST slot 2' }));
    expect(onChoices).toHaveBeenLastCalledWith({ kind: 'pool', feature: 'spellcasting', level: 1, spent: 2 });
  });

  it('a pool of points past a dozen: its count with − and +, held at none and all', () => {
    const { onChoices } = show({ worked: { ...WORKED, pools: [{ ...POOLS[1], max: 20, spent: 0 }] } });
    expect((screen.getByRole('button', { name: 'Put one MANA back' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Spend one MANA' }));
    expect(onChoices).toHaveBeenLastCalledWith({ kind: 'pool', feature: 'mana', spent: 1 });
    cleanup();
    const again = show({ worked: { ...WORKED, pools: [{ ...POOLS[1], max: 20, spent: 20 }] } });
    expect((screen.getByRole('button', { name: 'Spend one MANA' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Put one MANA back' }));
    expect(again.onChoices).toHaveBeenLastCalledWith({ kind: 'pool', feature: 'mana', spent: 19 });
  });

  it('read-only: the pips show, nothing to press', () => {
    show({ readOnly: true });
    expect((screen.getByRole('button', { name: 'SPELL SLOTS 1ST slot 1' }) as HTMLButtonElement).disabled).toBe(true);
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
    await waitFor(() => expect(onGearRoll).toHaveBeenCalledWith(0, 'damage', undefined, true));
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
    await waitFor(() => expect(onGearRoll).toHaveBeenCalledWith(1, 'damage', undefined, true));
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

describe('GEAR shows what can be cast; the rest is the book\'s (2026-12-09: "so the spell book has a purpose")', () => {
  const BOOKED: ItemsShown = { ...ITEMS, types: ITEMS.types!.map((t) => ({ ...t, cast: 'pools' as const })) };
  const draw = () => render(<InventorySection section={SECTION} data={{ inventory: JSON.stringify([line('Spark'), line('Arc Bolt'), line('Glass Ward')]), _worked: WORKED } as never}
    readOnly={false} onFieldChange={() => {}} itemsShown={BOOKED} onItem={vi.fn()} onCast={vi.fn()} />);

  it('the cantrip and the prepared spell on the SPELLS band; the one not prepared counted, left to the book', () => {
    draw();
    const band = within(screen.getByRole('region', { name: 'SPELLS band' }));
    expect(band.getByTestId('gear-item-spark')).toBeTruthy();
    expect(band.getByTestId('gear-item-bolt')).toBeTruthy();
    expect(band.queryByTestId('gear-item-ward')).toBeNull();
    expect(band.getByRole('note', { name: 'In the book' }).textContent).toBe('1 MORE IN THE BOOK');
    // The book's button heads the CASTING band, kept in view (9d6d3d; it headed SPELLS from 2026-12-09), and opens it.
    expect(band.queryByRole('button', { name: 'SPELLBOOK ▸' })).toBeNull();
    fireEvent.click(within(screen.getByRole('group', { name: 'Casting' })).getByRole('button', { name: 'SPELLBOOK ▸' }));
    expect(screen.getByText(/^SPELLBOOK\.EXE/)).toBeTruthy();
    expect(band.getByRole('button', { name: /SPELLS · 2$/ })).toBeTruthy();
  });

  it('FIND finds every line, the book\'s too', () => {
    draw();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find in your gear' }), { target: { value: 'glass' } });
    const band = within(screen.getByRole('region', { name: 'SPELLS band' }));
    expect(band.getByTestId('gear-item-ward')).toBeTruthy();
    expect(band.queryByRole('note', { name: 'In the book' })).toBeNull();
  });
});

describe('a spell\'s details on GEAR (9d6c1; approved mockup spell-details)', () => {
  const MARKED: ItemsShown = {
    ...ITEMS,
    list: ITEMS.list.map((i) => (i.id === 'bolt' ? { ...i, values: { ...i.values, higher: '1d6', concentration: true, save: 'DEX · DC 8 + PROF + WIS · HALF' } } : i)),
    types: [{ ...ITEMS.types![0], cast: 'pools', columns: [...ITEMS.types![0].columns, { id: 'save', label: 'SAVE', kind: 'text' }, { id: 'higher', label: 'AT HIGHER LEVELS', kind: 'per_level' },
      { id: 'ritual', label: 'RITUAL', kind: 'mark' }, { id: 'concentration', label: 'CONCENTRATION', kind: 'mark' }] } as never],
  };
  const showMarked = (answer: CastAnswer) => {
    const onGearRoll = vi.fn();
    const onCast = vi.fn(() => Promise.resolve(answer));
    const data = { inventory: JSON.stringify([line('Spark'), line('Arc Bolt'), line('Glass Ward')]), _worked: WORKED };
    render(<InventorySection section={SECTION} data={data as never} onFieldChange={() => {}} itemsShown={MARKED} onItem={vi.fn()}
      onGearRoll={onGearRoll} onCast={onCast} onChoices={vi.fn()} rests={[{ id: 'long', name: 'Long rest' }]} />);
    return { onGearRoll };
  };

  it('its MARK a tag beside its name, its SAVE and AT HIGHER LEVELS said on the line, before it is cast', () => {
    showMarked({ ok: true });
    const lines = screen;
    expect(lines.getByRole('note', { name: 'Arc Bolt is CONCENTRATION' }).textContent).toBe('CONCENTRATION');
    expect(lines.queryByRole('note', { name: 'Arc Bolt is RITUAL' })).toBeNull();
    expect(lines.queryByRole('note', { name: 'Spark is CONCENTRATION' })).toBeNull();
    expect(lines.getByRole('note', { name: 'Item 2 SAVE: DEX · DC 8 + PROF + WIS · HALF' })).toBeTruthy();
    expect(lines.getByRole('note', { name: 'Item 2 AT HIGHER LEVELS: +1d6 PER LEVEL' })).toBeTruthy();
  });

  it('one given a LEVEL of its own is paid for at it (2026-12-17)', () => {
    const data = { inventory: JSON.stringify([line('Spark'), { ...line('Arc Bolt'), values: { level: 4 } }]), _worked: WORKED };
    render(<InventorySection section={SECTION} data={data as never} onFieldChange={() => {}} itemsShown={MARKED} onItem={vi.fn()} onCast={vi.fn()} onChoices={vi.fn()} rests={[{ id: 'long', name: 'Long rest' }]} />);
    fireEvent.click(screen.getByRole('button', { name: 'CAST Arc Bolt' }));
    expect(screen.getByText(/CAST ARC BOLT \(4TH\) · PAY WITH/)).toBeTruthy();
  });

  it('in the STASH, a line of words, not a table: the tag still beside its name', () => {
    const data = { inventory: JSON.stringify([line('Spark'), { ...line('Arc Bolt'), carry: 'stash' }]), _worked: WORKED };
    render(<InventorySection section={SECTION} data={data as never} onFieldChange={() => {}} itemsShown={MARKED} onItem={vi.fn()} rests={[{ id: 'long', name: 'Long rest' }]} />);
    const stash = within(screen.getByRole('region', { name: 'STASH band' }));
    fireEvent.click(stash.getByRole('button', { expanded: false }));
    expect(stash.getByRole('note', { name: 'Arc Bolt is CONCENTRATION' })).toBeTruthy();
  });

  it('cast higher: its DAMAGE rolled with the levels above the server answered', async () => {
    const { onGearRoll } = showMarked({ ok: true, above: 2 });
    fireEvent.click(spell('bolt').getByRole('button', { name: 'CAST Arc Bolt' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Pay for Arc Bolt' })).getByRole('button', { name: 'SPELL SLOTS · 1ST (1 LEFT)' }));
    await waitFor(() => expect(onGearRoll).toHaveBeenCalledWith(1, 'damage', 2, true));
  });
});

describe('a spell is one line, never more (2026-12-12)', () => {
  it('Arc Bolt saved as 2 shows no ×2, and its card has no HOW MANY; another type\'s line still does', () => {
    const both: ItemsShown = { ...ITEMS, types: [{ ...ITEMS.types![0], cast: 'pools' } as never, { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] } as never] };
    const data = { inventory: JSON.stringify([line('Spark'), { ...line('Arc Bolt'), qty: 2 }, { ...line('Rope'), type: 'gear', qty: 3 }]), _worked: WORKED };
    render(<InventorySection section={SECTION} data={data as never} onFieldChange={() => {}} itemsShown={both} onItem={vi.fn()} rests={[{ id: 'long', name: 'Long rest' }]} />);
    expect(screen.queryByText('×2')).toBeNull();
    expect(screen.getByText('×3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Arc Bolt, item 2' }));
    expect(screen.queryByLabelText('Item 2 quantity')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Rope, item 3' }));
    expect(screen.getByLabelText('Item 3 quantity')).toBeTruthy();
  });
});

describe('the GEAR list as long as the gear (2026-12-12, answer A)', () => {
  it('no height or scroll of its own: the tab scrolls as one, so a taller window shows more of it', () => {
    show();
    const list = screen.getByTestId('gear-list');
    expect(list.style.maxHeight).toBe('');
    expect(list.style.height).toBe('');
    expect(list.style.overflowY).toBe('');
    expect(list.className).toBe('');
  });
});

describe('CAST rolls a spell\'s HIT, then its DAMAGE (9d6c2; approved mockup spell-details, answer 3A)', () => {
  const HITTING: ItemsShown = {
    ...ITEMS,
    list: ITEMS.list.map((i) => (i.id === 'bolt' ? { ...i, values: { ...i.values, hit: '1d20 + 5' } } : i)),
    types: [{ ...ITEMS.types![0], columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, ...ITEMS.types![0].columns] } as never],
  };
  const castBolt = async (hit: boolean | null | 'none', above = 1) => {
    const calls: unknown[][] = [];
    const onGearRoll = vi.fn((...args: unknown[]) => { calls.push(args); return Promise.resolve(hit === 'none' ? null : { ok: true as const, hit }); });
    const data = { inventory: JSON.stringify([line('Spark'), line('Arc Bolt'), line('Glass Ward')]), _worked: WORKED };
    render(<InventorySection section={SECTION} data={data as never} onFieldChange={() => {}} itemsShown={HITTING} onItem={vi.fn()}
      onGearRoll={onGearRoll} onCast={() => Promise.resolve({ ok: true, above })} onChoices={vi.fn()} rests={[{ id: 'long', name: 'Long rest' }]} />);
    fireEvent.click(spell('bolt').getByRole('button', { name: 'CAST Arc Bolt' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Pay for Arc Bolt' })).getByRole('button', { name: 'SPELL SLOTS · 1ST (1 LEFT)' }));
    return { calls, onGearRoll };
  };

  it('no attack waiting: its HIT, then its DAMAGE with the levels above', async () => {
    const { calls } = await castBolt(null, 2);
    await waitFor(() => expect(calls).toEqual([[1, 'hit'], [1, 'damage', 2, undefined]]));
  });

  it('a HIT on a waiting attack: the DAMAGE after it', async () => {
    const { calls } = await castBolt(true);
    await waitFor(() => expect(calls).toEqual([[1, 'hit'], [1, 'damage', 1, undefined]]));
  });

  it('a MISS on a waiting attack: no DAMAGE', async () => {
    const { calls, onGearRoll } = await castBolt(false);
    await waitFor(() => expect(onGearRoll).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toEqual([[1, 'hit']]);
  });

  it('no answer to the HIT: the DAMAGE still rolled, the table judging', async () => {
    const { calls } = await castBolt('none');
    await waitFor(() => expect(calls).toEqual([[1, 'hit'], [1, 'damage', 1, undefined]]));
  });

  it('a spell with no HIT: its DAMAGE alone, as before', async () => {
    const { onGearRoll } = show({ answer: { ok: true } });
    fireEvent.click(spell('spark').getByRole('button', { name: 'CAST Spark' }));
    await waitFor(() => expect(onGearRoll).toHaveBeenCalledWith(0, 'damage', undefined, true));
    expect(onGearRoll).toHaveBeenCalledTimes(1);
  });
});

describe('a spell\'s MATERIALS and USE on GEAR (9d6d3b; approved mockup material-components)', () => {
  const NEEDING: ItemsShown = {
    ...ITEMS,
    list: [
      ...ITEMS.list.map((i) => (i.id === 'spark' ? { ...i, values: { ...i.values, materials: [{ item: 'sulfur', count: 1, used: true }] } as never } : i)),
      { id: 'sulfur', label: 'Sulfur Pinch', needs: 'carried', features: [], type: 'gear' },
      { id: 'chalk', label: 'Chalk', needs: 'carried', features: [], type: 'gear' },
    ],
    types: [{ ...ITEMS.types![0], cast: 'pools', columns: [...ITEMS.types![0].columns, { id: 'materials', label: 'MATERIALS', kind: 'items' }] } as never,
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] } as never],
  };
  const draw = (sulfur: number, kept?: Record<string, boolean>, readOnly = false) => {
    const onItem = vi.fn();
    const lines = [line('Spark'), line('Arc Bolt'), line('Glass Ward'), ...(sulfur ? [{ name: 'Sulfur Pinch', qty: sulfur, enc: '', bundled: false, carry: 'stowed', location: '', type: 'gear' }] : [])];
    render(<InventorySection section={SECTION} data={{ inventory: JSON.stringify(lines), _worked: WORKED, ...(kept ? { _use_materials: kept } : {}) } as never}
      readOnly={readOnly} onFieldChange={() => {}} itemsShown={NEEDING} onItem={onItem} onCast={vi.fn()} onGearRoll={vi.fn()} />);
    return { onItem };
  };
  const useBox = () => spell('spark').getByRole('checkbox', { name: /^USE SULFUR PINCH ×1/ }) as HTMLInputElement;

  it('the line says each it needs, carried or not; the one with none needs says nothing', () => {
    draw(2);
    expect(screen.getByRole('note', { name: /MATERIALS: Sulfur Pinch ×1 ✓ \(HAS 2\) · USED$/ })).toBeTruthy();
    cleanup();
    draw(0);
    expect(screen.getByRole('note', { name: /MATERIALS: Sulfur Pinch ×1 ✗ \(HAS 0\) · USED$/ })).toBeTruthy();
    expect(screen.getAllByRole('note', { name: /MATERIALS:/ })).toHaveLength(1);
  });

  it('USE beside CAST, ticked as the sheet keeps it; a tick sent as the spell\'s', () => {
    const { onItem } = draw(2);
    expect(useBox().checked).toBe(false);
    expect(useBox().disabled).toBe(false);
    fireEvent.click(useBox());
    expect(onItem).toHaveBeenCalledWith({ kind: 'useMaterials', item: 'spark', on: true });
    cleanup();
    const kept = draw(2, { spark: true });
    expect(useBox().checked).toBe(true);
    fireEvent.click(useBox());
    expect(kept.onItem).toHaveBeenCalledWith({ kind: 'useMaterials', item: 'spark', on: false });
    // A spell whose materials no use takes has no USE.
    expect(spell('bolt').queryByRole('checkbox')).toBeNull();
  });

  it('none carried: the tick kept, but it can\'t be changed, and it says what there is; CAST still there', () => {
    draw(0, { spark: true });
    const box = spell('spark').getByRole('checkbox', { name: 'USE SULFUR PINCH ×1 (HAS 0) when casting Spark' }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    expect(box.disabled).toBe(true);
    expect(spell('spark').getByRole('button', { name: 'CAST Spark' })).toBeTruthy();
  });

  it('SPELLBOOK.EXE says them too', () => {
    draw(2);
    fireEvent.click(within(screen.getByRole('group', { name: 'Casting' })).getByRole('button', { name: 'SPELLBOOK ▸' }));
    expect(screen.getByTestId('book-spell-spark').textContent).toContain('MATERIALS Sulfur Pinch ×1 ✓ (HAS 2) · USED');
  });
});

describe('the CASTING band kept in view, SPELLBOOK ▸ in its head (9d6d3d; approved mockup material-components, answer 10A)', () => {
  it('it stays at the top as the gear scrolls under it, in the theme\'s own background', () => {
    show();
    const band = screen.getByRole('group', { name: 'Casting' });
    expect(band.style.position).toBe('sticky');
    expect(band.style.top).toBe('0px');
    // Solid, the panel's color over the theme's black: nothing under it shows through.
    expect(band.style.background).toBe('linear-gradient(var(--panel-bg), var(--panel-bg)), var(--black)');
  });

  it('no casting pool: no band, and the book\'s button stays on the SPELLS band', () => {
    const BOOKED: ItemsShown = { ...ITEMS, types: ITEMS.types!.map((t) => ({ ...t, cast: 'pools' as const })) };
    render(<InventorySection section={SECTION} data={{ inventory: JSON.stringify([line('Spark'), line('Arc Bolt'), line('Glass Ward')]), _worked: { ...WORKED, pools: [] } } as never}
      readOnly={false} onFieldChange={() => {}} itemsShown={BOOKED} onItem={vi.fn()} onCast={vi.fn()} />);
    expect(screen.queryByRole('group', { name: 'Casting' })).toBeNull();
    fireEvent.click(within(screen.getByRole('region', { name: 'SPELLS band' })).getByRole('button', { name: 'SPELLBOOK ▸' }));
    expect(screen.getByText(/^SPELLBOOK\.EXE/)).toBeTruthy();
  });
});

describe('a spell\'s HIT from its caster\'s class, and its DC, on GEAR (9d6e3a; approved mockup class-spell-hit)', () => {
  const CLASSED: ItemsShown = {
    ...ITEMS,
    list: [{ id: 'spark', label: 'Spark', needs: 'worn', features: [], type: 'spells', values: { level: 0, damage: '1d6 FIRE', save: 'MIGHT' } }],
    types: [{ ...ITEMS.types![0], cast: 'pools', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'save', label: 'SAVE', kind: 'text' }, ...ITEMS.types![0].columns] } as never],
  };
  const open = (says: object) => {
    const onGearRoll = vi.fn((line: number, column: string) => { void line; void column; return Promise.resolve({ ok: true as const, hit: null }); });
    const read = vi.fn((texts: string[]) => Promise.resolve(texts.map((t) => ({ ok: true as const, low: 9, high: 28, used: [], names: [], worked: [{ dice: [{ count: 1, sides: t.includes('d20') ? 20 : 6 }], add: 8, type: null }] }))));
    const data = { inventory: JSON.stringify([line('Spark')]), _worked: { ...WORKED, items: [{ id: 'spark', needs: 'carried', spell: true, ready: true, working: true, ...says }] } };
    render(<InventorySection section={SECTION} data={data as never} readOnly={false} onFieldChange={() => {}} itemsShown={CLASSED} onItem={vi.fn()}
      onGearRoll={onGearRoll} onReadGearLines={read as never} onCast={() => Promise.resolve({ ok: true })} onChoices={vi.fn()} />);
    return { onGearRoll };
  };

  it('its +8 a button, its "?" saying whose; its SAVE with the DC; CAST rolls the HIT, then the DAMAGE', async () => {
    const { onGearRoll } = open({ hit: { text: '1d20 + @wits + 5', of: 'MAGE', mod: 5, over: [] }, dc: 14 });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Roll Item 1 HIT' }).textContent).toBe('+8'));
    expect(screen.getByRole('note', { name: /^MAGE'S SPELL HIT \+ 5: 1d20 \+ @wits \+ 5/ })).toBeTruthy();
    expect(screen.getByRole('note', { name: 'Item 1 SAVE: MIGHT · DC 14' })).toBeTruthy();
    expect(screen.queryByText('NO CASTING CLASS')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'CAST Spark' }));
    await waitFor(() => expect(onGearRoll.mock.calls.map((c) => c[1])).toEqual(['hit', 'damage']));
  });

  it('a caster with no casting class: said on the line', async () => {
    open({ hit: { text: '1d20 + 8', of: null, mod: 8, over: [] } });
    expect(await screen.findByText('NO CASTING CLASS')).toBeTruthy();
    expect(screen.getByRole('note', { name: 'Item 1 SAVE: MIGHT' })).toBeTruthy();
  });

  it('SPELLBOOK.EXE says them too', async () => {
    open({ hit: { text: '1d20 + @wits + 5', of: 'MAGE', mod: 5, over: [] }, dc: 14 });
    fireEvent.click(screen.getByRole('button', { name: /SPELLBOOK/ }));
    const spark = within(await screen.findByTestId('book-spell-spark'));
    expect(spark.getByText(/HIT 1d20 \+ @wits \+ 5 · SAVE MIGHT · DC 14/)).toBeTruthy();
  });
});
