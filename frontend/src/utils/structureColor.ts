/**
 * The colors the first building styles gave their details: red crates, white balconies, blue windows, gray lots. A city
 * is drawn in its theme's color or its districts' (the owner, 2026-12-26), so these are no longer drawn, on saved maps too.
 * The buildings keep them as they are saved. Trees are the one thing with a green of their own.
 */
const OLD_DETAILS: ReadonlySet<string> = new Set([
  'var(--danger)', '#00e5ff', '#00ffff', '#1a5925', '#222', '#242528', '#333', '#3355aa', '#3355cc', '#33aa33', '#33cc55', '#3d3e42', '#3f2b24',
  '#4d4f53', '#4f5259', '#524337', '#555', '#555555', '#666', '#888', '#8b5a2b', '#8d5b4c', '#a3a3a3', '#aaa', '#cc3333', '#d1d5db', '#ddaa22', '#ff00aa', '#ffffff',
]);

/** What a part of a structure is drawn in: a color of its own, else its district's, else the theme's. '#00ff00' is what every row without a color is saved with. */
export const structureColor = (color: string | null | undefined, district: string | null | undefined, primary: string): string =>
  color && color !== '#00ff00' && !OLD_DETAILS.has(color.toLowerCase()) ? color : district || primary;
