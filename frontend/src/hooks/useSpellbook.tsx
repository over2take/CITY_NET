import { useState } from 'react';
import { createPortal } from 'react-dom';
import { SpellbookWindow, type BookEdit } from '../components/SpellbookWindow';
import { bookOf } from '../sheets/spellbook';
import type { ItemAction, ItemsShown, itemsWorkedOn } from '../sheets/gearItems';
import type { InventoryItem } from '../sheets/inventory';
import { themeRoot } from '../utils/themeRoot';

/**
 * SPELLBOOK.EXE (9d3d): every spell in the book, opened from SPELLBOOK ▸ on GEAR and on ACTIONS alike, and drawn outside the sheet
 * (`view`). With spells, or a casting pool and none yet (the user, 2026-12-09: "how do I open the spell book?").
 */
export function useSpellbook({ shown, items, worked, gm, readOnly, onItem, edit, pools, name }: {
  shown: ItemsShown | undefined;
  items: InventoryItem[];
  worked: ReturnType<typeof itemsWorkedOn>;
  gm: boolean;
  readOnly: boolean;
  onItem?: (action: ItemAction) => void;
  /** + SPELL and ✎ in it, for whoever may change the gear. */
  edit?: Omit<BookEdit, 'lines'>;
  /** How many casting pools the character has. */
  pools: number;
  /** Whose book it is, as the sheet names them. */
  name: unknown;
}) {
  const book = bookOf(shown, items, worked, { gm, readOnly });
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ x: 140, y: 90 });
  return {
    book,
    toggle: () => setOpen((o) => !o),
    view: open && (book.length > 0 || pools > 0) ? createPortal(
      <SpellbookWindow who={typeof name === 'string' ? name.trim() : ''} spells={book} shown={shown} worked={worked} gm={gm} onItem={onItem} edit={edit && { ...edit, lines: items }}
        pos={pos} setPos={setPos} onClose={() => setOpen(false)} />,
      themeRoot(),
    ) : null,
  };
}
