// A token's conditions in the windows (4e2b1; approved mockup docs/mockups/builder-conditions.html,
// 2026-10-09). The token list carries which conditions a token has ([{ id }], with `left` for the
// GM); the running game's list (GET /api/systems/conditions/:system) says what each one is; and
// whoever may change them is also sent the rounds left and modifiers over the socket
// (requestTokenConditions). Pure: the HEALTH folder and the stream overlay draw what this gives.
// The server checks and stores (backend/tokens/conditions.js).

/**
 * A condition's modifier as the server sends it: a number or formula text (8a5e1), and its way, ADD where unsaid.
 */
export interface TokenModifier { target: string; amount: number | string; way?: 'least' | 'times' | 'set' | 'most'; /** What it changes in the game's words (8d3a). */ label?: string }

/** One of the running game's conditions, as the server describes it (systemBuilder/conditions.js conditionsOf). */
export interface GameCondition {
  id: string;
  name: string;
  short: string;
  icon: string;
  /** A drawing on the pad (8b1b), drawn instead of the icon. */
  drawn?: string[];
  description: string;
  ends: 'removed' | 'rounds' | 'rest' | 'next_turn' | 'number';
  rounds?: number;
  /** Its NUMBER (8d1a), where it ends when that reaches 0: THE MOST, and words AT EACH NUMBER. */
  number?: { most: number; start?: number; steps?: string[] };
  /** The kinds of action it stops while on (2026-12-17): every one, or some by id. */
  stops?: 'all' | string[];
  modifiers: TokenModifier[];
  standard: boolean;
}
/** One condition on a token, as stored or sent: its id, the rounds it has left where known, and its number (8d3a). */
export interface OnToken { id: string; left?: number; value?: number; modifiers?: TokenModifier[] }
/** A condition on a token, whole: what it is, with its rounds left and modifiers where this viewer may see them. */
export interface Shown { condition: GameCondition; left?: number; value?: number; modifiers: TokenModifier[] }

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** A token's conditions from the token list's column, whatever it holds: never a throw. */
export const parseOnToken = (raw: unknown): OnToken[] => {
  let list: unknown;
  try { list = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return []; }
  if (!Array.isArray(list)) return [];
  return list
    .filter((c): c is Record<string, unknown> => isObject(c) && typeof c.id === 'string')
    .map((c) => ({
      id: c.id as string,
      ...(Number.isInteger(c.left) && (c.left as number) > 0 ? { left: c.left as number } : {}),
      // Its number (8d3a), a whole number above 0, as the server keeps it.
      ...(Number.isInteger(c.value) && (c.value as number) > 0 ? { value: c.value as number } : {}),
    }));
};

/**
 * What to draw: each condition on the token that the game has, in the token's order, with the
 * rounds left and modifiers from `detail` (the socket's answer) where this viewer was sent them.
 * One the game no longer has (a custom system turned it off) isn't drawn.
 */
export const shownConditions = (onToken: OnToken[], game: GameCondition[], detail?: OnToken[] | null): Shown[] => {
  const byId = new Map(game.map((c) => [c.id, c]));
  const detailed = new Map((detail ?? []).map((d) => [d.id, d]));
  return onToken.flatMap((t) => {
    const condition = byId.get(t.id);
    if (!condition) return [];
    const d = detailed.get(t.id);
    const left = d ? d.left : t.left;
    const value = d?.value ?? t.value;
    return [{ condition, ...(Number.isInteger(left) ? { left } : {}), ...(condition.number && Number.isInteger(value) ? { value } : {}), modifiers: d?.modifiers ?? [] }];
  });
};

/** Each condition on the token as it is sent back: its id, with the rounds it has left and its number (8d3b) where known. */
const keptAs = (onToken: OnToken[], detail: OnToken[] | null | undefined) => {
  const known = new Map((detail ?? onToken).map((d) => [d.id, d]));
  return (t: OnToken): OnToken => {
    const d = known.get(t.id);
    const left = d ? d.left : t.left;
    const value = d?.value ?? t.value;
    return { id: t.id, ...(Number.isInteger(left) ? { left } : {}), ...(Number.isInteger(value) ? { value } : {}) };
  };
};

/**
 * The list to send when one is put on: every condition already there with the rounds it has left and its number
 * (so putting one on never resets another's), then the new one, starting at its own rounds, or at `value` (8d3b: how many).
 */
export const withPutOn = (onToken: OnToken[], detail: OnToken[] | null | undefined, id: string, value?: number): OnToken[] => [
  ...onToken.filter((t) => t.id !== id).map(keptAs(onToken, detail)),
  value === undefined ? { id } : { id, value },
];

