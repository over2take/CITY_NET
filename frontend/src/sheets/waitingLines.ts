// APPLY and DISMISS on a waiting hit's own line in the dice tray (8w1; approved mockup docs/mockups/waiting-hits-quicker.html,
// answer 1 A). A line a hit waits under says which roll it is (`rollId`); the server says which of those this person may apply
// (sockets waitingOnLines), and APPLY and DISMISS go through waitingHitAct as the token's HEALTH does. Pure; the hook
// (hooks/useWaitingLines.ts) asks, WaitingApply.tsx draws.

/** One line this person may apply the hit under, as the server answers. */
export interface WaitingLine { rollId: number; hitId: number; locationId: number }

/** What was done from the tray: the words said under the line after. */
export type LineDone = 'apply' | 'dismiss';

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

/** Under a line once done from the tray (as the token's HEALTH says APPLIED BY and DISMISSED BY). */
export const doneWords = (done: LineDone) => (done === 'apply' ? 'APPLIED' : 'DISMISSED');
