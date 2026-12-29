/**
 * A roll ROLLED BY HIT and the conditions that pick its changes (2026-12-29; approved mockup docs/mockups/spells-attacks-rerolls.html, parts
 * 9, 10 and 12), as the rules have them: a HIT rolled with ADVANTAGE, what a condition TURNS ON for its bearer and ON THEM, a critical ONLY
 * FROM somebody with a feature, and all of it through the system file and back.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { rollGear } = require_('../systemBuilder/gearRolls');
const { conditionsOf } = require_('../systemBuilder/conditions');
const { turnedOn, onThem, hitRollOf } = require_('../systemBuilder/conditionChanges');
const { criticalOn } = require_('../systemBuilder/criticals');
const { gearHeard } = require_('../systemBuilder/sheetRoll');
const { isToHit } = require_('../tokens/attackAs');
const { makeRoll } = require_('../systemBuilder/rollStyles');
const { trySheet } = require_('../systemBuilder/trySheet');
const { hitBack } = require_('../systemBuilder/tryHits');
const { renderOf } = require_('../systemBuilder/runtime');
const citysys = require_('../systemBuilder/citysys');

const EDGE = [{ id: 'advantage', label: 'Advantage', extra: { dice: 1, keep: 'highest' } }, { id: 'disadvantage', label: 'Disadvantage', extra: { dice: 1, keep: 'lowest' } }];
const GAME = {
  format: 1, name: 'Edgewise', core: { health: { model: 'pool' } },
  stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'might', label: 'Might' }, { id: 'nerve', label: 'Nerve' }] }],
  rolls: [
    { id: 'attack', label: 'Attack', hits: true, dice: [{ count: '1', sides: 20 }], changes: [...EDGE, { id: 'push', label: 'Push', add: '2', cost: { from: 'nerve', amount: 1 } }] },
    { id: 'check', label: 'Check', dice: [{ count: '1', sides: 20 }], add: '@this', by: ['might'], changes: EDGE },
  ],
  damage: { critical: { is: 'face' } },
  choices: [{ id: 'paths', one: 'Path', many: 'Paths', options: [{ id: 'stalker', label: 'Stalker', features: [{ id: 'ambusher', label: 'Ambusher' }] }] }],
  conditions: {
    poisoned: { turns_on: [{ change: 'disadvantage', rolls: ['attack', 'check'] }] },
    restrained: { on_them: [{ change: 'advantage' }] },
    prone: { on_them: [{ change: 'advantage', way: 'melee' }, { change: 'disadvantage', way: 'ranged' }] },
    tired: { name: 'Tired', ends: 'number', number: { most: 6 }, turns_on: [{ change: 'disadvantage', rolls: ['check'] }, { change: 'disadvantage', rolls: ['attack'], from: 3 }], on_them: [{ change: 'advantage', from: 5 }] },
    surprised: { name: 'Surprised', critical: 'any', critical_from: ['ambusher'] },
  },
  items: { types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'aim', label: 'AIM', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
    list: [{ id: 'sword', label: 'Sword', type: 'weapons', values: { hit: '1d20 + @might', aim: '1d20', damage: '1d8' } }, { id: 'odd', label: 'Odd', type: 'weapons', values: { hit: '2d20', damage: '1d8' } }, { id: 'wild', label: 'Wild', type: 'weapons', values: { hit: 'max(1d20, 5)' } },
      { id: 'lucky', label: 'Lucky', type: 'weapons', values: { hit: '1d20 + 1d4 - 1' } }] },
};
const game = (patch) => { const g = structuredClone(GAME); patch(g); return g; };
const problems = (patch) => checkDefinition(game(patch)).problems;
const sheet = (name = 'Sword', more = {}) => ({ name: 'Wren', might: 3, nerve: 1, inventory: JSON.stringify([{ name, qty: 1, carry: 'readied' }]), ...more });
/** The d20s given, then a die of 4 showing 2. */
const faces = (...d20) => { let i = 0; return () => { const v = d20[i]; i += 1; return v === undefined ? 0.3 : (v - 1) / 20 + 0.001; }; };
const hit = (changes, dice, { name, more, def = GAME, column = 'hit' } = {}) => rollGear(def, sheet(name, more), 0, column, { rng: faces(...dice), who: 'WREN', changes });

