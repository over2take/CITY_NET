// TRY IT's sheet (8t2a; approved mockup docs/mockups/try-it-catch-up.html, 2026-12-02): SHEET.EXE's own actions, each
// made into what the server's try route asks (backend systemBuilder/trySheet.js), so TRY IT hands SheetRenderer the very
// props the players' sheet gets and the draft plays as the table would, nothing saved. The hook is hooks/useTrySheet.ts.

import type { RollPick } from './types';
import type { Definition, TrySheetAction, TriedSheet } from './systemsApi';
import { itemList } from './items';
import type { CountAnswer, CountKind } from './gearTypes';
import type { PretendToken } from './tryIt';

/** A stat's ROLL, with the luck set aside and the roll and changes picked, as the socket's requestSheetRoll gets it. */
export const rollAction = (fieldId: string, luck?: number, pick?: RollPick): TrySheetAction => ({
  act: 'roll', fieldId, ...(luck ? { luck } : {}), ...(pick ? { rollId: pick.rollId, changes: pick.changes } : {}),
});

/** A gear line's DAMAGE or DICE rolled, by the line's place and the column's id. */
export const gearAction = (line: number, column: string): TrySheetAction => ({ act: 'gear', line, column });

/** FIRE or RELOAD on a line's COUNT, from the line named once asked. */
export const countAction = (line: number, column: string, kind: CountKind, from?: number): TrySheetAction => ({
  act: 'count', kind, line, column, ...(from !== undefined ? { from } : {}),
});

/** THE GM'S HAND's GIVE AN ITEM (8t2a): one of the draft's items by its id, or every one of them (ADD EVERY ITEM) with none. */
export const giveAction = (item: string | null): TrySheetAction => (item === null ? { act: 'give', every: true } : { act: 'give', item });

/** The draft's items GIVE AN ITEM offers, by name: [{ id, label }], each labelled by its name or else its id. */
export const givableItems = (def: Definition): { id: string; label: string }[] => itemList(def).map((i) => ({ id: i.id, label: i.label.trim() || i.id }));

/** What a picks, level, item, spend or improve socket would get, as TRY IT asks it. */
export const sheetAction = (act: 'choices' | 'level' | 'item' | 'spend' | 'improve', action: object): TrySheetAction => ({ ...action, act });

/** What a FIRE or RELOAD tried says back to its line, as the socket's answer would: a refusal in words, or none at all. */
export const countAnswerOf = (tried: TriedSheet | null, error: string | null): CountAnswer | null => {
  if (error) return { ok: false, error };
  if (!tried) return null;
  return tried.ok ? { ok: true, now: tried.now ?? 0, most: tried.most ?? 0 } : { ok: false, ask: tried.ask };
};

/** One line of the TRY IT LOG (8t2b): who or what did it (HEALTH, REST, THE GM), and what happened. Rolls go to the tray. */
export interface Logged { what: string; text: string }
/** The most lines the TRY IT LOG keeps, the newest last. */
export const MOST_LOGGED = 30;
export const withLogged = (log: Logged[], what: string, text: string): Logged[] => [...log, { what, text }].slice(-MOST_LOGGED);

/** What TRY IT's sheet shows: the character, its pretend token's health over it, and what health wrote on its sheet. */
export const shownData = (sheet: Record<string, unknown>, token: PretendToken, healthSheet: Record<string, unknown>): Record<string, unknown> => ({
  ...sheet, hp: token.current, hp_max: token.max, ...healthSheet,
});
