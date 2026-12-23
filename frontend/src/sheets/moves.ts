import type { Definition } from './systemsApi';
import { kindList, type Takes } from './actionKinds';

// The RULE LIBRARY's MOVES card as logic (approved mockup docs/mockups/actions-tab.html, section 3, 2026-12-16): what anyone can do without
// a weapon or a spell, words to read, each with the kind of action it TAKES (backend systemBuilder/moves.js, which this mirrors). Off in
// every game until switched on; off again, kept.

export interface Move { id: string; label: string; text?: string; takes?: Takes }

/** Mirrors LIMITS in backend/systemBuilder/moves.js. */
export const LIMITS = { moves: 30, label: 40, text: 1000 };

/** A fantasy game's, in plain words to change: each takes an ACTION in a game whose kinds have one. */
export const FANTASY: { label: string; text: string }[] = [
  { label: 'DASH', text: 'Move your speed again this turn.' },
  { label: 'DISENGAGE', text: 'Step away from a fight: nobody gets a strike at you as you leave this turn.' },
  { label: 'DODGE', text: 'Until your next turn, anyone attacking you rolls twice and keeps the worse.' },
  { label: 'HELP', text: 'Help someone: they roll their next check, or their next attack on a foe beside you, twice and keep the better.' },
  { label: 'HIDE', text: 'Slip out of sight. The GM says what to roll, and who might notice.' },
  { label: 'READY', text: 'Say what you are waiting for, and what you do when it happens.' },
  { label: 'SEARCH', text: 'Look for something, or someone. The GM says what to roll.' },
];

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

const section = (def: Definition): Obj => (isObject(def.moves) ? def.moves : {});
/** Whether the card is on: the section written and not switched off. */
export const movesOn = (def: Definition): boolean => isObject(def.moves) && def.moves.on !== false;
/** The game's moves, on or off, in the GM's order. */
export const moveList = (def: Definition): Move[] => (Array.isArray(section(def).list) ? section(def).list as unknown[] : [])
  .filter((m): m is Obj => isObject(m) && typeof m.id === 'string').map((m) => ({ ...m, label: typeof m.label === 'string' ? m.label : '' }) as Move);

const withList = (def: Definition, list: Move[]): Definition => ({ ...def, moves: { ...section(def), list } });

/** The card's switch: on, the moves it had; off keeps them. */
export const withMovesOn = (def: Definition, on: boolean): Definition => {
  const next: Obj = { ...section(def), list: moveList(def) };
  if (on) delete next.on; else next.on = false;
  return { ...def, moves: next };
};

/** An id of its own, from a name. */
const idOf = (label: string, taken: Move[]): string => {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '') || 'move';
  const free = (n: number): string => { const id = n > 1 ? `${base}_${n}` : base; return taken.some((m) => m.id === id) ? free(n + 1) : id; };
  return free(1);
};

/** One more move, named to be renamed; the definition as it is at the most there can be. */
export const withNewMove = (def: Definition): Definition => {
  const moves = moveList(def);
  return moves.length >= LIMITS.moves ? def : withList(def, [...moves, { id: idOf('new move', moves), label: 'NEW MOVE' }]);
};

const named = (moves: Move[], label: string) => moves.some((m) => m.label.trim().toUpperCase() === label);
/** Whether every one of the preset's moves is here, by name. */
export const hasFantasy = (def: Definition): boolean => FANTASY.every((f) => named(moveList(def), f.label));
/** The preset's moves the game hasn't got by name, after its own; nothing of the GM's changed. */
export const withFantasy = (def: Definition): Definition => {
  const action = kindList(def).find((k) => k.id === 'action');
  return withList(def, FANTASY.reduce((moves, f) => (named(moves, f.label) || moves.length >= LIMITS.moves ? moves
    : [...moves, { id: idOf(f.label, moves), ...f, ...(action ? { takes: action.id } : {}) }]), moveList(def)));
};

/** A move's name, words or what it TAKES changed; its id stays. No words, or nothing taken, store nothing. */
export const withMove = (def: Definition, id: string, patch: { label?: string; text?: string; takes?: Takes }): Definition =>
  withList(def, moveList(def).map((m) => {
    if (m.id !== id) return m;
    const next = { ...m, ...patch };
    if (!next.text?.trim()) delete next.text;
    if (next.takes === undefined) delete next.takes;
    return next;
  }));
export const withoutMove = (def: Definition, id: string): Definition => withList(def, moveList(def).filter((m) => m.id !== id));
