/**
 * More of a critical (approved mockup docs/mockups/features-and-dice.html, part 8, 2026-12-28; the rest the user's, 2026-12-29): so many more
 * of the damage's first die; a hit critical for what its target has on; and a house rule for criticals at all, those dice and that.
 * At the table: attack_as.test.js.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { conditionsOf } = require_('../systemBuilder/conditions');
const { criticalOf, criticalFor, criticalOn, conditionsSay, struckBy, doesSaid, judgeHit, becauseOf } = require_('../systemBuilder/criticals');
const { houseRulesOn, withHouseRules } = require_('../systemBuilder/houseRules');
const { rollGear, linePlays } = require_('../systemBuilder/gearRolls');
const { rollAmount } = require_('../systemBuilder/tierRolls');
const { hitBack } = require_('../systemBuilder/tryHits');
const { trySheet } = require_('../systemBuilder/trySheet');
const citysys = require_('../systemBuilder/citysys');

const GAME = (critical = {}, more = {}) => ({
  format: 1, name: 'Furyfall', core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }, { id: 'fury', label: 'Fury' }] }],
  items: {
    types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
    list: [
      { id: 'axe', label: 'Great Axe', type: 'weapons', values: { hit: '1d20', damage: '1d12 + @might' } },
      { id: 'bow', label: 'Bow', type: 'weapons', attacks: 'ranged', values: { hit: '1d20', damage: '1d8' } },
      { id: 'flame', label: 'Flame Blade', type: 'weapons', values: { hit: '1d20', damage: '3 FIRE + 1d6 SLASHING + 1d4 COLD' } },
    ],
  },
  damage: { critical: { is: 'face', at: '20', does: 'twice', ...critical } },
  conditions: { held: { name: 'Held', ends: 'removed', critical: 'melee' }, frozen: { name: 'Frozen', ends: 'removed', critical: 'any' }, dazed: { name: 'Dazed', ends: 'removed' } },
  ...more,
});
const SHEET = { name: 'Bram', might: 4, fury: 2, inventory: JSON.stringify(['Great Axe', 'Bow', 'Flame Blade'].map((name) => ({ name, qty: 1, carry: 'readied' }))) };
const dice = (...faces) => { const left = faces.map(([n, sides]) => (n - 0.5) / sides); return () => { if (!left.length) throw new Error('One die too many'); return left.shift(); }; };
const problems = (def) => checkDefinition(def).problems.map((p) => `${p.where}: ${p.message}`);

describe('so many more dice', () => {
  /** The damage of a critical with line `line`, as the socket asks for it. */
  const hurt = (critical, line, ...faces) => {
    const def = GAME(critical);
    return rollGear(def, SHEET, line, 'damage', { rng: dice(...faces), who: 'Bram', ...struckBy(criticalFor(def, SHEET), linePlays(def, SHEET, line).attackType) });
  };
  it('a number or a formula, for any attack or a melee one', () => {
    expect(problems(GAME({ more: '2' }))).toEqual([]);
    expect(problems(GAME({ more: '@fury', more_for: 'melee' }))).toEqual([]);
    expect(problems(GAME({ more: '@luck', more_for: 'ranged' }))).toEqual(['damage, critical, more_for: melee, or nothing for any attack', 'damage, critical, more: @luck: no stat or formula is called that']);
    expect(criticalOf(GAME({ more: ' ' }))).toEqual({ is: 'face', at: '20', by: '10', does: 'twice', highest: false, lowest: false });
    expect(criticalFor(GAME({ more: '@fury' }), SHEET)).toMatchObject({ more: 2, moreFor: 'any' });
  });
  it('after the dice rolled twice, of the first die, said', () => {
    const made = hurt({ more: '@fury' }, 0, [9, 12], [4, 12], [11, 12], [6, 12]);
    expect(made.history).toBe('Bram rolled Great Axe CRITICAL DAMAGE (DICE TWICE, 2 MORE) 1d12 + 4 [(9, 4) + (11, 6) + 4 = 34]');
    expect([made.value, made.add]).toEqual([34, 4]);
    expect(made.dice.reduce((n, d) => n + d.count, 0)).toBe(4);
  });
  it('past whatever a critical does: doubled, the highest added, or only said', () => {
    expect(hurt({ does: 'total', more: '1' }, 0, [9, 12], [5, 12]).history).toContain('CRITICAL DAMAGE (DOUBLED, 1 MORE) 1d12 + 4 [(9 + 4) × 2 + 5 = 31]');
    expect(hurt({ does: 'highest', more: '1' }, 0, [9, 12], [5, 12]).history).toContain('(HIGHEST ADDED, 1 MORE) 1d12 + 4 [9 + 5 + 12 + 4 = 30]');
    expect(hurt({ does: 'say', more: '1' }, 0, [9, 12], [5, 12]).history).toContain('CRITICAL DAMAGE (1 MORE) 1d12 + 4 [9 + 5 + 4 = 18]');
    expect([doesSaid('twice'), doesSaid('say')]).toEqual([' (DICE TWICE)', '']);
  });
  it('a melee attack\'s alone where it says so', () => {
    expect(hurt({ more: '1', more_for: 'melee' }, 0, [9, 12], [4, 12], [5, 12]).value).toBe(22);
    expect(hurt({ more: '1', more_for: 'melee' }, 1, [3, 8], [4, 8]).history).toContain('CRITICAL DAMAGE (DICE TWICE) 1d8 [(3, 4) = 7]');
    expect(hurt({ more: '1' }, 1, [3, 8], [4, 8], [5, 8]).value).toBe(12);
  });
  it('NOT SPELLS (2026-12-29): never past a spell\'s own critical', () => {
    expect(problems(GAME({ more: '1', more_spells: false }))).toEqual([]);
    expect(problems(GAME({ more: '1', more_spells: true }))).toEqual(['damage, critical, more_spells: false, or nothing for a spell too']);
    const cast = GAME({ more: '1', more_spells: false });
    cast.items.types.push({ id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] });
    cast.items.list.push({ id: 'zap', label: 'Zap', type: 'spells', values: { damage: '1d8' } });
    const data = { ...SHEET, inventory: JSON.stringify(['Great Axe', 'Zap'].map((name) => ({ name, qty: 1, carry: 'readied' }))) };
    const more = (def, line) => { const plays = linePlays(def, data, line); return struckBy(criticalFor(def, data), plays.attackType, plays.spell); };
    expect([more(cast, 0), more(cast, 1)]).toEqual([{ critical: 'twice', more: 1 }, { critical: 'twice', more: 0 }]);
    delete cast.damage.critical.more_spells;
    expect(more(cast, 1).more).toBe(1);
  });
  it('typed damage: the first die there is, in its own part, once', () => {
    const made = hurt({ more: '1', does: 'say' }, 2, [2, 6], [5, 6], [3, 4]);
    expect(made.parts.map((p) => [p.value, p.type])).toEqual([[3, 'fire'], [7, 'slashing'], [3, 'cold']]);
    expect(made.history).toContain('(1 MORE) 3 FIRE + 1d6 SLASHING + 1d4 COLD [0 + 3] + [2 + 5] + [3] = ');
  });
  it('none below 1, whole, and 20 at most; none with no dice; never a HIT, nor a hit that wasn\'t one', () => {
    const more = (n, way = 'melee') => struckBy({ does: 'twice', more: n, moreFor: 'any' }, way).more;
    expect([more(-3), more(0), more(null), more(2.9), more(99)]).toEqual([0, 0, 0, 2, 20]);
    expect(rollAmount('5', {}, undefined, dice(), 'twice', 3)).toEqual({ value: 5, dice: [] });
    expect(rollAmount('@none d6 + 1d8', { none: 0 }, { known: () => true, refused: (n) => n }, () => 0, 'say', 1).dice.map((d) => [d.count, d.sides])).toEqual([[0, 6], [1, 8], [1, 8]]);
    expect(rollAmount('if(1 > 2, 2d10, 1d6)', {}, undefined, () => 0, 'say', 1).dice.map((d) => d.sides)).toEqual([6, 6]);
    expect(rollGear(GAME(), SHEET, 0, 'hit', { rng: dice([7, 20]), who: 'Bram', critical: 'twice', more: 2 }).value).toBe(7);
    expect(rollGear(GAME(), SHEET, 0, 'damage', { rng: dice([7, 12]), who: 'Bram', more: 2 }).value).toBe(11);
  });
});

