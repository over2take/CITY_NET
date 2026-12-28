// What an attack must beat, FROM THE SHEET, as logic (approved mockup docs/mockups/hits-and-defense.html, section 2, 2026-12-28): what the
// DAMAGE TYPES page reads and writes, and how a sheet shows its own number beside its token's. Mirrors
// backend/systemBuilder/sheetDefense.js, which puts it on the tokens; the tests hold the two together. Typed on the token until a GM says
// otherwise, storing nothing. Pure.

import type { Definition } from './systemsApi';
import type { Armor } from './vitals';
import { withDamage } from './damageTypes';
import { allStats, formulaList } from './statsRules';

/** Where a sheet keeps what the GM typed over its defense, and whose a player's is. */
export const ADJUST_KEY = '_defense_adjust';
export const MINE = 'mine';
const WORKED_KEY = '_worked';
const MOST = 99;

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown) => (typeof v === 'string' ? v : '');
const held = (n: number) => Math.max(0, Math.min(MOST, n));

/** The system's defense from the sheet: { is, ranged }, each an id, ranged blank for the same; null where it is typed on the token. */
export const defenseRule = (def: Definition): { is: string; ranged: string } | null => {
  const d = isObject(def.damage) ? def.damage.defense : undefined;
  return isObject(d) ? { is: text(d.is), ranged: text(d.ranged) } : null;
};

/** The definition with it changed, or null for TYPED ON THE TOKEN: nothing kept. */
export const withDefenseRule = (def: Definition, rule: { is: string; ranged: string } | null): Definition => {
  const damage: Obj = { ...(isObject(def.damage) ? def.damage : {}) };
  if (rule) damage.defense = { is: rule.is, ...(rule.ranged ? { ranged: rule.ranged } : {}) }; else delete damage.defense;
  return withDamage(def, damage);
};

export interface DefenseChoice { id: string; label: string }
/** What it may be: the formulas first, as most games work theirs out, then the stats. */
export const defenseChoices = (def: Definition): { group: string; items: DefenseChoice[] }[] => [
  { group: 'FORMULAS', items: formulaList(def).map((f) => ({ id: f.id, label: f.label?.trim() || f.id })) },
  { group: 'STATS', items: allStats(def).map((s) => ({ id: s.id, label: s.label?.trim() || s.id })) },
].filter((g) => g.items.length);

/** What the panel says it comes to. */
export const defenseRuleWords = (def: Definition): string => {
  const rule = defenseRule(def);
  if (!rule) return 'As today: typed on each token, or in the box on its sheet.';
  if (!rule.is) return 'Pick the stat or formula it is.';
  return 'Each token with a sheet has what this comes to on it, and follows it. A token with no sheet keeps the number typed on it.';
};

export interface Pair { melee: number; ranged: number }
/** What a token's defense is on its sheet, and what the GM typed over it. */
export interface SheetDefense { sheet: Pair; by: Pair }

const pair = (v: unknown): Pair | null => (isObject(v) && Number.isInteger(v.melee) && Number.isInteger(v.ranged) ? { melee: v.melee as number, ranged: v.ranged as number } : null);

/** A player's sheet's own defense, as the server worked it out; null where it is typed on the token. */
export const sheetDefenseOf = (data: Obj): SheetDefense | null => {
  const sheet = pair(isObject(data[WORKED_KEY]) ? data[WORKED_KEY].defense : null);
  if (!sheet) return null;
  return { sheet, by: pair(isObject(data[ADJUST_KEY]) ? data[ADJUST_KEY][MINE] : null) ?? { melee: 0, ranged: 0 } };
};

/** What the token has then, ranged null for the same. */
export const onToken = ({ sheet, by }: SheetDefense): Armor => {
  const [melee, ranged] = [held(sheet.melee + by.melee), held(sheet.ranged + by.ranged)];
  return { melee, ranged: ranged === melee ? null : ranged };
};

/** The sheet with `armor` typed over its defense, or null for BACK TO THE SHEET'S: the difference kept, as the server keeps it. */
export const withArmorTyped = (data: Obj, armor: Armor | null): Obj => {
  const own = sheetDefenseOf(data);
  const next = { ...data };
  delete next[ADJUST_KEY];
  if (!own || !armor) return next;
  const by = { melee: armor.melee - own.sheet.melee, ranged: (armor.ranged ?? armor.melee) - own.sheet.ranged };
  return by.melee || by.ranged ? { ...next, [ADJUST_KEY]: { [MINE]: by } } : next;
};

/** A made-up character's sheet with what its defense comes to on it, for the preview, whose numbers are worked out already. */
export const withDefenseShown = (def: Definition, data: Obj): Obj => {
  const rule = defenseRule(def);
  if (!rule?.is) return data;
  const on = (id: string) => { const n = Number(data[id]); return Number.isFinite(n) ? held(Math.floor(n)) : 0; };
  return { ...data, [WORKED_KEY]: { ...(isObject(data[WORKED_KEY]) ? data[WORKED_KEY] : {}), defense: { melee: on(rule.is), ranged: on(rule.ranged || rule.is) } } };
};

const signed = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n)}`;
/** "+2 BY THE GM", each where they differ; null where the GM typed nothing over it. */
export const byWords = ({ by }: SheetDefense, gm = 'GM'): string | null => {
  if (!by.melee && !by.ranged) return null;
  return `${by.melee === by.ranged ? signed(by.melee) : `${signed(by.melee)} MELEE, ${signed(by.ranged)} RANGED`} BY THE ${gm.toUpperCase()}`;
};
/** The sheet's own as said: one number, or each where they differ. */
export const sheetWords = ({ sheet }: SheetDefense): string => (sheet.melee === sheet.ranged ? String(sheet.melee) : `${sheet.melee} MELEE, ${sheet.ranged} RANGED`);
