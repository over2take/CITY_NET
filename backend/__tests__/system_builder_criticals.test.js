/**
 * Critical hits (approved mockup hits-and-defense, section 1, all A, 2026-12-28): a face or beaten by, what the damage does, the highest
 * and lowest faces, an item's own THIS OR HIGHER; off until a game says so, when every attack is judged by its total as ever.
 */

import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { criticalOf, criticalFor, itemsSay, judgeHit, verdictOf } = require_('../systemBuilder/criticals');
const { rollGear, lineCritical } = require_('../systemBuilder/gearRolls');
const { rollAmount } = require_('../systemBuilder/tierRolls');
const { hitBack } = require_('../systemBuilder/tryHits');
const { trySheet } = require_('../systemBuilder/trySheet');
const { createHitsWaiting } = require_('../tokens/attackAs');
const { buildFile, readFile } = require_('../systemBuilder/citysys');
const { readItemsFile } = require_('../systemBuilder/itemsImport');

const GAME = {
  format: 1, name: 'Keenblade', core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'str', label: 'Strength' }, { id: 'keen', label: 'Keen' }] }],
  choices: [{ id: 'paths', one: 'Path', many: 'Paths', options: [{ id: 'duelist', label: 'Duelist', features: [{ id: 'sharp', label: 'Sharp' }] }] }],
  items: {
    types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
    list: [
      { id: 'sword', label: 'Sword', type: 'weapons', values: { hit: '1d20 + @str', damage: '1d8 + @str' } },
      { id: 'flame', label: 'Flame Blade', type: 'weapons', critical: '18 - has(sharp)', values: { hit: '1d20', damage: '1d8 + 2 SLASHING + 2d6 FIRE' } },
    ],
  },
};
const withCritical = (critical, more = {}) => ({ ...GAME, ...more, damage: { critical } });
const FACE = { is: 'face', at: '20', does: 'twice' };
const sheet = (more = {}) => ({ str: 3, inventory: JSON.stringify([{ name: 'Sword', qty: 1, carry: 'readied' }, { name: 'Flame Blade', qty: 1, carry: 'readied' }]), ...more });
/** Dice that come up as told, one after another. */
const dice = (...faces) => { const left = faces.map(([n, sides]) => (n - 0.5) / sides); return () => { if (!left.length) throw new Error('One die too many'); return left.shift(); }; };
const problems = (critical, more) => checkDefinition(withCritical(critical, more)).problems;

describe('what a game may say', () => {
  it('nothing, or each part of it; a formula reads the sheet', () => {
    expect(checkDefinition(GAME).problems).toEqual([]);
    expect(problems({ is: 'face', at: '20 - @keen', does: 'highest', highest: 'hits', lowest: 'misses' })).toEqual([]);
    expect(problems({ is: 'beaten', by: '10', does: 'total' })).toEqual([]);
    expect(problems({ at: '20 - has(sharp)' })).toEqual([]);
  });

  it('never what it is not', () => {
    const w = 'damage, critical';
    expect(problems('yes')).toEqual([{ where: w, message: 'Must say what a critical is' }]);
    expect(problems({ is: 'luck', does: 'boom', highest: 'x', lowest: 'x', loud: true })).toEqual([
      { where: `${w}, loud`, message: 'Not part of a critical' }, { where: `${w}, is`, message: 'face, beaten, or nothing for no criticals' },
      { where: `${w}, does`, message: 'twice, total, highest or say' }, { where: `${w}, highest`, message: 'hits, or nothing' }, { where: `${w}, lowest`, message: 'misses, or nothing' }]);
    expect(problems({ is: 'face', at: '20 - @luck' })).toEqual([{ where: `${w}, at`, message: '@luck: no stat or formula is called that' }]);
    expect(problems({ is: 'face', at: '20 - has(dull)' })).toEqual([{ where: `${w}, at`, message: 'has(dull): no option, feature or item is called that' }]);
    expect(problems({ is: 'beaten', by: '' })).toEqual([{ where: `${w}, by`, message: 'Must be formula text' }]);
    expect(problems({ is: 'face', at: '1'.repeat(201) })).toEqual([{ where: `${w}, at`, message: 'At most 200 characters' }]);
    const badItem = { ...GAME.items, list: [{ ...GAME.items.list[0], critical: '@nope' }] };
    expect(problems(FACE, { items: badItem })).toEqual([{ where: 'item sword, critical', message: '@nope: no stat or formula is called that' }]);
  });

  it('kept whole by the system file', () => {
    const game = withCritical({ is: 'face', at: '19', does: 'total', lowest: 'misses' });
    const back = readFile(JSON.stringify(buildFile({ definition: game, version: 1, origin: 'sys_abcdefabcdefabcd' }))).file.definition;
    expect(back.damage).toEqual(game.damage);
    expect(back.items.list[1].critical).toBe('18 - has(sharp)');
  });

  it('whole when read: what it leaves blank as it starts; none where it says nothing', () => {
    expect([criticalOf(GAME), criticalOf(null), criticalOf(withCritical({})), criticalOf(withCritical({ does: 'total', at: '19' }))]).toEqual([null, null, null, null]);
    expect(criticalOf(withCritical({ is: 'face' }))).toEqual({ is: 'face', at: '20', by: '10', does: 'twice', highest: false, lowest: false });
    expect(criticalOf(withCritical({ lowest: 'misses' }))).toMatchObject({ is: null, highest: false, lowest: true });
    expect([itemsSay(withCritical(FACE)), itemsSay(withCritical({ is: 'beaten' })), itemsSay(GAME)]).toEqual([true, false, false]);
  });

  it('worked out on the attacker, an item\'s own over the game\'s', () => {
    const keen = withCritical({ is: 'face', at: '20 - @keen' });
    expect(criticalFor(keen, sheet({ keen: 1 })).at).toBe(19);
    expect(lineCritical(keen, sheet({ keen: 1 }), 0).at).toBe(19);
    expect(lineCritical(keen, sheet({ keen: 1 }), 1).at).toBe(18);
    expect(lineCritical(keen, sheet({ _choices: { paths: [{ option: 'duelist' }] } }), 1).at).toBe(17);
    expect([lineCritical(keen, sheet(), 9), lineCritical(GAME, sheet(), 0)]).toEqual([null, null]);
  });
});