/** The list to send when one's number is changed (8d3b, − and +): 0 takes it off, as the server does. */
export const withValue = (onToken: OnToken[], detail: OnToken[] | null | undefined, id: string, value: number): OnToken[] =>
  onToken.map(keptAs(onToken, detail)).map((t) => (t.id === id ? { ...t, value } : t));

/** The list to send when one is taken off, the rest keeping their rounds left. */
export const withTakenOff = (onToken: OnToken[], detail: OnToken[] | null | undefined, id: string): OnToken[] =>
  onToken.filter((t) => t.id !== id).map(keptAs(onToken, detail));

/** The game's conditions not on the token yet, to put on. */
export const notOnYet = (onToken: OnToken[], game: GameCondition[]) => game.filter((c) => !onToken.some((t) => t.id === c.id));

/** The builder's words for a modifier's way, said before formula text: "SPEED ADD −5 × @value". */
const WAY_WORDS = { add: 'ADD', least: 'AT LEAST', times: 'TIMES', set: 'SET TO', most: 'AT MOST' } as const;

/**
 * A modifier as the HEALTH folder says it, with its way as the sheet says it (choicesShown.ts conditionWords): "ALL ROLLS −1",
 * "STR +2", "SPEED ×0.5", "SPEED to 0", "CARRY at most 40"; formula text as written, after the way's word, its * as ×.
 */
export const modifierText = (m: TokenModifier, value?: number) => {
  // What it changes in the game's words where sent (8d3a), else its id as words.
  const target = m.target === 'all_rolls' ? 'ALL ROLLS' : (m.label ?? m.target.replace(/_/g, ' ')).toUpperCase();
  if (typeof m.amount === 'string') {
    // Its condition's number put in for @value (8d3a): "SPEED ADD −5 × 2".
    const text = value === undefined ? m.amount : m.amount.replace(/@value\b/g, String(value));
    return `${target} ${WAY_WORDS[m.way ?? 'add']} ${text.trim().replace(/\s*\*\s*/g, ' × ').replace(/^-/, '−')}`;
  }
  const n = Math.round(m.amount * 100) / 100;
  const how = m.way === 'times' ? `×${n}` : m.way === 'set' ? `to ${n}` : m.way === 'most' ? `at most ${n}` : m.way === 'least' ? `at least ${n}` : `${n >= 0 ? '+' : '−'}${Math.abs(n)}`;
  return `${target} ${how}`;
};

/** How many condition icons a token draws on the map before the rest become +N (4e2b2). */
export const MAP_ICONS = 4;

/**
 * What a token draws on the map: its first conditions' icons, and how many more there are with
 * their names, for the +N to list when pointed at. Everyone sees these, as with the HEALTH folder.
 */
export const mapIcons = (shown: Shown[], max = MAP_ICONS) => ({
  // Each with its number (8d3a), drawn on its icon.
  icons: shown.slice(0, max).map((s): GameCondition & { value?: number } => (s.value === undefined ? s.condition : { ...s.condition, value: s.value })),
  more: Math.max(0, shown.length - max),
  moreNames: shown.slice(max).map((s) => s.condition.name),
});

/** A condition's name with its number (8d3a): "EXHAUSTION 2", or the name alone. */
export const withNumber = (name: string, value?: number) => (value === undefined ? name : `${name} ${value}`);

/** The words AT EACH NUMBER for its number (8d3a): "At 2: Speed halved.", or null where none are written for it. */
export const stepWords = (s: Shown): string | null => {
  const words = s.value !== undefined ? s.condition.number?.steps?.[s.value - 1]?.trim() : '';
  return words ? `At ${s.value}: ${words}` : null;
};

/** Rounds left as the chip says it. */
export const roundsText = (left: number) => `${left} ROUND${left === 1 ? '' : 'S'} LEFT`;

/**
 * How many of the sheet's condition chips fit (8a6c; approved mockup docs/mockups/sheet-condition-row.html, 2026-11-19, A, the
 * user: "max 2 rows then +N"): chips `widths` wide laid left to right in a row `room` wide, `gap` apart, starting a new line
 * when the next won't fit. All of them where they take `lines` lines or fewer; else as many as fit with a "+N" chip,
 * `more(n)` wide, in the last place. A chip wider than the row has a line to itself.
 */
export const chipsThatFit = (widths: number[], room: number, gap: number, more: (n: number) => number, lines = 2): number => {
  const linesFor = (ws: number[]) => {
    let used = 0;
    let at = 0;
    for (const w of ws) {
      if (used === 0 || at + gap + w > room) { used += 1; at = w; } else at += gap + w;
    }
    return used;
  };
  if (linesFor(widths) <= lines) return widths.length;
  for (let keep = widths.length - 1; keep > 0; keep--) {
    if (linesFor([...widths.slice(0, keep), more(widths.length - keep)]) <= lines) return keep;
  }
  return 0;
};
