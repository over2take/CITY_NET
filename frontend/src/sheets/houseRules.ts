// The builder's HOUSE RULES as logic (4j3a; approved mockup docs/mockups/optional-rules.html,
// 2026-10-14): a system's own house rules, made once, and what waits on each. A rule is a name, what
// it means and whether it starts on; things go under one where they live (a part on PARTS, a sheet or
// NPC stat block section, a condition: only_with; a formula's alternative). Deleting a rule leaves
// what was under it always there. Mirrors backend/systemBuilder/houseRules.js, which checks what is
// written and runs it; the tests hold the two together. Named "house rules", never "rules": a
// formula's $name is one of the engine's built-in rules.

import type { Definition } from './systemsApi';
import type { BuilderPage } from './builderSession';
import { idFor } from './setup';
import { conditionList, STANDARD } from './conditions';
import { criticalOf, withCritical } from './criticals';
import { diceCriticalOf, withDiceCritical } from './diceCriticals';
import { formulaList } from './statsRules';
import { PART_ROWS } from './wordsFeatures';
import { customTemplate, useCustomTemplate } from './customTemplates';
import type { HouseRuleState } from './types';

export const LIMITS = { rules: 20, name: 40, description: 300 } as const;

export interface HouseRule { id: string; name: string; description?: string; starts?: boolean }
export type HouseRulePatch = Partial<Pick<HouseRule, 'name' | 'description' | 'starts'>>;

/** Something under a house rule, as the HOUSE RULES page lists it, with the page GO TO opens. */
export interface Waiting { kind: 'PART' | 'SHEET SECTION' | 'NPC SECTION' | 'CONDITION' | 'FORMULA' | 'CRITICAL HITS'; id: string; label: string; page: BuilderPage }

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** A definition's house rules, in order, those well formed enough to show. */
export const houseRuleList = (def: Definition): HouseRule[] => (Array.isArray(def.house_rules) ? def.house_rules as unknown[] : [])
  .filter((r): r is HouseRule => isObject(r) && typeof r.id === 'string')
  .map((r) => ({ ...r, name: typeof r.name === 'string' ? r.name : '' }));

const withList = (def: Definition, list: HouseRule[]): Definition => {
  const next: Definition = { ...def };
  if (list.length) next.house_rules = list; else delete next.house_rules;
  return next;
};

/** The definition with a new house rule, named to be renamed and starting off, and its id. Null at the limit. */
export const withNewHouseRule = (def: Definition): { definition: Definition; id: string } | null => {
  const list = houseRuleList(def);
  if (list.length >= LIMITS.rules) return null;
  const id = idFor('new rule', list.map((r) => r.id));
  return { definition: withList(def, [...list, { id, name: 'NEW RULE' }]), id };
};

/**
 * The definition with one house rule changed; its id stays, so what waits on it stays with it. A
 * name is kept as typed (blank is a problem to fix, not a lost rule); an empty description, and
 * starting off, store nothing.
 */
export const withHouseRule = (def: Definition, id: string, patch: HouseRulePatch): Definition => withList(def, houseRuleList(def).map((r) => {
  if (r.id !== id) return r;
  const next: HouseRule = { ...r, ...patch };
  if (typeof next.description === 'string' && !next.description.trim()) delete next.description;
  if (next.starts !== true) delete next.starts;
  return next;
}));

/** A sheet layout with no section waiting on `id`. */
const sheetFreed = (sheet: unknown, id: string) => {
  if (!isObject(sheet) || !Array.isArray(sheet.sections)) return sheet;
  return { ...sheet, sections: sheet.sections.map((s) => (isObject(s) && s.only_with === id ? (({ only_with: _gone, ...rest }) => rest)(s) : s)) };
};

/**
 * The definition without one house rule, and with everything that waited on it always there: no
 * part, section or condition waits on it any more, and a formula whose alternative followed it
 * loses the alternative, its own formula staying.
 */
