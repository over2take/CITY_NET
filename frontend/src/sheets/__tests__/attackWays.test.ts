import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { canAttack, typeAttacks, typeAnimation, startAnimation, attacksHeads, wayOfLine } from '../attackWays';
import { ANIMATIONS, STARTS } from '../attackPlays';
import { exampleItemsFile, itemsListFile } from '../itemsImport';
import { withItemAnimation, withItemAttacks, withType } from '../itemTypes';
import { lineColumns, type LineColumns } from '../gearTypes';
import type { ItemsShown } from '../items';
import { readInventory, writeInventory } from '../inventory';
import type { Definition } from '../systemsApi';

/** MELEE or RANGED as the browser reads it (approved mockup weapon-animations, 2026-12-22), held to the server's own code. */
const req = createRequire(import.meta.url);
const server = req('../../../../backend/systemBuilder/attackWays.js');
const { readItemsFile } = req('../../../../backend/systemBuilder/itemsImport.js');

const col = (id: string, kind: string, more: object = {}) => ({ id, label: id.toUpperCase(), kind, ...more });
const GAME = { format: 1, name: 'Ways', items: { types: [
  { id: 'blades', label: 'BLADES', one: 'Blade', columns: [col('hit', 'dice'), col('damage', 'damage')] },
  { id: 'guns', label: 'GUNS', one: 'Gun', columns: [col('damage', 'damage'), col('ammo', 'count')] },
  { id: 'gear', label: 'GEAR', one: 'Gear', columns: [col('weight', 'number')] }],
list: [{ id: 'cutlass', label: 'Cutlass', type: 'blades', values: { damage: '1d6' } }, { id: 'knife', label: 'Knife', type: 'blades', attacks: 'ranged' }, { id: 'pistol', label: 'Pistol', type: 'guns' }] } } as unknown as Definition;

describe('as the server has it', () => {
  it('for every kind of type', () => {
    const types = [[], [col('hit', 'dice')], [col('h', 'dice', { label: ' hit ' })], [col('hit', 'text')], [col('damage', 'damage')], [col('damage', 'damage'), col('ammo', 'count')], [col('hit', 'dice'), col('c', 'count', { button: 'FIRE' })],
      [col('hit', 'dice'), col('c', 'count', { reload: ['x'] })], [col('hit', 'dice'), col('c', 'count', { reload: [], button: 'USE' })], [col('hit', 'dice'), col('attacks', 'text')]]
      .flatMap((columns) => [{}, { cast: 'pools' }, { attacks: 'melee' }, { attacks: 'ranged' }].map((more) => ({ id: 't', label: 'T', columns, ...more })));
    for (const t of types) expect([canAttack(t as never), typeAttacks(t as never), attacksHeads(t as never)], JSON.stringify(t)).toEqual([server.canAttack(t), server.typeAttacks(t), server.attacksHeads(t)]);
  });

  it('ANIMATION: the same twelve, starting the same, on a type and an item', () => {
    expect(Object.fromEntries(ANIMATIONS.map((a) => [a.id, a.name]))).toEqual(server.ANIMATIONS);
    expect(STARTS).toEqual(server.STARTS);
    for (const type of [{ attacks: 'melee' }, { attacks: 'ranged' }, { attacks: 'melee', animation: 'stab' }, { attacks: 'ranged', animation: 'beam' }].map((t) => ({ columns: [col('hit', 'dice')], ...t }))) {
      expect(typeAnimation(type as never)).toBe(server.typeAnimation(type));
      for (const attacks of [undefined, 'melee', 'ranged'] as const) expect(startAnimation(type as never, attacks), JSON.stringify([type, attacks])).toBe(server.itemAnimation(type, { attacks }));
    }
    const kept = withItemAnimation(GAME, 'cutlass', 'ice');
    expect((kept.items as { list: { animation?: string }[] }).list[0].animation).toBe('ice');
    expect((withItemAnimation(kept, 'cutlass', undefined).items as { list: object[] }).list[0]).not.toHaveProperty('animation');
    const picked = withType(GAME, 'blades', { animation: 'smash' });
    expect((withType(picked, 'blades', { animation: undefined }).items as { types: object[] }).types[0]).not.toHaveProperty('animation');
    const list = itemsListFile(withItemAnimation(GAME, 'cutlass', 'lightning'));
    expect(list).toMatch(/^Cutlass, .*, , lightning strike, worn/m);
    expect(readItemsFile(withItemAnimation(GAME, 'cutlass', 'lightning'), list).changes).toBe(0);
  });

  it('the items\' files read back: the list unchanged, the example without a mistake and with one RANGED', () => {
    const list = itemsListFile(GAME);
    expect(list).toMatch(/^Knife, .*ranged, , worn/m);
    expect(list).toContain('# attacks is melee or ranged');
    expect(list).toMatch(/\[blades\]\nname, hit, damage, price, in shops, buy back, attacks, animation, needs, words/);
    const read = readItemsFile(GAME, list);
    expect([read.changes, read.skipped, read.notes]).toEqual([0, [], []]);
    const example = readItemsFile(GAME, exampleItemsFile(GAME));
    expect([example.skipped, example.notes]).toEqual([[], []]);
    expect(example.items.list.find((i: { label: string }) => i.label === 'Sample Blade').attacks).toBe('ranged');
    // Nothing in the game attacks: nothing said of it.
    const plain = { ...GAME, items: { types: [(GAME.items as { types: unknown[] }).types[2]], list: [] } } as unknown as Definition;
    expect(exampleItemsFile(plain)).not.toContain('attacks');
  });

  it('set on a type and an item, and taken off the item', () => {
    const items = (d: Definition) => d.items as { types: { attacks?: string }[]; list: { attacks?: string }[] };
    expect(items(withType(GAME, 'blades', { attacks: 'ranged' })).types[0].attacks).toBe('ranged');
    expect(items(withItemAttacks(GAME, 'cutlass', 'ranged')).list[0].attacks).toBe('ranged');
    expect(items(withItemAttacks(GAME, 'knife', undefined)).list[1]).not.toHaveProperty('attacks');
  });
});

