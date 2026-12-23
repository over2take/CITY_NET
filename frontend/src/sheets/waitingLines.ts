// APPLY and DISMISS on a waiting hit's own line in the dice tray (8w1; approved mockup docs/mockups/waiting-hits-quicker.html,
// answer 1 A). A line a hit waits under says which roll it is (`rollId`); the server says which of those this person may apply
// (sockets waitingOnLines), and APPLY and DISMISS go through waitingHitAct as the token's HEALTH does. Pure; the hook
// (hooks/useWaitingLines.ts) asks, WaitingApply.tsx draws.

/**
 * One line this person may apply the hit under, as the server answers. A hit with a SAVE (9d6c3b; approved mockup
 * save-spell-target): its words, and what ALL and HALF would take where its numbers are shown (null where kept from them).
 */
export interface WaitingLine { rollId: number; hitId: number; locationId: number; save?: string; taken?: number | null; halfTaken?: number | null }

/** What was done from the tray: the words said under the line after. HALF (9d6c3b): a SAVE made. */
export type LineDone = 'apply' | 'half' | 'dismiss';

/** The roll a line says a hit waits under, or null. */
export const rollIdOf = (line: unknown): number | null => {
  const id = line && typeof line === 'object' ? (line as { rollId?: unknown }).rollId : null;
  return Number.isInteger(id) && (id as number) > 0 ? id as number : null;
};

/** The rolls to ask about: each once, in the lines' order. */
export const rollIdsOf = (lines: unknown[]): number[] => [...new Set(lines.map(rollIdOf).filter((n): n is number => n !== null))];

/** The server's answer as a map by roll; anything not a line is left out. */
export const linesByRoll = (answer: unknown): Map<number, WaitingLine> => {
  const lines = answer && typeof answer === 'object' && Array.isArray((answer as { lines?: unknown }).lines) ? (answer as { lines: unknown[] }).lines : [];
  const out = new Map<number, WaitingLine>();
  for (const l of lines) {
    const w = l as Partial<WaitingLine>;
    if (l && typeof l === 'object' && [w.rollId, w.hitId, w.locationId].every((n) => Number.isInteger(n))) out.set(w.rollId!, w as WaitingLine);
  }
  return out;
};

/** The tokens the map's ! goes on (8w2; sockets waitingTokens), from the server's answer: whole numbers only. */
export const tokenIdsOf = (answer: unknown): Set<number> => {
  const ids = answer && typeof answer === 'object' && Array.isArray((answer as { ids?: unknown }).ids) ? (answer as { ids: unknown[] }).ids : [];
  return new Set(ids.filter((n): n is number => Number.isInteger(n)));
};

/** Under a line once done from the tray (as the token's HEALTH says APPLIED BY and DISMISSED BY); a SAVE's in its own words. */
export const doneWords = (done: LineDone, save = false) => (done === 'half' ? 'SAVED: HALF · APPLIED'
  : done === 'apply' ? (save ? 'ALL · APPLIED' : 'APPLIED') : (save ? 'SAVED: NONE' : 'DISMISSED'));

/** A SAVE's three, as the tray and HEALTH label them: ALL and HALF with what they would take where it is known. */
export const saveLabels = (taken: number | null | undefined, halfTaken: number | null | undefined) => ({
  all: Number.isInteger(taken) ? `ALL · ${taken}` : 'ALL',
  half: Number.isInteger(halfTaken) ? `HALF · ${halfTaken}` : 'HALF',
  none: 'NONE',
});