describe('a to-hit judged', () => {
  const rule = (more) => criticalFor(withCritical(more), {});
  const judge = (more, face, total, against = 15) => { const j = judgeHit(more && rule(more), { total, against, face, sides: 20 }); return [verdictOf(j), j.because]; };

  it('by its total alone where the game says nothing', () => {
    expect([judge(null, 20, 14), judge(null, 1, 15), judge(null, 20, 40)]).toEqual([['MISS', null], ['HIT', null], ['HIT', null]]);
  });

  it('by a face: that or higher, and only a hit', () => {
    const at19 = { is: 'face', at: '19' };
    expect([judge(at19, 19, 15), judge(at19, 20, 25), judge(at19, 18, 30), judge(at19, 19, 14)]).toEqual([['CRITICAL', null], ['CRITICAL', null], ['HIT', null], ['MISS', null]]);
  });

  it('by how far it beats the defense', () => {
    const by = { is: 'beaten', by: '10' };
    expect([judge(by, 5, 25), judge(by, 20, 24)]).toEqual([['CRITICAL', null], ['HIT', null]]);
  });

  it('the highest face hits, said where the total fell short; the lowest misses, said whatever the total', () => {
    const both = { ...FACE, highest: 'hits', lowest: 'misses' };
    expect([judge(both, 20, 10), judge(both, 1, 30), judge(both, 1, 3), judge(both, 20, 30)]).toEqual([['CRITICAL', 'HIGHEST FACE'], ['MISS', 'LOWEST FACE'], ['MISS', 'LOWEST FACE'], ['CRITICAL', null]]);
    expect(judge({ highest: 'hits' }, 20, 10)).toEqual(['HIT', 'HIGHEST FACE']);
    expect(judge({ highest: 'hits' }, 1, 30)).toEqual(['HIT', null]);
    // Rolled with no die at all, the total is all there is.
    expect(judgeHit(rule(both), { total: 20, against: 15 })).toEqual({ hit: true, critical: false, because: null });
  });
});

describe('a critical\'s damage', () => {
  const roll = (does, index, rng, column = 'damage') => rollGear(withCritical(FACE), sheet(), index, column, { rng, who: 'Wren', critical: does });

  it('its dice twice, what is added once', () => {
    const made = roll('twice', 0, dice([5, 8], [2, 8]));
    expect([made.value, made.history]).toEqual([10, 'Wren rolled Sword CRITICAL DAMAGE (DICE TWICE) 1d8 + @str [(5, 2) + 3 = 10]']);
    const typed = roll('twice', 1, dice([5, 8], [2, 8], [1, 6], [2, 6], [3, 6], [4, 6]));
    expect(typed.parts.map((p) => p.value)).toEqual([9, 10]);
    expect(typed.history).toBe('Wren rolled Flame Blade CRITICAL DAMAGE (DICE TWICE) 1d8 + 2 SLASHING + 2d6 FIRE [(5, 2) + 2] + [(1, 2, 3, 4)] = 9 SLASHING + 10 FIRE DMG (19)');
  });

  it('doubled whole; the dice\'s highest added; or only said', () => {
    expect(roll('total', 0, dice([5, 8])).history).toBe('Wren rolled Sword CRITICAL DAMAGE (DOUBLED) 1d8 + @str [(5 + 3) × 2 = 16]');
    expect(roll('highest', 0, dice([5, 8])).history).toBe('Wren rolled Sword CRITICAL DAMAGE (HIGHEST ADDED) 1d8 + @str [5 + 8 + 3 = 16]');
    expect(roll('say', 0, dice([5, 8])).history).toBe('Wren rolled Sword CRITICAL DAMAGE 1d8 + @str [5 + 3 = 8]');
    expect(roll('total', 1, dice([5, 8], [1, 6], [2, 6])).parts.map((p) => p.value)).toEqual([14, 6]);
    expect(roll('highest', 1, dice([5, 8], [1, 6], [2, 6])).parts.map((p) => p.value)).toEqual([15, 15]);
  });

  it('none, as ever; and never a HIT', () => {
    expect(roll(null, 0, dice([5, 8])).history).toBe('Wren rolled Sword DAMAGE 1d8 + @str [5 + 3 = 8]');
    expect(roll('twice', 0, dice([5, 20]), 'hit')).toMatchObject({ value: 8, history: 'Wren rolled Sword HIT 1d20 + @str [5 + 3 = 8]' });
  });

  it('a plain number doubles, and only the dice that count add their highest', () => {
    expect([rollAmount(5, {}, undefined, undefined, 'total').value, rollAmount(5, {}, undefined, undefined, 'twice').value]).toEqual([10, 5]);
    expect(rollAmount('if(1 > 2, 2d10, 1d6)', {}, undefined, () => 0, 'highest').value).toBe(7);
  });
});

