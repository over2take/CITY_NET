// ROLL AGAIN, or a die added, on one's own last roll after seeing it (2026-12-29; approved mockup docs/mockups/spells-attacks-rerolls.html, part
// 14, answer 6A): what the server says a line offers its roller (backend systemBuilder/rollOffers.js), told to them alone, and which line's
// still stands: their last roll's, until they roll something else. Pure; hooks/useRollOffers.ts asks, components/RollOffers.tsx draws.

/** One a line offers: the feature, what it does, and how many of its uses are left. */
export interface Offer { feature: string; label: string; does: 'again' | 'die'; add?: string; left: number }
export interface LineOffer { id: number; offers: Offer[] }

const offerOn = (line: unknown): LineOffer | null => {
  const o = line && typeof line === 'object' ? (line as { offer?: unknown }).offer : null;
  return o && typeof o === 'object' && Number.isInteger((o as LineOffer).id) && Array.isArray((o as LineOffer).offers) ? o as LineOffer : null;
};

/** What may be done now, of the tray's lines, the newest last: the last line's that offers something, unless its roller rolled since. */
export const offerNow = (lines: unknown[]): LineOffer | null => {
  let at = lines.length - 1;
  while (at >= 0 && !offerOn(lines[at])) at -= 1;
  if (at < 0) return null;
  const who = (lines[at] as { account?: unknown }).account;
  const since = lines.slice(at + 1).some((l) => { const r = l as { account?: unknown; quiet?: unknown } | null; return !!r && r.account === who && r.quiet !== true; });
  return since ? null : offerOn(lines[at]);
};

/** Its button: "STUBBORN: ROLL AGAIN · 1 LEFT", or "GUIDED: ADD 1d8 · 2 LEFT". */
export const offerWords = (o: Offer): string => `${o.label.toUpperCase()}: ${o.does === 'die' ? `ADD ${o.add ?? 'A DIE'}` : 'ROLL AGAIN'} · ${o.left} LEFT`;
