// A word said over one token on the map for a moment (CRITICAL, when a critical hit lands): put there by what plays the attack
// (components/AttackAnimations.tsx), drawn with the token's own tags, above its conditions and name (Rhombuses.tsx TokenTags), so it is
// never over the token or them.

/** How long a word stays. */
export const SAID_MS = 2500;

const said = new Map<number, { word: string; timer: ReturnType<typeof setTimeout> }>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((tell) => tell());

/** Say `word` over a token; said again, it stays its whole time from then. */
export const sayOver = (tokenId: number, word: string) => {
  const last = said.get(tokenId);
  if (last) clearTimeout(last.timer);
  said.set(tokenId, { word, timer: setTimeout(() => { said.delete(tokenId); changed(); }, SAID_MS) });
  changed();
};
/** What is said over a token now, or null. */
export const saidOver = (tokenId: number): string | null => said.get(tokenId)?.word ?? null;
export const onSaid = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; };
