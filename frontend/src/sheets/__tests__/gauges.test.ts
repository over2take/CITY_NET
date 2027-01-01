import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import * as G from '../gauges';
import type { Definition } from '../systemsApi';
import { insertGroups } from '../formulaBox';
import { takenIds, withNewStat } from '../statsRules';
import { withoutRest } from '../rests';
import { conditionList } from '../conditions';

/**
 * The RULE LIBRARY's STRESS, SANITY AND THE LIKE card, as logic (approved mockup docs/mockups/stress.html, 2026-12-23): what the `gauges`
 * section says, its presets with the conditions they make, and one thing changed at a time. Every change held to the server's checks.
 */

const { checkDefinition } = createRequire(import.meta.url)('../../../../backend/systemBuilder/definition.js');
const problems = (def: Definition) => checkDefinition(def).problems;

const H: Definition = { format: 1, name: 'Hearth', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'willpower', label: 'Willpower' }, { id: 'empathy', label: 'Empathy' }] }] };
const ON = G.withGaugesOn(H, true);
const one = (def: Definition, at = 0) => G.gaugeList(def)[at];
const ids = (def: Definition) => conditionList(def).filter((c) => !c.standard).map((c) => c.id);

describe('its switch', () => {
  it('off to start; on the first time is STRESS, with the condition it puts on', () => {
    expect(G.gaugesOn(H)).toBe(false);
    expect(G.gaugeList(H)).toEqual([]);
    expect(G.gaugesOn(ON)).toBe(true);
    expect(ON.gauges).toEqual({ list: [{
      id: 'stress', name: 'STRESS', most: '9', points: [{ at: 9, put: 'shaken', say: 'Too much. Choose what it leaves you with.', again: true }], rests: [{ rest: 'long_rest', by: '1d6' }],
    }] });
    expect(conditionList(ON).find((c) => c.id === 'shaken')).toMatchObject({ name: 'Shaken', short: 'SHAKEN', icon: 'ghost' });
    expect(problems(ON)).toEqual([]);
  });

  it('off keeps what it says, and on again is as it was', () => {
    const off = G.withGaugesOn(ON, false);
    expect(G.gaugesOn(off)).toBe(false);
    expect(G.gaugeList(off)).toEqual(G.gaugeList(ON));
    expect(problems(off)).toEqual([]);
    expect(G.withGaugesOn(off, true)).toEqual(ON);
    expect(G.withGaugesOn(H, false)).toBe(H);
  });
});

describe('the presets', () => {
  it('each is taken by the server as it is written, and says which it is', () => {
    for (const p of G.PRESETS) {
      const def = G.withGaugePreset(ON, 'stress', p.id);
      expect(problems(def), p.id).toEqual([]);
      expect(one(def)).toMatchObject({ id: p.id, name: p.label });
      expect(G.gaugePresetNow(def, one(def))).toBe(p.id);
    }
  });

  it('THE MOST from the game\'s own stat where it has one, and what chrome cost taken off where it counts that', () => {
    expect(one(G.withGaugePreset(ON, 'stress', 'sanity')).most).toBe('@willpower * 5');
    expect(one(G.withGaugePreset(ON, 'stress', 'humanity')).most).toBe('@empathy * 10');
    const chromed = { ...ON, derived: [{ id: 'chrome_loss', label: 'Chrome loss', formula: '0' }] };
    expect(one(G.withGaugePreset(chromed, 'stress', 'humanity')).most).toBe('@empathy * 10 - @chrome_loss');
    const bare = G.withGaugesOn({ format: 1, name: 'Bare' }, true);
    expect(one(G.withGaugePreset(bare, 'stress', 'sanity')).most).toBe('50');
    expect(problems(G.withGaugePreset(chromed, 'stress', 'humanity'))).toEqual([]);
  });

  it('its rest is the game\'s DOWNTIME or THERAPY where it has one, else a long rest', () => {
    expect(one(ON).rests).toEqual([{ rest: 'long_rest', by: '1d6' }]);
    const down = { ...H, rests: { rest_up: { name: 'Downtime' } } } as Definition;
    expect(one(G.withGaugesOn(down, true)).rests).toEqual([{ rest: 'rest_up', by: '1d6' }]);
  });

  it('another picked takes back the condition the last one made, but never one used, changed or the GM\'s own', () => {
    const sane = G.withGaugePreset(ON, 'stress', 'sanity');
    expect(ids(sane)).toEqual(['reeling', 'broken']);
    const used = { ...ON, stats: H.stats, moves: [{ id: 'calm', label: 'Calm', text: 'takes off', needs: 'shaken' }] } as Definition;
    expect(ids(G.withGaugePreset(used, 'stress', 'sanity'))).toContain('shaken');
    const changed = { ...ON, conditions: { shaken: { name: 'Shaken', short: 'JITTERS' } } };
    expect(ids(G.withGaugePreset(changed, 'stress', 'sanity'))).toContain('shaken');
  });

  it('a condition the game has by that name is put on, never made twice', () => {
    const had = { ...H, conditions: { rattled: { name: 'shaken' } } };
    const def = G.withGaugesOn(had, true);
    expect(one(def).points[0].put).toBe('rattled');
    expect(ids(def)).toEqual(['rattled']);
  });

  it('says none once anything is changed; NPCS HAVE IT TOO is the game\'s own and stays', () => {
    const more = G.withGauge(ON, 'stress', { most: '12' });
    expect(G.gaugePresetNow(more, one(more))).toBeNull();
    const npcs = G.withGauge(ON, 'stress', { npcs: true });
    expect(G.gaugePresetNow(npcs, one(npcs))).toBe('stress');
    expect(one(G.withGaugePreset(npcs, 'stress', 'corruption')).npcs).toBe(true);
  });

  it('keeps its id where something reads it, so nothing written breaks', () => {
    const read = { ...ON, derived: [{ id: 'nerve', label: 'Nerve', formula: '10 - @stress' }] };
    expect(one(G.withGaugePreset(read, 'stress', 'corruption')).id).toBe('stress');
    // A longer name that only starts the same isn't it.
    const near = { ...ON, derived: [{ id: 'nerve', label: 'Nerve', formula: '@stress_most' }] };
    expect(one(G.withGaugePreset(near, 'stress', 'corruption')).id).toBe('corruption');
  });
});

