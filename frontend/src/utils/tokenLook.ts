// How this person's map draws tokens: the table's TOKEN_STYLE, their own TOKEN ANIMATION and the theme's background, for a ring's dark shades.

export interface TokenLook { photo: boolean; moving: boolean; background: string }
/** As every map was before there were photo tokens. */
export const RHOMBUS_LOOK: TokenLook = { photo: false, moving: true, background: '#000000' };
