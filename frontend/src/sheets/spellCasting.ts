// Where a spell's hit and its save's DC come from, set on ITEMS (9d6e2b; approved mockup docs/mockups/class-spell-hit.html,
// 2026-12-12, all A): its caster's class's SPELL HIT and SAVE DC, said once on the class's casting pool, plus a MODIFIER; its
// own; or none. Read from an item and written back as the server checks them (backend systemBuilder/spellHit.js, which these
// mirror). Said nothing, a spell is as it was before: OWN HIT where its HIT is typed, else none; its SAVE's words alone.

import type { Definition } from './systemsApi';
import type { Item } from './items';
import { choiceLists, featureList } from './choices';
import { itemValues, typeOf, withItemValue, withSpellSays, type ItemColumn } from './itemTypes';

/** Where its hit comes from, and the MODIFIER added to the class's. */
export interface SpellHit { from: 'class' | 'own' | 'none'; mod?: number }
/** Where its save's DC comes from: the class's with a DC MODIFIER, or its own formula. */
export interface SpellDc { from: 'class' | 'own'; mod?: number; formula?: string }
/** The most a MODIFIER adds or takes away, and the longest OWN DC. */
export const SPELL_LIMITS = { mod: 100, formula: 200 };

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const named = (c: ItemColumn, id: string) => c.id === id || c.label.trim().toUpperCase() === id.toUpperCase();

/** Whether an item is a spell: of a type cast from the casting pools. */
export const isSpell = (def: Definition, item: { type?: unknown }): boolean => typeOf(def, item.type).cast === 'pools';
/** A type's HIT column, DICE, and its SAVE, TEXT, by id or name, as the server finds them. */
export const isHitColumn = (c: ItemColumn): boolean => c.kind === 'dice' && named(c, 'hit');
export const isSaveColumn = (c: ItemColumn): boolean => c.kind === 'text' && named(c, 'save');

const words = (def: Definition, item: Item, is: (c: ItemColumn) => boolean): string => {
  const c = typeOf(def, item.type).columns.find(is);
  const v = c && itemValues(def, item)[c.id];
  return typeof v === 'string' ? v.trim() : '';
};

/** Where its hit comes from: as it says, else its own where one is typed, else none. */
export const hitOf = (def: Definition, item: Item): SpellHit => (isObject(item.spell_hit) && ['class', 'own', 'none'].includes(item.spell_hit.from as string)
  ? item.spell_hit as unknown as SpellHit
  : { from: words(def, item, isHitColumn) ? 'own' : 'none' });

/** Where its DC comes from, or null: the SAVE's words alone. */
export const dcOf = (item: Item): SpellDc | null => (isObject(item.spell_dc) && ['class', 'own'].includes(item.spell_dc.from as string) ? item.spell_dc as unknown as SpellDc : null);

/** A MODIFIER as typed: a whole number within the most, none for a blank or 0. */
export const modFrom = (text: string): number | undefined => {
  const n = Math.trunc(Number(text));
  return Number.isFinite(n) && n !== 0 ? Math.min(SPELL_LIMITS.mod, Math.max(-SPELL_LIMITS.mod, n)) : undefined;
};

export const withHit = (def: Definition, itemId: string, hit: SpellHit): Definition =>
  withSpellSays(def, itemId, { spell_hit: { from: hit.from, ...(hit.from === 'class' && hit.mod ? { mod: hit.mod } : {}) } });

/** Its DC set, or (null) the SAVE's words alone again. An OWN DC always has its formula, blank until written. */
export const withDc = (def: Definition, itemId: string, dc: SpellDc | null): Definition => withSpellSays(def, itemId, {
  spell_dc: dc === null ? undefined : dc.from === 'own' ? { from: 'own', formula: dc.formula ?? '' } : { from: 'class', ...(dc.mod ? { mod: dc.mod } : {}) },
});

/** What each class says on its casting pools for `hit` or `dc`, those with a pool: its name, and the formula or null. */
const classesSaying = (def: Definition, key: 'hit' | 'dc'): { id: string; label: string; says: string | null }[] => choiceLists(def).flatMap((l) => l.options).flatMap((o) => {
  const pools = featureList(o).flatMap((f) => (f.pool ? [f.pool] : []));
  return pools.length ? [{ id: o.id, label: (o.label.trim() || o.id).toUpperCase(), says: pools.map((p) => p[key]?.trim()).find((t) => t) ?? null }] : [];
});

/**
 * Its SAVE's words typed: where it had none and says nothing of a DC, the first word brings the caster's class's, if any class
 * of the game gives one. A spell with words already, or a game without SAVE DCs, is left as it is.
 */
export const withSave = (def: Definition, item: Item, columnId: string, text: string): Definition => {
  const next = withItemValue(def, item.id, columnId, text);
  const first = !words(def, item, isSaveColumn) && !!text.trim() && !dcOf(item);
  return first && classesSaying(def, 'dc').some((c) => c.says) ? withDc(next, item.id, { from: 'class' }) : next;
};

const added = (mod: number | undefined) => (mod ? ` ${mod > 0 ? '+' : '−'} ${Math.abs(mod)}` : '');

/** What a spell taking its class's says under it, and what is missing: a class on its list whose pool says none yet. */
const classWords = (def: Definition, item: Item, key: 'hit' | 'dc', mod: number | undefined): { said: string; missing: string | null } => {
  const name = key === 'hit' ? 'SPELL HIT' : 'SAVE DC';
  const all = classesSaying(def, key);
  const column = typeOf(def, item.type).columns.find((c) => c.kind === 'classes');
  const listed = column ? itemValues(def, item)[column.id] : null;
  const on = Array.isArray(listed) && listed.length ? all.filter((c) => listed.includes(c.id)) : all;
  const says = on.filter((c) => c.says);
  const said = `Its caster's class's ${name}${added(mod)}${says.length ? `: ${says.map((c) => `${c.label} ${c.says}${added(mod)}`).join(', ')}` : ''}.${says.length > 1 ? ' With two of them, the higher.' : ''}`;
  const without = on.filter((c) => !c.says).map((c) => c.label);
  const where = `write it on ${without.length > 1 ? 'their' : 'its'} CASTING POOL, on CHOICES.`;
  return {
    said,
    missing: !all.some((c) => c.says) ? `No class has a ${name} yet: write one on its CASTING POOL, on CHOICES.`
      : Array.isArray(listed) && listed.length && without.length ? `${without.join(', ')} ${without.length > 1 ? 'have' : 'has'} no ${name} yet: ${where}` : null,
  };
};

/** Its hit in words, and what it still needs. */
export const hitWords = (def: Definition, item: Item): { said: string; missing: string | null } => {
  const hit = hitOf(def, item);
  if (hit.from === 'none') return { said: 'No HIT: CAST rolls its damage only, as a save spell does.', missing: null };
  if (hit.from === 'class') return classWords(def, item, 'hit', hit.mod);
  return { said: 'Its own, whoever casts it.', missing: words(def, item, isHitColumn) ? null : 'Write its HIT, or switch OWN HIT off.' };
};

/** Its DC in words, and what it still needs. */
export const dcWords = (def: Definition, item: Item): { said: string; missing: string | null } => {
  const dc = dcOf(item);
  if (!dc) return { said: 'No DC: its SAVE is said as it is written.', missing: null };
  if (dc.from === 'class') return classWords(def, item, 'dc', dc.mod);
  return { said: 'Its own, whoever casts it.', missing: dc.formula?.trim() ? null : 'Write its DC, or switch OWN DC off.' };
};
