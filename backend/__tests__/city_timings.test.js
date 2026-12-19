import { expect, it } from 'vitest';
import { createRequire } from 'node:module';

const { summarize } = createRequire(import.meta.url)('../../e2e/cityTimings.js');
const row = (size, water, generation, save = 100) =>
  ({ size, water, seed: 42, generation, save, uploads: [{ duration: 50 }] });

it('drops warmup and separates sizes and water modes', () => {
  expect(summarize([row(300, 'NONE', 999), row(300, 'NONE', 10), row(900, 'RIVER', 91),
    row(900, 'NONE', 56)])).toEqual([
    { scenario: '300 NONE', runs: 1, generation: 10, save: 100 },
    { scenario: '900 RIVER', runs: 1, generation: 91, save: 100 },
    { scenario: '900 NONE', runs: 1, generation: 56, save: 100 },
  ]);
});

it('uses numeric medians per metric, including an even number of samples', () => {
  const rows = [null, row(600, 'NONE', 20, 500), row(600, 'NONE', 3, 100), row(600, 'NONE', 40, 120)];
  expect(summarize(rows)[0]).toMatchObject({ runs: 3, generation: 20, save: 120 });
  expect(summarize(rows.slice(0, 3))[0]).toMatchObject({ runs: 2, generation: 11.5, save: 300 });
});

it('rejects missing or nonfinite measurements', () => {
  for (const bad of [undefined, NaN, Infinity]) {
    expect(() => summarize([null, row(300, 'NONE', 1), row(300, 'NONE', bad)])).toThrow('generation');
  }
});