describe('critical for what its target has on', () => {
  const rule = (def = GAME()) => criticalFor(def, SHEET);
  it('melee, any or nothing on a condition, a standard one too', () => {
    expect(problems(GAME())).toEqual([]);
    expect(problems(GAME({}, { conditions: { stunned: { critical: 'any' }, held: { name: 'Held', critical: 'ranged' } } }))).toEqual(['condition held, critical: melee, any, or nothing']);
    expect(conditionsOf(GAME({}, { conditions: { held: { name: 'Held', critical: 'ranged' } } })).filter((c) => c.critical)).toEqual([]);
    expect(conditionsOf(GAME({}, { conditions: { stunned: { critical: 'any' } } })).filter((c) => c.critical).map((c) => [c.id, c.critical])).toEqual([['stunned', 'any']]);
  });
  it('by the way it is attacked, named; none for one it doesn\'t have, or in a game without criticals', () => {
    const def = GAME();
    expect(['melee', 'ranged', null].map((way) => criticalOn(def, ['dazed', 'held'], way))).toEqual(['HELD', null, null]);
    expect(['melee', 'ranged', null].map((way) => criticalOn(def, ['frozen'], way))).toEqual(['FROZEN', 'FROZEN', 'FROZEN']);
    expect(criticalOn(def, ['dazed', 'gone'], 'melee')).toBeNull();
    expect([conditionsSay(def), conditionsSay({ ...def, damage: {} }), conditionsSay({ ...def, damage: { critical: { highest: 'hits' } } }), conditionsSay({ ...def, conditions: {} })]).toEqual([true, false, false, false]);
    expect(criticalOn({ ...def, damage: {} }, ['held'], 'melee')).toBeNull();
  });
  it('a hit; never a miss; and not said where it was one anyway', () => {
    const judge = (face, total, on) => judgeHit(rule(GAME({ lowest: 'misses', highest: 'hits' })), { total, against: 10, face, sides: 20, on });
    expect(judge(12, 12, 'HELD')).toEqual({ hit: true, critical: true, because: null, by: 'HELD' });
    expect(judge(5, 5, 'HELD')).toEqual({ hit: false, critical: false, because: null });
    expect(judge(1, 30, 'HELD')).toEqual({ hit: false, critical: false, because: 'LOWEST FACE' });
    expect(judge(20, 20, 'HELD')).toEqual({ hit: true, critical: true, because: null });
    expect(judge(12, 12, null)).toEqual({ hit: true, critical: false, because: null });
    expect([becauseOf({ because: 'HIGHEST FACE', by: 'HELD' }), becauseOf({ because: null })]).toEqual([' · HIGHEST FACE · HELD', '']);
  });
  it('TRY IT: the NPC given one, by the weapon used; a plain ROLL has no way, so only ANY', () => {
    const verdict = (line, on) => trySheet(GAME(), { sheet: SHEET, action: { act: 'gear', line, column: 'hit', against: 5, against_on: on } }, { rng: dice([12, 20]) }).made.verdict;
    expect(verdict(0, ['held'])).toMatchObject({ critical: true, by: 'HELD' });
    expect(verdict(1, ['held'])).toEqual({ hit: true, critical: false, because: null });
    expect(verdict(1, ['frozen'])).toMatchObject({ critical: true, by: 'FROZEN' });
    expect(verdict(0, undefined)).toMatchObject({ critical: false });
    const def = GAME({}, { rolls: [{ id: 'swing', label: 'Swing', by: ['might'], dice: [{ count: '1', sides: 20 }] }] });
    const rolled = (on) => trySheet(def, { sheet: SHEET, conditions: [], action: { act: 'roll', fieldId: 'might', against: 5, against_on: on } }, { rng: dice([12, 20]) }).made.verdict.critical;
    expect([rolled(['held']), rolled(['frozen'])]).toEqual([false, true]);
    expect(trySheet(def, { sheet: SHEET, action: { act: 'gear', line: 9, column: 'hit', against: 5 } }, { rng: dice() })).toEqual({ ok: false, error: 'No such line' });
    const after = trySheet(GAME({ more: '1', more_for: 'melee' }), { sheet: SHEET, action: { act: 'gear', line: 0, column: 'damage', critical: true } }, { rng: dice([1, 12], [2, 12], [3, 12]) });
    expect(after.made.total).toBe(10);
  });
  it('IT HITS BACK: the character\'s own, melee unless it is RANGED, and the dice more', () => {
    const back = (attack, critical = {}) => hitBack(GAME(critical), SHEET, { attack: { name: 'Ogre', toHit: 2, damage: '1d6', guard: 5, apply: 'off', ...attack }, on: [{ id: 'held' }], who: 'BRAM', rng: dice([12, 20], [3, 6], [4, 6], [5, 6]) }).rolls.map((r) => r.line);
    expect(back({})[0]).toMatch(/→ BRAM · VS AC 5 · CRITICAL · HELD$/);
    expect(back({}, { more: '1', more_for: 'melee' })[1]).toMatch(/^OGRE rolled CRITICAL DAMAGE \(DICE TWICE, 1 MORE\) 1d6 \[\(3, 4\) \+ 5 = 12\]/);
    expect(back({ way: 'ranged' })[0]).toMatch(/ · HIT$/);
  });
});

