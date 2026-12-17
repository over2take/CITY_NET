import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import {
  GEAR, PRESETS, LIMITS, itemTypes, ownTypes, typeOf, itemValues, withNewType, withType, withoutType, withNewColumn, withColumn,
  withoutColumn, withItemType, withItemValue, wordsFrom, withoutRefillBy, withoutReloadFrom, withDefaultType, BANDS, bandOf, KINDS, kindsFor, classesOf, type ItemType,
  needsOf, needChoices, needsWords, withoutNeedOf,
} from '../itemTypes';
import { withoutItem, withMadeNeed } from '../items';
import { withNewRest, withoutRest } from '../rests';
import type { Definition } from '../systemsApi';

/**
 * ITEM TYPES as logic (8a2; approved mockup docs/mockups/item-types.html, 2026-11-14): types from a preset or blank,
 * their names and columns, each column's kind and what it has, an item's type and values. Each step is held to the
 * server's own checks (backend/systemBuilder/itemTypes.js, through definition.js).
 */

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../../../../backend/systemBuilder/definition.js');
const server = require_('../../../../backend/systemBuilder/itemTypes.js');

const BASE = {
  format: 1, name: 'Typed', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  items: { list: [{ id: 'sword', label: 'Sword' }, { id: 'rounds', label: 'Pistol Rounds' }] },
} as unknown as Definition;
const sound = (def: Definition) => expect(checkDefinition(def).problems).toEqual([]);
const typesIn = (def: Definition) => (def.items as { types?: ItemType[] } | undefined)?.types;
const listIn = (def: Definition) => (def.items as { list?: Record<string, unknown>[] }).list!;
const weapons = () => withNewType(BASE, 'weapon')!.definition;

