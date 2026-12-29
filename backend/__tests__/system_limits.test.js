import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

/**
 * How much a game may hold (2026-12-29; approved mockup docs/mockups/features-and-dice.html, part 11): 1,000 items, 60 lists, 60 NPC tiers,
 * 30 resistances, 400 characters of dice, 1 MB in all. A game at every one of them passes, one past any is said, and a whole one is
 * checked and its sheet worked out in good time.
 */
const require_ = createRequire(import.meta.url);
const { checkDefinition, parseDefinition } = require_('../systemBuilder/definition');
const { metaOf } = require_('../systemBuilder/runtime.js');
const { readGearLines } = require_('../systemBuilder/gearRolls.js');
const citysys = require_('../systemBuilder/citysys');

const many = (n, make) => Array.from({ length: n }, (_, i) => make(i));
const DICE = `1d6${' + 1d6'.repeat(66)}`; // 399 characters
const GAME = ({ items = 1000, lists = 60, tiers = 60, resistances = 30, dice = DICE, words = 0 } = {}) => ({
  format: 1, name: 'Fullhold', core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'str', label: 'Strength' }] }],
  damage: { types: Object.fromEntries(many(22, (i) => [`kind_${i}`, { name: `Kind ${i}` }])) },
  conditions: { warded: { name: 'Warded', resistances: many(resistances, (i) => ({ kind: 'resist', type: i < 22 ? `kind_${i}` : ['fire', 'cold', 'lightning', 'acid', 'poison', 'necrotic', 'radiant', 'psychic', 'force'][i - 22] })) } },
  choices: many(lists, (i) => ({ id: `list_${i}`, one: `One ${i}`, many: `Many ${i}`, options: [{ id: `option_${i}`, label: `Option ${i}` }] })),
  npc: { tiers: many(tiers, (i) => ({ id: `tier_${i}`, label: `Tier ${i}`, hp: 5 })) },
  items: { types: [{ id: 'weapons', label: 'WEAPONS', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
    list: many(items, (i) => ({ id: `item_${i}`, label: `Item ${i}`, type: 'weapons', values: { damage: i ? '1d6 + @str' : dice }, ...(words ? { description: 'x'.repeat(words) } : {}) })) },
});
const said = (over) => checkDefinition(GAME(over)).problems.map((p) => `${p.where}: ${p.message}`);

describe('how much a game may hold', () => {
  it('all of it at once, and one past each said', () => {
    expect(said({})).toEqual([]);
    expect(said({ items: 1001 })).toEqual(['items, list: At most 1000 items']);
    expect(said({ lists: 61 })).toEqual(['choices: At most 60 lists']);
    expect(said({ tiers: 61 })).toEqual(['npc tiers: More than 60 tiers']);
    expect(said({ resistances: 31 })).toContainEqual(expect.stringMatching(/^condition warded, resistance.*: At most 30$/));
    expect(said({ dice: `${DICE}  ` })).toEqual(['item item_0, values, damage: At most 400 characters']);
  });

  it('1 MB in all: read from a file near it, and refused past it, in words', () => {
    const near = JSON.stringify(GAME({ words: 850 }));
    expect(near.length).toBeGreaterThan(900 * 1024);
    expect(parseDefinition(near).ok).toBe(true);
    const file = citysys.fileText(citysys.buildFile({ definition: GAME({ words: 850 }), version: 1, origin: 'sys_fullhold' }));
    expect(citysys.readFile(file).file.definition.items.list).toHaveLength(1000);
    expect(parseDefinition(`{"name":"${'x'.repeat(1024 * 1024)}"}`)).toEqual({ ok: false, fatal: 'Larger than 1 MB' });
    expect(checkDefinition(GAME({ words: 1000, items: 1000, lists: 60 })).fatal ?? null).toBe('Larger than 1 MB');
  });

  it('dice as long as that read whole on a sheet', () => {
    const [read] = readGearLines(GAME(), { str: 1 }, [DICE]).reads;
    expect(read).toEqual(readGearLines(GAME(), { str: 1 }, [`${DICE}  `]).reads[0]);
    expect(JSON.stringify(read)).toContain('67');
  });

  it('a whole one checked, and a sheet in it worked out, well inside a second each', () => {
    const def = GAME({ words: 850 });
    const took = (f) => { const t = process.hrtime.bigint(); f(); return Number(process.hrtime.bigint() - t) / 1e6; };
    expect(took(() => checkDefinition(def))).toBeLessThan(1000);
    const meta = metaOf(def);
    const inventory = JSON.stringify(many(40, (i) => ({ name: `Item ${i}`, qty: 1, carry: 'stowed' })));
    expect(took(() => meta.recompute({ str: 2, inventory }))).toBeLessThan(1000);
  });
});
