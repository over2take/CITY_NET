// The builder's NPCS page as logic (4b4b): a system's NPC stat block and its tiers, read from its
// definition and written back. Pure, so the page only draws it. Approved mockup
// docs/mockups/builder-npcs.html (2026-10-07):
//  - NPCs use the character sheet until the GM gives them a stat block of their own, which starts
//    as a copy of the character sheet;
//  - a tier is a difficulty: GENERATE_SHEET asks for a tier and a level, and each box (HP, defense,
//    each number) is a number, a formula reading @level, or dice, worked out by the server
//    (backend/systemBuilder/tierRolls.js). Text and pick-one fields are set as written; a blank
//    box leaves the field empty, and blank HP or defense leaves the token's own.
// The server checks all of it (backend/systemBuilder/npc.js).

import type { Definition, TriedTier } from './systemsApi';
import type { CustomRenderField, CustomRenderSheet } from './customTemplates';
import { idFor } from './setup';
import type { Resistance } from './resistances';
import type { Way } from './attackWays';
import type { AnimationId } from './attackPlays';

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** Past this many, a list of them to pick from has a FIND box. */
export const TIERS_BEFORE_FIND = 10;
/** The tiers FIND leaves: those with every word typed in their name, any capitals; all of them for nothing typed. */
export const tiersFound = <T extends { label: string }>(tiers: T[], find: string): T[] => {
  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  return tiers.filter((t) => words.every((w) => t.label.toLowerCase().includes(w)));
};

/** The server's limits (npc.js LIMITS). */
export const LIMITS = { tiers: 60, label: 30, text: 300, brings: 20, thing: 80, qty: 999 };

export type Box = number | string;
/** What a tier brings (backend/systemBuilder/tierBrings.js): one of ITEMS by its id, or a thing of its own, a line of a type. */
export interface Brought { item?: string; name?: string; type?: string; qty?: number; values?: Record<string, unknown>; attacks?: Way; animation?: AnimationId }
export interface Tier { id: string; label: string; hp?: Box; defense?: Box; values?: Record<string, Box>; brings?: Brought[]; resistances?: Resistance[] }

const npcOf = (def: Definition): Obj => (isObject(def.npc) ? def.npc : {});
const withNpc = (def: Definition, npc: Obj): Definition => {
  const next: Definition = { ...def };
  if (Object.keys(npc).length) next.npc = npc; else delete next.npc;
  return next;
};

// ─── STAT BLOCK ─────────────────────────────────────────────────────────────

/** NPCs' own stat block, or null while they use the character sheet. */
export const ownBlock = (def: Definition): CustomRenderSheet | null => {
  const sheet = npcOf(def).sheet;
  return isObject(sheet) && Array.isArray(sheet.sections) ? sheet as unknown as CustomRenderSheet : null;
};

/** A stat block of their own, starting as the character sheet as drawn. */
export const withOwnBlock = (def: Definition, characterSheet: CustomRenderSheet): Definition =>
  withNpc(def, { ...npcOf(def), sheet: characterSheet });

/** Back to the character sheet: the stat block of their own dropped. */
export const withSharedBlock = (def: Definition): Definition => {
  const { sheet: _gone, ...rest } = npcOf(def);
  return withNpc(def, rest);
};

/**
 * The definition as the CHARACTER SHEET designer edits it, for the stat block: the stat block put
 * where the character sheet goes, so the same designer works on it (decided with the user: one
 * designer for both).
 */
export const asBlockDraft = (def: Definition): Definition => {
  const block = ownBlock(def);
  return block ? { ...def, sheet: block } : def;
};

/** A change the designer made to `asBlockDraft(def)`, put back as the stat block. */
export const fromBlockDraft = (def: Definition, edited: Definition): Definition => {
  const sheet = isObject(edited.sheet) ? edited.sheet : undefined;
  if (!sheet) return withSharedBlock(def);
  return withNpc(def, { ...npcOf(def), sheet });
};

/** The fields a tier can set: the stat block's, or the character sheet's when NPCs use it. */
export const blockFields = (def: Definition, characterSheet: CustomRenderSheet | null): CustomRenderField[] =>
  ((ownBlock(def) ?? characterSheet)?.sections ?? []).flatMap((s) => s.fields);

/**
 * The fields a tier sets as it starts: anything a GM fills in, never a value that lives on the
 * token or in the bank (the tier's HP and defense set those) or a formula (worked out).
 */
export const settableFields = (def: Definition, characterSheet: CustomRenderSheet | null): CustomRenderField[] => {
  const formulas = new Set((Array.isArray(def.derived) ? def.derived : []).filter(isObject).map((d) => d.id));
  return blockFields(def, characterSheet).filter((f) => !f.source && !formulas.has(f.id));
};

// ─── TIERS ──────────────────────────────────────────────────────────────────

/** The tiers, in order; the first is the default. */
export const tierList = (def: Definition): Tier[] => {
  const tiers = npcOf(def).tiers;
  return Array.isArray(tiers) ? tiers.filter((t) => isObject(t) && typeof t.id === 'string') as unknown as Tier[] : [];
};

const withTiers = (def: Definition, tiers: Tier[]): Definition => {
  const { tiers: _old, ...rest } = npcOf(def);
  return withNpc(def, tiers.length ? { ...rest, tiers } : rest);
};

/**
 * A new tier at the end, its id from its first name and kept after. It starts the stat block's
 * Level field at the level asked for, when there is one. Refused (unchanged) at twenty.
 */
export const withNewTier = (def: Definition, fields: CustomRenderField[], label = 'NEW TIER'): Definition => {
  const tiers = tierList(def);
  if (tiers.length >= LIMITS.tiers) return def;
  const level = fields.find((f) => f.id === 'level' && f.type === 'number');
  return withTiers(def, [...tiers, { id: idFor(label, tiers.map((t) => t.id)), label, ...(level ? { values: { level: '@level' } } : {}) }]);
};

