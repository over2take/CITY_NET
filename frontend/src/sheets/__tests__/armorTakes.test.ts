import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import {
  LIMITS, REVEAL_ARMOR, ARMOR_COUNTS, armorOf, withArmor, takesChoices, soakChoices, choiceSaid, takesExample, soakExample, armorWords, armorTakes, armorHeads, armorTag, armorOn, countsWords,
  type Armor,
} from '../armorTakes';
import { withItemArmorCounts, itemTypes } from '../itemTypes';
import { itemList } from '../items';
import { exampleItemsFile, itemsListFile } from '../itemsImport';
import type { Definition } from '../systemsApi';
import type { LineColumns } from '../gearTypes';

/** What armor takes off (approved mockup docs/mockups/armor.html, 2026-12-29), held to the server's (backend systemBuilder/armorTakes.js). */
const req = createRequire(import.meta.url);
const server = req('../../../../backend/systemBuilder/armorTakes.js');
const { REVEAL_ARMOR: SERVER_REVEAL } = req('../../../../backend/systemBuilder/resistances.js');
const { damageTaken, takenWords } = req('../../../../backend/systemBuilder/damageTaken.js');
const { worksOutOf } = req('../../../../backend/systemBuilder/damageTypes.js');
const { checkDefinition } = req('../../../../backend/systemBuilder/definition.js');
const { readItemsFile } = req('../../../../backend/systemBuilder/itemsImport.js');

const GAME = {
  format: 1, name: 'Plates', stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'tough', label: 'Toughness' }] }],
  derived: [{ id: 'grit', label: 'Grit', formula: '@tough + 1' }],
  items: {
    types: [
      { id: 'weapons', label: 'Weapons', one: 'Weapon', columns: [{ id: 'damage', label: 'Damage', kind: 'damage' }, { id: 'ammo', label: 'Ammo', kind: 'count' }] },
      { id: 'armor', label: 'Armor', one: 'Armor', columns: [{ id: 'plate', label: 'Plate', kind: 'count' }, { id: 'stops', label: 'Stops', kind: 'number' }, { id: 'die', label: 'Takes off', kind: 'dice' }, { id: 'notes', label: 'Notes', kind: 'text' }] },
      { id: 'shield', label: 'Shields', one: 'Shield', columns: [{ id: 'left', label: 'Shield', kind: 'count' }] },
    ],
    list: [
      { id: 'blade', label: 'Blade', type: 'weapons', values: { damage: '2d6' }, price: 5, in_shops: true },
      { id: 'vest', label: 'Vest', type: 'armor', values: { plate: 11, stops: 4, die: '1d6' } }, { id: 'panel', label: 'Panel', type: 'shield', values: { left: 15 } },
    ],
  },
  damage: { apply: 'auto' },
} as unknown as Definition;
const armed = (patch: Partial<Armor>) => withArmor(GAME, patch);
const PLATE = armed({ is: 'armor.plate' });
const problems = (def: Definition) => checkDefinition(def).problems.filter((p: { where: string }) => p.where.startsWith('damage'));

/** A hit on somebody wearing the Vest and Panel, Toughness 4, exactly as the server says it at the table. */
const atTheTable = (def: Definition, damage: number) => {
  const line = (name: string) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '' });
  const data = { tough: 4, grit: 5, inventory: JSON.stringify([line('Vest'), line('Panel')]), _worn: { vest: { worn: true }, panel: { worn: true } } };
  const taken = damageTaken([{ value: damage }], {}, { worksOut: worksOutOf(def), workOut: true }, server.guardOf(def, data, { rng: () => 0.4 }));
  return takenWords('Bram', taken);
};

