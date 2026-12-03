// TRY IT's sheet (8t2a; approved mockup docs/mockups/try-it-catch-up.html, 2026-12-02): SHEET.EXE's own actions, each
// made into what the server's try route asks (backend systemBuilder/trySheet.js), so TRY IT hands SheetRenderer the very
// props the players' sheet gets and the draft plays as the table would, nothing saved. The hook is hooks/useTrySheet.ts.

import type { RollPick } from './types';
import type { Definition, TrySheetAction, TriedSheet } from './systemsApi';
import { itemList } from './items';
import { conditionsOf, modifierTargets, ALL_ROLLS, type Condition } from './conditions';
import { modifierText, type GameCondition, type OnToken } from './tokenConditions';
import { typeChoices, resistancesIn, rowWords, ALL, type Resistance } from './resistances';
import type { SheetToken, SheetTemplate } from './types';
import { advancesBy } from './levels';
import type { CountAnswer, CountKind } from './gearTypes';
import type { PretendToken } from './tryIt';

/** A stat's ROLL, with the luck set aside and the roll and changes picked, as the socket's requestSheetRoll gets it. */
export const rollAction = (fieldId: string, luck?: number, pick?: RollPick): TrySheetAction => ({
  act: 'roll', fieldId, ...(luck ? { luck } : {}), ...(pick ? { rollId: pick.rollId, changes: pick.changes } : {}),
});

/** A gear line's DAMAGE or DICE rolled, by the line's place and the column's id. */
export const gearAction = (line: number, column: string): TrySheetAction => ({ act: 'gear', line, column });

/** FIRE or RELOAD on a line's COUNT, from the line named once asked. */
export const countAction = (line: number, column: string, kind: CountKind, from?: number): TrySheetAction => ({
  act: 'count', kind, line, column, ...(from !== undefined ? { from } : {}),
});

/** THE GM'S HAND's GIVE AN ITEM (8t2a): one of the draft's items by its id, or every one of them (ADD EVERY ITEM) with none. */
export const giveAction = (item: string | null): TrySheetAction => (item === null ? { act: 'give', every: true } : { act: 'give', item });

/** The draft's items GIVE AN ITEM offers, by name: [{ id, label }], each labelled by its name or else its id. */
export const givableItems = (def: Definition): { id: string; label: string }[] => itemList(def).map((i) => ({ id: i.id, label: i.label.trim() || i.id }));

/** What a picks, level, item, spend or improve socket would get, as TRY IT asks it. */
export const sheetAction = (act: 'choices' | 'level' | 'item' | 'spend' | 'improve', action: object): TrySheetAction => ({ ...action, act });

/** What a FIRE or RELOAD tried says back to its line, as the socket's answer would: a refusal in words, or none at all. */
export const countAnswerOf = (tried: TriedSheet | null, error: string | null): CountAnswer | null => {
  if (error) return { ok: false, error };
  if (!tried) return null;
  return tried.ok ? { ok: true, now: tried.now ?? 0, most: tried.most ?? 0 } : { ok: false, ask: tried.ask };
};

/** A condition on TRY IT's character (8t3a): one of the draft's, with its number where it has one. */
export interface TryCondition { id: string; value?: number }

/** A number kept from 1 to the condition's most, as the table keeps a token's (backend tokens/conditions.js atMost). */
const keptNumber = (c: Condition, value: number | undefined): number | undefined => {
  if (!c.number) return undefined;
  const n = Number.isInteger(value) ? value as number : c.number.start ?? 1;
  return Math.min(c.number.most, Math.max(1, n));
};

/** THE GM'S HAND's PUT ON: the condition on at a number (its own where it has one, from 1 to its most), in place of one on. */
export const withTryPutOn = (def: Definition, on: TryCondition[], id: string, value?: number): TryCondition[] => {
  const c = conditionsOf(def).find((x) => x.id === id);
  if (!c) return on;
  const n = keptNumber(c, value);
  return [...on.filter((x) => x.id !== id), n === undefined ? { id } : { id, value: n }];
};

/** A condition's number changed by − or +, kept from 1 to its most; one without a number unchanged. */
export const withTryValue = (def: Definition, on: TryCondition[], id: string, value: number): TryCondition[] => {
  const c = conditionsOf(def).find((x) => x.id === id);
  return c && c.number ? on.map((x) => (x.id === id ? { id, value: keptNumber(c, value) } : x)) : on;
};

/** A condition taken off. */
export const withTryTakenOff = (on: TryCondition[], id: string): TryCondition[] => on.filter((x) => x.id !== id);

/**
 * A condition on as TRY IT shows it: its name, its number and most, what each modifier does at it, and `reminder` where it
 * changes a stat but isn't APPLIED, so the sheet's numbers don't move (ALL ROLLS always counts, on every roll).
 */
export interface TryConditionShown { id: string; name: string; value?: number; most?: number; words: string[]; reminder: boolean }
export const conditionsShown = (def: Definition, on: TryCondition[]): TryConditionShown[] => {
  const all = conditionsOf(def);
  const labels = new Map(modifierTargets(def).map((t) => [t.id, t.label]));
  return on.flatMap((x) => {
    const c = all.find((y) => y.id === x.id);
    if (!c) return [];
    const value = keptNumber(c, x.value);
    return [{
      id: c.id, name: c.name, ...(value === undefined ? {} : { value, most: c.number!.most }),
      reminder: c.applied !== true && c.modifiers.some((m) => m.target !== ALL_ROLLS),
      // ADD is a modifier's way unsaid, as the HEALTH folder's chips have it.
      words: c.modifiers.map((m) => modifierText({ target: m.target, amount: m.amount, ...(m.way && m.way !== 'add' ? { way: m.way } : {}), label: labels.get(m.target) }, value)),
    }];
  });
};