describe('more than one', () => {
  it('+ ADD ANOTHER is the first preset the game hasn\'t got, up to three', () => {
    const two = G.withNewGauge(ON);
    const three = G.withNewGauge(two);
    expect(G.gaugeList(three).map((g) => g.name)).toEqual(['STRESS', 'SANITY', 'HUMANITY']);
    expect(G.withNewGauge(three)).toBe(three);
    expect(problems(three)).toEqual([]);
  });

  it('one deleted goes with the conditions made for it; the last one leaves nothing', () => {
    const two = G.withNewGauge(ON);
    const left = G.withoutGauge(two, 'sanity');
    expect(left).toEqual(ON);
    expect(G.withoutGauge(ON, 'stress')).toEqual(H);
  });
});

describe('its name and what reads it', () => {
  it('a new name keeps the id; READ IT AS moves it to the name while nothing reads it', () => {
    const heat = G.withGauge(ON, 'stress', { name: 'HEAT' });
    expect(one(heat).id).toBe('stress');
    expect(G.betterId(heat, one(heat))).toBe('heat');
    expect(one(G.withBetterId(heat, 'stress'))).toMatchObject({ id: 'heat', name: 'HEAT' });
    expect(G.betterId(ON, one(ON))).toBeNull();
    const read = { ...heat, derived: [{ id: 'nerve', label: 'Nerve', formula: '10 - @stress' }] };
    expect(G.betterId(read, one(read))).toBeNull();
    expect(G.withBetterId(read, 'stress')).toBe(read);
    const blank = G.withGauge(ON, 'stress', { name: ' ' });
    expect(G.betterId(blank, one(blank))).toBeNull();
  });

  it('INSERT offers each by its name; a new stat never takes its id, nor it a stat\'s', () => {
    const at = (def: Definition) => insertGroups(def, 'formula').find((g) => g.title === 'STRESS AND THE LIKE')?.items;
    expect(at(ON)).toEqual([{ token: '@stress', label: 'STRESS' }]);
    expect(at(G.withGaugesOn(ON, false))).toBeUndefined();
    expect(takenIds(ON)).toContain('stress');
    expect(JSON.stringify(withNewStat(ON, 'abilities', 'Stress').stats)).toContain('"stress_2"');
    const had = withNewStat(H, 'abilities', 'Stress');
    expect(one(G.withGaugesOn(had, true)).id).toBe('stress_2');
  });
});