describe('the rule', () => {
  it('stores only what is said, passes the server\'s checks, and is read the same there', () => {
    expect(armorOf(GAME)).toEqual({ is: null, best: false, not: [], least: 0, resistFirst: false, wears: null, by: 1, soak: null });
    expect(armed({})).toEqual(GAME);
    expect(PLATE.damage).toEqual({ apply: 'auto', armor: { is: 'armor.plate' } });
    const all = withArmor(PLATE, { best: true, not: ['poison'], least: 1, resistFirst: true, wears: 'crit', by: 2, soak: 'shield.left' });
    expect(all.damage).toEqual({ apply: 'auto', armor: { is: 'armor.plate', several: 'best', not: ['poison'], least: 1, order: 'resist', wears: 'crit', by: 2, soak: 'shield.left' } });
    for (const def of [GAME, PLATE, all, armed({ is: 'grit' }), armed({ is: 'armor.die' }), armed({ soak: 'shield.left' })]) expect(problems(def)).toEqual([]);
    expect(server.armorRuleOf(all)).toMatchObject({ best: true, least: 1, resistFirst: true, wears: 'crit', by: 2 });
    expect(withArmor(all, { is: null, soak: null })).toEqual(GAME);
    expect([LIMITS, REVEAL_ARMOR, ARMOR_COUNTS]).toEqual([{ least: server.LIMITS.least, by: server.LIMITS.by }, SERVER_REVEAL, server.ARMOR_COUNTS]);
  });

  it('what a way doesn\'t use goes with it: only a COUNT wears down, a stat isn\'t several', () => {
    const worn = withArmor(PLATE, { best: true, wears: 'through', by: 3 });
    expect(withArmor(worn, { is: 'armor.stops' }).damage).toEqual({ apply: 'auto', armor: { is: 'armor.stops', several: 'best' } });
    expect(withArmor(worn, { is: 'tough' }).damage).toEqual({ apply: 'auto', armor: { is: 'tough' } });
    expect(withArmor(worn, { is: null, soak: 'shield.left' }).damage).toEqual({ apply: 'auto', armor: { soak: 'shield.left' } });
    expect(withArmor(worn, { by: 1 }).damage).toEqual({ apply: 'auto', armor: { is: 'armor.plate', several: 'best', wears: 'through' } });
  });

  it('one turned on and not picked yet is a problem the page says, not a rule', () => {
    expect(problems(armed({ is: '' })).length).toBe(1);
    expect(armorWords(armed({ is: '' }))).toBe('Pick what comes off each hit.');
    expect(armorWords(armed({ is: 'armor.gone', soak: '' }))).toBe('Pick what comes off each hit. Pick what soaks first.');
    expect(armorTakes(armed({ is: '' }))).toBe(false);
  });

  it('offers the columns of what is worn by what they hold, then formulas and stats; a COUNT alone to soak', () => {
    expect(takesChoices(GAME).map((g) => [g.group, g.items.map(choiceSaid)])).toEqual([
      ['WHAT IS WORN', ['WEAPONS · AMMO (WHAT IS LEFT)', 'ARMOR · PLATE (WHAT IS LEFT)', 'ARMOR · STOPS (A NUMBER)', 'ARMOR · TAKES OFF (DICE)', 'SHIELDS · SHIELD (WHAT IS LEFT)']],
      ['FORMULAS', ['GRIT']], ['STATS', ['TOUGHNESS']]]);
    expect(soakChoices(GAME).map((c) => c.id)).toEqual(['weapons.ammo', 'armor.plate', 'shield.left']);
    // Spells are cast, not worn.
    const spells = { id: 'spells', label: 'Spells', one: 'Spell', cast: true, columns: [{ id: 'range', label: 'Range', kind: 'number' }] };
    expect(takesChoices({ ...GAME, items: { ...GAME.items, types: [...GAME.items!.types!, spells] } } as unknown as Definition)).toEqual(takesChoices(GAME));
  });
});

describe('the examples', () => {
  it('each says word for word what the log does', () => {
    const plain = { least: 0 };
    const held = { least: 9 };
    for (const [patch, damage] of [
      [{ is: 'armor.plate' }, 18], [{ is: 'armor.plate', wears: 'through' }, 18], [{ is: 'armor.plate', wears: 'through', by: 20 }, 18], [{ is: 'armor.plate', wears: 'crit' }, 18],
      [{ is: 'armor.stops' }, 10], [{ is: 'armor.die' }, 10], [{ is: 'tough' }, 10],
    ] as [Partial<Armor>, number][]) {
      for (const more of [plain, held, { least: 50 }]) {
        const def = armed({ ...patch, ...more });
        expect(`BRAM · ${takesExample(def)!.log}`, JSON.stringify({ ...patch, ...more })).toBe(atTheTable(def, damage));
      }
    }
    const soaks = armed({ soak: 'shield.left' });
    expect(`BRAM · ${soakExample(soaks)!.log}`).toBe(atTheTable(soaks, 18));
    expect(atTheTable(soaks, 6)).toBe('BRAM · SHIELD STOPS 6: 15 → 9 · TAKES 0 OF 6');
  });

  it('and in plain words, as the settings are', () => {
    expect(takesExample(PLATE)!.text).toBe('For example: a vest with PLATE 11 of 11, and a hit of 18. 11 is stopped and 7 gets through. It stays at 11 for the next hit.');
    expect(takesExample(withArmor(PLATE, { wears: 'through' }))!.text).toMatch(/7 gets through\. The vest wears down to 10, so it stops less of the next hit\.$/);
    expect(takesExample(withArmor(PLATE, { wears: 'crit' }))!.text).toMatch(/It stays at 11, as only a critical hit wears it down\.$/);
    expect(takesExample(withArmor(PLATE, { least: 9 }))!.text).toContain('9 is stopped and 9 gets through, as at least 9 always does.');
    expect(takesExample(armed({ is: 'armor.die' }))!.text).toBe('For example: a coat with TAKES OFF 1d6, and a hit of 10. It rolls a 3. 3 is stopped and 7 gets through. It rolls again for every hit.');
    expect(takesExample(armed({ is: 'tough' }))!.text).toBe('For example: TOUGHNESS is 4 on their sheet, with nothing worn, and a hit of 10. 4 is stopped and 6 gets through.');
    expect(soakExample(armed({ soak: 'shield.left' }))!.text).toBe('For example: SHIELD has 15 left, and a hit of 18. It takes 15 and is used up, and 3 goes on. A hit of 6 instead: it takes all 6 and has 9 left.');
    expect([takesExample(GAME), soakExample(GAME)]).toEqual([null, null]);
  });
});

