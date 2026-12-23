import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

/**
 * Two column kinds for a spell's details (9d6a1; approved mockup docs/mockups/spell-details.html, 2026-12-11): PER LEVEL ABOVE
 * (`per_level`), dice added to DAMAGE for each level a spell is cast above its own, only on a type of spells; and MARK
 * (`mark`), on or off on each item, its name a tag on the line (RITUAL, CONCENTRATION). Checked, told to the sheet, read
 * from an ITEMS file and a shop's catalogue, and carried in the system file.
 */

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { typesOf, typesShown, valueProblem, itemValues } = require_('../systemBuilder/itemTypes');
const { readItemsFile } = require_('../systemBuilder/itemsImport');
const { buildFile, readFile } = require_('../systemBuilder/citysys');
const { parseCatalogue } = require_('../shops/catalogueParse');

const SPELLS = { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [
  { id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' },
  { id: 'save', label: 'SAVE', kind: 'text' }, { id: 'higher', label: 'AT HIGHER LEVELS', kind: 'per_level' },
  { id: 'ritual', label: 'RITUAL', kind: 'mark' }, { id: 'concentration', label: 'CONCENTRATION', kind: 'mark' },
] };
const GEAR = { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number' }, { id: 'magic', label: 'MAGIC', kind: 'mark' }] };
const GAME = {
  format: 1, name: 'Marked',
  items: {
    types: [GEAR, SPELLS],
    list: [
      { id: 'lance', label: 'Thunder Lance', type: 'spells', values: { hit: '1d20 + 5', level: 1, damage: '2d8 LIGHTNING', higher: '1d8', concentration: true } },
      { id: 'burst', label: 'Fireburst', type: 'spells', values: { level: 2, damage: '3d6 FIRE', save: 'DEX · DC 8 + PROF + WIS · HALF', higher: '1d6', ritual: true } },
      { id: 'rope', label: 'Rope', type: 'gear', values: { weight: 5 } },
    ],
  },
};
const problemsOf = (def) => checkDefinition(def).problems;
const ANY = { known: () => true, refused: (n) => `@${n}` };

describe('PER LEVEL ABOVE and MARK on a type', () => {
  it('a game with both, and a MARK on a type that isn\'t spells, has no problems', () => {
    expect(problemsOf(GAME)).toEqual([]);
  });

  it('PER LEVEL ABOVE only on a type of spells', () => {
    const def = { ...GAME, items: { ...GAME.items, types: [{ ...GEAR, columns: [...GEAR.columns, { id: 'more', label: 'MORE', kind: 'per_level' }] }, SPELLS] } };
    expect(problemsOf(def)).toEqual([{ where: 'type gear, column more, kind', message: 'PER LEVEL ABOVE is for a type of spells: one CAST FROM THE CASTING POOLS' }]);
  });

  it('their columns take nothing more than a name', () => {
    const def = { ...GAME, items: { ...GAME.items, types: [GEAR, { ...SPELLS, columns: [
      { id: 'higher', label: 'AT HIGHER LEVELS', kind: 'per_level', unit: 'X' }, { id: 'ritual', label: 'RITUAL', kind: 'mark', options: ['A'] },
    ] }] } };
    expect(problemsOf(def).filter((p) => p.where.startsWith('type '))).toEqual([
      { where: 'type spells, column higher, unit', message: 'Not part of a PER LEVEL ABOVE column' },
      { where: 'type spells, column ritual, options', message: 'Not part of a MARK column' },
    ]);
  });

  it('the words for a kind that isn\'t one name them all', () => {
    const def = { ...GAME, items: { ...GAME.items, types: [{ ...GEAR, columns: [{ id: 'odd', label: 'ODD', kind: 'flag' }] }] } };
    expect(problemsOf(def)).toContainEqual({ where: 'type gear, column odd, kind', message: 'NUMBER, TEXT, DAMAGE, HEALING, DICE, COUNT, PICK ONE, CLASSES, PER LEVEL ABOVE, MARK or ITEMS NEEDED' });
  });
});

describe('their values', () => {
  const higher = SPELLS.columns.find((c) => c.id === 'higher');
  const ritual = SPELLS.columns.find((c) => c.id === 'ritual');

  it('PER LEVEL ABOVE is dice, as a DICE column\'s', () => {
    expect(valueProblem(higher, '1d6', ANY)).toBeNull();
    expect(valueProblem(higher, '2d8 + 1', ANY)).toBeNull();
    expect(valueProblem(higher, '', ANY)).toBe('Dice added for each level above, like 1d6');
    expect(valueProblem(higher, 7, ANY)).toBe('Dice added for each level above, like 1d6');
    expect(valueProblem(higher, 'x'.repeat(201), ANY)).toBe('At most 200 characters');
  });

  it('a MARK is on, or not there: never false, never words', () => {
    expect(valueProblem(ritual, true, ANY)).toBeNull();
    expect(valueProblem(ritual, false, ANY)).toBe('On, or nothing');
    expect(valueProblem(ritual, 'yes', ANY)).toBe('On, or nothing');
  });

  it('an item\'s MARK said false is a problem on the item', () => {
    const def = { ...GAME, items: { ...GAME.items, list: [{ id: 'odd', label: 'Odd', type: 'spells', values: { level: 1, ritual: false } }] } };
    expect(problemsOf(def).map((p) => p.where)).toEqual(['item odd, values, ritual']);
  });

  it('the sheet is told both kinds, and each item\'s values', () => {
    const shown = typesShown(GAME, GAME.items.list).find((t) => t.id === 'spells');
    expect(shown.columns.filter((c) => ['per_level', 'mark'].includes(c.kind))).toEqual([
      { id: 'higher', label: 'AT HIGHER LEVELS', kind: 'per_level' }, { id: 'ritual', label: 'RITUAL', kind: 'mark' }, { id: 'concentration', label: 'CONCENTRATION', kind: 'mark' },
    ]);
    expect(itemValues(GAME, GAME.items.list[0], ANY)).toEqual({ hit: '1d20 + 5', level: 1, damage: '2d8 LIGHTNING', higher: '1d8', concentration: true });
    expect(typesOf(GAME).find((t) => t.id === 'spells').columns).toHaveLength(7);
  });
});

describe('an ITEMS file', () => {
  const read = (...lines) => readItemsFile(GAME, lines.join('\n'));

  it('a MARK is yes or no in any case; no takes it away; PER LEVEL ABOVE is dice', () => {
    const r = read('[spells]', 'name, at higher levels, ritual, concentration', 'Thunder Lance, 2d8, YES, no', 'Fireburst, , no, x');
    expect(r.skipped).toEqual([]);
    const lance = r.items.list.find((i) => i.id === 'lance');
    expect(lance.values.higher).toBe('2d8');
    expect(lance.values.ritual).toBe(true);
    expect('concentration' in lance.values).toBe(false);
    const burst = r.items.list.find((i) => i.id === 'burst');
    expect('ritual' in burst.values).toBe(false);
    expect(burst.values.concentration).toBe(true);
    expect(burst.values.higher).toBe('1d6');
  });

  it('a MARK that is neither skips the line, saying why', () => {
    const r = read('[spells]', 'name, ritual', 'Thunder Lance, maybe');
    expect(r.skipped).toEqual([{ line: 3, message: 'Thunder Lance: RITUAL is yes or no, not maybe' }]);
  });

  it('PER LEVEL ABOVE that isn\'t dice skips the line', () => {
    const r = read('[spells]', 'name, at higher levels', 'Thunder Lance, lots');
    expect(r.skipped).toHaveLength(1);
    expect(r.skipped[0].message).toMatch(/^Thunder Lance: AT HIGHER LEVELS: /);
  });
});

describe('a shop\'s catalogue', () => {
  it('a MARK that says yes is on; anything else is left for its problem', () => {
    const types = typesShown(GAME, GAME.items.list);
    const out = parseCatalogue('[gear]\nname, price, magic\nLantern, 5, Yes\nCandle, 1, maybe\n', { types, names: ANY });
    const lines = out.sections['type:gear'];
    expect(lines.find((l) => l.name === 'Lantern').fields).toEqual({ magic: true });
    expect(lines.find((l) => l.name === 'Candle')).toBeUndefined();
  });
});

describe('the system file', () => {
  it('carries both kinds and their values back unchanged', () => {
    const file = buildFile({ definition: GAME, version: 1, origin: 'sys_markedmarkedmarke' });
    const back = readFile(JSON.stringify(file));
    expect(back.problems).toEqual([]);
    expect(back.file.definition.items).toEqual(GAME.items);
  });
});
