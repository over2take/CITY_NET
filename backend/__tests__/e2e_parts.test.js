import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { createRequire } from 'module';

/**
 * The browser journeys shared between CI's parts by time (e2e/parts.js, 2026-12-07; the owner: "I would like them all to be
 * 10 minutes or less"): longest first, each to the part with the least, journeys on one line kept together, the same plan
 * on every machine.
 */

const require_ = createRequire(import.meta.url);
const { planOf, journeysOf, learnedFrom, keyOf, typicalOf } = require_('../../e2e/parts.js');
const durations = require_('../../e2e/durations.json');

const j = (file, line, title = `t${line}`) => ({ file, line, title });

describe('the parts, shared out by time', () => {
  it('longest first, each to the part with the least so far (a tie to the first part)', () => {
    const journeys = [j('a.spec.ts', 1), j('a.spec.ts', 2), j('b.spec.ts', 1), j('b.spec.ts', 2), j('c.spec.ts', 1)];
    const times = { 'a.spec.ts › t1': 60, 'a.spec.ts › t2': 50, 'b.spec.ts › t1': 40, 'b.spec.ts › t2': 30, 'c.spec.ts › t1': 20 };
    const plan = planOf(journeys, 2, times);
    // 60 | 50, then 40 to the 50 (90), 30 to the 60 (90), 20 to the first of the two at 90.
    expect(plan.map((p) => p.seconds)).toEqual([110, 90]);
    expect(plan.map((p) => p.where)).toEqual([['a.spec.ts:1', 'b.spec.ts:2', 'c.spec.ts:1'], ['a.spec.ts:2', 'b.spec.ts:1']]);
  });

  it('the slowest placed first wherever its file falls, so one long journey never lands on a part already full', () => {
    const times = { 'a.spec.ts › t1': 10, 'b.spec.ts › t1': 10, 'c.spec.ts › t1': 10, 'z.spec.ts › t1': 90 };
    const plan = planOf([j('a.spec.ts', 1), j('b.spec.ts', 1), j('c.spec.ts', 1), j('z.spec.ts', 1)], 2, times);
    expect(plan.map((p) => p.seconds)).toEqual([90, 30]);
    expect(plan[0].where).toEqual(['z.spec.ts:1']);
  });

  it('every journey in exactly one part, whatever the order it was listed in', () => {
    const journeys = Array.from({ length: 40 }, (_, i) => j(`f${i % 7}.spec.ts`, i + 1));
    const times = Object.fromEntries(journeys.map((t, i) => [keyOf(t), (i * 37) % 90 + 3]));
    const plan = planOf(journeys, 8, times);
    const placed = plan.flatMap((p) => p.journeys.map(keyOf)).sort();
    expect(placed).toEqual(journeys.map(keyOf).sort());
    expect(planOf([...journeys].reverse(), 8, times).map((p) => p.where)).toEqual(plan.map((p) => p.where));
  });

  it('journeys on one line (made in a loop) go to one part together, as file:line runs them all', () => {
    const plan = planOf([j('loop.spec.ts', 9, 'one'), j('loop.spec.ts', 9, 'two'), j('x.spec.ts', 1)], 2, { 'loop.spec.ts › one': 10, 'loop.spec.ts › two': 10, 'x.spec.ts › t1': 15 });
    expect(plan.map((p) => p.where)).toEqual([['loop.spec.ts:9'], ['x.spec.ts:1']]);
    expect(plan[0].journeys.map((t) => t.title)).toEqual(['one', 'two']);
    expect(plan[0].seconds).toBe(20);
  });

  it('a journey with no time yet counts as the typical one; with none known, 20 s', () => {
    expect(typicalOf({ a: 5, b: 30, c: 9 })).toBe(9);
    expect(typicalOf({})).toBe(20);
    const plan = planOf([j('new.spec.ts', 1), j('old.spec.ts', 1)], 2, { 'old.spec.ts › t1': 7 });
    expect(plan.find((p) => p.where.includes('new.spec.ts:1')).seconds).toBe(7);
  });

  it('more parts than journeys leaves the rest empty', () => {
    expect(planOf([j('a.spec.ts', 1)], 3, {}).map((p) => p.where.length)).toEqual([1, 0, 0]);
  });
});

describe('the journeys and their times', () => {
  it('read from Playwright\'s list, nested suites included', () => {
    const report = { suites: [{ specs: [{ file: 'a.spec.ts', line: 3, title: 'x' }], suites: [{ specs: [{ file: 'a.spec.ts', line: 9, title: 'y' }] }] }] };
    expect(journeysOf(report)).toEqual([j('a.spec.ts', 3, 'x'), j('a.spec.ts', 9, 'y')]);
    expect(journeysOf(null)).toEqual([]);
  });

  it('learned from CI\'s timing files, by file and title; a journey with no time left out', () => {
    const learned = learnedFrom([{ part: 1, tests: [{ file: 'b.spec.ts', line: 4, title: 'y', seconds: 12.5 }, { file: 'a.spec.ts', line: 1, title: 'x', seconds: 0 }] }, { part: 2, tests: [{ file: 'a.spec.ts', line: 2, title: 'z', seconds: 3 }] }]);
    expect(learned).toEqual({ 'a.spec.ts › z': 3, 'b.spec.ts › y': 12.5 });
    expect(Object.keys(learned)).toEqual(['a.spec.ts › z', 'b.spec.ts › y']);
  });

  it('CI runs every part of the plan: its list is 1 to the last with none left out, and the rest counts that list', () => {
    const ci = readFileSync(resolve(__dirname, '../../.github/workflows/ci.yml'), 'utf8');
    const parts = ci.match(/^ +part: \[([\d, ]+)\]/m)[1].split(',').map(Number);
    expect(parts).toEqual(parts.map((_, i) => i + 1));
    expect(ci).toContain('run: node parts.js ${{ matrix.part }} ${{ strategy.job-total }}');
  });

  it('durations.json holds a time for each journey CI has run, every one a positive number', () => {
    expect(Object.keys(durations).length).toBeGreaterThan(200);
    for (const [k, s] of Object.entries(durations)) {
      expect(k, k).toMatch(/\.spec\.ts › ./);
      expect(s, k).toBeGreaterThan(0);
    }
  });
});
