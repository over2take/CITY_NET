import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

/**
 * Stress, sanity, humanity and corruption (approved mockup docs/mockups/stress.html, 2026-12-23): checked as strictly as the rest of
 * an untrusted file, worked out on a sheet for formulas and rolls to read, moved by a number or dice, what its points do, given back
 * by rests, tried in TRY IT, and carried by the system's file and a character's.
 */

const require_ = createRequire(import.meta.url);
const G = require_('../systemBuilder/gauges');
const { checkDefinition } = require_('../systemBuilder/definition');
const { metaOf, renderOf } = require_('../systemBuilder/runtime');
const { restOn, restLine, gaugeLines, restDice } = require_('../systemBuilder/resting');
const { trySheet } = require_('../systemBuilder/trySheet');
const { tryRest } = require_('../systemBuilder/tryRest');
const { pickAction } = require_('../systemBuilder/picking');
const { namesOf } = require_('../systemBuilder/choices');
const { conditionsOf } = require_('../systemBuilder/conditions');
const { formulaPreview, previewFormulas } = require_('../systemBuilder/formulaPreview');
const citysys = require_('../systemBuilder/citysys');
const { versionChanges } = require_('../systemBuilder/versionDiff');

const STRESS = { id: 'stress', name: 'Stress', most: '9', points: [{ at: 9, put: 'shaken', say: 'Too much.', again: true }], rests: [{ rest: 'long_rest', by: '1d6' }] };
const SANITY = {
  id: 'sanity', name: 'SANITY', way: 'down', most: '@will * 5', rests: [{ rest: 'long_rest' }],
  points: [{ when: 'changes', at: 5, put: 'reeling', say: 'The GM says what you do next.' }, { at: 0, put: 'broken', off: true }],
};
const OWN = {
  format: 1, name: 'Dreadfall',
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'will', label: 'Will' }, { id: 'chrome', label: 'Chrome' }] }],
  derived: [{ id: 'calm', formula: 'floor(@sanity / 10)' }, { id: 'nerve', formula: '@will + 1' }],
  conditions: { shaken: { name: 'Shaken' }, reeling: { name: 'Reeling' }, broken: { name: 'Broken' } },
};
const game = (...list) => ({ ...OWN, gauges: { list } });
const BOTH = game(STRESS, SANITY);
const problemsOf = (d) => (checkDefinition(d).problems || []).map((p) => `${p.where}: ${p.message}`);
const of = (patch, extra = {}) => problemsOf({ ...game({ ...STRESS, ...patch }), ...extra });
const worked = (definition, data) => { const d = { ...data }; metaOf(definition).recompute(d); return d; };
/** Dice that land on these faces, in turn. */
const faces = (sides, ...shown) => { let i = 0; return () => (shown[Math.min(i++, shown.length - 1)] - 0.5) / sides; };

