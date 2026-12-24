/**
 * MELEE or RANGED (approved mockup docs/mockups/weapon-animations.html, 2026-12-22): how a type attacks, one item over it, how a game made
 * before it starts, what the sheet is told, and the ITEMS file. What the map is told of a HIT is in system_builder_hit_on_target.test.js.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const req = createRequire(import.meta.url);
const { typeAttacks, itemAttacks, canAttack, attacksFrom, typeAnimation, itemAnimation, animationFrom, ANIMATIONS } = req('../systemBuilder/attackWays');
const { checkDefinition } = req('../systemBuilder/definition');
const { renderOf } = req('../systemBuilder/runtime');
const { linePlays } = req('../systemBuilder/gearRolls');
const { readItemsFile } = req('../systemBuilder/itemsImport');

const HIT = { id: 'hit', label: 'HIT', kind: 'dice' };
const DAMAGE = { id: 'damage', label: 'DAMAGE', kind: 'damage' };
const count = (more) => ({ id: 'n', label: 'N', kind: 'count', ...more });
const GAME = (more = {}) => ({
  format: 1, name: 'Ways',
  items: {
    types: [
      { id: 'blades', label: 'BLADES', one: 'Blade', columns: [HIT, DAMAGE] },
      { id: 'guns', label: 'GUNS', one: 'Gun', columns: [HIT, DAMAGE, count({ id: 'ammo', label: 'AMMO', button: 'FIRE' })] },
      { id: 'potions', label: 'POTIONS', one: 'Potion', columns: [{ id: 'healing', label: 'HEALING', kind: 'heal' }, count({ id: 'uses', label: 'USES' })] },
    ],
    list: [{ id: 'cutlass', label: 'Cutlass', type: 'blades', values: { hit: '1d20' } }, { id: 'knife', label: 'Throwing Knife', type: 'blades', attacks: 'ranged', values: { hit: '1d20' } },
      { id: 'pistol', label: 'Pistol', type: 'guns', values: { hit: '1d20' } }],
  },
  ...more,
});

describe('how a type attacks', () => {
  it('as it says; else RANGED for spells and what holds ammunition, MELEE for the rest', () => {
    const type = (columns, more = {}) => ({ id: 't', columns, ...more });
    expect(typeAttacks(type([HIT]))).toBe('melee');
    expect(typeAttacks(type([HIT], { cast: 'pools' }))).toBe('ranged');
    for (const c of [{ reload: ['rounds'] }, { label: 'Ammo' }, { button: 'fire' }, { id: 'ammo' }]) expect(typeAttacks(type([HIT, count(c)])), JSON.stringify(c)).toBe('ranged');
    // A wand's charges, or a potion's uses, are no ammunition.
    expect(typeAttacks(type([HIT, count({ label: 'USES', button: 'USE', reload: [] })]))).toBe('melee');
    expect(typeAttacks(type([HIT, count({ id: 'ammo' })], { attacks: 'melee' }))).toBe('melee');
    expect(typeAttacks(type([HIT], { attacks: 'ranged' }))).toBe('ranged');
  });

  it('an item\'s own over it; asked only where there is a HIT or a DAMAGE', () => {
    const blades = GAME().items.types[0];
    expect([itemAttacks(blades, { attacks: 'ranged' }), itemAttacks(blades, {}), itemAttacks(blades, null)]).toEqual(['ranged', 'melee', 'melee']);
    expect([[HIT], [DAMAGE], [{ id: 'hit', label: 'HIT', kind: 'text' }], []].map((columns) => canAttack({ columns }))).toEqual([true, true, false, false]);
  });

  it('checked on a type and an item: melee, ranged or nothing', () => {
    expect(checkDefinition(GAME()).problems).toEqual([]);
    const bad = GAME();
    bad.items.types[0].attacks = 'thrown';
    bad.items.list[0].attacks = null;
    expect(checkDefinition(bad).problems.map((p) => `${p.where}: ${p.message}`)).toEqual([
      expect.stringMatching(/type blades, attacks: melee or ranged, or nothing/), expect.stringMatching(/cutlass, attacks: melee or ranged, or nothing/)]);
  });
});

describe('ANIMATION: what a hit plays', () => {
  const [blades, guns] = GAME().items.types;
  it('a type\'s as picked, else as its way starts; an item\'s own, else its type\'s, else its own way\'s start', () => {
    expect([typeAnimation(blades), typeAnimation(guns), typeAnimation({ ...blades, animation: 'fire' }), typeAnimation({ ...blades, attacks: 'ranged' })]).toEqual(['slash', 'shot', 'fire', 'shot']);
    const stabbing = { ...blades, animation: 'stab' };
    expect([itemAnimation(stabbing, null), itemAnimation(stabbing, {}), itemAnimation(stabbing, { animation: 'smash' }), itemAnimation(stabbing, { attacks: 'ranged' }), itemAnimation(stabbing, { attacks: 'melee' }),
      itemAnimation(stabbing, { attacks: 'ranged', animation: 'arrow' })]).toEqual(['stab', 'stab', 'smash', 'shot', 'stab', 'arrow']);
  });

  it('checked on a type and an item: one of the twelve, or nothing', () => {
    expect(Object.keys(ANIMATIONS)).toHaveLength(12);
    const fine = GAME();
    fine.items.types[0].animation = 'smash';
    fine.items.list[0].animation = 'lightning';
    expect(checkDefinition(fine).problems).toEqual([]);
    fine.items.types[0].animation = 'toString';
    fine.items.list[0].animation = 'SMASH';
    expect(checkDefinition(fine).problems.map((p) => `${p.where}: ${p.message}`)).toEqual([expect.stringMatching(/type blades, animation: One of slash, .*water, or nothing/), expect.stringMatching(/cutlass, animation: One of/)]);
  });

  it('a line\'s, with the first damage type its DAMAGE says, by id; the sheet is never told it', () => {
    const game = GAME({ damage: { types: { cold: { name: 'Frost' } } } });
    game.items.types[0].animation = 'stab';
    Object.assign(game.items.list[0], { animation: 'ice' });
    game.items.list[0].values.damage = '1d8 + 1d6 Frost + 1d4 FIRE DMG';
    game.items.list[1].values.damage = '1d8 MADEUP';
    const lines = [{ name: 'Cutlass' }, { name: 'Throwing Knife' }, { name: 'Pistol', values: { damage: '2d6 PIERCING' } }, { name: 'Shiv', type: 'blades' }];
    const data = { inventory: JSON.stringify(lines.map((l) => ({ qty: 1, ...l }))) };
    expect(lines.map((_, i) => linePlays(game, data, i))).toEqual([
      { attackType: 'melee', animation: 'ice', damageType: 'cold' }, { attackType: 'ranged', animation: 'shot', damageType: null },
      { attackType: 'ranged', animation: 'shot', damageType: 'piercing' }, { attackType: 'melee', animation: 'stab', damageType: null }]);
    expect(JSON.stringify(renderOf('sys_0000000000000000', game).items)).not.toContain('animation');
  });
});

describe('the sheet is told', () => {
  it('each type\'s that can attack, and an item\'s only where it says its own', () => {
    const { items } = renderOf('sys_0000000000000000', GAME());
    expect(items.types.map((t) => t.attacks)).toEqual(['melee', 'ranged', undefined]);
    expect(items.list.map((i) => i.attacks)).toEqual([undefined, 'ranged', undefined]);
  });

  it('a line of gear by its item, by its type where written by hand, and not by an item it is no longer a type of', () => {
    const lines = [{ name: 'Cutlass' }, { name: 'Throwing Knife' }, { name: 'Pistol' }, { name: 'Old Musket', type: 'guns' }, { name: 'Shiv', type: 'blades' }, { name: 'Throwing Knife', type: 'blades' }, { name: 'Cutlass', type: 'guns' }];
    const data = { inventory: JSON.stringify(lines.map((l) => ({ qty: 1, ...l }))) };
    expect(lines.map((_, i) => linePlays(GAME(), data, i).attackType)).toEqual(['melee', 'ranged', 'ranged', 'ranged', 'melee', 'ranged', 'ranged']);
    const melee = GAME();
    melee.items.list[2].attacks = 'melee';
    // The Pistol's own MELEE isn't a blade's line's by its name.
    expect(linePlays({ ...melee, items: { ...melee.items, types: [{ ...melee.items.types[0], attacks: 'ranged' }, melee.items.types[1]] } },
      { inventory: JSON.stringify([{ name: 'Pistol', qty: 1, type: 'blades' }]) }, 0).attackType).toBe('ranged');
  });
});

describe('ATTACKS in an ITEMS file', () => {
  const read = (definition, ...lines) => readItemsFile(definition, lines.join('\n'));
  it('set, cleared with -, left by a blank, and refused by name', () => {
    expect([attacksFrom('Ranged'), attacksFrom('', 'melee'), attacksFrom('-', 'melee')]).toEqual([{ attacks: 'ranged' }, { attacks: 'melee' }, { attacks: undefined }]);
    const r = read(GAME(), '[blades]', 'name, attacks', 'Cutlass, RANGED', 'Throwing Knife, -', 'Bolas, ranged', 'Club,', 'Whip, far');
    expect(r.changed.items.map((c) => [c.item, c.parts])).toEqual([['Cutlass', [{ part: 'attacks', from: '', to: 'ranged' }]], ['Throwing Knife', [{ part: 'attacks', from: 'ranged', to: '' }]]]);
    expect(r.skipped).toEqual([{ line: 7, message: 'Whip: attacks is melee or ranged, not far' }]);
    const made = Object.fromEntries(r.items.list.map((i) => [i.label, i.attacks]));
    expect(made).toEqual({ Cutlass: 'ranged', 'Throwing Knife': undefined, Pistol: undefined, Bolas: 'ranged', Club: undefined });
    expect(Object.keys(r.items.list[1])).not.toContain('attacks');
  });

  it('ANIMATION by its name, STRIKE or not, beside it', () => {
    expect([animationFrom('Lightning  strike'), animationFrom('fire'), animationFrom('', 'stab'), animationFrom('-', 'stab')]).toEqual([{ animation: 'lightning' }, { animation: 'fire' }, { animation: 'stab' }, { animation: undefined }]);
    const r = read(GAME(), '[blades]', 'name, attacks, animation', 'Cutlass, , ice strike', 'Throwing Knife, -, arrow', 'Whip, , lash');
    expect(r.changed.items.map((c) => [c.item, c.parts])).toEqual([['Cutlass', [{ part: 'animation', from: '', to: 'ice strike' }]],
      ['Throwing Knife', [{ part: 'attacks', from: 'ranged', to: '' }, { part: 'animation', from: '', to: 'arrow' }]]]);
    expect(r.skipped).toEqual([{ line: 5, message: expect.stringMatching(/^Whip: animation is one of slash, stab, .*water strike, not lash$/) }]);
    const again = read({ ...GAME(), items: r.items }, '[blades]', 'name, animation', 'Cutlass, -');
    expect(again.items.list[0]).not.toHaveProperty('animation');
  });

  it('only for a type that can attack', () => {
    expect(read(GAME(), '[potions]', 'name, attacks', 'Tonic, ranged').notes[0].message).toMatch(/^The attacks column isn't one of POTIONS's/);
  });
});
