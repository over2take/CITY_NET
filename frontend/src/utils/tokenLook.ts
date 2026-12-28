// How this person's map draws tokens: the table's TOKEN_STYLE, their own TOKEN ANIMATION and the theme's background, for a ring's dark shades.

export interface TokenLook { photo: boolean; moving: boolean; background: string }
/** As every map was before there were photo tokens. */
export const RHOMBUS_LOOK: TokenLook = { photo: false, moving: true, background: '#000000' };

/** Whether SHADOW is on for an NPC: players don't see its face, and the GM's map has a mark on it (utils/photoToken.ts, drawHidden). */
export const shadowed = (npc: { portrait_shadow_filter?: number | null }) => Number(npc.portrait_shadow_filter ?? 0) !== 0;
