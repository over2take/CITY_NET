// Custom game systems' sheets, as templates the ordinary SheetRenderer draws.
//
// A published custom system comes from the server as a render copy (GET /api/systems/render/:id,
// built by backend/systemBuilder/runtime.js): its layout and words, never its formulas. This turns
// that into a SheetTemplate and keeps it, so getTemplate() answers for a custom system exactly as
// it does for a built-in one. A template not loaded yet is fetched the first time it is asked for;
// until it arrives the generic one stands in, and a window event tells the app to redraw.

import { useEffect, useReducer } from 'react';
import type { Currency } from './currencies';
import { rolledStat } from './quickRolls';
import type { SheetTemplate, SheetSection, SheetField, SheetFieldType, SheetLinkSource, SectionLayout, CustomBank, CustomFieldRoll } from './types';

export interface CustomRenderField {
  id: string;
  label: string;
  type: SheetFieldType;
  visibility?: 'public' | 'private';
  sensitivity?: 'combat';
  maxField?: string;
  hint?: string;
  placeholder?: string;
  unit?: string;
  options?: { value: string; label: string }[];
  source?: SheetLinkSource;
  /** Who changes it: the owner (the default) or only the GM. */
  edit?: 'player' | 'gm';
  /** A ranked stat's picker (7f1c1): the stat whose worth is shown beside it. */
  worthField?: string;
}

export interface CustomRenderSheet {
  tabs?: string[];
  /** The tab it opens on, when not the first (the starter lists CHARACTER first, opening on STATS). */
  opens?: string;
  header?: { nameField?: string; subtitleFields?: string[]; hpField?: string; hpMaxField?: string; chips?: { field: string; label: string }[] };
  sections: { id: string; label: string; layout: SectionLayout; tab?: string; columns?: number; only_with?: string; fields: CustomRenderField[] }[];
}

/** A system's own names for the app's building types and catalogues, and which it turned off. */
export interface CustomBuildings {
  /** A shop may buy ANYTHING (8a7b1b, backend systemBuilder/buildings.js buysOf); unset, what it sells. */
  types?: Record<string, { name?: string; on?: boolean; buys?: 'anything' }>;
  /** A catalogue may name the currency it is priced in (sheets/currencies.ts catalogueCurrencyFor). */
  catalogues?: Record<string, { name?: string; on?: boolean; currency?: string }>;
  /** The game's own kinds of shop (8a7b), where it makes some. */
  shops?: { id: string; name: string; on: boolean; buys?: 'anything' }[];
}

export interface CustomRender {
  id: string;
  name: string;
  /** Every term in every form, resolved by the server (the system's word or the neutral default). */
  words: Record<string, { singular: string; plural: string; short: string }>;
  parts: Record<string, { on: boolean }>;
  /** SETUP: NO HEALTH (backend runtime.js): its tokens have none to draw. */
  no_health?: boolean;
  /** The building types and shop catalogues it renamed or turned off (backend systemBuilder/buildings.js). */
  buildings?: CustomBuildings;
  /** Its own money, the first the main one (sheets/currencies.ts); empty when it has the app's. */
  currencies?: Currency[];
  /** Whether its bank window celebrates (backend systemBuilder/bank.js); off unless turned on. */
  bank?: CustomBank;
  /** The unit its ruler reads distances in (backend systemBuilder/core.js distanceOf). */
  distance?: string;
  derived: string[];
  sheet: CustomRenderSheet;
  /** NPCs' own layout (null: they use the character sheet) and GENERATE_SHEET's tiers. */
  npc?: { sheet: CustomRenderSheet | null; tiers: { id: string; label: string }[] };
  /** Its house rules, each with whether the table has it on (backend runtime.js, 4j). */
  house_rules?: import('./types').HouseRuleState[];
  /** Its own rolls (6b2a): each one's name, the fields with a die button for it, and its changes. */
  rolls?: import('./featureRolls').RollShown[];
  /** Its conditions that pick a roll's changes by themselves (2026-12-29); none, nothing said. */
  condition_changes?: import('./rollChanges').PickingCondition[];
  /** Its lists to pick from, in words, never a formula (7a3b1). */
  choices?: import('./choicesShown').ChoiceListShown[];
  /** How a sheet rests (R3a): who finishes a called rest, and each rest by name. */
  resting?: import('./choicesShown').RestingShown;
  /** The guided new character (7c2): the steps to walk through, null while it is off. */
  creation?: import('./newCharacterFlow').CreationShown | null;
  levels?: import('./xpMeter').LevelsShown | null;
  /** SPEND XP's price list by name (backend spendXp.js spendShown, 7f2c1), or null where XP isn't spent. */
  spend?: import('./spendShown').SpendShown | null;
  /** IMPROVE BY USE (backend improveByUse.js improveShown, 7f3b), or null where stats don't improve by use. */
  improve?: import('./improveShown').ImproveShown | null;
  /** Its items and slots (7e3b), null where it has none. */
  items?: import('./gearItems').ItemsShown | null;
  /** Which of the GAME tab's switches it has anything for (8a6b). */
  switches?: import('./tableSwitches').TableSwitches;
  /** When health runs out (8c3), null without the rule. */
  dying?: import('./dyingBox').DyingShown | null;
  /** Luck (8c6), null without it. */
  luck?: import('./luckPoints').LuckShown | null;
  /** Stress, sanity and the like (2026-12-23), null without any. */
  gauges?: import('./gaugeBox').GaugeShown[] | null;
  /** Its kinds of action and its moves, for the ACTIONS tab (2026-12-16). */
  actions?: import('./actionsTab').ActionsShown;
  /** Some class, feat or item gives a casting pool (9d3e), so the GAME tab has REFILL POOLS. */
  casting?: boolean;
}