describe('the types', () => {
  it('GEAR where the system makes none, as the server has it, stored only once changed', () => {
    expect(itemTypes(BASE)).toEqual([GEAR]);
    expect(GEAR).toEqual(server.GEAR);
    expect(ownTypes(BASE)).toBe(false);
    expect(ownTypes({ ...BASE, items: { types: ['x', { label: 'no id' }] } } as unknown as Definition)).toBe(false);
    // A column of a kind there isn't is passed over.
    expect(itemTypes({ items: { types: [{ id: 't', label: 'T', columns: [{ id: 'a', label: 'A', kind: 'odd' }, { id: 'b', label: 'B', kind: 'text' }] }] } } as unknown as Definition)[0].columns.map((c) => c.id)).toEqual(['b']);
    // What it hands out is a copy: changed, GEAR stays.
    itemTypes(BASE)[0].columns[0].label = 'CHANGED';
    expect(GEAR.columns[0].label).toBe('WEIGHT');
    expect(typeOf(BASE, 'gone').id).toBe('gear');
    // The same limits as the server's.
    for (const k of ['types', 'columns', 'options', 'word', 'text', 'count', 'reload', 'unit'] as const) expect(LIMITS[k], k).toBe(server.LIMITS[k]);
  });

  it('a preset beside GEAR, its id its own; each preset sound as it comes', () => {
    const made = withNewType(BASE, 'weapon')!;
    expect(made.id).toBe('weapons');
    expect(typesIn(made.definition)!.map((t) => t.id)).toEqual(['gear', 'weapons']);
    expect(typesIn(made.definition)![1].columns.map((c) => `${c.id}:${c.kind}`)).toEqual(['hit:dice', 'damage:damage', 'range:text', 'ammo:count', 'weight:number', 'price:number']);
    sound(made.definition);
    typesIn(made.definition)![1].columns[0].label = 'CHANGED';
    // WEAPON's HIT first (a DICE column, its to-hit), then DAMAGE.
    expect(PRESETS[0].type.columns.slice(0, 2).map((c) => `${c.label}:${c.kind}`)).toEqual(['HIT:dice', 'DAMAGE:damage']);
    let def = BASE;
    for (const p of PRESETS) def = withNewType(def, p.id)!.definition;
    expect(typesIn(def)!.map((t) => t.id)).toEqual(['gear', 'weapons', 'armor', 'gear_2', 'consumables', 'spells']);
    sound(def);
    // The preset is copied, never shared.
    typesIn(def)![2].columns[0].label = 'CHANGED';
    expect(PRESETS[1].type.columns[0].label).toBe('DEFENSE');
  });

  it('blank: NEW TYPE, a Thing, with a WEIGHT; none past the most', () => {
    const made = withNewType(BASE)!;
    expect(typesIn(made.definition)![1]).toEqual({ id: 'new_type', label: 'NEW TYPE', one: 'Thing', columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number', unit: 'LB' }] });
    let def = BASE;
    for (let i = 1; i < LIMITS.types; i += 1) def = withNewType(def)!.definition;
    expect(itemTypes(def)).toHaveLength(LIMITS.types);
    expect(withNewType(def)).toBeNull();
    sound(def);
  });

  it('a name and ONE changed, the id kept; a blank ONE stores nothing', () => {
    let def = withType(weapons(), 'weapons', { label: 'ARMS', one: 'Arm' });
    expect(typesIn(def)![1]).toMatchObject({ id: 'weapons', label: 'ARMS', one: 'Arm' });
    def = withType(def, 'weapons', { one: '  ' });
    expect(typesIn(def)![1]).not.toHaveProperty('one');
    sound(def);
    // GEAR changed is GEAR stored.
    expect(typesIn(withType(BASE, 'gear', { label: 'STUFF' }))).toEqual([{ ...GEAR, label: 'STUFF' }]);
  });

  it('removed: its items to the first type left, with nothing filled in; the last stays', () => {
    let def = withItemType(weapons(), 'sword', 'weapons');
    def = withItemValue(def, 'sword', 'damage', '1d8');
    def = withItemValue(def, 'rounds', 'weight', 0.05);
    const gone = withoutType(def, 'weapons');
    expect(typesIn(gone)!.map((t) => t.id)).toEqual(['gear']);
    expect(listIn(gone)).toEqual([{ id: 'sword', label: 'Sword' }, { id: 'rounds', label: 'Pistol Rounds', values: { weight: 0.05 } }]);
    sound(gone);
    // The first gone: an item that said nothing was it, and keeps nothing either.
    const first = withoutType(def, 'gear');
    expect(listIn(first)).toEqual([{ id: 'sword', label: 'Sword', type: 'weapons', values: { damage: '1d8' } }, { id: 'rounds', label: 'Pistol Rounds' }]);
    sound(first);
    expect(withoutType(BASE, 'gear')).toBe(BASE);
    expect(withoutType(gone, 'gear')).toBe(gone);
  });
});

describe('the DEFAULT type (8aL1)', () => {
  it('moved to the top; an item that said nothing, or named a type gone, is said to be the old default, its values kept', () => {
    let def = withNewType(weapons(), 'armor')!.definition;
    def = withItemValue(def, 'rounds', 'weight', 0.05);
    def = withItemType(def, 'sword', 'weapons');
    def = { ...def, items: { ...(def.items as object), list: [...listIn(def), { id: 'old', label: 'Old', type: 'gone' }] } } as unknown as Definition;
    const moved = withDefaultType(def, 'armor');
    expect(typesIn(moved)!.map((t) => t.id)).toEqual(['armor', 'gear', 'weapons']);
    expect(listIn(moved)).toEqual([
      { id: 'sword', label: 'Sword', type: 'weapons' },
      { id: 'rounds', label: 'Pistol Rounds', type: 'gear', values: { weight: 0.05 } },
      { id: 'old', label: 'Old', type: 'gear' },
    ]);
    // Nobody changed type.
    listIn(def).forEach((i, k) => expect(typeOf(moved, listIn(moved)[k].type).id, String(i.id)).toBe(typeOf(def, i.type).id));
    // Already the default, or gone: as it was.
    expect(withDefaultType(def, 'gear')).toBe(def);
    expect(withDefaultType(def, 'nope')).toBe(def);
    sound(withDefaultType(weapons(), 'weapons'));
  });
});

describe('the columns', () => {
  it('a new NUMBER column, its id from its name; none past the most', () => {
    const made = withNewColumn(weapons(), 'weapons')!;
    expect(made.id).toBe('new_column');
    expect(itemTypes(made.definition)[1].columns.at(-1)).toEqual({ id: 'new_column', label: 'NEW COLUMN', kind: 'number' });
    expect(withNewColumn(made.definition, 'weapons')!.id).toBe('new_column_2');
    expect(withNewColumn(BASE, 'gone')).toBeNull();
    let def = BASE;
    for (let i = 2; i < LIMITS.columns; i += 1) def = withNewColumn(def, 'gear')!.definition;
    expect(itemTypes(def)[0].columns).toHaveLength(LIMITS.columns);
    expect(withNewColumn(def, 'gear')).toBeNull();
    sound(def);
  });

  it('a new kind keeps only its own parts, and the items lose their value for it', () => {
    let def = withItemType(weapons(), 'sword', 'weapons');
    def = withItemValue(def, 'sword', 'ammo', 6);
    def = withItemValue(def, 'sword', 'range', 'melee');
    def = withColumn(def, 'weapons', 'ammo', { refill: 'long_rest', reload: ['rounds'] });
    expect(itemTypes(def)[1].columns[3]).toEqual({ id: 'ammo', label: 'AMMO', kind: 'count', button: 'FIRE', refill: 'long_rest', reload: ['rounds'] });
    sound(def);
    const text = withColumn(def, 'weapons', 'ammo', { kind: 'text' });
    expect(itemTypes(text)[1].columns[3]).toEqual({ id: 'ammo', label: 'AMMO', kind: 'text' });
    expect(listIn(text)[0].values).toEqual({ range: 'melee' });
    sound(text);
    // PICK ONE starts with no words, which the server asks for.
    const pick = withColumn(def, 'weapons', 'range', { kind: 'pick' });
    expect(itemTypes(pick)[1].columns[2]).toEqual({ id: 'range', label: 'RANGE', kind: 'pick', options: [] });
    expect(checkDefinition(pick).problems).toEqual([{ where: 'type weapons, column range, options', message: 'The words to pick one of' }]);
    expect(listIn(pick)[0].values).toEqual({ ammo: 6 });
    // The same kind again changes nothing of the items.
    expect(listIn(withColumn(def, 'weapons', 'ammo', { kind: 'count' }))[0].values).toEqual({ ammo: 6, range: 'melee' });
    // Only the type's own items: GEAR's Pistol Rounds keep a WEIGHT of the same id.
    const geared = withItemValue(withItemValue(def, 'rounds', 'weight', 0.05), 'sword', 'weight', 3);
    expect(listIn(withColumn(geared, 'weapons', 'weight', { kind: 'text' }))).toEqual([
      { id: 'sword', label: 'Sword', type: 'weapons', values: { ammo: 6, range: 'melee' } }, { id: 'rounds', label: 'Pistol Rounds', values: { weight: 0.05 } }]);
  });

  it('a name, a unit, a button: kept to their most, a blank one storing nothing', () => {
    let def = withColumn(BASE, 'gear', 'weight', { label: 'HEFT', unit: 'KILOGRAMS AND MORE' });
    expect(itemTypes(def)[0].columns[0]).toEqual({ id: 'weight', label: 'HEFT', kind: 'number', unit: 'KILOGRAMS AN' });
    def = withColumn(def, 'gear', 'weight', { unit: ' ' });
    expect(itemTypes(def)[0].columns[0]).not.toHaveProperty('unit');
    def = withColumn(weapons(), 'weapons', 'ammo', { button: '' });
    expect(itemTypes(def)[1].columns[3]).not.toHaveProperty('button');
    def = withColumn(def, 'weapons', 'ammo', { button: 'X'.repeat(40), refill: '' });
    expect(itemTypes(def)[1].columns[3]).toEqual({ id: 'ammo', label: 'AMMO', kind: 'count', button: 'X'.repeat(LIMITS.word) });
    sound(def);
    expect(withColumn(BASE, 'gear', 'gone', { label: 'X' })).toBe(BASE);
  });

  it('the items it reloads from: each once, at most ten', () => {
    const many = Array.from({ length: 12 }, (_, i) => `r${i}`);
    const def = withColumn(weapons(), 'weapons', 'ammo', { reload: ['rounds', 'rounds', ...many] });
    expect(itemTypes(def)[1].columns[3].reload).toEqual(['rounds', ...many.slice(0, 9)]);
    expect(itemTypes(withColumn(def, 'weapons', 'ammo', { reload: [] }))[1].columns[3]).not.toHaveProperty('reload');
  });

  it('PICK ONE\'s words: typed with commas; a word gone goes from the items', () => {
    expect(wordsFrom(' LIGHT, HEAVY ,, LIGHT,')).toEqual(['LIGHT', 'HEAVY']);
    let def = withNewType(BASE, 'armor')!.definition;
    def = withItemType(def, 'sword', 'armor');
    def = withItemValue(def, 'sword', 'type', 'HEAVY');
    def = withItemValue(def, 'sword', 'defense', 2);
    sound(def);
    const kept = withColumn(def, 'armor', 'type', { options: ['LIGHT', 'HEAVY'] });
    expect(listIn(kept)[0].values).toEqual({ type: 'HEAVY', defense: 2 });
    const gone = withColumn(def, 'armor', 'type', { options: ['LIGHT'] });
    expect(listIn(gone)[0].values).toEqual({ defense: 2 });
    sound(gone);
    expect(itemTypes(withColumn(def, 'armor', 'type', { options: Array.from({ length: 25 }, (_, i) => `W${i}`) }))[1].columns[1].options).toHaveLength(LIMITS.options);
  });

  it('removed, with each item\'s value for it', () => {
    let def = withItemValue(BASE, 'sword', 'weight', 3);
    def = withItemValue(def, 'sword', 'price', 15);
    def = withoutColumn(def, 'gear', 'weight');
    expect(itemTypes(def)[0].columns.map((c) => c.id)).toEqual(['price']);
    expect(listIn(def)[0].values).toEqual({ price: 15 });
    sound(def);
  });
});

describe('an item\'s type and values', () => {
  it('values filled and taken away; with GEAR alone, no types stored', () => {
    let def = withItemValue(BASE, 'sword', 'weight', 3);
    expect(listIn(def)[0]).toEqual({ id: 'sword', label: 'Sword', values: { weight: 3 } });
    expect(typesIn(def)).toBeUndefined();
    def = withItemValue(def, 'sword', 'weight', undefined);
    expect(listIn(def)[0]).toEqual({ id: 'sword', label: 'Sword' });
    def = withItemValue(withItemType(weapons(), 'sword', 'weapons'), 'sword', 'damage', '1d8 + @might');
    def = withItemValue(def, 'sword', 'range', '  ');
    expect(listIn(def)[0]).toEqual({ id: 'sword', label: 'Sword', type: 'weapons', values: { damage: '1d8 + @might' } });
    sound(def);
    expect(itemValues(def, listIn(def)[0])).toStrictEqual({ damage: '1d8 + @might' });
  });

  it('made another type: only the values of columns both have, of the same kind, kept', () => {
    let def = withNewType(weapons(), 'armor')!.definition;
    def = withColumn(def, 'armor', 'weight', { kind: 'text' });
    def = withItemType(def, 'sword', 'weapons');
    for (const [c, v] of [['damage', '1d8'], ['weight', 3], ['price', 15]] as const) def = withItemValue(def, 'sword', c, v);
    const armor = withItemType(def, 'sword', 'armor');
    expect(listIn(armor)[0]).toEqual({ id: 'sword', label: 'Sword', type: 'armor', values: { price: 15 } });
    sound(armor);
    expect(withItemType(def, 'sword', 'gone')).toBe(def);
    // Back to GEAR where the system makes none: its type named, its values kept, and still no types stored.
    const back = withItemType(withItemValue(BASE, 'sword', 'weight', 3), 'sword', 'gear');
    expect(listIn(back)[0]).toEqual({ id: 'sword', label: 'Sword', type: 'gear', values: { weight: 3 } });
    expect(typesIn(back)).toBeUndefined();
  });
});

describe('what goes with a rest or an item', () => {
  it('a rest removed refills nothing; an item removed is reloaded from no longer', () => {
    const { definition: rested, id: restId } = withNewRest(weapons())!;
    let def = withColumn(rested, 'weapons', 'ammo', { refill: restId, reload: ['rounds', 'sword'] });
    sound(def);
    def = withoutRest(def, restId);
    expect(itemTypes(def)[1].columns[3]).toEqual({ id: 'ammo', label: 'AMMO', kind: 'count', button: 'FIRE', reload: ['rounds', 'sword'] });
    def = withoutItem(def, 'rounds');
    expect(itemTypes(def)[1].columns[3].reload).toEqual(['sword']);
    def = withoutItem(def, 'sword');
    expect(itemTypes(def)[1].columns[3]).not.toHaveProperty('reload');
    sound(def);
    // Nothing to change: the same definition back.
    expect(withoutRefillBy(BASE, 'x')).toBe(BASE);
    const armed = weapons();
    expect(withoutRefillBy(armed, 'x')).toBe(armed);
    expect(withoutReloadFrom(armed, 'x')).toBe(armed);
  });
});

describe('a type\'s band on the sheet (G1)', () => {
  it('the three bands as the server has them; each preset\'s, GEAR in PACK; unsaid, PACK', () => {
    expect(BANDS.map((b) => b.id)).toEqual(server.BANDS);
    expect(PRESETS.map((p) => `${p.id}:${bandOf(p.type)}`)).toEqual(['weapon:equipped', 'armor:equipped', 'gear:pack', 'consumable:usable', 'spell:usable']);
    expect(bandOf({})).toBe('pack');
    expect(bandOf({ on_sheet: 'belt' })).toBe('pack');
    for (const t of [{}, { on_sheet: 'usable' }, { on_sheet: 'belt' }]) expect(bandOf(t), JSON.stringify(t)).toBe(server.bandOf(t));
  });

  it('changed; PACK, as unsaid, stores nothing; sound each way', () => {
    let def = withType(weapons(), 'weapons', { on_sheet: 'usable' });
    expect(typesIn(def)![1].on_sheet).toBe('usable');
    sound(def);
    def = withType(def, 'weapons', { on_sheet: 'pack' });
    expect(typesIn(def)![1]).not.toHaveProperty('on_sheet');
    sound(def);
  });
});

describe('a type of spells (9d3b1; approved mockup spells-at-the-table)', () => {
  const CLASSED = {
    ...BASE,
    choices: [
      { id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'wizard', label: 'Wizard' }, { id: 'warlock', label: 'Warlock' }] },
      { id: 'feats', one: 'Feat', many: 'Feats', options: [{ id: 'tough', label: 'Tough' }] },
    ],
    items: { ...(BASE.items as object), slots: [{ id: 'prepared', label: 'PREPARED', count: 3 }] },
  } as unknown as Definition;

  it('the game\'s classes, as the server reads them', () => {
    expect(classesOf(CLASSED)).toEqual([{ id: 'wizard', label: 'Wizard' }, { id: 'warlock', label: 'Warlock' }]);
    // A list set ITS OPTIONS HAVE SPELL LISTS (9d4b3): its options too.
    const domains = (spell_lists?: boolean) => ({ ...CLASSED, choices: [...(CLASSED.choices as object[]), { id: 'domains', one: 'Domain', many: 'Domains', ...(spell_lists ? { spell_lists } : {}), options: [{ id: 'war', label: 'War Domain' }] }] }) as never;
    expect(classesOf(domains(true)).map((c) => c.id)).toEqual(['wizard', 'warlock', 'war']);
    expect(classesOf(domains()).map((c) => c.id)).toEqual(['wizard', 'warlock']);
    // Each once, by id where the name is blank; a list without levels holds none.
    const odd = { choices: [...(CLASSED.choices as object[]), { id: 'more', levelled: true, options: [{ id: 'wizard', label: 'Again' }, { id: 'monk', label: ' ' }, 'x'] }] } as unknown as Definition;
    expect(classesOf(odd)).toEqual([{ id: 'wizard', label: 'Wizard' }, { id: 'warlock', label: 'Warlock' }, { id: 'monk', label: 'monk' }]);
    expect(classesOf(odd)).toEqual(server.classesOf(odd));
    expect(classesOf(BASE)).toEqual([]);
  });

  it('CLASSES is a kind, as the server\'s are', () => {
    expect(KINDS.map((k) => k.id)).toEqual(server.KINDS);
    const kept = itemTypes({ items: { types: [{ id: 't', label: 'T', columns: [{ id: 'c', label: 'C', kind: 'classes' }] }] } } as unknown as Definition);
    expect(kept[0].columns).toEqual([{ id: 'c', label: 'C', kind: 'classes' }]);
  });

  it('the SPELL preset: HIT, LEVEL, COST, CLASSES, RANGE, DAMAGE, HEALING, SAVE, AT HIGHER LEVELS, RITUAL, CONCENTRATION, MATERIALS, cast from the pools, sound', () => {
    const made = withNewType(CLASSED, 'spell')!;
    const spells = typesIn(made.definition)!.find((t) => t.id === 'spells')!;
    expect(spells.columns.map((c) => `${c.id}:${c.kind}`)).toEqual(['hit:dice', 'level:number', 'cost:number', 'classes:classes', 'range:text', 'damage:damage',
      'healing:heal', 'save:text', 'higher:per_level', 'ritual:mark', 'concentration:mark', 'materials:items']);
    expect(spells.columns.map((c) => c.label)).toEqual(['HIT', 'LEVEL', 'COST', 'CLASSES', 'RANGE', 'DAMAGE', 'HEALING', 'SAVE', 'AT HIGHER LEVELS', 'RITUAL', 'CONCENTRATION', 'MATERIALS']);
    expect(spells.cast).toBe('pools');
    expect(spells).not.toHaveProperty('prepared');
    sound(made.definition);
    // A game without classes gets no CLASSES column, which the server would refuse.
    const bare = typesIn(withNewType(BASE, 'spell')!.definition)!.find((t) => t.id === 'spells')!;
    expect(bare.columns.map((c) => c.id)).toEqual(['hit', 'level', 'cost', 'range', 'damage', 'healing', 'save', 'higher', 'ritual', 'concentration', 'materials']);
    sound(withNewType(BASE, 'spell')!.definition);
    expect(PRESETS.find((p) => p.id === 'spell')!.type.columns.some((c) => c.kind === 'classes')).toBe(true);
  });

  it('CAST FROM and PREPARED IN: off stores neither; a slot, or none', () => {
    let def = withNewType(CLASSED, 'spell')!.definition;
    const spells = () => typesIn(def)!.find((t) => t.id === 'spells')!;
    def = withType(def, 'spells', { prepared: 'prepared' });
    expect(spells().prepared).toBe('prepared');
    sound(def);
    def = withType(def, 'spells', { prepared: null });
    expect(spells()).not.toHaveProperty('prepared');
    def = withType(def, 'spells', { prepared: '' });
    expect(spells()).not.toHaveProperty('prepared');
    def = withType(withType(def, 'spells', { prepared: 'prepared' }), 'spells', { cast: null });
    expect(spells()).not.toHaveProperty('cast');
    expect(spells()).not.toHaveProperty('prepared');
    // Its AT HIGHER LEVELS is kept, and the server says why it no longer fits (9d6b): casting back on, it does.
    expect(spells().columns.some((c) => c.kind === 'per_level')).toBe(true);
    expect(checkDefinition(def).problems).toEqual([{ where: 'type spells, column higher, kind', message: 'PER LEVEL ABOVE is for a type of spells: one CAST FROM THE CASTING POOLS' }]);
    def = withType(def, 'spells', { cast: 'pools' });
    expect(spells().cast).toBe('pools');
    sound(def);
    // The name changed, the settings kept.
    def = withType(withType(def, 'spells', { prepared: 'prepared' }), 'spells', { label: 'MAGIC' });
    expect(spells()).toMatchObject({ label: 'MAGIC', cast: 'pools', prepared: 'prepared' });
  });

  it('an item\'s CLASSES: ids kept; none takes it away; sound', () => {
    let def = withNewType(CLASSED, 'spell')!.definition;
    def = withItemType(def, 'sword', 'spells');
    def = withItemValue(def, 'sword', 'classes', ['wizard', 'warlock']);
    expect(itemValues(def, listIn(def)[0]).classes).toEqual(['wizard', 'warlock']);
    sound(def);
    def = withItemValue(def, 'sword', 'classes', []);
    expect(itemValues(def, listIn(def)[0])).not.toHaveProperty('classes');
  });
});

