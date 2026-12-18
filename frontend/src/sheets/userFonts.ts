// Each person's own FONT (approved mockup docs/mockups/user-fonts.html, 2026-12-18: Q1 B, Q5 A): the theme's as today, three of the
// app's own, and the common fonts this computer has, found without asking the browser for its list. Kept on the account as the theme
// is (backend accounts/settings.js FONTS, the same ids). One rule draws every window's text in it (App.css .has-user-font); a font this
// computer hasn't falls back to the theme's. Pure.

export interface UserFont { id: string; label: string; stack: string; /** One of the computer's, offered only where it has it. */ computer?: true;
  /** Its own spacing kept, not the terminal's wide one (2026-12-18: wide letters spaced wider still crowded the health box). */ ownSpacing?: true }

/** The theme's font: the app as it is, nothing set. */
export const THEME_FONT = 'theme';
/** What a font falls back to: the theme's. */
const FALLBACK = 'var(--mono, monospace)';

const computer = (id: string, name: string): UserFont => ({ id, label: name, stack: `"${name}", ${FALLBACK}`, computer: true });

export const FONTS: UserFont[] = [
  { id: THEME_FONT, label: "THE THEME'S", stack: '' },
  { id: 'plain', label: 'PLAIN MONO', stack: `"Courier New", Courier, ${FALLBACK}` },
  { id: 'readable', label: 'READABLE', stack: 'Verdana, "Segoe UI", system-ui, sans-serif', ownSpacing: true },
  // Shipped with the app (@fontsource/opendyslexic, main.tsx), downloaded only once someone picks it.
  { id: 'dyslexic', label: 'DYSLEXIA FRIENDLY', stack: '"OpenDyslexic", Verdana, sans-serif', ownSpacing: true },
  computer('arial', 'Arial'), computer('verdana', 'Verdana'), computer('tahoma', 'Tahoma'), computer('trebuchet', 'Trebuchet MS'),
  computer('georgia', 'Georgia'), computer('times', 'Times New Roman'), computer('segoe', 'Segoe UI'), computer('calibri', 'Calibri'),
  computer('consolas', 'Consolas'), computer('lucida', 'Lucida Console'), computer('comic', 'Comic Sans MS'), computer('helvetica', 'Helvetica'),
];
export const FONT_IDS = FONTS.map((f) => f.id);

/** A font's CSS stack; '' for the theme's, and for one the app doesn't know. */
export const fontStack = (id: string | null | undefined): string => FONTS.find((f) => f.id === id)?.stack ?? '';

/**
 * Whether this computer has the font `name`: its letters, measured by `width`, come out unlike each generic family's alone. The usual
 * way to tell without the browser's list of fonts, which it keeps to itself.
 */
export const onThisComputer = (name: string, width: (family: string) => number): boolean =>
  ['monospace', 'serif', 'sans-serif'].some((generic) => width(`"${name}", ${generic}`) !== width(generic));

/**
 * What the FONT list offers: the app's own, then the computer's it has (`has`), each as `{ font, here }`. The one picked stays in the
 * list where this computer hasn't it, `here` false, so the list still says what is kept.
 */
export const fontsOffered = (has: (font: UserFont) => boolean, picked: string): { font: UserFont; here: boolean }[] =>
  FONTS.filter((f) => !f.computer || has(f) || f.id === picked).map((font) => ({ font, here: !font.computer || has(font) }));

/** The themed container's class and variable for a font: none for the theme's. */
export const fontOnContainer = (id: string | null | undefined): { className: string; style?: Record<string, string> } => {
  const stack = fontStack(id);
  const spacing = FONTS.find((f) => f.id === id)?.ownSpacing ? ' own-spacing' : '';
  return stack ? { className: ` has-user-font${spacing}`, style: { '--user-font': stack } } : { className: '' };
};