describe('a HIT rolled with what is picked', () => {
  it('none picked, as it ever was', () => {
    const made = hit([], [14]);
    expect([made.history, made.value]).toEqual(['WREN rolled Sword HIT 1d20 + 3 [14 + 3 = 17]', 17]);
    expect(made).not.toHaveProperty('thrown');
  });
  it('ADVANTAGE throws two and keeps the higher, judged by the one kept, both thrown in the tray', () => {
    const made = hit(['advantage'], [3, 14]);
    expect(made.history).toBe('WREN rolled Sword HIT (Advantage) 1d20 + 3 [(3 dropped, 14) | 14 + 3 = 17]');
    expect([made.value, made.dice, isToHit(made)]).toEqual([17, [{ count: 1, sides: 20, rolls: [14] }], true]);
    expect(gearHeard(made)).toMatchObject({ results: [3, 14], diceSides: [20, 20] });
  });
  it('DISADVANTAGE keeps the lower, and the two together roll one', () => {
    expect(hit(['disadvantage'], [14, 3]).value).toBe(6);
    const both = hit(['advantage', 'disadvantage'], [14, 3]);
    expect([both.value, both.thrown]).toEqual([17, [{ count: 1, sides: 20, rolls: [14] }]]);
  });
  it('one that costs something says it and what it takes; refused where there is not enough', () => {
    const made = hit(['push'], [10]);
    expect([made.value, made.spends]).toEqual([15, [{ from: 'nerve', by: -1 }]]);
    expect(made.history).toMatch(/HIT \(Push: −1 NERVE\)/);
    expect(hit(['push'], [10], { more: { nerve: 0 } }).ok).toBe(false);
  });
  it('a die that is added is added, not chosen between: only the first kind keeps the better', () => {
    // 1d20 + 1d4 - 1: 2, then 9, and the d4 a 2.
    expect(hit(['advantage'], [2, 9], { name: 'Lucky' })).toMatchObject({ value: 10, dice: [{ count: 1, sides: 20, rolls: [9] }, { count: 1, sides: 4, rolls: [2] }] });
    expect(isToHit(hit(['advantage'], [2, 9], { name: 'Lucky' }))).toBe(false);
  });
  it('settles an attack where its HIT is one d20 and nothing else', () => {
    const each = (dice) => isToHit(hit(['push'], [4, 5], { def: game((g) => { g.items.list[0].values.hit = dice; }) }));
    expect(['1d20 + 2', '1d20', '2d20', '1d12', '1d20 + 1d4'].map(each)).toEqual([true, true, false, false, false]);
  });
  it('one with no plain dice says so; only a HIT is changed, in a game with a roll ROLLED BY HIT', () => {
    expect(hit(['advantage'], [4, 5], { name: 'Wild' }).error).toBe('HIT isn\'t dice and a number, so nothing changes how it rolls');
    expect(hit(['advantage'], [4, 15], { column: 'aim' }).value).toBe(4);
    expect(hit(['advantage'], [4, 15], { def: game((g) => { delete g.rolls[0].hits; }) }).value).toBe(7);
    expect(hit(['nothing_of_that_name', 7], [4, 15]).value).toBe(7);
  });
  it('a sum with two kinds of dice in a roll of the game\'s own keeps the better of its first kind too', () => {
    const roll = { dice: [{ count: '1', sides: 20 }, { count: '1', sides: 4 }], changes: EDGE };
    expect(makeRoll(roll, (text) => Number(text) || 0, faces(2, 9), ['advantage']).total).toBe(11);
  });
  it('TRY IT rolls it so, and pays for it', () => {
    const tried = trySheet(GAME, { sheet: sheet(), action: { act: 'gear', line: 0, column: 'hit', changes: ['advantage', 'push'] } }, { rng: faces(3, 14) });
    expect([tried.rolls[0].historyString ?? tried.rolls[0].historyText, tried.sheet.nerve]).toEqual([expect.stringContaining('14 + 5 = 19'), 0]);
  });
});

