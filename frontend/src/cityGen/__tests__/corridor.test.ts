import { expect, it } from 'vitest';
import { planCorridor, planCrossStreets, planLocalStreets, planLowStreets } from '../v2/roads/corridor';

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

it('leaves a street alone that stops before it gets there, as one does beside water', () => {
  const input = { start: -150, end: 150, crossing: 0, setback: 6, approach: { run: 60, extraWidth: 12 } };
  const row = { x1: -50, x2: 50, z1: -40, z2: -40, width: 5 }, stub = (z1: number, z2: number) => ({ x1: 10, x2: 10, z1, z2, width: 4 });
  const plan = (local: ReturnType<typeof stub>) => planLocalStreets([row, local], input, () => 0, r => r.x1 === r.x2);
  // The strip reaches 16 from the middle there, and the street is 4 wide.
  for (const clear of [stub(-100, -20), stub(20, 100), stub(-100, -60)]) expect(plan(clear)).toEqual([row, clear]);
  expect(plan(stub(-100, 0))).toEqual([row, stub(-100, -40)]);
  // With no street to end at, nothing is left of it on that side.
  expect(plan(stub(0, 100))).toEqual([row]);
});

it('ends a street on both sides of the ground where a raised road is too low for it', () => {
  const row = (z: number) => ({ x1: -200, x2: 200, z1: z, z2: z, width: 5 }), rows = [-60, -30, 30, 60].map(row), local = (x: number, more = {}) => ({ x1: x, x2: x, z1: -100, z2: 100, width: 4, ...more });
  const plan = (street: ReturnType<typeof local>, low: { x1: number; z1: number; x2: number; z2: number; width: number }[], all = rows) =>
    planLowStreets([...all, street], low, 1.5, r => r.width === 4).slice(all.length).map(r => [r.x1, r.z1, r.z2]);
  const west = { x1: -150, z1: 0, x2: -100, z2: 0, width: 14 }, east = { x1: 100, z1: 0, x2: 150, z2: 0, width: 14 };
  expect(plan(local(-120), [west, east])).toEqual([[-120, -100, -30], [-120, 30, 100]]);
  expect(plan(local(120), [west, east])).toEqual([[120, -100, -30], [120, 30, 100]]);
  // Past either end by half its width and its sidewalk it goes on through, and so does any that isn't a local one.
  expect([-153.4, -153.6, -96.6, -96.4].map(x => plan(local(x), [west, east]).length)).toEqual([2, 1, 2, 1]);
  expect(plan(local(-120, { width: 7 }), [west, east])).toEqual([[-120, -100, 100]]);
  // The nearest row that is clear of the ground, its sidewalk with it: 8.5 from the middle, or farther at a slant.
  expect(plan(local(-120), [west], [row(-8.4), row(-8.6), row(9)])).toEqual([[-120, -100, -8.6], [-120, 9, 100]]);
  const slant = { x1: -150, z1: -30, x2: -100, z2: 0, width: 14 };
  expect(plan(local(-120), [slant], [row(-23), row(-22.8), row(-1.3), row(-1)])).toEqual([[-120, -100, -23], [-120, -1, 100]]);
  // With no street to end at, nothing is left of it on that side.
  expect(plan(local(-120), [west], [row(30)])).toEqual([[-120, 30, 100]]);
});

it('ends eastbound streets at the last junction beside a route that runs north to south', () => {
  const input = { start: -150, end: 150, crossing: 0, setback: 0, approach: { run: 60, extraWidth: 12 } };
  const row = (x1: number, x2: number, z: number) => ({ x1, z1: z, x2, z2: z, width: 5 }), column = (x: number) => ({ x1: x, z1: -100, x2: x, z2: 100, width: 4 });
  const columns = [column(-40), column(-15), column(5), column(30)], roads = [row(-90, 7, 10), row(7, 90, -10), row(-90, 7, 80), ...columns];
  expect(planCrossStreets(roads, input, 7, r => r.z1 === r.z2)).toEqual([row(-90, -15, 10), row(30, 90, -10), row(-90, 7, 80), ...columns]);
});
