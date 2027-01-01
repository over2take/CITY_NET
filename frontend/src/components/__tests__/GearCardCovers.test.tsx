import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { createRequire } from 'module';
import { GearCard } from '../GearCard';
import { lineColumns } from '../../sheets/gearTypes';
import type { ItemsShown } from '../../sheets/gearItems';

const { ITEM_KEYS } = createRequire(import.meta.url)('../../../../backend/systemBuilder/items.js') as { ITEM_KEYS: Set<string> };
const { KINDS } = createRequire(import.meta.url)('../../../../backend/systemBuilder/itemTypes.js') as { KINDS: string[] };

/**
 * What the builder lets an item say, against a line's own card (GearCard, on GEAR, ACTIONS and in SPELLBOOK.EXE). TAKES was added to the
 * one and forgotten on the other (2026-12-17, the user: "we should make these sections connected ... so that if one is updated the others
 * update too"). A new setting, or a new kind of column, fails here until it is on the card or said below to be the builder's alone.
 */
const ON_CARD: Record<string, string> = { label: 'Item 1 name', takes: 'Item 1 takes', description: 'Item 1 words', heals: 'Item 1 heals' };
/** On the card by way of something else: its columns, below. */
const COLUMNS = ['values'];
/** The builder's alone, and why. */
const BUILDER_ONLY: Record<string, string> = {
  id: 'never shown', type: 'the table or + button it was added by', needs: 'WEAR and ATTUNE are the game\'s own items\'', cost: 'an install\'s, against the game\'s limit', features: 'what wearing it does, the game\'s to give',
  price: 'the shops\'', in_shops: 'the shops\'', buy_back: 'the shops\'', spell_hit: 'its HIT box, or the class\'s', spell_dc: 'typed in its SAVE, or the class\'s',
  attacks: 'MELEE or RANGED, the GM\'s to say (the user, 2026-12-22)', animation: 'only the GM picks it, and the sheet never names it (the user, 2026-12-22)',
  temp: 'the game\'s to say of its HEALING; the cell says TEMPORARY HEALTH', higher_every: 'how a spell of the game\'s grows', targets: 'the same; its CAST says them',
  critical: 'the game\'s rule for it; its HIT says CRITICAL by itself',
  armor_counts: 'how the game\'s own weapon meets armor; ACTIONS and GEAR tag it. One written by hand meets all of it',
};
const BUILDER_ONLY_KINDS: Record<string, string> = { classes: 'a spell written by hand is already theirs' };

afterEach(cleanup);

describe('the card asks all the builder does', () => {
  it('every setting of an item is on it, or the builder\'s alone; none said that is gone', () => {
    expect([...Object.keys(ON_CARD), ...COLUMNS, ...Object.keys(BUILDER_ONLY)].sort()).toEqual([...ITEM_KEYS].sort());
  });

  it('those on it have a box, and so does every other kind of column', () => {
    const shown = { slots: [], list: [], kinds: [{ id: 'action', label: 'Action', color: '#ffcc00' }], types: [{ id: 'things', label: 'THINGS', one: 'Thing', columns: KINDS.map((kind) => ({ id: `c_${kind}`, label: kind.toUpperCase(), kind, options: ['A'] })) }] } as unknown as ItemsShown;
    const line = { name: 'Thing', qty: 1, enc: '', bundled: false, carry: 'stowed' as const, location: '', type: 'things' };
    render(<GearCard line={line} index={0} columns={lineColumns(shown, line)!} itemsShown={shown} lines={[line]} onLine={vi.fn()} onRemove={vi.fn()} onClose={vi.fn()} />);
    for (const [key, label] of Object.entries(ON_CARD)) expect(screen.queryByLabelText(label), key).toBeTruthy();
    // ITEMS NEEDED's box is the one that finds them.
    const missing = KINDS.filter((kind) => !screen.queryByLabelText(`Item 1 ${kind.toUpperCase()}`) && !screen.queryByLabelText(`Item 1 ${kind.toUpperCase()}: add an item it needs`));
    expect(missing.sort()).toEqual(Object.keys(BUILDER_ONLY_KINDS).sort());
  });
});