describe('the type an item naming none is (9d3c)', () => {
  it('the first that isn\'t a type of spells, as the server\'s; every type spells, the first', () => {
    const spells = { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [] };
    const gear = { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] };
    expect(typeOf({ items: { types: [spells, gear] } } as never, undefined).id).toBe('gear');
    expect(typeOf({ items: { types: [spells, gear] } } as never, 'spells').id).toBe('spells');
    expect(typeOf({ items: { types: [spells] } } as never, undefined).id).toBe('spells');
  });
});

describe('PER LEVEL ABOVE and MARK (9d6a1), kept though not yet offered', () => {
  const MARKED = { format: 1, name: 'Marked', items: { types: [{ id: 'spells', label: 'SPELLS', cast: 'pools', columns: [
    { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'higher', label: 'AT HIGHER LEVELS', kind: 'per_level' }, { id: 'ritual', label: 'RITUAL', kind: 'mark' },
  ] }] } } as unknown as Definition;

  it('a type read and written back keeps both columns', () => {
    expect(itemTypes(MARKED)[0].columns.map((c) => c.kind)).toEqual(['damage', 'per_level', 'mark']);
    const renamed = withType(MARKED, 'spells', { label: 'MAGIC' });
    expect(itemTypes(renamed)[0].columns.map((c) => c.id)).toEqual(['damage', 'higher', 'ritual']);
  });

  it('offered (9d6b): MARK on any type, PER LEVEL ABOVE only on a type of spells or on a column that is one', () => {
    expect(kindsFor({}).map((k) => k.id)).toEqual(['number', 'text', 'damage', 'heal', 'dice', 'count', 'pick', 'classes', 'mark', 'items']);
    expect(kindsFor({ cast: 'pools' }).map((k) => k.id)).toContain('per_level');
    expect(kindsFor({}, 'per_level').map((k) => k.id)).toContain('per_level');
  });

  it('a MARK set on, then off: off is no value at all', () => {
    const items = { ...MARKED, items: { ...(MARKED.items as object), list: [{ id: 'bolt', label: 'Bolt', type: 'spells', values: {} }] } } as unknown as Definition;
    const on = withItemValue(items, 'bolt', 'ritual', true);
    expect(itemValues(on, listIn(on)[0])).toEqual({ ritual: true });
    const off = withItemValue(on, 'bolt', 'ritual', false);
    expect(listIn(off)[0]).not.toHaveProperty('values');
    expect(itemValues(off, listIn(off)[0])).toEqual({});
  });
});