describe('a line\'s tag', () => {
  const type = { id: 'blades', label: 'B', one: 'B', columns: [], attacks: 'melee' };
  const cell = (id: string, kind: string, value?: unknown) => ({ column: col(id, kind), ...(value === undefined ? {} : { value }) });
  const way = (cells: object[], item?: object, of: object = type) => wayOfLine({ type: of, cells, marks: [], ...(item ? { item } : {}) } as unknown as LineColumns);

  it('its type\'s, or its item\'s own while it is of that type', () => {
    expect(way([cell('hit', 'dice', '1d20')])).toBe('melee');
    expect(way([cell('damage', 'damage', '1d6')], { type: 'blades', attacks: 'ranged' })).toBe('ranged');
    expect(way([cell('damage', 'damage', '1d6')], { attacks: 'ranged' })).toBe('ranged');
    expect(way([cell('damage', 'damage', '1d6')], { type: 'guns', attacks: 'ranged' })).toBe('melee');
  });

  it('its own over both, kept by a sheet read and written again (2026-12-29)', () => {
    const shown = { types: [{ ...type, label: 'BLADES', columns: [col('hit', 'dice')] }], list: [{ id: 'bow', label: 'Bow', type: 'blades', attacks: 'ranged', features: [] }], slots: [], installs: [] } as unknown as ItemsShown;
    const of = (line: object) => { const [l] = readInventory({ inventory: writeInventory(readInventory({ inventory: JSON.stringify([{ name: 'Rock', type: 'blades', values: { hit: '1d20' }, ...line }]) })) }); return [wayOfLine(lineColumns(shown, l)!), l.attacks, l.animation]; };
    expect(of({})).toEqual(['melee', undefined, undefined]);
    expect(of({ attacks: 'ranged', animation: 'blast' })).toEqual(['ranged', 'ranged', 'blast']);
    expect(of({ name: 'Bow' })).toEqual(['ranged', undefined, undefined]);
    expect(of({ name: 'Bow', attacks: 'melee' })[0]).toBe('melee');
    expect(of({ attacks: 'thrown', animation: 3 })).toEqual(['melee', undefined, undefined]);
  });

  it('none where there is nothing to hit with', () => {
    expect([way([]), way([cell('hit', 'dice')]), way([cell('damage', 'damage', ' ')]), way([cell('healing', 'heal', '2d4')]), way([cell('effect', 'dice', '1d4')])]).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });
});