describe('a condition picks a change', () => {
  const on = (...ids) => conditionsOf(GAME).filter((c) => ids.some((i) => (i.id ?? i) === c.id)).map((c) => ({ ...c, ...(ids.find((i) => i.id === c.id) ?? {}) }));
  it('on its bearer\'s rolls it names, one with a number from its step', () => {
    expect(turnedOn(on('poisoned'), 'attack')).toEqual([{ change: 'disadvantage', because: ['POISONED'] }]);
    expect(turnedOn(on('restrained'), 'attack')).toEqual([]);
    expect(turnedOn(on('poisoned', { id: 'tired', value: 3 }), 'attack')).toEqual([{ change: 'disadvantage', because: ['POISONED', 'TIRED'] }]);
    expect([turnedOn(on({ id: 'tired', value: 2 }), 'attack'), turnedOn(on({ id: 'tired', value: 1 }), 'check')]).toEqual([[], [{ change: 'disadvantage', because: ['TIRED'] }]]);
  });
  it('on attacks against them, by the way it is made', () => {
    expect(onThem(on('prone', 'restrained'), 'ranged')).toEqual([{ change: 'disadvantage', because: ['PRONE'] }, { change: 'advantage', because: ['RESTRAINED'] }]);
    expect(onThem(on('prone'))).toEqual([{ change: 'advantage', because: ['PRONE'], way: 'melee' }, { change: 'disadvantage', because: ['PRONE'], way: 'ranged' }]);
    expect([onThem(on({ id: 'tired', value: 4 })), onThem(on({ id: 'tired', value: 5 }))]).toEqual([[], [{ change: 'advantage', because: ['TIRED'] }]]);
  });
  it('the sheet is told which, and which roll is every HIT\'s; a game with neither is told nothing', () => {
    const shown = renderOf('sys_x', GAME);
    expect(shown.rolls.map((r) => r.hits)).toEqual([true, undefined]);
    expect(shown.condition_changes.map((c) => [c.id, c.start])).toEqual([['poisoned', undefined], ['prone', undefined], ['restrained', undefined], ['tired', 1]]);
    expect(renderOf('sys_x', game((g) => { delete g.conditions; }))).not.toHaveProperty('condition_changes');
    expect(hitRollOf({})).toBeNull();
  });
});

describe('IT HITS BACK, in TRY IT', () => {
  const back = (ids, rng, way = 'melee') => hitBack(GAME, sheet(), { attack: { name: 'Ogre', toHit: 2, damage: '1d6', guard: 15, way, apply: 'off' }, who: 'WREN', on: conditionsOf(GAME).filter((c) => ids.includes(c.id)), rng }).rolls[0];
  it('rolled with what the character\'s own conditions give whoever attacks it, said why, and judged by the die kept', () => {
    const rolled = back(['restrained'], faces(20, 3));
    expect(rolled.line).toMatch(/^OGRE rolled TO HIT \(Advantage · RESTRAINED\) 1d20 \+ 2 \[\(20, 3 dropped\) \| 20 \+ 2 = 22\] → WREN .*CRITICAL/);
    expect(rolled.dice).toEqual([{ count: 2, sides: 20, rolls: [20, 3] }]);
    expect(back(['prone'], faces(20, 3), 'ranged').line).toMatch(/\(Disadvantage · PRONE\).* = 5\].*MISS/);
    expect(back(['poisoned'], faces(20, 3)).line).toMatch(/^OGRE rolled TO HIT 1d20 \+ 2 \[20 \+ 2 = 22\]/);
  });
});

