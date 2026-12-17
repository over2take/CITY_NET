import type { Definition } from './systemsApi';

// The RULE LIBRARY's KINDS OF ACTION card and what a thing TAKES, as logic (approved mockup docs/mockups/actions-tab.html, 2026-12-16,
// all A): what a game's `action_kinds` says (backend systemBuilder/actionKinds.js, which these mirror), and the definition with one
// thing changed. Off in every game until switched on; off again, the kinds and every TAKES are kept, and shown nowhere.

/** How many of a kind a character has A TURN, a number or a formula (unsaid, 1), and when it COMES BACK (unsaid, their own turn). */
export interface ActionKind { id: string; label: string; count?: string; back?: 'round' }
/** What using something TAKES: a kind, or several of it. An item may say 'none', where its type takes one. */
export type Takes = string | { kind: string; count: number };

/** Mirrors LIMITS in backend/systemBuilder/actionKinds.js. */
export const LIMITS = { kinds: 10, label: 20, count: 200, takes: 20 };
export const NONE = 'none';
/** What the card starts with. */
export const START: ActionKind[] = [{ id: 'action', label: 'ACTION' }, { id: 'bonus_action', label: 'BONUS ACTION' }, { id: 'reaction', label: 'REACTION' }];
export const BACKS = [{ id: 'turn', label: 'START OF THEIR TURN' }, { id: 'round', label: 'START OF THE ROUND' }] as const;

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

const section = (def: Definition): Obj => (isObject(def.action_kinds) ? def.action_kinds : {});
/** Whether the rule is on: the section written and not switched off. */
export const kindsOn = (def: Definition): boolean => isObject(def.action_kinds) && def.action_kinds.on !== false;
/** The game's kinds, on or off, in the GM's order. */
export const kindList = (def: Definition): ActionKind[] => list(section(def).list).filter((k): k is Obj => isObject(k) && typeof k.id === 'string')
  .map((k) => ({ ...k, label: typeof k.label === 'string' ? k.label : '' }) as ActionKind);
/** The kinds a TAKES can be set to: none while the rule is off, so nothing asks. */
export const kindsOffered = (def: Definition): ActionKind[] => (kindsOn(def) ? kindList(def) : []);
export const kindName = (k: ActionKind): string => (k.label.trim() || k.id).toUpperCase();

const withList = (def: Definition, kinds: ActionKind[]): Definition => ({ ...def, action_kinds: { ...section(def), list: kinds } });

/** The card's switch: on, the kinds it had or the three it starts with; off keeps them. */
export const withKindsOn = (def: Definition, on: boolean): Definition => {
  const next: Obj = { ...section(def), list: Array.isArray(section(def).list) ? section(def).list : START.map((k) => ({ ...k })) };
  if (on) delete next.on; else next.on = false;
  return { ...def, action_kinds: next };
};

/** One more kind, named to be renamed; the definition as it is at the most there can be. */
export const withNewKind = (def: Definition): Definition => {
  const kinds = kindList(def);
  if (kinds.length >= LIMITS.kinds) return def;
  const free = (n: number): number => (kinds.some((k) => k.id === `kind_${n}` || kindName(k) === `KIND ${n}`) ? free(n + 1) : n);
  const n = free(kinds.length + 1);
  return withList(def, [...kinds, { id: `kind_${n}`, label: `KIND ${n}` }]);
};

/** A kind's name, how many A TURN or when it COMES BACK changed; its id stays. One a turn, and their own turn, store nothing. */
export const withKind = (def: Definition, id: string, patch: { label?: string; count?: string; back?: 'turn' | 'round' }): Definition =>
  withList(def, kindList(def).map((k) => {
    if (k.id !== id) return k;
    const next: Obj = { ...k, ...patch };
    if (next.count === '1') delete next.count;
    if (next.back === 'turn') delete next.back;
    return next as unknown as ActionKind;
  }));

const kindOf = (takes: unknown): unknown => (isObject(takes) ? takes.kind : takes);
/** A thing and its features, each with what they take put through `change`: undefined, nothing said. */
const thingWith = (thing: unknown, change: (takes: unknown) => unknown): unknown => {
  if (!isObject(thing)) return thing;
  const next: Obj = { ...thing };
  if (next.takes !== undefined) { const to = change(next.takes); if (to === undefined) delete next.takes; else next.takes = to; }
  if (Array.isArray(next.features)) next.features = next.features.map((f) => thingWith(f, change));
  return next;
};
/** Every TAKES in the game put through `change`: the item types', the items', their features' and the choices' features'. */
const withEveryTakes = (def: Definition, change: (takes: unknown) => unknown): Definition => {
  const next: Definition = { ...def };
  const each = (v: unknown) => (Array.isArray(v) ? v.map((x) => thingWith(x, change)) : v);
  if (isObject(def.items)) next.items = { ...def.items, ...(def.items.types ? { types: each(def.items.types) } : {}), ...(def.items.list ? { list: each(def.items.list) } : {}) };
  if (Array.isArray(def.choices)) next.choices = def.choices.map((c) => (isObject(c) && c.options ? { ...c, options: each(c.options) } : c));
  return next;
};

/** How many things take a kind, for its delete to say. */
export const takersOf = (def: Definition, id: string): number => {
  let n = 0;
  withEveryTakes(def, (takes) => { if (kindOf(takes) === id) n += 1; return takes; });
  return n;
};
/** A kind gone, and what took it saying nothing. */
export const withoutKind = (def: Definition, id: string): Definition =>
  withList(withEveryTakes(def, (takes) => (kindOf(takes) === id ? undefined : takes)), kindList(def).filter((k) => k.id !== id));

/** A TAKES in two parts: the kind ('' for nothing said) and how many of it. */
export const takesParts = (takes: Takes | undefined): { kind: string; count: number } =>
  (takes === undefined ? { kind: '', count: 1 } : typeof takes === 'string' ? { kind: takes, count: 1 } : takes);
/** A TAKES from its parts, as it is stored: one of a kind is its name alone. */
export const takesFrom = (kind: string, count: number): Takes | undefined => (!kind ? undefined : count > 1 && kind !== NONE ? { kind, count } : kind);

/** A TAKES in words: ACTION, ACTION x2, NONE; '' for nothing said. Also as a file says it (backend actionKinds.js takesSaid). */
export const takesWords = (def: Definition, takes: Takes | undefined): string => {
  const { kind, count } = takesParts(takes);
  if (!kind) return '';
  if (kind === NONE) return 'NONE';
  const found = kindList(def).find((k) => k.id === kind);
  return `${found ? found.label.trim() || kind : kind}${count > 1 ? ` x${count}` : ''}`;
};

// ─── IN A FILE ──────────────────────────────────────────────────────────────

/** The TAKES column of a file, as the server reads it: in a game with kinds, where no column of the type (`names`) has the name. */
export const takesHeads = (def: Definition, names: string[] = []): string[] => (kindList(def).length && !names.some((n) => n.trim().toLowerCase() === 'takes') ? ['takes'] : []);
/** The game's first kind as a file says it, for an example's made-up rows. */
export const firstKind = (def: Definition): string => takesWords(def, kindList(def)[0]?.id);
/** The file's note on it. */
export const takesNote = (def: Definition): string[] => {
  const names = kindList(def).map((k) => takesWords(def, k.id));
  return names.length ? [`# takes is what using it takes of a turn: ${names.join(', ')}, several like ${names[0]} x2, or NONE. Empty leaves it as it is; - clears it.`] : [];
};
