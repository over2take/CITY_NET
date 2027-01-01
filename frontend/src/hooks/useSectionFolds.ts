import { useState } from 'react';

// Which of a sheet's sections are closed (the user, 2026-12-09: on the CHARACTER tab "it doesn't seem to remember what
// sections I collapsed and they reopen when I open the tab again"). Kept in this browser, for this viewer, by game, as
// GEAR's bands are (useGearBands): a section's id means the same thing in every sheet of one game. Where it can't be kept,
// every section open, as before.

const KEY = 'city.sheetSectionsShut';

type Kept = Record<string, string[]>;
const readAll = (): Kept => {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return kept && typeof kept === 'object' && !Array.isArray(kept) ? kept as Kept : {};
  } catch { return {}; }
};

/** What is kept closed for one game. No game: nothing was kept for it (none is written), so nothing read. */
const readFor = (game: string | null): Set<string> => {
  const ids = readAll()[game ?? ''];
  return new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []);
};

/**
 * The closed sections of one game's sheets (`game`, the template's id; and with ` · choices`, CHOICES' lists, 2026-12-09), and a
 * section's head clicked. No game (the creator's single list): folded for now, never kept.
 */
export const useSectionFolds = (game: string | null) => {
  const [shut, setShut] = useState(() => readFor(game));
  // Its own game's once that is known: the CHARACTER_SHEET tab draws the plain sheet first, then the game's, so a refresh read the
  // plain one's and opened everything (found 2026-12-16). Worked out while drawing, as a change of props.
  const [of, setOf] = useState(game);
  if (of !== game) { setOf(game); setShut(readFor(game)); }
  const toggle = (id: string) => {
    const next = new Set(shut);
    if (next.has(id)) next.delete(id); else next.add(id);
    setShut(next);
    if (game === null) return;
    try { localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [game]: [...next] })); } catch { /* not kept: closed or open for now */ }
  };
  return { shut, toggle };
};