describe('the whole rule in words', () => {
  it('in the order a hit meets it', () => {
    expect(armorWords(GAME)).toBe('Armor stops none of a hit\'s damage. It can still make somebody harder to hit.');
    expect(armorWords(PLATE)).toBe('Each hit is lowered by PLATE, everything worn added up. Resistances count on what gets through. PLATE never goes down by itself.');
    expect(armorWords(withArmor(PLATE, { best: true, not: ['poison', 'fire'], least: 1, wears: 'through', soak: 'shield.left' })))
      .toBe('SHIELD takes the whole hit until it runs out. Whatever is left is then lowered by PLATE of the best one worn, but not FIRE or POISON damage. Resistances count on what gets through. At least 1 always gets through. PLATE goes down by 1 each time any gets through.');
    expect(armorWords(armed({ is: 'armor.die', resistFirst: true }))).toBe('Each hit is lowered by TAKES OFF, rolled for each hit, everything worn added up. Resistances count before it.');
    expect(armorWords(armed({ is: 'grit' }))).toBe('Each hit is lowered by GRIT. Resistances count on what gets through.');
    expect(armorWords(withArmor(PLATE, { wears: 'crit', by: 2 }))).toMatch(/PLATE goes down by 2 on a critical hit\.$/);
    expect(armorWords(armed({ soak: 'shield.left' }))).toBe('SHIELD takes the whole hit until it runs out. Resistances count on what is left.');
  });
});

describe('a weapon\'s own', () => {
  const halved = withItemArmorCounts(PLATE, 'blade', 'half');
  const [weapons, armor] = itemTypes(PLATE);
  it('HALF or NOT AT ALL kept on the item, IN FULL nothing; its words the server\'s sums', () => {
    expect(itemList(halved)[0]).toMatchObject({ armor_counts: 'half' });
    expect(withItemArmorCounts(halved, 'blade', undefined)).toEqual(PLATE);
    expect(checkDefinition(halved).problems).toEqual(checkDefinition(PLATE).problems);
    expect([countsWords(undefined), countsWords('half'), countsWords('none')]).toEqual([
      'Armor stops as much of a hit with this as of any other.', 'Armor that would stop 11 stops 6 of a hit with this.', 'Armor stops none of a hit with this, and doesn\'t wear down.']);
  });
  it('its tag, from its item while the line is still of its type', () => {
    const line = (counts?: string, type = 'weapons') => ({ type: { id: type }, item: { type: 'weapons', armor_counts: counts } }) as unknown as LineColumns;
    expect(armorTag(line('half'))?.text).toBe('HALVES ARMOR');
    expect(armorTag(line('none'))?.text).toBe('IGNORES ARMOR');
    expect([armorTag(line()), armorTag(line('half', 'armor')), armorTag({ type: { id: 'weapons' } } as unknown as LineColumns)]).toEqual([null, null, null]);
  });
  it('the ITEMS file: a column only for what does damage, only while armor counts; both files go back in as they were', () => {
    expect([armorHeads(PLATE, weapons), armorHeads(PLATE, armor), armorHeads(GAME, weapons)]).toEqual([[ARMOR_COUNTS], [], []]);
    expect(armorHeads(PLATE, { columns: [...weapons.columns, { id: 'x', label: 'Armor Counts', kind: 'text' }] })).toEqual([]);
    expect(readItemsFile(halved, itemsListFile(halved))).toMatchObject({ changes: 0, skipped: [] });
    // An edited one: HALF to nothing said, in full.
    const back = readItemsFile(halved, itemsListFile(halved).replace(', half,', ', full,'));
    expect([back.changes, back.items.list[0].armor_counts]).toEqual([1, undefined]);
    const file = exampleItemsFile(PLATE);
    expect(file).toContain('# armor counts is how much');
    const made = readItemsFile(PLATE, file);
    expect(made.skipped).toEqual([]);
    expect((made.items.list as { label: string; armor_counts?: string }[]).filter((i) => i.label.startsWith('Sample Weapon')).map((i) => i.armor_counts)).toEqual(['half', undefined]);
    expect(exampleItemsFile(GAME)).not.toContain(ARMOR_COUNTS);
  });
});

it('a sheet\'s own armor, as the server works it out', () => {
  const armor = { soak: { label: 'SHIELD', now: 9, most: 15 } };
  expect(armorOn({ _worked: { armor } })).toEqual(armor);
  expect([armorOn({}), armorOn({ _worked: { armor: {} } }), armorOn({ _worked: { armor: 'x' } })]).toEqual([null, null, null]);
});