/** A tier renamed; its id stays. A blank name is not stored. */
export const withTierLabel = (def: Definition, id: string, label: string): Definition =>
  (label.trim() ? withTiers(def, tierList(def).map((t) => (t.id === id ? { ...t, label: label.slice(0, LIMITS.label) } : t))) : def);

/** What is typed, stored: a whole number as a number, anything else as written, blank as nothing. */
const boxOf = (text: string): Box | undefined => {
  const t = text.trim();
  if (!t) return undefined;
  return /^\d+$/.test(t) ? Number(t) : text.slice(0, LIMITS.text);
};

/** A tier's HP or defense set from what was typed: a number, a formula or dice; blank keeps the token's own. */
export const withTierBox = (def: Definition, id: string, key: 'hp' | 'defense', text: string): Definition =>
  withTiers(def, tierList(def).map((t) => {
    if (t.id !== id) return t;
    const next: Tier = { ...t };
    const box = boxOf(text);
    if (box === undefined) delete next[key]; else next[key] = box;
    return next;
  }));

/**
 * What a tier starts a field with. A number field takes a number, a formula or dice, like HP; a text
 * or pick-one field takes what is written. Blank leaves the field empty.
 */
export const withTierValue = (def: Definition, id: string, field: CustomRenderField, text: string): Definition =>
  withTiers(def, tierList(def).map((t) => {
    if (t.id !== id) return t;
    const values = { ...(t.values ?? {}) };
    const box = field.type === 'number' ? boxOf(text) : (text === '' ? undefined : text.slice(0, LIMITS.text));
    if (box === undefined) delete values[field.id]; else values[field.id] = box;
    const { values: _old, ...rest } = t;
    return Object.keys(values).length ? { ...rest, values } : rest;
  }));

/** What a tier brings, as written. */
export const bringsOf = (tier: Tier): Brought[] => (Array.isArray(tier.brings) ? tier.brings.filter((b): b is Brought => isObject(b)) : []);

/** A tier's BRINGS or RESISTANCES changed; none, and nothing is kept. */
export const withTierList = <K extends 'brings' | 'resistances'>(def: Definition, id: string, key: K, rows: NonNullable<Tier[K]>): Definition =>
  withTiers(def, tierList(def).map((t) => {
    if (t.id !== id) return t;
    const next: Tier = { ...t };
    if (rows.length) next[key] = rows as Tier[K]; else delete next[key];
    return next;
  }));

/**
 * The tiers after an item, a type or a column went: an item gone is brought by none, and a thing of a tier's own keeps only the
 * columns its type still has, its type the first where its own went. The same definition where nothing changes.
 */
export const tidyBrings = (def: Definition, items: string[], types: { id: string; columns: { id: string }[] }[]): Definition => {
  let any = false;
  const tiers = tierList(def).map((t) => {
    let changed = false;
    const kept = bringsOf(t).filter((b) => b.item === undefined || items.includes(b.item)).map((b) => {
      if (b.item !== undefined || !b.type) return b;
      const type = types.find((x) => x.id === b.type);
      const values = Object.fromEntries(Object.entries(b.values ?? {}).filter(([c]) => type?.columns.some((x) => x.id === c)));
      if (type && Object.keys(values).length === Object.keys(b.values ?? {}).length) return b;
      changed = true;
      const next: Brought = { ...b, type: type?.id ?? types[0]?.id, values };
      if (!next.type) delete next.type;
      if (!Object.keys(values).length) delete next.values;
      // How it attacked went with its type.
      if (!type) { delete next.attacks; delete next.animation; }
      return next;
    });
    if (kept.length === bringsOf(t).length && !changed) return t;
    any = true;
    const next: Tier = { ...t, brings: kept };
    if (!kept.length) delete next.brings;
    return next;
  });
  return any ? withTiers(def, tiers) : def;
};

/** A box as the page shows it: what was written, a number as its digits, nothing as empty. */
export const boxText = (box: Box | undefined): string => (box === undefined ? '' : String(box));

/** A tier moved up (-1) or down (+1); the one on top is the default. */
export const withTierMoved = (def: Definition, id: string, dir: -1 | 1): Definition => {
  const tiers = tierList(def);
  const i = tiers.findIndex((t) => t.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= tiers.length) return def;
  const next = [...tiers];
  [next[i], next[j]] = [next[j], next[i]];
  return withTiers(def, next);
};

/** A tier removed. NPCs already made from it keep their sheets. */
export const withoutTier = (def: Definition, id: string): Definition => withTiers(def, tierList(def).filter((t) => t.id !== id));

// ─── TRY IT ─────────────────────────────────────────────────────────────────

/** What is wrong with each of a tier's boxes, from a try (the server's own reading). */
export const boxErrors = (tried: TriedTier | null): { hp?: string; defense?: string; values: Record<string, string> } => {
  const out: { hp?: string; defense?: string; values: Record<string, string> } = { values: {} };
  if (!tried) return out;
  if ('error' in tried.hp) out.hp = tried.hp.error;
  if ('error' in tried.defense) out.defense = tried.defense.error;
  for (const [id, box] of Object.entries(tried.values)) if ('error' in box) out.values[id] = box.error;
  return out;
};

/** A tried box as the page shows it: its value, what the dice came up, or a dash. */
export const triedText = (box: TriedTier['hp'] | undefined): { value: string; dice: string } => {
  if (!box || 'blank' in box || 'error' in box) return { value: '—', dice: '' };
  return { value: String(box.value), dice: box.dice.map((d) => `${d.count}d${d.sides} [${d.rolls.join(' ')}]`).join(' ') };
};