describe('only with a house rule', () => {
  const RULES = { house_rules: [{ id: 'crits', name: 'CRITICALS', starts: true }, { id: 'more', name: 'MORE', starts: true }, { id: 'helpless', name: 'HELPLESS', starts: true }] };
  const def = GAME({ more: '2', highest: 'hits', only_with: 'crits', more_with: 'more', conditions_with: 'helpless' }, RULES);
  const running = (chosen = {}) => withHouseRules(def, houseRulesOn(def, chosen));
  it('names one of the system\'s, each of the three', () => {
    expect(problems(def)).toEqual([]);
    expect(problems({ ...def, house_rules: [] })).toEqual(['only_with', 'more_with', 'conditions_with'].map((key) => `damage, critical, ${key}: Not one of this system's house rules`));
  });
  it('all on, everything counts', () => {
    expect(criticalOf(running())).toMatchObject({ is: 'face', more: '2' });
    expect(criticalOn(running(), ['held'], 'melee')).toBe('HELD');
  });
  it('each off leaves out its own, and nothing of the draft changed', () => {
    const before = JSON.stringify(def);
    const none = running({ crits: false });
    expect(criticalOf(none)).toMatchObject({ is: null, highest: true });
    expect(criticalOn(none, ['held'], 'melee')).toBeNull();
    expect(judgeHit(criticalFor(none, SHEET), { total: 20, against: 5, face: 20, sides: 20 })).toMatchObject({ hit: true, critical: false });
    const plain = running({ more: false });
    expect(criticalOf(plain)).not.toHaveProperty('more');
    expect(criticalOf(plain).is).toBe('face');
    expect(criticalOn(plain, ['held'], 'melee')).toBe('HELD');
    const awake = running({ helpless: false });
    expect([conditionsSay(awake), criticalOf(awake).more]).toEqual([false, '2']);
    expect(checkDefinition(awake).problems).toEqual([]);
    expect(conditionsOf(awake).map((c) => c.id)).toEqual(conditionsOf(def).map((c) => c.id));
    expect(JSON.stringify(def)).toBe(before);
  });
  it('kept whole by the system file', () => {
    const back = citysys.readFile(citysys.fileText(citysys.buildFile({ definition: def, version: 1, origin: 'sys_abcdefabcdefabcd' }))).file.definition;
    expect([back.damage, back.conditions]).toEqual([def.damage, def.conditions]);
  });
});