describe('ITEMS NEEDED (9d6d1), kept when a type is written back', () => {
  const NEEDING = { format: 1, name: 'Needing', items: { types: [{ id: 'spells', label: 'SPELLS', cast: 'pools', columns: [
    { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'materials', label: 'MATERIALS', kind: 'items' },
  ] }] } } as unknown as Definition;

  it('a type read and written back keeps its column', () => {
    expect(itemTypes(NEEDING)[0].columns.map((c) => c.kind)).toEqual(['damage', 'items']);
    const renamed = withType(NEEDING, 'spells', { label: 'MAGIC' });
    expect(itemTypes(renamed)[0].columns.map((c) => c.id)).toEqual(['damage', 'materials']);
  });

  it('offered from 9d6d2a, on any type: a spell\'s or not (answer 5A)', () => {
    expect(KINDS.map((k) => k.id)).toContain('items');
    expect(KINDS.find((k) => k.id === 'items')!.label).toBe('ITEMS NEEDED');
    expect(kindsFor({}).map((k) => k.id)).toContain('items');
    expect(kindsFor({ cast: 'pools' }).map((k) => k.id)).toContain('items');
  });
});

describe('an item\'s ITEMS NEEDED (9d6d2a; approved mockup material-components)', () => {
  const GAME = { format: 1, name: 'Needing', items: {
    types: [
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number' }, { id: 'parts', label: 'PARTS', kind: 'items' }] },
      { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'materials', label: 'MATERIALS', kind: 'items' }] },
    ],
    list: [
      { id: 'sulfur', label: 'Sulfur Pinch', type: 'gear' },
      { id: 'chalk', label: '  Chalk ', type: 'gear' },
      { id: 'kit', label: 'Ritual Kit', type: 'gear', values: { parts: [{ item: 'chalk', count: 2 }] } },
      { id: 'fan', label: 'Ember Fan', type: 'spells', values: { level: 1, materials: [{ item: 'sulfur', count: 1, used: true }, { item: 'chalk', count: 3 }] } },
    ],
  } } as unknown as Definition;
  const item = (def: Definition, id: string) => (def.items as { list: { id: string }[] }).list.find((i) => i.id === id)!;

  it('read as kept: each of the game\'s items once, how many 1 to 99, USED only where on', () => {
    expect(needsOf(GAME, item(GAME, 'fan'), 'materials')).toEqual([{ item: 'sulfur', count: 1, used: true }, { item: 'chalk', count: 3 }]);
    const odd = withItemValue(GAME, 'fan', 'materials', [{ item: 'sulfur', count: 0 }, { item: 'sulfur', count: 2 }, { item: 'rope', count: 1 },
      { item: 'chalk', count: 500, used: false }, { item: 'kit', count: 1, used: 'yes' }, 'chalk'] as never);
    // USED is on only as true, as the server keeps it.
    expect(needsOf(odd, item(odd, 'fan'), 'materials')).toEqual([{ item: 'sulfur', count: 1 }, { item: 'chalk', count: 99 }, { item: 'kit', count: 1 }]);
    expect(needsOf(GAME, item(GAME, 'sulfur'), 'parts')).toEqual([]);
  });

  it('what it may still need: the game\'s other items, not itself, not one it needs, by name', () => {
    expect(needChoices(GAME, 'fan', needsOf(GAME, item(GAME, 'fan'), 'materials'))).toEqual([{ id: 'kit', label: 'Ritual Kit' }]);
    expect(needChoices(GAME, 'kit', [])).toEqual([{ id: 'sulfur', label: 'Sulfur Pinch' }, { id: 'chalk', label: 'Chalk' }, { id: 'fan', label: 'Ember Fan' }]);
  });

  it('said in words, for the type\'s ON THE SHEET', () => {
    expect(needsWords(GAME, needsOf(GAME, item(GAME, 'fan'), 'materials'))).toBe('Sulfur Pinch ×1 · USED; Chalk ×3 · KEPT');
    expect(needsWords(GAME, [])).toBe('');
  });

  it('what the builder writes the server takes', () => {
    sound(GAME);
    const set = withItemValue(GAME, 'kit', 'parts', [{ item: 'chalk', count: 2 }, { item: 'sulfur', count: 1, used: true }]);
    sound(set);
    expect(itemValues(set, item(set, 'kit')).parts).toEqual([{ item: 'chalk', count: 2 }, { item: 'sulfur', count: 1, used: true }]);
    // None left takes the value away.
    const none = withItemValue(set, 'kit', 'parts', []);
    expect(itemValues(none, item(none, 'kit'))).not.toHaveProperty('parts');
  });

  it('an item deleted goes from every item that needs it, an empty list with it; the rest kept', () => {
    const gone = withoutItem(GAME, 'chalk');
    sound(gone);
    expect(itemValues(gone, item(gone, 'fan')).materials).toEqual([{ item: 'sulfur', count: 1, used: true }]);
    expect(itemValues(gone, item(gone, 'kit'))).not.toHaveProperty('parts');
    // An item nothing needs changes nothing.
    expect(withoutNeedOf(GAME, 'kit')).toBe(GAME);
  });
});