export const withoutHouseRule = (def: Definition, id: string): Definition => {
  const next = withList(def, houseRuleList(def).filter((r) => r.id !== id));
  if (isObject(def.parts)) {
    next.parts = Object.fromEntries(Object.entries(def.parts).map(([part, p]) => [part, isObject(p) && p.only_with === id ? (({ only_with: _gone, ...rest }) => rest)(p) : p]));
  }
  if (def.sheet !== undefined) next.sheet = sheetFreed(def.sheet, id) as Definition['sheet'];
  if (isObject(def.npc) && def.npc.sheet !== undefined) next.npc = { ...def.npc, sheet: sheetFreed(def.npc.sheet, id) };
  if (isObject(def.conditions)) {
    const conditions: Obj = {};
    for (const [c, entry] of Object.entries(def.conditions)) {
      if (!(isObject(entry) && entry.only_with === id)) { conditions[c] = entry; continue; }
      const { only_with: _gone, ...rest } = entry;
      // A standard condition with nothing else changed stores nothing; one of the system's own keeps its name.
      if (Object.keys(rest).length) conditions[c] = rest;
    }
    if (Object.keys(conditions).length) next.conditions = conditions; else delete next.conditions;
  }
  const critical = criticalOf(def);
  if ([critical.with, critical.moreWith, critical.conditionsWith].includes(id)) {
    const kept = (rule: string) => (rule === id ? '' : rule);
    next.damage = withCritical(def, { with: kept(critical.with), moreWith: kept(critical.moreWith), conditionsWith: kept(critical.conditionsWith) }).damage;
  }
  if (diceCriticalOf(def).with === id) next.damage = withDiceCritical({ ...def, damage: next.damage }, { with: '' }).damage;
  if (Array.isArray(def.derived)) {
    next.derived = (def.derived as unknown[]).map((d) => (isObject(d) && isObject(d.alternative) && d.alternative.rule === id
      ? (({ alternative: _gone, ...rest }) => rest)(d) : d)) as Definition['derived'];
  }
  return next;
};

/** A sheet layout without the sections waiting on a rule that is off, and the tabs they leave empty. */
const sheetWith = (sheet: unknown, on: Set<string>): unknown => {
  if (!isObject(sheet) || !Array.isArray(sheet.sections)) return sheet;
  const waiting = (s: unknown) => isObject(s) && typeof s.only_with === 'string' && !on.has(s.only_with);
  if (!sheet.sections.some(waiting)) return sheet;
  const sections = sheet.sections.filter((s) => !waiting(s));
  const next: Obj = { ...sheet, sections };
  if (Array.isArray(sheet.tabs)) {
    const used = new Set(sections.map((s) => isObject(s) && s.tab));
    const tabs = sheet.tabs.filter((t) => used.has(t));
    if (tabs.length) next.tabs = tabs; else delete next.tabs;
  }
  if (isObject(sheet.header) && Array.isArray(sheet.header.subtitleFields)) {
    const fields = new Set(sections.flatMap((s) => (isObject(s) && Array.isArray(s.fields) ? s.fields : []).map((f) => (isObject(f) ? f.id : undefined))));
    next.header = { ...sheet.header, subtitleFields: sheet.header.subtitleFields.filter((id) => fields.has(id)) };
  }
  return next;
};

/**
 * The draft as the game would run it with the house rules in `on` on (4j5b, for TRY IT's RULES
 * switches): a part waiting on a rule that is off is off, a sheet or NPC stat block section is left
 * out with any tab it empties, a standard condition is off and one of the system's own left out, and
 * a formula whose alternative's rule is on is worked out by it. Mirrors the server's own
 * (backend houseRules.js withHouseRules); a test holds the two together. Never changes the draft.
 */
export const withHouseRules = (def: Definition, on: Set<string>): Definition => {
  const off = (v: unknown) => typeof v === 'string' && !on.has(v);
  const next: Definition = { ...def };
  if (isObject(def.parts)) {
    next.parts = Object.fromEntries(Object.entries(def.parts).map(([id, p]) => [id, isObject(p) && off(p.only_with) ? { ...p, on: false } : p]));
  }
  if (def.sheet !== undefined) next.sheet = sheetWith(def.sheet, on) as Definition['sheet'];
  if (isObject(def.npc) && def.npc.sheet !== undefined) next.npc = { ...def.npc, sheet: sheetWith(def.npc.sheet, on) };
  if (isObject(def.conditions)) {
    const standard = new Set(STANDARD.map((c) => c.id));
    next.conditions = Object.fromEntries(Object.entries(def.conditions)
      .filter(([id, c]) => standard.has(id) || !(isObject(c) && off(c.only_with)))
      .map(([id, c]) => [id, standard.has(id) && isObject(c) && off(c.only_with) ? { ...c, on: false } : c]));
  }
  const critical = isObject(def.damage) && isObject(def.damage.critical) ? def.damage.critical : null;
  if (critical) {
    const without = [...(off(critical.only_with) ? ['is'] : []), ...(off(critical.more_with) ? ['more'] : [])];
    next.damage = { ...(def.damage as Obj), critical: Object.fromEntries(Object.entries(critical).filter(([key]) => !without.includes(key))) };
    if (off(critical.conditions_with) && isObject(next.conditions)) {
      next.conditions = Object.fromEntries(Object.entries(next.conditions).map(([id, c]) => [id, isObject(c) && c.critical !== undefined ? { ...c, critical: undefined } : c]));
    }
  }
  const fromDice = isObject(def.damage) && isObject(def.damage.dice_critical) ? def.damage.dice_critical : null;
  if (fromDice && off(fromDice.only_with)) next.damage = { ...(next.damage as Obj), dice_critical: { ...fromDice, on: false } };
  if (Array.isArray(def.derived)) {
    next.derived = (def.derived as unknown[]).map((d) => (isObject(d) && isObject(d.alternative) && on.has(d.alternative.rule as string) && typeof d.alternative.formula === 'string'
      ? { ...d, formula: d.alternative.formula } : d)) as Definition['derived'];
  }
  return next;
};

