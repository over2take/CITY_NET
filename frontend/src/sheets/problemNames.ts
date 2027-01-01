// Where a problem is, in the GM's own names (2026-12-23): the server says "item new_item_2, price", by the id it keeps, and the id
// stays what a thing was first called; PROBLEMS says "item SPARK, price". Anything with no name found is left as the server said it.

import type { Definition } from './systemsApi';

type Thing = Record<string, unknown>;
const isObject = (v: unknown): v is Thing => !!v && typeof v === 'object' && !Array.isArray(v);
const things = (v: unknown): Thing[] => (Array.isArray(v) ? v.filter(isObject) : []);
const at = (o: unknown, key: string): unknown => (isObject(o) ? o[key] : undefined);
const nameOf = (t: Thing | undefined): string => {
  const name = t && [t.label, t.many, t.name].find((n) => typeof n === 'string' && n.trim());
  return typeof name === 'string' ? name.trim().toUpperCase() : '';
};

/** "item new_item_2, feature glow" as "item SPARK, feature GLOWS". */
export const problemWhere = (def: Definition, where: string): string => {
  const d = def as unknown as Thing;
  const conditions = isObject(d.conditions) ? Object.entries(d.conditions).map(([id, c]) => ({ ...(isObject(c) ? c : {}), id })) : [];
  const top: Record<string, Thing[]> = {
    item: things(at(d.items, 'list')), type: things(at(d.items, 'types')), slot: things(at(d.items, 'slots')), install: things(at(d.items, 'installs')),
    list: things(d.choices), condition: conditions, 'npc tier': things(at(d.npc, 'tiers')),
  };
  // What the last part named, for the options and features in it.
  let inside: Thing | undefined;
  return where.split(', ').map((part) => {
    const m = /^(item|type|slot|install|list|condition|npc tier|option|feature) ([a-z][a-z0-9_]*)$/.exec(part);
    if (!m) return part;
    const [, kind, id] = m;
    const found = (kind === 'option' ? things(inside?.options) : kind === 'feature' ? things(inside?.features) : top[kind]).find((t) => t.id === id);
    if (found) inside = found;
    return nameOf(found) ? `${kind} ${nameOf(found)}` : part;
  }).join(', ');
};
