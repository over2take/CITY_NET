// A thing of an NPC tier's own (approved mockup docs/mockups/features-and-dice.html, 2026-12-28): a line of one of ITEMS' types, on no
// list. Its form is an item's, so it is put among the draft's items under a name of its own to be filled in, and taken out again: the
// definition kept never has it there.

import type { Definition } from './systemsApi';
import type { Brought } from './npcs';
import { columnName, itemTypes, itemValues, ownTypes, typeOf, type ItemColumn } from './itemTypes';
import { canAttack } from './attackWays';
import type { Item } from './items';

/** The id it goes by while it is filled in: no item's, whose ids start with a letter. */
export const THING_ID = '0-tier-thing';

/** The thing as an item is. */
export const asItem = (thing: Brought): Item => ({ id: THING_ID, label: thing.name ?? '', ...(thing.type ? { type: thing.type } : {}), ...(thing.values ? { values: thing.values } : {}),
  ...(thing.attacks ? { attacks: thing.attacks } : {}), ...(thing.animation ? { animation: thing.animation } : {}) });

/** With its ATTACKS or ANIMATION; undefined, and it is as its type again. */
export const thingPlays = (thing: Brought, change: Pick<Brought, 'attacks' | 'animation'>): Brought => {
  const next: Brought = { ...thing, ...change };
  if (!next.attacks) delete next.attacks;
  if (!next.animation) delete next.animation;
  return next;
};

/** The draft with the thing among its items, for its form. */
export const withThing = (def: Definition, thing: Brought): Definition => {
  const items = (def.items ?? {}) as { list?: unknown[] };
  return { ...def, items: { ...items, list: [...(Array.isArray(items.list) ? items.list : []), asItem(thing)] } } as Definition;
};

const withValues = (thing: Brought, values: Record<string, unknown> | undefined): Brought => {
  const next: Brought = { ...thing, values };
  if (!values || !Object.keys(values).length) delete next.values;
  return next;
};

/** The thing as its form left it, from the draft it was put in. */
export const thingFrom = (edited: Definition, thing: Brought): Brought => {
  const list = ((edited.items ?? {}) as { list?: Item[] }).list ?? [];
  const values = list.find((i) => i.id === THING_ID)?.values;
  return withValues(thing, values);
};

/** + WRITE ONE: an attack where a type of the game's attacks, else a thing of its first. */
export const newThing = (def: Definition): Brought => {
  const types = ownTypes(def) ? itemTypes(def) : [];
  const type = types.find(canAttack) ?? types[0];
  return { name: type && canAttack(type) ? 'Attack' : 'Thing', ...(type ? { type: type.id } : {}) };
};

/** Made another type: the values of columns both have, of the same kind, kept, and how it attacks where it still does. */
export const thingAs = (def: Definition, thing: Brought, typeId: string): Brought => {
  const [from, to] = [typeOf(def, thing.type), typeOf(def, typeId)];
  const values = Object.fromEntries(Object.entries(thing.values ?? {}).filter(([id]) => { const c = to.columns.find((x) => x.id === id); return !!c && from.columns.find((x) => x.id === id)?.kind === c.kind; }));
  const next = withValues({ ...thing, type: to.id }, values);
  return canAttack(to) ? next : thingPlays(next, { attacks: undefined, animation: undefined });
};

/** The columns it fills in: its type's, but for a price, as it is in no shop. */
export const thingColumns = (def: Definition, thing: Brought): ItemColumn[] => (ownTypes(def) ? typeOf(def, thing.type).columns.filter((c) => c.id !== 'price') : []);

/** What it says of itself, in a line: "HIT 1d20 + 7 · DAMAGE 1d6 + 4 PIERCING". */
export const thingWords = (def: Definition, thing: Brought): string => {
  const values = itemValues(def, asItem(thing));
  return thingColumns(def, thing).map((c) => {
    const v = values[c.id];
    const name = columnName(c).toUpperCase();
    return v === true ? name : typeof v === 'string' || typeof v === 'number' ? `${name} ${v}` : '';
  }).filter(Boolean).join(' · ');
};
