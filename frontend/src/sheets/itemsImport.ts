// The ITEMS tab's IMPORT as logic (8aL3b; approved mockup docs/mockups/items-layout.html, 2026-11-14, section 5): the
// two files it hands out and what it shows of a preview. The reading is the server's alone (backend
// systemBuilder/itemsImport.js): PREVIEW sends the text and shows what came back, so what the GM is shown is what APPLY
// puts into the draft. Both files are read back by that reader in a test: the example has no mistakes, and a list
// downloaded and imported unchanged changes nothing.
//
//   DOWNLOAD EXAMPLE   made from the system it comes from (the user's call): a section per type it has, headed by that
//                      type's own columns; NEEDS in its own words; COST only where it has an install; made-up rows that
//                      fit each column, dice reading its own names, PICK ONE its own words, a rest its own.
//   DOWNLOAD THIS LIST what its items are now, in the same shape; what a feature does beyond words and uses is a # note.
//
// Either of one type alone (9d3b2; approved mockup docs/mockups/magic-pools.html, answer 13A): its section, its items'
// features, and the notes its columns need, for a spell list kept apart from the gear. COPY EXAMPLE TEXT gives the example
// as text, to paste wherever it is easiest to fill in. A type of spells is told what LEVEL and COST mean.

import { damageList } from './damageTypes';
import type { Definition } from './systemsApi';
import { itemList, itemSlots, itemInstalls, itemFeatures, type Item } from './items';
import { itemTypes, ownTypes, typeOf, itemValues, classesOf, type ItemType, type ItemColumn } from './itemTypes';
import { allStats, formulaList } from './statsRules';
import { restList } from './rests';
import { kindsOf } from './choices';
import { firstKind, takesHeads, takesNote, takesWords, type Takes } from './actionKinds';
import { backCells, backHeads, backNote } from './usesBack';
import { attacksHeads } from './attackWays';
import { higherCells, higherHeads, higherNotes } from './castHigher';
import { criticalHeads } from './criticals';
import { armorHeads } from './armorTakes';
import { ANIMATIONS, animationName } from './attackPlays';
import { isSkillHit, rolledOnes, skillHitSaid } from './skillHit';
import { isHitColumn } from './spellCasting';

export { MAX_BYTES, lineRange } from './choicesImport';

