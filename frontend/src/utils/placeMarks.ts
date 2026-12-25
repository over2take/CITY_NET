import type { ThemeColors } from '../theme/themes';

// How the map shows that a place, a building or a bridge, has something about it to know.

/** The purple of a place with a name or something written about it. */
const NAMED = '#8800ff';

const said = (text?: string | null) => !!text && text.trim() !== '';

/** Someone wrote about it, or who is there. Its photo and the GM's notes don't count: nobody should see from the map that there are any. */
export const isDescribed = (place: { description?: string | null; npcs?: string | null }) => said(place.description) || said(place.npcs);

/** The color that sets a place apart: danger before the star, and both before the purple of one that's `known`. Undefined for its own color. */
export const markColor = (
  place: { isDanger?: unknown; isFavorite?: unknown }, known: boolean, theme: Pick<ThemeColors, 'danger' | 'friendly'>,
): string | undefined => (place.isDanger ? theme.danger : place.isFavorite ? theme.friendly : known ? NAMED : undefined);
