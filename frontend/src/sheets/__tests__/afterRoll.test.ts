import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { afterNotes, afterWords, LIMITS, movables, whenChoices, whenKey, whenOf, WHENS, withAfterRoll, type AfterRoll } from '../afterRoll';
import { rollList, withRollBands, withRollPreset, type Roll } from '../rolls';
import { graphOf } from '../graphModel';
import type { Definition } from '../systemsApi';

/**
 * Step 6 of a roll, what it moves, as the builder reads and writes it (approved mockup rolls-that-change-things, part 4, 2026-12-29), held to the
 * server's own checks (backend systemBuilder/afterRoll.js).
 */

const req = createRequire(import.meta.url);
const server = req('../../../../backend/systemBuilder/afterRoll.js');
const { checkDefinition } = req('../../../../backend/systemBuilder/definition.js');

const GAME = (roll: object = {}, more: object = {}): Definition => ({
  format: 1, name: 'Moving', ranks: [{ id: 'training', label: 'Training', list: [{ name: 'NONE', worth: '0' }, { name: 'SOME', worth: '2' }] }],
  stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'might', label: 'Might' }, { id: 'lore', label: 'Lore', rank: 'training' }] }],
  gauges: { list: [{ id: 'hunger', name: 'Hunger', most: '5' }] },
  rolls: [{ id: 'one', label: 'One', dice: [{ count: '1', sides: 20 }], ...roll }], ...more,
}) as unknown as Definition;
const one = (def: Definition) => rollList(def)[0] as Roll;
const problems = (def: Definition) => checkDefinition(def).problems;
const ROW: AfterRoll = { when: 'failure', way: 'adds', amount: '1', to: 'hunger' };

describe('as the server has it', () => {
  it('the same times, limits and numbers it may move', () => {
    expect([...WHENS.map((w) => w.id), 'band']).toEqual(server.WHENS);
    expect(LIMITS).toEqual(server.LIMITS);
    expect(movables(GAME()).map((m) => m.id).sort()).toEqual([...server.movable(GAME()).keys()].sort());
    expect(movables(GAME())).toEqual([{ id: 'hunger', label: 'HUNGER' }, { id: 'might', label: 'MIGHT' }]);
  });
  it('every row it makes passes its checks', () => {
    let def = GAME({ against: '10', bands: [{ upTo: 6, label: 'Miss' }, { label: 'Hit' }] });
    whenChoices(one(def)).forEach((w, i) => {
      def = withAfterRoll(withAfterRoll(def, 'one', { add: true }), 'one', { set: i, patch: { ...whenOf(w.key), way: i % 2 ? 'takes' : 'adds', amount: '1d6 + @might' } });
      expect(whenKey(one(def).after![i])).toBe(w.key);
    });
    expect(one(def).after).toHaveLength(7);
    expect(problems(def)).toEqual([]);
  });
});

describe('rows', () => {
  it('a new one: 1 more of the first there is, on a failure where there is a target, else on any', () => {
    expect(one(withAfterRoll(GAME({ against: '10' }), 'one', { add: true })).after).toEqual([ROW]);
    expect(one(withAfterRoll(GAME(), 'one', { add: true })).after).toEqual([{ ...ROW, when: 'any' }]);
    expect(one(withAfterRoll(GAME({}, { stats: [], gauges: undefined }), 'one', { add: true }))).not.toHaveProperty('after');
    const full = GAME({ after: Array(LIMITS.rows).fill(ROW) });
    expect(one(withAfterRoll(full, 'one', { add: true })).after).toHaveLength(LIMITS.rows);
  });
  it('one changed keeps a result only with its time; the last taken away leaves nothing', () => {
    const band = withAfterRoll(GAME({ after: [ROW] }), 'one', { set: 0, patch: whenOf('band:Miss') });
    expect(one(band).after).toEqual([{ ...ROW, when: 'band', band: 'Miss' }]);
    expect(one(withAfterRoll(band, 'one', { set: 0, patch: whenOf('any') })).after).toEqual([{ ...ROW, when: 'any' }]);
    expect(one(withAfterRoll(band, 'one', { remove: 0 }))).not.toHaveProperty('after');
    expect(withAfterRoll(band, 'other', { remove: 0 })).toEqual(band);
  });
  it('follow the roll\'s results: renamed with one, gone with one; another preset keeps the rest', () => {
    const def = GAME({ bands: [{ upTo: 6, label: 'Miss' }, { upTo: 9, label: 'Cost' }, { label: 'Hit' }], after: [ROW, { ...ROW, when: 'band', band: 'Miss' }, { ...ROW, when: 'band', band: 'Cost' }] });
    const named = one(withRollBands(def, 'one', { set: 0, label: 'Missed' }));
    expect(named.after!.map((m) => m.band)).toEqual([undefined, 'Missed', 'Cost']);
    expect(one(withRollBands(def, 'one', { set: 0, upTo: 5 })).after).toEqual(one(def).after);
    expect(one(withRollBands(def, 'one', { remove: 1 })).after!.map((m) => m.band)).toEqual([undefined, 'Miss']);
    expect(one(withRollBands(def, 'one', { none: true })).after).toEqual([ROW]);
    expect(one(withRollPreset(def, 'one', 'pbta')).after!.map((m) => m.band)).toEqual([undefined, 'Miss']);
    expect(one(withRollPreset(GAME({ after: [{ ...ROW, when: 'band', band: 'Hit' }] }), 'one', 'dnd'))).not.toHaveProperty('after');
  });
});

describe('in words', () => {
  it('each, by who and what', () => {
    expect(afterWords(GAME(), one(GAME()))).toBe('Nothing: the roll only says what it came to.');
    const def = GAME({ after: [ROW, { ...ROW, when: 'band', band: 'Miss', way: 'takes', amount: '1d4', to: 'might' }] });
    expect(afterWords(def, one(def))).toBe('For example: when KES fails, HUNGER goes up by 1; when the roll comes to MISS, MIGHT goes down by 1d4. The log says so.');
  });
  it('what can never happen, and what players are given away', () => {
    const notes = (roll: object, more: object = {}) => { const d = GAME(roll, more); return afterNotes(d, one(d)); };
    expect(notes({ after: [ROW] })).toEqual([expect.stringContaining('no target')]);
    expect(notes({ after: [ROW], against: '10' })).toEqual([]);
    expect(notes({ after: [ROW], against: '10', seen: 'gm' })).toEqual([expect.stringContaining('gives it away')]);
    expect(notes({ after: [ROW], against: '10' }, { target_seen: 'gm' })).toHaveLength(1);
    expect(notes({ after: [{ ...ROW, when: 'any' }], against: '10', seen: 'gm' })).toEqual([]);
    const crit = { after: [{ ...ROW, when: 'critical_failure' }] };
    expect(notes(crit)).toEqual([expect.stringContaining('step 4')]);
    expect(notes({ ...crit, natural: [{ face: 1, label: 'x', critical: 'failure' }] })).toEqual([]);
    expect(notes({ ...crit, matches: [{ count: 2, label: 'x', critical: 'failure' }] })).toEqual([]);
  });
});

it('the map wires what its amount reads', () => {
  const nodes = graphOf(GAME({ after: [{ ...ROW, amount: '@might' }] })).nodes;
  expect(nodes.find((n) => n.id === 'roll:one')!.inputs.map((i) => i.label)).toContain('MIGHT');
});