/** What changed in one part of an item or feature, as the server says it. */
export interface ItemsImportPart { part: string; from: string; to: string }
/** A preview: the items part as it would be, what is new and what changes, and each line skipped and why. */
export interface ItemsImportPreview {
  items: Record<string, unknown>;
  added: { items: { line: number; item: string; type: string }[]; features: { line: number; item: string; feature: string }[] };
  changed: {
    items: { line: number; item: string; parts: ItemsImportPart[] }[];
    features: { line: number; item: string; feature: string; parts: ItemsImportPart[] }[];
  };
  same: number;
  skipped: { line: number; message: string }[];
  notes: { line: number; message: string }[];
  changes: number;
}

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/** One cell as a spreadsheet writes it, as CHOICES' files have them: quoted when it must be, no line breaks or tabs. */
const cell = (v: unknown): string => {
  const s = (v === undefined || v === null ? '' : String(v)).replace(/[\r\n\t]+/g, ' ');
  return /[",;]|^\s|\s$|^#/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const row = (...cells: unknown[]) => cells.map(cell).join(', ');

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'system';
/** The file's name: the system's, its type's where it holds one alone (9d3b2), example or not. */
export const itemsFileName = (def: Definition, kind: 'example' | 'list', typeId?: string) => {
  const t = typeId ? itemTypes(def).find((x) => x.id === typeId) : undefined;
  return `${slug(typeof def.name === 'string' ? def.name : '')}-${t ? slug(t.label.trim() || t.id) : 'items'}${kind === 'example' ? '-example' : ''}.csv`;
};

/** The types a file holds: every one, or one alone where it is named (and is one of them). */
const typesIn = (def: Definition, typeId?: string): ItemType[] => {
  const all = itemTypes(def);
  const one = all.filter((t) => t.id === typeId);
  return one.length ? one : all;
};

/** A type's section name: its name as the GM gave it, or its id where another type has the same name. */
const sectionOf = (types: ItemType[], t: ItemType) => {
  const name = (t.label.trim() || t.id).toLowerCase();
  return types.filter((x) => (x.label.trim() || x.id).toLowerCase() === name).length > 1 ? t.id : name;
};
/** A column's head: its name, or its id where the name is taken (by another column or what every item has). */
const headOf = (t: ItemType, c: ItemColumn) => {
  const name = (c.label.trim() || c.id).toLowerCase();
  const clash = ['name', 'needs', 'cost', 'words', 'in shops', 'buy back'].includes(name) || t.columns.filter((x) => (x.label.trim() || x.id).toLowerCase() === name).length > 1;
  return clash ? c.id : name;
};
const hasInstalls = (def: Definition) => itemInstalls(def).length > 0;
/**
 * What every item has after its type's columns: NEEDS, what installing it costs where the game has installs, its WORDS. That
 * cost is INSTALL COST in a type with a COST column of its own, a spell's (9d3b2; backend itemsImport.js reads both).
 */
const ownCost = (t: ItemType) => t.columns.some((c) => (c.label.trim() || c.id).toLowerCase() === 'cost');
const tail = (def: Definition, t?: ItemType) => ['needs', ...(hasInstalls(def) ? [t && ownCost(t) ? 'install cost' : 'cost'] : []), 'words'];

/** Whether a type has a column called price, by name or id: it holds the price (backend itemsImport.js pricedByColumn). */
const pricedByColumn = (t: ItemType) => t.columns.some((c) => c.id.toLowerCase() === 'price' || c.label.trim().toLowerCase() === 'price');
/** The shops' columns a section has (8a7a3b2), in a game with types of its own: an item's own price, where its type has no
 *  column holding it, and IN SHOPS. */
const shopHeads = (def: Definition, t: ItemType) => (ownTypes(def) ? [...(pricedByColumn(t) ? [] : ['price']), 'in shops', 'buy back'] : []);
/** A spell's hit and DC (9d6e1b; approved mockup class-spell-hit), on a type cast from the casting pools, as the server reads them. */
const SPELL_HEADS = ['rolls to hit', 'hit modifier', 'dc', 'dc modifier', 'own dc'];
const spellHeads = (t: ItemType) => (t.cast === 'pools' ? SPELL_HEADS : []);
const signed = (n: unknown) => (Number.isInteger(n) && n !== 0 ? ((n as number) > 0 ? `+${n}` : String(n)) : '');
/** A spell's five cells: ROLLS TO HIT class, own or no; its modifier; DC class or own; its modifier; OWN DC. Blank, unsaid. */
const spellCells = (t: ItemType, item: Obj): string[] => {
  if (t.cast !== 'pools') return [];
  const hit = isObject(item.spell_hit) ? item.spell_hit : null;
  const dc = isObject(item.spell_dc) ? item.spell_dc : null;
  return [
    !hit ? '' : hit.from === 'none' ? 'no' : String(hit.from ?? ''), hit?.from === 'class' ? signed(hit.mod) : '',
    !dc ? '' : String(dc.from ?? ''), dc?.from === 'class' ? signed(dc.mod) : '', dc?.from === 'own' && typeof dc.formula === 'string' ? dc.formula : '',
  ];
};
/** Who a HEALING item heals (2026-12-15), as the server reads it; none where a column of the type has the name. */
const healHeads = (t: ItemType) => (t.columns.some((c) => c.kind === 'heal') && !t.columns.some((c) => (c.label.trim() || c.id).toLowerCase() === 'heals') ? ['heals'] : []);
const healCells = (t: ItemType, heals: unknown) => healHeads(t).map(() => (typeof heals === 'string' ? heals : ''));
/** What using an item TAKES, in a game with KINDS OF ACTION, as the server reads it; none where a column of the type has the name. */
const takesColumn = (def: Definition, t: ItemType) => takesHeads(def, t.columns.map((c) => c.label.trim() || c.id));
const takesCells = (def: Definition, t: ItemType, takes: Takes | undefined) => takesColumn(def, t).map(() => takesWords(def, takes));
/** An item's cells for them: its own price, and IN SHOPS only where it says so, so a file read back changes nothing. */
const shopCells = (def: Definition, t: ItemType, i: { price?: number; in_shops?: boolean; buy_back?: boolean }) => (ownTypes(def)
  ? [...(pricedByColumn(t) ? [] : [typeof i.price === 'number' ? i.price : '']), i.in_shops === true ? 'yes' : i.in_shops === false ? 'no' : '', i.buy_back === true ? 'yes' : i.buy_back === false ? 'no' : ''] : []);

/** What an item needs, in the words a file says it: worn, carried, or a slot's or install's name. */
const needsWord = (def: Definition, needs: string | undefined) => {
  if (!needs || needs === 'worn') return 'worn';
  const named = [...itemSlots(def), ...itemInstalls(def)].find((s) => s.id === needs);
  return named ? (named.label.trim() || named.id).toLowerCase() : needs;
};

/** The rests by the name the reader finds them by: on and named once, else the id. */
const restWords = (def: Definition) => {
  const rests = restList(def);
  const once = (name: string) => rests.filter((r) => r.on && r.name.trim().toLowerCase() === name.trim().toLowerCase()).length === 1;
  return {
    offered: rests.filter((r) => r.on).map((r) => r.name),
    of: (id: string) => { const r = rests.find((x) => x.id === id); return r && r.on && once(r.name) ? r.name : id; },
  };
};

/** A name dice can read, for the made-up rows: a modifier formula first, then a stat. */
const diceName = (def: Definition): string | null => {
  const mod = formulaList(def).map((f) => f.id).find((id) => typeof id === 'string' && id.endsWith('_mod'));
  return mod ?? allStats(def).map((s) => s.id).find((id): id is string => typeof id === 'string') ?? null;
};

/** A DAMAGE column's MOST LINES ARE (8b2b) by the name a hit says, where that type is on; else none. */
const usualName = (def: Definition, c: ItemColumn): string | null => {
  const t = c.usual ? damageList(def).find((d) => d.on && d.id === c.usual) : undefined;
  return t ? t.name.trim().toUpperCase() : null;
};
/** The game's first damage type that is on, by name, for the notes' example. */
const firstType = (def: Definition): string | null => damageList(def).find((d) => d.on)?.name.trim().toUpperCase() ?? null;

/** The columns of [features]. */
const featureHeads = (def: Definition) => ['item, feature, words, uses, refill', ...backHeads(itemList(def).flatMap(itemFeatures)), ...takesHeads(def)].join(', ');

/** A made-up value that fits a column: the first row's, then the second's. */
const sampleOf = (def: Definition, c: ItemColumn, second: boolean): string | number => {
  const name = diceName(def);
  switch (c.kind) {
    // In its column's MOST LINES ARE (8b2b): 1d8 + @might_mod SLASHING DMG.
    case 'damage': { const usual = usualName(def, c); return `${second ? '1d6' : `1d8${name ? ` + @${name}` : ''}`}${usual ? ` ${usual} DMG` : ''}`; }
    case 'heal': return second ? '1d8' : '2d4 + 2';
    case 'dice': return second ? '1d4' : '2d4 + 2';
    // By what it is called: a RANGE a distance, a spell's SAVE one of the game's stats, anything else plain words.
    case 'text': {
      if (/range|reach|distance/i.test(c.label)) return second ? 'melee' : '30 m';
      if (/\bsave\b/i.test(c.label)) return second ? '' : `${allStats(def)[0]?.label ?? 'Reflex'} half`;
      return second ? '' : 'A few words';
    }
    case 'count': return second ? 1 : 6;
    case 'pick': { const w = c.options ?? []; return w.length ? w[second && w.length > 1 ? 1 : 0] : ''; }
    // CLASSES (9d3b1): the game's first, then its first two, by name with ; between.
    case 'classes': return classesOf(def).slice(0, second ? 2 : 1).map((k) => k.label).join('; ');
    // PER LEVEL ABOVE and MARK (9d6a): dice for each level above, and yes or no.
    case 'per_level': return second ? '1d6' : '1d8';
    case 'mark': return second ? 'no' : 'yes';
    // ITEMS NEEDED (9d6d1): the game's first item, used; then its first two, by name, ; between.
    case 'items': { const names = itemList(def).map((i) => i.label.trim() || i.id); return !names.length ? '' : second ? names.slice(0, 2).map((n, k) => `${n} x${k + 1}`).join('; ') : `${names[0]} x1 used`; }
    default: return /price|cost|value/i.test(c.label) ? (second ? 5 : 25) : (second ? 1 : 2);
  }
};

/** The notes at the top of a file: how it is read, in this system's words, for the types it holds. */
const head = (def: Definition, intro: string[], types: ItemType[] = itemTypes(def)): string[] => {
  const name = diceName(def);
  const picks = types.flatMap((t) => t.columns.filter((c) => c.kind === 'pick').map((c) => `${(t.label || t.id).toUpperCase()} ${(c.label || c.id).toUpperCase()}: ${(c.options ?? []).join(', ') || 'no words yet'}`));
  const needs = ['worn', 'carried', ...itemSlots(def).map((s) => `${(s.label || s.id).toLowerCase()} (a slot)`), ...itemInstalls(def).map((s) => `${(s.label || s.id).toLowerCase()} (an install)`)];
  const rests = restWords(def).offered;
  return [
    ...intro,
    '# Lines starting with # are notes and are skipped. A cell with a comma in it needs "quotes".',
    '# Each [section] is one of this system\'s types, headed by its own columns. Matched by name: a name already here is updated',
    '# (and made the section\'s type), a new name is added. Nothing is deleted. An empty cell leaves that part as it is; write - to clear it.',
    '#',
    `# DAMAGE and DICE are dice, like ${name ? `1d8 + @${name}` : '1d8 + 2'}; a DAMAGE may name its type after them, ${firstType(def) ? `1d8 ${firstType(def)} DMG` : '2d6 FIRE DMG'}, or several, 1d8 SLASHING + 2d6 FIRE.`,
    ...(types.some((t) => t.columns.some(isHitColumn)) && rolledOnes(def).length ? [`# A HIT may be a skill's own roll instead of dice: ROLL ${rolledOnes(def)[0].label}. WITH another stat and + a number may follow: ROLL ${rolledOnes(def)[0].label} + 1.`] : []),
    ...(types.some((t) => t.columns.some((c) => c.kind === 'damage')) ? ['# @hit_by in a DAMAGE is how much its hit beat the target\'s DEFENSE by, like 1d6 + @hit_by.'] : []),
    '# A COUNT is how many it holds, 0 to 1000. A NUMBER is a number.',
    ...(picks.length ? [`# PICK ONE is one of its words: ${picks.join('; ')}.`] : []),
    // A type of spells (9d3b2): what its LEVEL and COST are, where it has them.
    ...(types.some((t) => t.cast === 'pools' && t.columns.some((c) => c.id === 'level' && c.kind === 'number'))
      ? ['# LEVEL is the spell\'s level: 0 is a cantrip, always ready and free to cast.'] : []),
    ...(types.some((t) => t.cast === 'pools' && t.columns.some((c) => c.id === 'cost' && c.kind === 'number'))
      ? ['# COST is what casting it spends from a pool of points, like MANA.'] : []),
    ...(types.some((t) => t.columns.some((c) => c.kind === 'per_level'))
      ? ['# PER LEVEL ABOVE is dice added to DAMAGE and HEALING for each level the spell is cast above its own, like 1d6.'] : []),
    ...(types.some((t) => healHeads(t).length)
      ? ['# HEALING is dice that give health back; heals is who gets it: one (person), each (of them, in full) or split (between them).'] : []),
    ...higherNotes(def, types),
    ...(types.some((t) => t.columns.some((c) => c.kind === 'mark'))
      ? ['# A MARK, like RITUAL, is yes or no: yes shows its name as a tag on the line.'] : []),
    ...(types.some((t) => t.cast === 'pools')
      ? ['# rolls to hit is class (the caster\'s class\'s SPELL HIT), own (its own HIT) or no; hit modifier is added to the class\'s, like +2.',
        '# dc is class (the caster\'s class\'s SAVE DC) or own; dc modifier is added to the class\'s; own dc is a formula, like 8 + @wits_mod.'] : []),
    ...(types.some((t) => t.columns.some((c) => c.kind === 'items'))
      ? ['# ITEMS NEEDED, like MATERIALS, is this system\'s items by name, ; between, each with x and how many, and used where a use', '# takes them: Sulfur Pinch x1 used; Chalk x2.'] : []),
    ...(types.some((t) => t.columns.some((c) => c.kind === 'classes'))
      ? [`# CLASSES is several of this system's classes, by name, with ; between: ${classesOf(def).map((k) => k.label).join('; ') || 'none yet'}.`] : []),
    `# needs is when its features count: ${needs.join(', ')}.`,
    ...(hasInstalls(def) ? ['# cost is what installing it costs, for an item that needs an install: fractions are fine, 0.25.'] : []),
    ...(ownTypes(def) ? ['# price is what it costs in the shops, a number (a type with a PRICE column of its own has it there). in shops is yes or no:',
      '# no keeps it out of every shop, only given; yes needs a price.',
      '# buy back is whether a shop buys one back, yes or no; empty, as its type says.'] : []),
    ...takesNote(def),
    ...(types.some((t) => attacksHeads(t).length) ? ['# attacks is melee or ranged: what a hit plays on the map. Empty leaves it as it is, its type\'s to start; - clears it.',
      `# animation is what it plays: ${ANIMATIONS.map((a) => a.name.toLowerCase()).join(', ')}. Empty leaves it as it is; - clears it.`] : []),
    ...(types.some((t) => criticalHeads(def, t).length) ? ['# critical is the face a hit with it is critical on, that or higher: a number or a formula. Empty leaves it as it is, the game\'s to start; - clears it.'] : []),
    ...(types.some((t) => armorHeads(def, t).length) ? ['# armor counts is how much of a target\'s armor stops a hit with it: full, half (rounded up) or none. Empty leaves it as it is.'] : []),
    `# [features]: refill is one of this system's rests, by name: ${rests.length ? rests.join(', ') : 'none (it has none on)'}. It needs uses.`,
    ...backNote(itemList(def).flatMap(itemFeatures)),
    '# Modifiers, rolls and roll changes are set in the builder; an import never changes them.',
  ];
};

/**
 * The import box's grey hint (8a7a5): this system's first type as its section, headed by the columns the file has, and the
 * features section. It showed a fixed [gear] in every game.
 */
export const itemsHint = (def: Definition): string => {
  const types = itemTypes(def);
  const t = types[0];
  return 'Paste a table here, or upload a file. DOWNLOAD EXAMPLE gives one in the right shape.\n\n'
    + `[${sectionOf(types, t)}]\n${['name', ...t.columns.map((c) => headOf(t, c)), ...shopHeads(def, t), ...spellHeads(t), ...healHeads(t), ...higherHeads(def, t), ...takesColumn(def, t), ...attacksHeads(t), ...criticalHeads(def, t), ...armorHeads(def, t), ...tail(def, t)].join(', ')}\n\n[features]\n${featureHeads(def)}`;
};

/** DOWNLOAD EXAMPLE: a file made from this system, a section per type (or one alone), with made-up rows that fit each column. */
export const exampleItemsFile = (def: Definition, typeId?: string): string => {
  const all = itemTypes(def);
  const types = typesIn(def, typeId);
  const installs = itemInstalls(def);
  const slots = itemSlots(def);
  const rest = restWords(def).offered[0] ?? '';
  const lines = [
    ...head(def, [
      `# Items for ${def.name || 'this system'}, to import on the builder's ITEMS page (IMPORT on the ITEMS tab).`,
      '# The rows below are made up, to show the shape: replace them with your own.',
    ], types),
  ];
  // The second row of each needs something else where the system has it: a slot, else an install (with its cost), else carried.
  const other = slots[0] ?? installs[0];
  const secondNeeds = other ? (other.label.trim() || other.id).toLowerCase() : 'carried';
  const secondCost = installs.some((s) => s.id === other?.id) ? 1 : '';
  types.forEach((t) => {
    const one = t.one?.trim() || t.label.trim() || t.id;
    lines.push('', `[${sectionOf(all, t)}]`, ['name', ...t.columns.map((c) => headOf(t, c)), ...shopHeads(def, t), ...spellHeads(t), ...healHeads(t), ...higherHeads(def, t), ...takesColumn(def, t), ...attacksHeads(t), ...criticalHeads(def, t), ...armorHeads(def, t), ...tail(def, t)].join(', '));
    // The first sold at a price, the second kept out of the shops (8a7a3b2).
    // A spell (9d6e1b): the first rolls with its caster's class, +2, its DC the class's; the second rolls no attack.
    lines.push(row(`Sample ${one}`, ...t.columns.map((c) => sampleOf(def, c, false)), ...shopCells(def, t, { price: 25, in_shops: true }), ...spellCells(t, { spell_hit: { from: 'class', mod: 2 }, spell_dc: { from: 'class' } }), ...healCells(t, 'one'), ...higherCells(def, t, { temp: true, higher_every: 2, targets: { count: 1, more: 1 } }), ...takesColumn(def, t).map(() => firstKind(def)), ...attacksHeads(t).map((h) => (h === 'attacks' ? 'ranged' : 'arrow')), ...criticalHeads(def, t).map(() => 19), ...armorHeads(def, t).map(() => 'half'), 'worn', ...(installs.length ? [''] : []), 'What the table reads about it.'));
    lines.push(row(`Sample ${one} 2`, ...t.columns.map((c) => sampleOf(def, c, true)), ...shopCells(def, t, { in_shops: false }), ...spellCells(t, { spell_hit: { from: 'none' } }), ...healCells(t, 'split'), ...higherCells(def, t), ...takesColumn(def, t).map(() => 'NONE'), ...attacksHeads(t).map(() => ''), ...criticalHeads(def, t).map(() => ''), ...armorHeads(def, t).map(() => 'full'), secondNeeds, ...(installs.length ? [secondCost] : []), ''));
  });
  const first = types[0];
  lines.push('', '[features]', featureHeads(def),
    row(`Sample ${first.one?.trim() || first.label.trim() || first.id}`, 'A feature', 'What it does, in words.', rest ? 1 : '', rest, ...backHeads(itemList(def).flatMap(itemFeatures)).map(() => ''), ...takesHeads(def).map(() => firstKind(def))), '');
  return lines.join('\n');
};

/** ITEMS NEEDED (9d6d1) as a cell says it, as the server reads it: "Sulfur Pinch x1 used; Chalk x2". */
const needsCell = (def: Definition, value: unknown[]): string => value.filter(isObject).map((n) => {
  const item = itemList(def).find((i) => i.id === n.item);
  return `${item ? item.label.trim() || item.id : String(n.item)} x${n.count}${n.used === true ? ' used' : ''}`;
}).join('; ');

/** A value as its cell says it: CLASSES (9d3b1) by name, ; between, in the game's order; a MARK (9d6a) yes; ITEMS NEEDED (9d6d1) by name; the rest as kept. */
const cellOf = (def: Definition, c: ItemColumn, value: unknown): unknown => (c.kind === 'classes' && Array.isArray(value)
  ? classesOf(def).filter((k) => value.includes(k.id)).map((k) => k.label).join('; ') : c.kind === 'mark' ? (value === true ? 'yes' : '')
    : c.kind === 'items' ? (Array.isArray(value) ? needsCell(def, value) : '') : isHitColumn(c) && isSkillHit(value) ? skillHitSaid(def, value) : value ?? '');

/** The words an item's feature has beyond what a file carries, for its # note. */
const ALSO: Record<string, string> = { healing: 'healing', spends: 'what it spends', putsOn: 'the condition it puts on', modifier: 'modifiers', resistance: 'resistances', roll: 'rolls it gives', change: 'roll changes' };

/** DOWNLOAD THIS LIST: the system's items as they are now (or one type's alone), to keep as a copy or edit and import back. */
export const itemsListFile = (def: Definition, typeId?: string): string => {
  const all = itemTypes(def);
  const types = typesIn(def, typeId);
  const items = itemList(def).filter((i) => types.some((t) => t.id === typeOf(def, i.type).id));
  const rests = restWords(def);
  const lines = [...head(def, [`# The items of ${def.name || 'this system'} as they are now. Edit them and import them back; rows left as they are change nothing.`], types)];
  for (const t of types) {
    const mine = items.filter((i) => typeOf(def, i.type).id === t.id);
    if (!mine.length && ownTypes(def)) continue;
    lines.push('', `[${sectionOf(all, t)}]`, ['name', ...t.columns.map((c) => headOf(t, c)), ...shopHeads(def, t), ...spellHeads(t), ...healHeads(t), ...higherHeads(def, t), ...takesColumn(def, t), ...attacksHeads(t), ...criticalHeads(def, t), ...armorHeads(def, t), ...tail(def, t)].join(', '));
    for (const i of mine) {
      const values = itemValues(def, i);
      lines.push(row(i.label, ...t.columns.map((c) => cellOf(def, c, values[c.id])), ...shopCells(def, t, i), ...spellCells(t, i as unknown as Obj), ...healCells(t, i.heals), ...higherCells(def, t, i), ...takesCells(def, t, i.takes), ...attacksHeads(t).map((h) => (h === 'attacks' ? i.attacks ?? '' : i.animation ? animationName(i.animation).toLowerCase() : '')), ...criticalHeads(def, t).map(() => i.critical ?? ''), ...armorHeads(def, t).map(() => i.armor_counts ?? 'full'), needsWord(def, i.needs),
        ...(hasInstalls(def) ? [typeof i.cost === 'number' ? i.cost : ''] : []), i.description ?? ''));
    }
  }
  lines.push('', '[features]', featureHeads(def));
  for (const i of items) {
    for (const f of itemFeatures(i)) {
      const also = kindsOf(f).filter((k) => ALSO[k]).map((k) => ALSO[k]);
      if (also.length) lines.push(`# ${i.label} · ${f.label} also has ${also.join(', ')}, set in the builder`);
      const uses = isObject(f.uses) && f.uses.count !== undefined ? String(f.uses.count) : '';
      const refill = uses && typeof f.uses?.refill === 'string' ? rests.of(f.uses.refill) : '';
      lines.push(row(i.label, f.label, f.text ?? '', uses, refill, ...backCells(items.flatMap(itemFeatures), f, rests.of), ...takesHeads(def).map(() => takesWords(def, f.takes))));
    }
  }
  return [...lines, ''].join('\n');
};

/** The definition with a previewed items part put in place. */
export const withImportedItems = (def: Definition, items: Record<string, unknown>): Definition => {
  const next: Definition = { ...def };
  if (Object.keys(items).length) next.items = items; else delete next.items;
  return next;
};

const short = (s: string) => (s.length > 60 ? `${s.slice(0, 59)}…` : s);

/** One change as the preview says it: DAMAGE 2d6 → 2d6 + @might; NEEDS WORN → ATTUNED; WORDS "…" → "…". */
export const itemPartText = (def: Definition, p: ItemsImportPart): string => {
  const shown = (v: string) => {
    if (v === '' || v === undefined || v === null) return 'nothing';
    if (p.part === 'needs') return needsWord(def, v).toUpperCase();
    if (p.part === 'refill') return (restList(def).find((r) => r.id === v)?.name ?? v).toUpperCase();
    // CLASSES (9d3b2): the server says ids, ; between; the GM reads the classes' names.
    if (itemTypes(def).some((t) => t.columns.some((c) => c.kind === 'classes' && (c.label.trim() || c.id).toLowerCase() === p.part))) {
      return v.split('; ').map((id) => (classesOf(def).find((k) => k.id === id)?.label ?? id).toUpperCase()).join(', ');
    }
    return p.part === 'words' ? `"${short(v)}"` : v;
  };
  return `${p.part.toUpperCase()} ${shown(p.from)} → ${shown(p.to)}`;
};

/** The ids of every item and item feature, to say which an APPLY added. */
export const itemIdsOf = (items: Record<string, unknown> | undefined): string[] =>
  (Array.isArray(items?.list) ? items!.list as Item[] : []).filter(isObject).flatMap((i) => [i.id, ...itemFeatures(i as Item).map((f) => f.id)]);
