// The GAME tab's pages (approved mockup docs/mockups/game-tab.html, 2026-12-30): PLAY for what the GM presses during a session, the rest for
// setting the table up.

export type GamePage = 'PLAY' | 'RULES' | 'MONEY' | 'TABLE';

/** The pages this game has something on: no MONEY without shops, a bank or a catalogue. */
export const gamePages = (money: boolean): GamePage[] => (money ? ['PLAY', 'RULES', 'MONEY', 'TABLE'] : ['PLAY', 'RULES', 'TABLE']);

const KEPT = 'citynet:gamePage';
/** The page this browser was on last, PLAY for one that never chose or can't say. */
export const keptPage = (): GamePage => {
  try { return gamePages(true).find((p) => p === window.localStorage.getItem(KEPT)) ?? 'PLAY'; } catch { return 'PLAY'; }
};
export const keepPage = (page: GamePage) => {
  try { window.localStorage.setItem(KEPT, page); } catch { /* a private window: for now only */ }
};