/** Fired on window when a custom template has been loaded, so the app can redraw. */
export const CUSTOM_TEMPLATE_EVENT = 'citynet:custom-template-loaded';

const cache = new Map<string, SheetTemplate>();
const pending = new Map<string, Promise<SheetTemplate | null>>();

/** Custom systems' ids: sys_ and sixteen hex digits (backend/systemBuilder/store.js). */
export const isCustomSystem = (id: string | null | undefined): id is string =>
  typeof id === 'string' && /^sys_[0-9a-f]{16}$/.test(id);

/** The rolls each field has a die button for, by field (6b2a). */
const rollsByField = (rolls: CustomRender['rolls']): Map<string, CustomFieldRoll[]> => {
  const out = new Map<string, CustomFieldRoll[]>();
  for (const r of rolls ?? []) {
    for (const f of r.fields) out.set(f, [...(out.get(f) ?? []), { id: r.id, label: r.label, changes: r.changes }]);
  }
  return out;
};

/** One layout as a template. Derived values read-only; only armor writes through to the token,
 *  as on the built-in sheets - HP and cash change on the token and in the bank. A field a roll is
 *  rolled by gets a die button (`roll`), the server making the roll (6b2a). */
const layoutTemplate = (id: string, name: string, sheet: CustomRenderSheet | undefined, derived: Set<string>, rolls: Map<string, CustomFieldRoll[]> = new Map()): SheetTemplate => {
  const sections: SheetSection[] = (sheet?.sections || []).map((s) => ({
    id: s.id,
    label: s.label,
    layout: s.layout,
    ...(s.tab ? { tab: s.tab } : {}),
    ...(s.columns ? { columns: s.columns } : {}),
    fields: (s.fields || []).map((f): SheetField => {
      // A ranked stat is drawn from its rank's field, and its rolls are the stat's.
      const rolled = rolls.get(rolledStat(f));
      return {
      id: f.id,
      label: f.label,
      type: f.type,
      ...(f.visibility ? { visibility: f.visibility } : {}),
      ...(f.sensitivity ? { sensitivity: f.sensitivity } : {}),
      ...(f.maxField ? { maxField: f.maxField } : {}),
      ...(f.hint ? { hint: f.hint } : {}),
      ...(f.placeholder ? { placeholder: f.placeholder } : {}),
      ...(f.unit ? { unit: f.unit } : {}),
      ...(f.options ? { options: f.options } : {}),
      ...(f.worthField ? { worthField: f.worthField } : {}),
      ...(f.source ? { source: f.source, ...(f.source === 'token_ac' ? { sourceWritable: true } : {}) } : {}),
      ...(derived.has(f.id) ? { derived: true as const } : {}),
      ...(f.edit === 'gm' ? { gmOnly: true as const } : {}),
      ...(rolled ? { roll: { formula: '', label: rolled[0].label }, customRolls: rolled } : {}),
      };
    }),
  }));
  const header = sheet?.header;
  return {
    id,
    name,
    tabs: sheet?.tabs,
    ...(sheet?.opens ? { opens: sheet.opens } : {}),
    ...(header && header.nameField ? { header: { ...header, nameField: header.nameField } } : { header: { nameField: 'name' } }),
    sections,
  };
};