/** The draft's conditions not on the character yet, to PUT ON. */
export const notOnYet = (def: Definition, on: TryCondition[]): Condition[] => conditionsOf(def).filter((c) => !on.some((x) => x.id === c.id));

/**
 * The draft's conditions as the vitals strip's + CONDITION offers a running game's (8t3c; backend conditions.js conditionsOf,
 * as GET /api/systems/conditions/:system sends them): what each changes named in the game's words, ADD unsaid.
 */
export const gameConditionsOf = (def: Definition): GameCondition[] => {
  const labels = new Map(modifierTargets(def).map((t) => [t.id, t.label]));
  return conditionsOf(def).map((c) => ({
    id: c.id, name: c.name, short: c.short, icon: c.icon, ...(c.drawn ? { drawn: c.drawn } : {}), description: c.description, ends: c.ends,
    ...(c.rounds ? { rounds: c.rounds } : {}),
    ...(c.number ? { number: { most: c.number.most, ...(c.number.start ? { start: c.number.start } : {}), ...(c.number.steps ? { steps: c.number.steps } : {}) } } : {}),
    modifiers: c.modifiers.map((m) => ({ target: m.target, amount: m.amount, ...(m.way && m.way !== 'add' ? { way: m.way } : {}), label: labels.get(m.target) })),
    standard: c.standard,
  }));
};

/** The strip's list of conditions after a change, as TRY IT keeps them: each by its id, with its number where it has one. */
export const fromStrip = (list: OnToken[]): TryCondition[] => list.map((x) => (Number.isInteger(x.value) ? { id: x.id, value: x.value } : { id: x.id }));

/** What changed from `before` to `after`, in the TRY IT LOG's words: PUT ON, a number moved, TOOK OFF. */
export const conditionChanges = (def: Definition, before: TryCondition[], after: TryCondition[]): string[] => {
  const was = new Map(conditionsShown(def, before).map((s) => [s.id, s]));
  const now = conditionsShown(def, after);
  const named = (s: TryConditionShown) => `${s.name.toUpperCase()}${s.value === undefined ? '' : ` ${s.value}`}`;
  return [
    ...now.flatMap((s) => {
      const old = was.get(s.id);
      if (!old) return [`PUT ON ${named(s)}`];
      return old.value !== s.value ? [`${s.name.toUpperCase()} ${old.value} → ${s.value}`] : [];
    }),
    ...[...was.values()].filter((s) => !now.some((n) => n.id === s.id)).map((s) => `TOOK OFF ${named(s)}`),
  ];
};

/**
 * TRY IT's pretend token as the vitals strip reads a player's (8t3c): its health, its conditions, and its armor class from
 * the sheet field linked to it where the draft has one (none, and the strip shows the token's own 10).
 */
export const pretendToken = (token: PretendToken, on: TryCondition[], template: SheetTemplate, data: Record<string, unknown>): SheetToken => {
  const fields = template.sections.flatMap((s) => s.fields ?? []);
  const numberOf = (source: string) => {
    const f = fields.find((x) => x.source === source);
    const n = f ? Number(data[f.id]) : NaN;
    return Number.isFinite(n) ? n : null;
  };
  return {
    id: -1, name: String(data.name ?? ''), shape: 'rhombus', owner: '', hp_current: token.current, hp_max: token.max, hp_temp: token.temp,
    conditions: JSON.stringify(on), injuries: null, melee_ac: numberOf('token_ac'), ranged_ac: numberOf('token_ac_ranged'), dying: null,
  };
};

/** The resistances THE GM'S HAND gave TRY IT's character (8t3b), as the sheet keeps them. */
export const handRows = (sheet: Record<string, unknown>): Resistance[] => resistancesIn(sheet._resistances);

/** One added by hand: the GM's, a type no row names yet (as the HEALTH window keeps them); none past the most. */
export const withHandRow = (rows: Resistance[], row: Resistance): Resistance[] =>
  (rows.some((r) => r.type === row.type) || rows.length >= 10 ? rows : [...rows, row]);

/** The types DAMAGE may carry on TRY IT (8t3b): NO TYPE, then the draft's that are on. */
export const damageTypeChoices = (def: Definition): { id: string; name: string }[] => [
  { id: '', name: 'NO TYPE' }, ...typeChoices(def).filter((t) => t.id !== ALL).map(({ id, name }) => ({ id, name })),
];

/** A row by hand in words, for THE GM'S HAND and its log: "RESIST FIRE", "IMMUNE TO ALL". */
export const handWords = (def: Definition, r: Resistance): string => rowWords(def, r);

/** What THE GM'S HAND gives to go up: XP where the game keeps it (LEVELS or SPEND XP), a level where the GM says (MILESTONE). */
export const goesUpBy = (def: Definition): 'xp' | 'level' | null =>
  (advancesBy(def, 'levels') || advancesBy(def, 'spend') ? 'xp' : advancesBy(def, 'milestone') ? 'level' : null);

/** One line of the TRY IT LOG (8t2b): who or what did it (HEALTH, REST, THE GM), and what happened. Rolls go to the tray. */
export interface Logged { what: string; text: string }
/** The most lines the TRY IT LOG keeps, the newest last. */
export const MOST_LOGGED = 30;
export const withLogged = (log: Logged[], what: string, text: string): Logged[] => [...log, { what, text }].slice(-MOST_LOGGED);

/** What TRY IT's sheet shows: the character, its pretend token's health over it, and what health wrote on its sheet. */
export const shownData = (sheet: Record<string, unknown>, token: PretendToken, healthSheet: Record<string, unknown>): Record<string, unknown> => ({
  ...sheet, hp: token.current, hp_max: token.max, ...healthSheet,
});
