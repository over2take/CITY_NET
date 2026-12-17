/**
 * Magic on TRY IT (approved mockup docs/mockups/try-it-magic.html, 2026-12-16, all A), the server's half: CAST on a draft as the table's
 * socket does it, its line to the tray, what a HEALING heals with, and REFILL POOLS.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { trySheet } = require_('../systemBuilder/trySheet');
const { castAction } = require_('../systemBuilder/casting');
const { PICKS_KEY, USES_KEY } = require_('../systemBuilder/choices');
const { POOLS_KEY } = require_('../systemBuilder/castingPools');

const GAME = (health = { model: 'pool' }) => ({
  format: 1, name: 'Braid', core: { health }, stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }] }],
  choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'mage', label: 'Mage', features: [
    { id: 'arcana', label: 'Arcana', pool: { name: 'SLOTS', shape: 'level', levels: { 1: '2', 2: '1' }, refill: { rests: ['long_rest'] } } },
    { id: 'hands', label: 'Healing Hands', uses: { count: '9', refill: 'long_rest' }, healing: { points: true, how: 'split' } },
  ] }] }],
  items: {
    types: [{ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }, { id: 'healing', label: 'HEALING', kind: 'heal' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'needs', label: 'MATERIALS', kind: 'items' }] },
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] }],
    list: [{ id: 'moss', label: 'Moss', type: 'gear' }, { id: 'mend', label: 'Mend', type: 'spells', heals: 'each', values: { level: 1, healing: '1d8 + 3', needs: [{ item: 'moss', count: 1 }] } }, { id: 'bolt', label: 'Bolt', type: 'spells', values: { level: 1, damage: '1d6' } }],
  },
});
const line = (name, type = 'spells') => ({ name, qty: 1, carry: 'stowed', type });
const kes = (more = {}) => ({ name: 'Kes', [PICKS_KEY]: { classes: [{ option: 'mage', level: 1 }] }, inventory: JSON.stringify([line('Mend'), line('Bolt')]), ...more });
const top = { rng: () => 0.999999 };
const cast = (sheet, action, gm = false) => trySheet(GAME(), { sheet, action: { act: 'cast', ...action }, gm }, top);

describe('CAST', () => {
  it('a sound draft, its pool paid as the table pays it, levels above answered, its line to the tray and no dice thrown', () => {
    expect(checkDefinition(GAME()).problems).toEqual([]);
    const action = { item: 'bolt', feature: 'arcana', level: 2 };
    const out = cast(kes(), action);
    expect(out).toMatchObject({ ok: true, above: 1 });
    expect(out.sheet[POOLS_KEY]).toEqual({ arcana: { 2: 1 } });
    expect(out.sheet[POOLS_KEY]).toEqual(castAction(GAME(), kes(), action).data[POOLS_KEY]);
    expect(out.sheet._worked.pools[0].levels.map((l) => l.spent)).toEqual([0, 1]);
    expect(out.rolls).toHaveLength(1);
    expect(out.rolls[0]).toMatchObject({ quiet: true, results: {}, total: 0, userName: 'Kes', historyString: expect.stringMatching(/^Kes cast BOLT · SLOTS at 2nd level/) });
    expect(out.rolls[0]).not.toHaveProperty('players');
    expect(out).not.toHaveProperty('made');
  });

  it('what it needs and hasn\'t is the GM\'s to read', () => {
    const [said] = cast(kes(), { item: 'mend', feature: 'arcana', level: 1 }).rolls;
    expect(said.historyString).toContain('WITHOUT MOSS ×1 (HAS 0)');
    expect(said.players.historyText).toBe('Kes cast MEND · SLOTS at 1st level');
  });

  it('refused in the table\'s words: none left, not in the book; the GM held to the same slots', () => {
    const spent = kes({ [POOLS_KEY]: { arcana: { 1: 2 } } });
    for (const gm of [false, true]) expect(cast(spent, { item: 'bolt', feature: 'arcana', level: 1 }, gm)).toEqual({ ok: false, error: 'No 1st-level SLOTS left' });
    expect(cast(kes({ inventory: '[]' }), { item: 'bolt', feature: 'arcana', level: 1 })).toEqual({ ok: false, error: 'Bolt isn\'t in their book' });
  });
});

describe('AS THE GM', () => {
  it('a spell not prepared is cast, as at the table; a player is told', () => {
    const game = GAME();
    game.choices[0].options[0].features[0].pool.prepares = true;
    Object.assign(game.items, { slots: [{ id: 'prepared', label: 'PREPARED', count: 5 }] });
    game.items.types[0].prepared = 'prepared';
    const ask = (gm) => trySheet(game, { sheet: kes(), action: { act: 'cast', item: 'bolt', feature: 'arcana', level: 1 }, gm }, top);
    expect(ask(false)).toEqual({ ok: false, error: 'Bolt isn\'t prepared' });
    expect(ask(true).ok).toBe(true);
  });
});

describe('what a HEALING heals with', () => {
  const roll = (health) => trySheet(GAME(health), { sheet: kes(), action: { act: 'gear', line: 0, column: 'healing' } }, top);
  it('a spell\'s: what it came to and who it heals; a DAMAGE none', () => {
    expect(roll().rolls[0]).toMatchObject({ total: 11, heal: { what: 'Mend', total: 11, how: 'each' } });
    expect(trySheet(GAME(), { sheet: kes(), action: { act: 'gear', line: 1, column: 'damage' } }, top).rolls[0]).not.toHaveProperty('heal');
  });

  it('a feature\'s, its uses spent', () => {
    const out = trySheet(GAME(), { sheet: kes(), action: { act: 'choices', kind: 'heal', feature: 'hands', points: 4 } }, top);
    expect(out.rolls[0]).toMatchObject({ quiet: true, heal: { what: 'Healing Hands', total: 4, how: 'split' } });
    expect(out.sheet[USES_KEY]).toEqual({ hands: 4 });
  });

  it('none where an amount heals nobody', () => {
    expect(roll({ model: 'none' }).rolls[0]).not.toHaveProperty('heal');
  });
});

describe('REFILL POOLS', () => {
  it('the GM\'s: every pool full, the uses left as they are', () => {
    const spent = kes({ [POOLS_KEY]: { arcana: { 1: 2 } }, [USES_KEY]: { hands: 3 } });
    const out = trySheet(GAME(), { sheet: spent, action: { act: 'refill' }, gm: true });
    expect(out.sheet).not.toHaveProperty(POOLS_KEY);
    expect(out.sheet[USES_KEY]).toEqual({ hands: 3 });
    expect(out.sheet._worked.pools[0].levels.map((l) => l.spent)).toEqual([0, 0]);
    expect(trySheet(GAME(), { sheet: spent, action: { act: 'refill' } })).toEqual({ ok: false, error: 'The GM\'s to do' });
  });
});