/** The house rules on as each starts, with `chosen` (rule -> on) where something chose otherwise. */
export const rulesOnAtStart = (def: Definition, chosen: Record<string, boolean> = {}): string[] => houseRuleList(def)
  .filter((r) => (typeof chosen[r.id] === 'boolean' ? chosen[r.id] : r.starts === true)).map((r) => r.id);

/**
 * The draft as it would be worked out with house rule `rule` on (4j4b): each formula whose
 * alternative follows it worked out by the alternative, as the running game does
 * (backend houseRules.js withHouseRules). For the sample character's value both ways.
 */
export const withHouseRuleOn = (def: Definition, rule: string): Definition => (Array.isArray(def.derived)
  ? { ...def, derived: (def.derived as unknown[]).map((d) => (isObject(d) && isObject(d.alternative) && d.alternative.rule === rule && typeof d.alternative.formula === 'string'
    ? { ...d, formula: d.alternative.formula } : d)) as Definition['derived'] }
  : def);

/**
 * The house rules `system` runs with, each with whether the table has it on (4j5a): a published
 * custom system's, from its render copy; none for a built-in game or one not loaded yet.
 */
export const houseRulesIn = (system: string | null | undefined): HouseRuleState[] => (system ? customTemplate(system)?.houseRules ?? [] : []);

/** The same, redrawn when the system's render copy arrives or changes (the GAME tab's HOUSE RULES). */
export function useHouseRules(system: string | null | undefined): HouseRuleState[] {
  useCustomTemplate(system);
  return houseRulesIn(system);
}

/** The rules whose box differs from what the game runs, to send: rule -> on. */
export const changedRules = (running: HouseRuleState[], ticked: Record<string, boolean>): Record<string, boolean> =>
  Object.fromEntries(running.filter((r) => typeof ticked[r.id] === 'boolean' && ticked[r.id] !== r.on).map((r) => [r.id, ticked[r.id]]));

const sectionsWaiting = (sheet: unknown, id: string, kind: Waiting['kind'], page: BuilderPage): Waiting[] => (isObject(sheet) && Array.isArray(sheet.sections) ? sheet.sections : [])
  .filter((s): s is Obj => isObject(s) && s.only_with === id && typeof s.id === 'string')
  .map((s) => ({ kind, id: s.id as string, label: typeof s.label === 'string' && s.label ? s.label : s.id as string, page }));

/** Everything waiting on house rule `id`, by the page it lives on: parts, sections, conditions, formulas. */
export const waitingOn = (def: Definition, id: string): Waiting[] => {
  const parts = isObject(def.parts) ? def.parts : {};
  const conditions = isObject(def.conditions) ? def.conditions : {};
  const critical = criticalOf(def);
  const criticals: [string, string, string][] = [['is', 'Critical hits', critical.with], ['more', 'Its extra dice', critical.moreWith], ['conditions', 'Critical by a condition', critical.conditionsWith],
    ['dice', 'From the damage dice', diceCriticalOf(def).with]];
  return [
    ...PART_ROWS.filter((row) => isObject(parts[row.id]) && (parts[row.id] as Obj).only_with === id)
      .map((row): Waiting => ({ kind: 'PART', id: row.id, label: row.label, page: 'features' })),
    ...sectionsWaiting(def.sheet, id, 'SHEET SECTION', 'sheet'),
    ...sectionsWaiting(isObject(def.npc) ? def.npc.sheet : undefined, id, 'NPC SECTION', 'npcs'),
    ...conditionList(def).filter((c) => isObject(conditions[c.id]) && (conditions[c.id] as Obj).only_with === id)
      .map((c): Waiting => ({ kind: 'CONDITION', id: c.id, label: c.name || c.id, page: 'conditions' })),
    ...formulaList(def).filter((f) => f.alternative?.rule === id)
      .map((f): Waiting => ({ kind: 'FORMULA', id: f.id, label: f.label || f.id, page: 'rules' })),
    ...criticals.filter(([, , rule]) => rule === id).map(([key, label]): Waiting => ({ kind: 'CRITICAL HITS', id: key, label, page: 'damage' })),
  ];
};
