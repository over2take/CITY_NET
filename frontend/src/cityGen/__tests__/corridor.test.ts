import { expect, it } from 'vitest';
import { planCorridor } from '../corridor';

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