describe('+ MAKE IT (9d6d2b; approved mockup material-components, answer 4)', () => {
  const GAME = { format: 1, name: 'Making', items: {
    types: [
      { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'materials', label: 'MATERIALS', kind: 'items' }] },
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'price', label: 'PRICE', kind: 'number' }] },
    ],
    list: [
      { id: 'fan', label: 'Ember Fan', type: 'spells', values: { materials: [{ item: 'chalk', count: 2 }] } },
      { id: 'chalk', label: 'Chalk', type: 'gear', in_shops: false },
    ],
  } } as unknown as Definition;
  const list = (def: Definition) => (def.items as { list: Record<string, unknown>[] }).list;

  it('an item of the name typed, of the first type that isn\'t spells, IN SHOPS, needed x1 after the rest', () => {
    const made = withMadeNeed(GAME, 'fan', 'materials', '  Phoenix Ash ')!;
    const ash = list(made.definition).find((i) => i.id === made.id)!;
    expect(ash).toMatchObject({ label: 'Phoenix Ash', type: 'gear', in_shops: true });
    expect(list(made.definition).at(-1)).toBe(ash);
    expect(itemValues(made.definition, list(made.definition)[0]).materials).toEqual([{ item: 'chalk', count: 2 }, { item: made.id, count: 1 }]);
    // Its PRICE is asked for, as + on ITEMS asks: the one problem, the game's own words.
    expect(checkDefinition(made.definition).problems.map((p: { message: string }) => p.message)).toEqual([expect.stringMatching(/price/i)]);
  });

  it('TAKE IT BACK is deleting it: gone from the list and from what needed it', () => {
    const made = withMadeNeed(GAME, 'fan', 'materials', 'Phoenix Ash')!;
    const back = withoutItem(made.definition, made.id);
    expect(back).toEqual(GAME);
  });

  it('nothing made: no name, a name taken (any case), no such item, at the most needed', () => {
    expect(withMadeNeed(GAME, 'fan', 'materials', '   ')).toBeNull();
    expect(withMadeNeed(GAME, 'fan', 'materials', ' chalk ')).toBeNull();
    expect(withMadeNeed(GAME, 'fan', 'materials', 'ember fan')).toBeNull();
    expect(withMadeNeed(GAME, 'nope', 'materials', 'Ash')).toBeNull();
    const ten = { ...GAME, items: { ...(GAME.items as object), list: [
      { id: 'fan', label: 'Ember Fan', type: 'spells', values: { materials: Array.from({ length: 10 }, (_, k) => ({ item: `i${k}`, count: 1 })) } },
      ...Array.from({ length: 10 }, (_, k) => ({ id: `i${k}`, label: `I${k}`, type: 'gear' }))] } } as unknown as Definition;
    expect(withMadeNeed(ten, 'fan', 'materials', 'Ash')).toBeNull();
  });

  it('a name longer than a name may be is cut to it', () => {
    const made = withMadeNeed(GAME, 'fan', 'materials', 'x'.repeat(60))!;
    expect((list(made.definition).find((i) => i.id === made.id)!.label as string).length).toBe(40);
  });
});