describe('AT THESE POINTS', () => {
  it('+ POINT is where it is heading: the most, or 0 on the way down', () => {
    expect(one(G.withNewPoint(ON, 'stress')).points[1]).toEqual({ when: 'reaches', at: 9, say: '', off: false, again: false });
    const down = G.withGaugePreset(ON, 'stress', 'sanity');
    expect(one(G.withNewPoint(down, 'sanity')).points[2].at).toBe(0);
    // A most that is a formula is no number to start at.
    const up = G.withGauge(ON, 'stress', { most: '@willpower' });
    expect(one(G.withNewPoint(up, 'stress')).points[1].at).toBe(1);
    expect(G.doesNothing(one(G.withNewPoint(ON, 'stress')).points[1])).toBe(true);
    let full = ON;
    for (let i = 0; i < 12; i += 1) full = G.withNewPoint(full, 'stress');
    expect(one(full).points).toHaveLength(8);
  });

  it('COMES OFF never beside START OVER or on CHANGES BY, whichever is ticked last', () => {
    const off = G.withPoint(ON, 'stress', 0, { off: true });
    expect(one(off).points[0]).toMatchObject({ off: true, again: false });
    expect(one(G.withPoint(off, 'stress', 0, { again: true })).points[0]).toMatchObject({ off: false, again: true });
    const changes = G.withPoint(off, 'stress', 0, { when: 'changes' });
    expect(one(changes).points[0]).toMatchObject({ when: 'changes', off: false });
    for (const def of [off, changes]) expect(problems(def)).toEqual([]);
  });

  it('never at 0 where it couldn\'t be crossed: CHANGES BY, or one going up', () => {
    const down = G.withGaugePreset(ON, 'stress', 'sanity');
    expect(G.leastAt(one(down), one(down).points[1])).toBe(0);
    expect(G.leastAt(one(down), one(down).points[0])).toBe(1);
    expect(one(G.withPoint(down, 'sanity', 1, { when: 'changes' })).points[1].at).toBe(1);
    const turned = G.withGauge(down, 'sanity', { way: 'up' });
    expect(one(turned).points.map((p) => p.at)).toEqual([5, 1]);
    expect(problems(turned)).toEqual([]);
  });

  it('a condition taken off it leaves its words; one the game has no more is still shown, to change', () => {
    const none = G.withPoint(ON, 'stress', 0, { put: undefined });
    expect((none.gauges as { list: { points: object[] }[] }).list[0].points[0]).toEqual({ at: 9, say: 'Too much. Choose what it leaves you with.', again: true });
    const gone = { ...ON, conditions: {} };
    expect(G.putChoices(gone, one(gone).points[0]).at(-1)).toEqual({ id: 'shaken', label: 'SHAKEN (NOT A CONDITION NOW)' });
    expect(G.putChoices(ON, one(ON).points[0]).filter((c) => c.id === 'shaken')).toEqual([{ id: 'shaken', label: 'SHAKEN' }]);
    expect(one(G.withoutPoint(ON, 'stress', 0)).points).toEqual([]);
  });
});

describe('A REST GIVES BACK', () => {
  it('+ REST is the next the game has that isn\'t named, blank for all of it; a row never offers another\'s', () => {
    const two = G.withNewGiven(ON, 'stress');
    expect(one(two).rests).toEqual([{ rest: 'long_rest', by: '1d6' }, { rest: 'short_rest', by: '' }]);
    expect(JSON.stringify(two.gauges)).toContain('{"rest":"short_rest"}');
    expect(G.restsFor(two, one(two), 'short_rest').map((r) => r.id)).toEqual(['short_rest', 'end_of_scene', 'end_of_session']);
    expect(problems(two)).toEqual([]);
    expect(one(G.withGiven(two, 'stress', 1, { by: '2' })).rests[1]).toEqual({ rest: 'short_rest', by: '2' });
    expect(one(G.withoutGiven(two, 'stress', 0)).rests).toEqual([{ rest: 'short_rest', by: '' }]);
  });

  it('a rest deleted on RESTS gives nothing back', () => {
    const made = { ...ON, rests: { nap: { name: 'Nap' } } } as Definition;
    const napped = G.withGiven(made, 'stress', 0, { rest: 'nap' });
    expect(one(withoutRest(napped, 'nap')).rests).toEqual([]);
    expect(problems(withoutRest(napped, 'nap'))).toEqual([]);
    expect(G.withoutRestInGauges(ON, 'nap')).toBe(ON);
  });
});