describe('an ITEMS file\'s CRITICAL column', () => {
  const read = (game, ...lines) => readItemsFile(game, ['[weapons]', ...lines].join('\n'));

  it('sets an item\'s own, leaves it where blank, clears it with -, and says a wrong one', () => {
    const r = read(withCritical(FACE), 'name, critical', 'Sword, 19', 'Flame Blade, -', 'Dagger, 20 - @keen', 'Whip, @nope');
    expect(r.changed.items.map((c) => [c.item, c.parts])).toEqual([
      ['Sword', [{ part: 'critical', from: '', to: '19' }]], ['Flame Blade', [{ part: 'critical', from: '18 - has(sharp)', to: '' }]]]);
    expect(r.items.list.map((i) => i.critical)).toEqual(['19', undefined, '20 - @keen']);
    expect(Object.keys(r.items.list[1])).not.toContain('critical');
    expect(r.skipped).toEqual([{ line: 6, message: 'Whip: critical is a number or a formula: @nope isn\'t one of this system\'s names' }]);
    const same = read(withCritical(FACE), 'name, critical', 'Sword,', 'Flame Blade, 18 - has(sharp)');
    expect([same.changed.items, same.skipped, same.items.list[1].critical]).toEqual([[], [], '18 - has(sharp)']);
  });

  it('is no column in a game whose critical is no face', () => {
    for (const game of [GAME, withCritical({ is: 'beaten' })]) expect(read(game, 'name, critical', 'Sword, 19').notes[0].message).toMatch(/^The critical column isn't one of WEAPONS's/);
  });
});

describe('a hit waiting', () => {
  it('knows it was critical, while it waits', () => {
    const waiting = createHitsWaiting();
    waiting.set('wren', 'self', { targetId: 1, critical: true, until: 100 });
    waiting.set('wren', 'npc:4', { targetId: 1, critical: false, until: 100 });
    expect([waiting.isCritical('wren', 'self', 100), waiting.isCritical('wren', 'self', 101), waiting.isCritical('wren', 'npc:4', 50), waiting.isCritical('kes', 'self', 50)]).toEqual([true, false, false, false]);
    waiting.take('wren', 'self', 50);
    expect(waiting.isCritical('wren', 'self', 50)).toBe(false);
  });
});

describe('TRY IT', () => {
  const game = withCritical({ ...FACE, highest: 'hits', lowest: 'misses' });
  const act = (action, rng, definition = game) => trySheet(definition, { sheet: sheet(), action }, { rng });

  it('a to-hit sent against a defense answers its verdict; unsent, none', () => {
    const hit = { act: 'gear', line: 0, column: 'hit' };
    expect(act({ ...hit, against: 30 }, dice([20, 20])).made.verdict).toEqual({ hit: true, critical: true, because: 'HIGHEST FACE' });
    expect(act({ ...hit, against: 30 }, dice([20, 20]), GAME).made.verdict).toEqual({ hit: false, critical: false, because: null });
    expect(act(hit, dice([20, 20])).made).not.toHaveProperty('verdict');
  });

  it('its damage rolled as one where it was, as the game says it does', () => {
    const damage = { act: 'gear', line: 0, column: 'damage', critical: true };
    expect(act(damage, dice([5, 8], [2, 8])).made.total).toBe(10);
    expect(act({ ...damage, critical: false }, dice([5, 8])).made.total).toBe(8);
    expect(act(damage, dice([5, 8]), GAME).made.total).toBe(8);
  });

  it('IT HITS BACK by the same rule', () => {
    const back = (rng, definition = game) => hitBack(definition, sheet(), { attack: { name: 'Ogre', toHit: 2, damage: '1d6 + 1', guard: 30, apply: 'off' }, who: 'WREN', rng });
    expect(back(dice([20, 20], [3, 6], [4, 6])).rolls.map((r) => r.line)).toEqual([
      'OGRE rolled TO HIT 1d20 + 2 [20 + 2 = 22] → WREN · VS AC 30 · CRITICAL · HIGHEST FACE',
      expect.stringMatching(/^OGRE rolled CRITICAL DAMAGE \(DICE TWICE\) 1d6 \+ 1 \[\(3, 4\) \+ 1 = 8\] → /)]);
    expect(back(dice([20, 20]), GAME)).toMatchObject({ hit: false });
  });
});