describe('the section, checked', () => {
  it('two as the presets draw them are fine, and none at all', () => {
    expect(problemsOf(BOTH)).toEqual([]);
    expect(problemsOf({ ...OWN, derived: [], gauges: { on: false, list: [] } })).toEqual([]);
  });

  it('refuses what is no part of it', () => {
    expect(problemsOf({ ...OWN, gauges: 7 })).toContain('gauges: Must say the numbers a character has, like stress or sanity');
    expect(problemsOf({ ...OWN, gauges: { list: 7 } })).toContain('gauges, list: Must be a list');
    expect(problemsOf({ ...OWN, gauges: { on: 1, list: [], x: 1 } })).toEqual(['gauges, x: Not part of stress, sanity and the like', 'gauges, on: On or off']);
    expect(problemsOf(game(...['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, most: 3 }))))).toEqual(['gauges, list: At most 3']);
    expect(problemsOf(game(7))).toEqual(['gauges, 1: Must be one, like stress or sanity']);
    expect(of({ color: 'red', way: 'sideways', npcs: 1 })).toEqual(['gauges, stress, color: Not part of one', 'gauges, stress, way: up or down', 'gauges, stress, npcs: On or off']);
  });

  it('each is read by its id, so no stat, formula, field or other one may have it', () => {
    const at = (id) => problemsOf(game({ id, name: 'Dread', most: 9 }));
    expect(at('Bad Id')).toEqual(['gauges, Bad Id: Ids use lowercase letters, digits and _, starting with a letter']);
    expect(at('will')).toEqual(['gauges, will: A stat or a formula has this id already']);
    expect(at('nerve')).toHaveLength(1);
    expect(at('name')).toHaveLength(1);
    expect(problemsOf(game({ id: 'a', name: 'Dread', most: 9 }, { id: 'a', name: 'dread', most: 9 }))).toEqual(['gauges, a: Another has this id already', 'gauges, a, name: Another is called that already']);
  });

  it('CALLED and THE MOST', () => {
    expect(of({ name: ' ' })).toEqual(['gauges, stress, name: Needs a name, as STRESS']);
    expect(of({ name: 'x'.repeat(31) })).toEqual(['gauges, stress, name: Longer than 30 characters']);
    expect(of({ name: '<b>' })).toHaveLength(1);
    expect(of({ most: undefined })).toEqual(['gauges, stress, most: Needs a number or a formula']);
    expect(of({ most: ' ' })).toEqual(['gauges, stress, most: Needs a number or a formula']);
    expect(of({ most: '2d6' })).toEqual(['gauges, stress, most: A number or a formula, not dice']);
    expect(of({ most: '@nope' })).toEqual(["gauges, stress, most: @nope isn't one of this system's names"]);
    expect(of({ most: '@nerve * 2' })).toEqual([]);
  });

  it('THE MOST never goes round to one of them, straight or through a formula', () => {
    expect(problemsOf(game({ ...SANITY, most: '@sanity + 1' }))).toEqual(["gauges, sanity, most: Can't be worked out from @sanity, which needs a most itself"]);
    expect(problemsOf(game({ ...SANITY, most: '@calm * 10' }))).toEqual(["gauges, sanity, most: Can't be worked out from @sanity, which needs a most itself"]);
    expect(problemsOf(game({ ...STRESS, most: '@sanity' }, SANITY))).toHaveLength(1);
  });

  it('AT THESE POINTS', () => {
    const pts = (...points) => of({ points }).map((p) => p.replace('gauges, stress, ', ''));
    expect(pts(...Array.from({ length: 9 }, () => ({ at: 1, say: 'x' })))).toEqual(['points: At most 8']);
    expect(of({ points: 1 })).toEqual(['gauges, stress, points: Must be a list of points']);
    expect(pts(1)).toEqual(['point 1: Must be a point']);
    expect(pts({ at: 1, say: 'x', sound: 1 })).toEqual(['point 1, sound: Not part of a point']);
    expect(pts({ at: 1, say: 'x', when: 'never' })).toEqual(['point 1, when: reaches or changes']);
    expect(pts({ at: 0, say: 'x' })).toEqual(['point 1, at: A whole number from 1 to 999']);
    expect(pts({ at: 1000, say: 'x' })).toHaveLength(1);
    expect(problemsOf(game({ ...SANITY, points: [{ at: 0, say: 'x' }] }))).toEqual([]);
    expect(problemsOf(game({ ...SANITY, points: [{ when: 'changes', at: 0, say: 'x' }] }))).toHaveLength(1);
    expect(pts({ at: 1, put: 'nope' })).toEqual(["point 1, put: Not one of this system's conditions"]);
    expect(pts({ at: 1, say: 'x'.repeat(201) })).toEqual(['point 1, say: Words, at most 200 characters']);
    expect(pts({ at: 1, say: ' ' })).toEqual(['point 1: Does nothing yet: pick a condition or write what to say']);
    expect(pts({ at: 1, again: true })).toEqual([]);
    expect(pts({ at: 1, put: 'shaken', off: 1 })).toEqual(['point 1, off: On or off']);
    expect(pts({ when: 'changes', at: 1, put: 'shaken', off: true })).toEqual(['point 1, off: Only a point it REACHES can take its condition off again']);
    expect(pts({ at: 1, put: 'shaken', off: true, again: true })).toEqual(['point 1, off: Starting over would take it straight off again: untick one']);
  });

  it('A REST GIVES BACK', () => {
    const rests = (...r) => of({ rests: r }).map((p) => p.replace('gauges, stress, ', ''));
    expect(of({ rests: 1 })).toEqual(['gauges, stress, rests: Must be a list of rests']);
    expect(rests(1)).toEqual(['rest 1: Must say which rest']);
    expect(rests({ rest: 'nap' })).toEqual(["rest 1: Not one of this system's rests"]);
    expect(rests({ rest: 'long_rest' }, { rest: 'long_rest' })).toEqual(['rest 2: That rest is said twice']);
    expect(rests({ rest: 'long_rest', by: '@nope', x: 1 })).toEqual(['rest 1, x: Not part of what a rest gives back', "rest 1, by: @nope isn't one of this system's names"]);
    expect(rests({ rest: 'long_rest', by: '' }, { rest: 'short_rest', by: '2d6 + @will' })).toEqual([]);
  });
});

describe('on a sheet', () => {
  it('one that builds up starts at 0, one that wears down at its most, and formulas read them at once', () => {
    const d = worked(BOTH, { will: 8 });
    expect(d).toMatchObject({ stress: 0, sanity: 40, calm: 4, nerve: 9 });
    expect(d._worked.gauges).toEqual({ stress: { current: 0, most: 9 }, sanity: { current: 40, most: 40 } });
    expect(d._gauges).toBeUndefined();
    expect(namesOf(BOTH).get('sanity')).toBe('SANITY');
  });

  it('one at its most follows it; one moved is kept, and held to it', () => {
    expect(worked(BOTH, { ...worked(BOTH, { will: 8 }), will: 10 })).toMatchObject({ sanity: 50, calm: 5 });
    expect(worked(BOTH, { will: 10, _gauges: { sanity: 31 } })).toMatchObject({ sanity: 31, calm: 3 });
    expect(worked(BOTH, { will: 4, _gauges: { sanity: 31 } })).toMatchObject({ sanity: 20, calm: 2 });
    expect(worked(BOTH, { will: 4, _gauges: { sanity: -5 } }).sanity).toBe(0);
  });

  it('THE MOST from a formula worked out in the same save', () => {
    expect(worked(game({ ...SANITY, most: '@nerve * 10' }), { will: 4 })).toMatchObject({ nerve: 5, sanity: 50, calm: 5 });
  });

  it('switched off, nothing is worked out, and what was kept stays', () => {
    const off = { ...BOTH, derived: [], gauges: { ...BOTH.gauges, on: false } };
    const d = worked(off, { will: 8, _gauges: { sanity: 31 } });
    expect(d.sanity).toBeUndefined();
    expect(d._gauges).toEqual({ sanity: 31 });
    expect(renderOf('sys_1', off).gauges).toBeNull();
  });

  it('the browser is told its name, way and marks, never what a point does', () => {
    expect(renderOf('sys_1', BOTH).gauges).toEqual([
      { id: 'stress', name: 'STRESS', up: true, npcs: false, marks: [9] }, { id: 'sanity', name: 'SANITY', up: false, npcs: false, marks: [0] },
    ]);
    expect(JSON.stringify(renderOf('sys_1', BOTH).gauges)).not.toMatch(/shaken|Too much|will/);
  });
});

describe('− and +', () => {
  const press = (data, action, rng) => pickAction(BOTH, worked(BOTH, data), { kind: 'gauge', gauge: 'stress', way: 'more', amount: '1', ...action }, { rng });

  it('by a number, kept by its id', () => {
    const done = press({ will: 8 }, { amount: 3 });
    expect(done.data._gauges).toEqual({ stress: 3 });
    expect(done.gauged).toMatchObject({ name: 'STRESS', from: 0, to: 3, how: '' });
    expect(G.changeLine('Vesna', done.gauged)).toBe('Vesna: STRESS 0 → 3');
  });

  it('by dice, or the character\'s own numbers', () => {
    const done = press({ will: 8 }, { gauge: 'sanity', way: 'less', amount: '1d6' }, faces(6, 4));
    expect(done.data._gauges).toEqual({ sanity: 36 });
    expect(G.changeLine('Vesna', done.gauged)).toBe('Vesna: SANITY 40 → 36 (1d6 = 4)');
    expect(done.gauged.dice).toEqual([{ count: 1, sides: 6, rolls: [4] }]);
    expect(press({ will: 8 }, { amount: '@will' }).gauged.to).toBe(8);
  });

  it('never past its ends; back where it starts keeps nothing', () => {
    expect(press({ will: 8, _gauges: { stress: 8 } }, { amount: '5' }).gauged.to).toBe(9);
    expect(press({ will: 8, _gauges: { stress: 2 } }, { way: 'less', amount: '5' }).data).not.toHaveProperty('_gauges');
    expect(press({ will: 8, _gauges: { sanity: 39, stress: 1 } }, { gauge: 'sanity', amount: '9' }).data._gauges).toEqual({ stress: 1 });
  });

  it('refused in words', () => {
    expect(press({ will: 8 }, { gauge: 'luck' }).error).toBe('This game has no such number');
    expect(press({ will: 8 }, { way: 'to' }).error).toBe('More or less of it');
    for (const amount of ['', ' ', '0', null, {}, 'x'.repeat(41)]) expect(press({ will: 8 }, { amount }).ok).toBe(false);
    expect(press({ will: 8 }, { way: 'less' }).error).toBe('STRESS is already at 0');
    expect(press({ will: 8 }, { gauge: 'sanity' }).error).toBe('SANITY is already at its most');
    expect(press({ will: 8 }, { amount: '1d6 - 9' }, faces(6, 1)).gauged).toMatchObject({ from: 0, to: 0 });
    expect(G.changeLine('Vesna', { name: 'STRESS', from: 9, to: 9, how: '1d6 = 2' })).toBe('Vesna: STRESS stays 9 (1d6 = 2)');
  });
});

describe('the points', () => {
  const offered = conditionsOf(BOTH);
  const cross = (before, after, when) => G.crossed(BOTH, before, after, when);
  const done = (hits, after, had = []) => G.pointsDone(BOTH, { who: 'Vesna', had, offered, hits, after });

  it('one it REACHES comes as it gets there, once, and not from nowhere', () => {
    expect(cross({ stress: 8 }, { stress: 9 })).toHaveLength(1);
    expect(cross({ stress: 9 }, { stress: 9 })).toEqual([]);
    expect(cross({}, { stress: 9 })).toEqual([]);
    expect(cross({ sanity: 3 }, { sanity: 0 }).map((h) => h.point.put)).toEqual(['broken']);
    expect(cross({ sanity: 3 }, { sanity: 1 })).toEqual([]);
    // Already past it, further on: not again.
    const low = game({ ...SANITY, points: [{ at: 10, put: 'broken' }] });
    expect(G.crossed(low, { sanity: 12 }, { sanity: 8 })).toHaveLength(1);
    expect(G.crossed(low, { sanity: 8 }, { sanity: 4 })).toEqual([]);
  });

  it('one it CHANGES BY, at once and only for the worse, and only when asked for', () => {
    expect(cross({ sanity: 40 }, { sanity: 35 }, 'changes')).toHaveLength(1);
    expect(cross({ sanity: 40 }, { sanity: 36 }, 'changes')).toEqual([]);
    expect(cross({ sanity: 30 }, { sanity: 40 }, 'changes')).toEqual([]);
    expect(cross({ sanity: 40 }, { sanity: 30 })).toEqual([]);
  });

  it('puts its condition on and says its words', () => {
    const d = done(cross({ sanity: 40 }, { sanity: 35 }, 'changes'), { sanity: 35 }, [{ id: 'shaken' }]);
    expect(d.list.map((c) => c.id)).toEqual(['shaken', 'reeling']);
    expect(d).toMatchObject({ changed: true, over: [], lines: ['Vesna is REELING. The GM says what you do next.'] });
  });

  it('with no token, or words alone, says so', () => {
    expect(done(cross({ stress: 8 }, { stress: 9 }), { stress: 9 }, null)).toMatchObject({ changed: false, list: [], lines: ['Vesna is SHAKEN, with no token to put it on. Too much.'] });
    const words = game({ ...STRESS, points: [{ at: 5, say: 'Hold on.' }] });
    expect(G.pointsDone(words, { who: 'Vesna', had: [], offered, hits: G.crossed(words, { stress: 1 }, { stress: 6 }), after: { stress: 6 } }).lines).toEqual(['Vesna: Hold on.']);
  });

  it('comes off as it goes back, only one that says so', () => {
    const back = done(cross({ sanity: 0 }, { sanity: 4 }), { sanity: 4 }, [{ id: 'broken' }, { id: 'shaken' }]);
    expect(back).toMatchObject({ list: [{ id: 'shaken' }], changed: true, lines: ['BROKEN comes off Vesna'] });
    expect(done(cross({ sanity: 0 }, { sanity: 4 }), { sanity: 4 }, [])).toMatchObject({ changed: false, lines: [] });
    expect(cross({ stress: 9 }, { stress: 0 })).toEqual([]);
  });

  it('stays on while another point reached still puts it on', () => {
    const two = game({ ...SANITY, points: [{ at: 10, put: 'broken', off: true }, { at: 0, put: 'broken', off: true }] });
    const at = (from, to) => G.pointsDone(two, { who: 'Vesna', had: [{ id: 'broken' }], offered, hits: G.crossed(two, { sanity: from }, { sanity: to }), after: { sanity: to } });
    expect(at(0, 5).changed).toBe(false);
    expect(at(0, 11).list).toEqual([]);
  });

  it('starts over where it says', () => {
    const d = done(cross({ stress: 8 }, { stress: 9 }), { stress: 9 });
    expect(d.over.map((g) => g.id)).toEqual(['stress']);
    const after = worked(BOTH, G.startedOver(worked(BOTH, { will: 8, _gauges: { stress: 9, sanity: 12 } }), d.over));
    expect(after).toMatchObject({ stress: 0, sanity: 12 });
    expect(G.overLine('Vesna', d.over[0], after)).toBe('Vesna: STRESS starts over at 0');
  });
});

describe('at a rest', () => {
  const rest = (data, rng, restId = 'long_rest') => restOn({ definition: BOTH, restId, sheet: worked(BOTH, data), rng });

  it('gives back dice or all of it, and what it was is not in the line everyone reads', () => {
    const r = rest({ will: 8, _gauges: { stress: 5, sanity: 12 } }, faces(6, 3));
    expect(worked(BOTH, { will: 8, ...r.sheetPatch })).toMatchObject({ stress: 2, sanity: 40, calm: 4 });
    expect(gaugeLines('Long rest', 'Vesna', r)).toEqual(['Vesna: STRESS 5 → 2 (LONG REST, 1d6 = 3)', 'Vesna: SANITY 12 → 40 (LONG REST)']);
    expect(restLine(BOTH, 'Long rest', 'Vesna', r)).toBe('LONG REST · Vesna: rested');
    expect(restDice(r)).toEqual({ results: {}, total: 0 });
  });

  it('an amount left blank is all of it', () => {
    const blank = game({ ...STRESS, rests: [{ rest: 'long_rest', by: ' ' }] });
    expect(restOn({ definition: blank, restId: 'long_rest', sheet: worked(blank, { will: 8, _gauges: { stress: 5 } }), rng: faces(6, 3) }).changes).toMatchObject([{ from: 5, to: 0 }]);
  });

  it('nothing at another rest, or where there is none to give', () => {
    expect(rest({ will: 8, _gauges: { stress: 5 } }, faces(6, 3), 'short_rest').changes).toEqual([]);
    expect(rest({ will: 8 }, faces(6, 3)).changes).toEqual([]);
    expect(restLine(BOTH, 'Long rest', 'Vesna', rest({ will: 8 }, faces(6, 3)))).toBe('LONG REST · Vesna: nothing changed');
  });

  it('shown before it is taken, the dice still to roll, taken off or put on', () => {
    expect(rest({ will: 8, _gauges: { stress: 5 } }, null).changes).toEqual([{ what: 'gauge:stress', label: 'STRESS', from: 5, to: null, pending: ['1d6'], less: true }]);
    const down = game({ ...SANITY, rests: [{ rest: 'long_rest', by: '1d6' }] });
    expect(restOn({ definition: down, restId: 'long_rest', sheet: worked(down, { will: 8, _gauges: { sanity: 1 } }), rng: null }).changes[0]).not.toHaveProperty('less');
  });

  it('a rest and one it counts as each give theirs, one after the other', () => {
    const both = { ...game({ ...STRESS, rests: [{ rest: 'short_rest', by: '1' }, { rest: 'long_rest', by: '@will' }] }), rests: { long_rest: { counts_as: ['short_rest'] } } };
    const r = restOn({ definition: both, restId: 'long_rest', sheet: worked(both, { will: 2, _gauges: { stress: 7 } }), rng: faces(6, 1) });
    expect(r.sheetPatch._gauges).toEqual({ stress: 4 });
    expect(r.changes).toEqual([{ what: 'gauge:stress', label: 'STRESS', from: 7, to: 4 }]);
  });
});

describe('in TRY IT', () => {
  it('− and + move it, its line to the tray, and its points put conditions on and start it over', () => {
    const sheet = worked(BOTH, { name: 'Vesna', will: 8, _gauges: { stress: 8 } });
    const r = trySheet(BOTH, { sheet, action: { act: 'choices', kind: 'gauge', gauge: 'stress', way: 'more', amount: '1' }, conditions: [] });
    expect(r.rolls[0]).toMatchObject({ historyString: 'Vesna: STRESS 8 → 9', quiet: true });
    expect(r.points).toEqual({ lines: ['Vesna is SHAKEN. Too much.', 'Vesna: STRESS starts over at 0'], conditions: [{ id: 'shaken' }] });
    expect(r.sheet).toMatchObject({ stress: 0, _conditions_applied: ['shaken'] });
  });

  it('dice are thrown; enough at once counts; nothing crossed, nothing said', () => {
    const sheet = worked(BOTH, { name: 'Vesna', will: 8 });
    const lose = (amount, rng) => trySheet(BOTH, { sheet, action: { act: 'choices', kind: 'gauge', gauge: 'sanity', way: 'less', amount }, conditions: [] }, { rng });
    const five = lose('1d6', faces(6, 5));
    expect(five.rolls[0]).toMatchObject({ results: { 6: [5] }, total: 5 });
    expect(five.points.conditions).toEqual([{ id: 'reeling' }]);
    expect(lose('1').points).toBeUndefined();
  });

  it('a rest tried gives back, its lines beside the one everyone reads', () => {
    const r = tryRest(BOTH, { rest: 'long_rest', sheet: { will: 8, _gauges: { sanity: 0 } }, conditions: [{ id: 'broken' }], roll: true }, faces(6, 2));
    expect(r.sheet).toMatchObject({ sanity: 40, calm: 4 });
    expect(r.conditions).toEqual([]);
    expect(r.own).toEqual(['Sample: SANITY 0 → 40 (LONG REST)', 'BROKEN comes off Sample']);
    expect(tryRest(BOTH, { rest: 'long_rest', sheet: { will: 8, _gauges: { sanity: 0 } }, conditions: [{ id: 'broken' }] }).conditions).toEqual([{ id: 'broken' }]);
  });
});

describe('in and out', () => {
  it('the system\'s file carries it, beside the definition, and back unchanged', () => {
    const file = citysys.buildFile({ definition: BOTH, version: 2, origin: 'abc' });
    expect(file.definition.gauges).toBeUndefined();
    expect(file.gauges).toEqual(BOTH.gauges);
    const back = citysys.readFile(JSON.stringify(file));
    expect(back.problems).toEqual([]);
    expect(back.file.definition.gauges).toEqual(BOTH.gauges);
  });

  it('a new version says it changed', () => {
    expect(JSON.stringify(versionChanges(OWN, BOTH))).toContain('gauges');
  });
});