describe('a critical ONLY FROM somebody', () => {
  const stalker = { _choices: { paths: [{ option: 'stalker' }] } };
  it('with the feature, never from anyone else; none named, from anyone', () => {
    const has = require_('../systemBuilder/choices').valueOn(GAME, stalker, 'has(ambusher)');
    expect(has).toBe(1);
    expect([criticalOn(GAME, ['surprised'], 'melee', stalker), criticalOn(GAME, ['surprised'], 'melee', {}), criticalOn(GAME, ['surprised'], 'melee')]).toEqual(['SURPRISED', null, null]);
    // Any one of several is enough.
    expect(criticalOn(game((g) => { g.conditions.surprised.critical_from = ['sword', 'ambusher']; }), ['surprised'], 'melee', stalker)).toBe('SURPRISED');
    expect(criticalOn(game((g) => { delete g.conditions.surprised.critical_from; }), ['surprised'], 'ranged', {})).toBe('SURPRISED');
  });
  it('named with no critical, it is kept and does nothing', () => {
    const g = game((x) => { delete x.conditions.surprised.critical; });
    expect(checkDefinition(g).problems).toEqual([]);
    expect(conditionsOf(g).find((c) => c.id === 'surprised')).not.toHaveProperty('critical_from');
  });
});

describe('what is checked', () => {
  it('the game above has nothing wrong, and comes back from its file as it went', () => {
    expect(checkDefinition(GAME).problems).toEqual([]);
    const read = citysys.readFile(citysys.fileText(citysys.buildFile({ definition: GAME, version: 1, origin: 'sys_0000000000000001' })));
    expect([read.problems, read.file.definition.rolls, read.file.definition.conditions]).toEqual([[], GAME.rolls, GAME.conditions]);
  });
  it('one roll at most is ROLLED BY HIT, true or nothing', () => {
    expect(problems((g) => { g.rolls[1].hits = true; }).map((p) => p.message)).toEqual(['Only one roll is rolled by HIT']);
    expect(problems((g) => { g.rolls[0].hits = 'yes'; }).map((p) => p.message)).toContain('true, or nothing');
  });
  const wrong = [
    ['turns_on', 'x', 'Must be a list of changes'], ['turns_on', ['x'], 'Must say which change'], ['turns_on', [{ change: 'advantage', rolls: [] }], 'Pick at least one roll'],
    ['turns_on', [{ change: 'advantage', rolls: ['gone'] }], 'No roll is called gone'], ['turns_on', [{ change: 'push', rolls: ['check'] }], 'Not one of Check\'s changes'],
    ['turns_on', [{ change: 'advantage', rolls: ['check'], way: 'melee' }], 'Not part of what it turns on'], ['turns_on', [{ change: 'advantage', rolls: ['check'], from: 2 }], 'Only a condition with a number starts at one'],
    ['turns_on', Array(11).fill({ change: 'advantage', rolls: ['check'] }), 'At most 10'],
    ['on_them', [{ change: 'gone' }], 'Not one of Attack\'s changes'], ['on_them', [{ change: 'advantage', way: 'thrown' }], 'melee, ranged, or nothing for any attack'],
    ['critical_from', ['gone'], 'No option, feature or item is called gone'], ['critical_from', [], 'A list of what whoever attacks has, or nothing for anyone'], ['critical_from', Array(21).fill('ambusher'), 'At most 20'],
  ];
  it.each(wrong)('%s %j', (key, value, message) => {
    expect(problems((g) => { g.conditions.blinded = { [key]: value }; }).map((p) => p.message)).toEqual([message]);
  });
  it('a step past a number\'s most, and ON THEM with no roll ROLLED BY HIT', () => {
    expect(problems((g) => { g.conditions.tired.on_them[0].from = 7; }).map((p) => p.message)).toEqual(['A whole number from 1 to its most']);
    expect(problems((g) => { delete g.rolls[0].hits; g.conditions = { restrained: GAME.conditions.restrained }; }).map((p) => p.message)).toEqual(['No roll is ROLLED BY HIT, so an attack has no changes']);
  });
  it('a number left on one that ends another way starts nothing', () => {
    expect(problems((g) => { g.conditions.tired.ends = 'removed'; }).map((p) => p.message)).toContain('Only a condition with a number starts at one');
  });
  it('an item\'s id and an item\'s feature may be who it is ONLY FROM', () => {
    expect(problems((g) => { g.items.list[0].features = [{ id: 'keen_edge', label: 'Keen edge' }]; g.conditions.surprised.critical_from = ['sword', 'keen_edge', 'stalker']; })).toEqual([]);
  });
});
