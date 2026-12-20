import { expect, it } from 'vitest';
import { planCorridor, planLocalStreets } from '../v2/roads/corridor';

it.each([{ run: 120, extraWidth: 12 }, { run: 60, extraWidth: 8 }])(
  'fits a symmetric approach of length $run at an offset crossing', approach => {
    const { run, extraWidth } = approach;
    const input = { start: 20 - run, end: 20 + run * 2, crossing: 20, setback: 5, approach };
    const distance = planCorridor(input);
    expect(distance(20)).toBe(5 + extraWidth);
    for (const sign of [-1, 1]) {
      expect(distance(20 + sign * run / 2)).toBe(5 + extraWidth / 2);
      expect(distance(20 + sign * run)).toBe(5);
    }
    expect(distance(input.end)).toBe(5);
    expect(planCorridor({ ...input, start: input.start + 1 })(20)).toBe(5);
    expect(planCorridor({ ...input, end: 19 + run })(20)).toBe(5);
    expect(planCorridor({ ...input, approach: undefined })(20)).toBe(5);
  },
);

it.each([[60, 4], [120, 8]])('checks both pavement edges at run %i and width %i', (run, width) => {
  const input = { start: -150, end: 150, crossing: 0, setback: 6, approach: { run, extraWidth: 12 } };
  const x = run + width / 2;
  const local = { x1: x, x2: x, z1: -100, z2: 100, width };
  const outside = { ...local, x1: x + 1, x2: x + 1 };
  const near = 6 + width * .65;
  const rows = [-50, -25, -near, near, 25, 50].map(z => ({ x1: 0, x2: 150, z1: z, z2: z, width: 3 }));
  const short = { ...rows[0], x2: x - 1, z1: -20, z2: -20 };
  const unknown = { ...local, width: undefined };
  const roads = [local, unknown, outside, short, ...rows];
  const plan = (end: number) => planLocalStreets(roads, { ...input, end }, p => (p - x) / 2, r => r.x1 === r.x2);
  expect(plan(150)).toEqual([{ ...local, z2: -25 }, { ...local, z1: 25 }, unknown, outside, short, ...rows]);
  expect(plan(run - 1)).toEqual(roads);
});