/** A render copy as a template, with the NPC layout and tiers when the system has them. */
export const templateFromRender = (render: CustomRender): SheetTemplate => {
  const derived = new Set(render.derived || []);
  const rolls = rollsByField(render.rolls);
  const tiers = render.npc?.tiers?.length ? { npcTiers: render.npc.tiers } : {};
  const npcSheet = render.npc?.sheet;
  return {
    ...layoutTemplate(render.id, render.name, render.sheet, derived, rolls),
    ...(render.words ? { words: render.words } : {}),
    ...(render.parts ? { parts: render.parts } : {}),
    ...(render.no_health ? { noHealth: true } : {}),
    ...(render.buildings ? { buildings: render.buildings } : {}),
    ...(render.currencies ? { currencies: render.currencies } : {}),
    ...(render.bank ? { bank: render.bank } : {}),
    ...(render.distance ? { distance: render.distance } : {}),
    ...(render.house_rules?.length ? { houseRules: render.house_rules } : {}),
    ...(render.choices?.length ? { choices: render.choices } : {}),
    ...(render.resting ? { resting: render.resting } : {}),
    ...(render.dying ? { dying: render.dying } : {}),
    ...(render.luck ? { luck: render.luck } : {}),
    ...(render.gauges ? { gauges: render.gauges } : {}),
    ...(render.rolls?.length ? { rolls: render.rolls } : {}),
    ...(render.condition_changes?.length ? { conditionPicks: render.condition_changes } : {}),
    ...(render.casting ? { casting: true } : {}),
    ...(render.actions ? { actions: render.actions } : {}),
    ...(render.creation ? { creation: render.creation } : {}),
    ...(render.levels ? { levels: render.levels } : {}),
    ...(render.items ? { items: render.items } : {}),
    ...(render.switches ? { switches: render.switches } : {}),
    // SPEND XP's price list (7f2c1), for the sheet's SPEND XP section.
    ...(render.spend ? { spend: render.spend } : {}),
    // IMPROVE BY USE (7f3b), for the marks beside its stats.
    ...(render.improve ? { improve: render.improve } : {}),
    ...tiers,
    // The game's lists and items too (2026-12-15), for the CHOICES and GEAR an NPC layout has.
    ...(npcSheet ? { npcLayout: { ...layoutTemplate(render.id, render.name, npcSheet, derived, rolls), ...tiers,
      ...(render.choices?.length ? { choices: render.choices } : {}), ...(render.items ? { items: render.items } : {}), ...(render.actions ? { actions: render.actions } : {}),
      ...(render.rolls?.length ? { rolls: render.rolls } : {}), ...(render.condition_changes?.length ? { conditionPicks: render.condition_changes } : {}), ...(render.gauges ? { gauges: render.gauges } : {}) } } : {}),
  };
};

/** The layout an NPC's sheet is drawn with: the system's NPC layout, or the template itself. */
export const npcTemplateOf = (template: SheetTemplate): SheetTemplate => template.npcLayout ?? template;

/** A loaded custom template, or undefined. */
export const customTemplate = (id: string): SheetTemplate | undefined => cache.get(id);

/** Put a template in place, e.g. from a render copy already in hand. */
export const registerCustomTemplate = (render: CustomRender): SheetTemplate => {
  const template = templateFromRender(render);
  cache.set(render.id, template);
  try { window.dispatchEvent(new CustomEvent(CUSTOM_TEMPLATE_EVENT, { detail: { id: render.id } })); } catch { /* no window in some tests */ }
  return template;
};

/** Fetch a custom system's template once; later calls share the same request. */
export const loadCustomTemplate = (id: string, fetcher: typeof fetch = fetch): Promise<SheetTemplate | null> => {
  if (!isCustomSystem(id)) return Promise.resolve(null);
  const have = cache.get(id);
  if (have) return Promise.resolve(have);
  const inFlight = pending.get(id);
  if (inFlight) return inFlight;
  const request = fetcher(`/api/systems/render/${id}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((render: CustomRender | null) => (render ? registerCustomTemplate(render) : null))
    .catch(() => null)
    .finally(() => { pending.delete(id); });
  pending.set(id, request);
  return request;
};

/**
 * Fetch a custom system's template again after it changed on the server (a currency's icon set in
 * the admin panel, 3c2c3: `customSystemChanged`). The old one stays in place until the new one
 * arrives, so nothing flickers back to the app's defaults meanwhile; a system never loaded here is
 * left for whoever first asks for it.
 */
export const refreshCustomTemplate = (id: string, fetcher: typeof fetch = fetch): Promise<SheetTemplate | null> => {
  if (!isCustomSystem(id) || !cache.has(id)) return Promise.resolve(null);
  return fetcher(`/api/systems/render/${id}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((render: CustomRender | null) => (render ? registerCustomTemplate(render) : null))
    .catch(() => null);
};

/** For tests: forget every loaded template. */
export const clearCustomTemplates = () => { cache.clear(); pending.clear(); };

/**
 * Redraw when `system`'s template arrives, fetching it if nobody has yet. For the lookups that
 * read a custom system's render copy (useWords, useParts); a built-in id is never fetched.
 */
export function useCustomTemplate(system: string | null | undefined) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const onLoaded = (e: Event) => { if ((e as CustomEvent).detail?.id === system) redraw(); };
    window.addEventListener(CUSTOM_TEMPLATE_EVENT, onLoaded);
    if (system) void loadCustomTemplate(system);
    return () => window.removeEventListener(CUSTOM_TEMPLATE_EVENT, onLoaded);
  }, [system]);
}
