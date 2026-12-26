import { expect, it, vi } from 'vitest';
import { generateCity, generateCityChunked, seededRng } from '../index';

const bounds = { min: { x: -240, z: -240 }, max: { x: 240, z: 240 } };
const context = { locations: [], roads: [] };
const options = { sectionType: 'MIXED', excludeRoads: false, parkingEnabled: true,
  garageDensity: 100, includeReport: true } as const;

it.each([
  ['METROPOLIS', 'NONE', 42], ['METROPOLIS', 'RIVER', 33], ['BSP', 'NONE', 54],
] as const)('keeps the complete %s %s city and RNG position across chunk sizes', async (layout, water, seed) => {
  const settings = { ...options, layout, water };
  const reference = seededRng(seed);
  const city = generateCity(bounds, settings, context, reference);
  const next = reference();
  expect(city.blocks.length).toBeGreaterThan(7);
  // Lots that take the place of an empty complex are filled after all the planned ones, without a pause.
  let planned = 0;
  for (const chunkSize of [1, 7, 256, city.blocks.length + 1]) {
    const pause = vi.fn(async () => {});
    const rng = seededRng(seed);
    const actual = await generateCityChunked(bounds, settings, context, rng,
      { minBlocks: 0, chunkSize, budgetMs: Infinity, pause });
    if (chunkSize === 1) planned = pause.mock.calls.length;
    expect(planned).toBeGreaterThan(city.blocks.length * .8);
    expect(planned).toBeLessThanOrEqual(city.blocks.length);
    expect(pause).toHaveBeenCalledTimes(Math.floor(planned / chunkSize));
    expect(JSON.stringify(actual)).toBe(JSON.stringify(city));
    expect(rng()).toBe(next);
  }
});

it('waits for the browser when the time budget runs out before the plot limit', async () => {
  const pause = vi.fn(async () => {});
  const city = await generateCityChunked(bounds, options, context, seededRng(42),
    { minBlocks: 0, chunkSize: Infinity, budgetMs: 0, pause });
  expect(city.blocks.length).toBeGreaterThan(0);
  expect(pause).toHaveBeenCalledTimes(city.blocks.length);
});

it('propagates an interrupted pause instead of continuing to a saveable result', async () => {
  const pause = vi.fn(async () => { throw new Error('interrupted'); });
  await expect(generateCityChunked(bounds, options, context, seededRng(42),
    { minBlocks: 0, chunkSize: 1, pause })).rejects.toThrow('interrupted');
  expect(pause).toHaveBeenCalledTimes(1);
});

it('resets the time budget after the browser resumes', async () => {
  const clock = vi.spyOn(performance, 'now').mockReturnValueOnce(0).mockReturnValue(12);
  const resume = vi.fn(async () => {});
  vi.stubGlobal('scheduler', { yield: resume });
  try {
    const city = await generateCityChunked(bounds, options, context, seededRng(42), { minBlocks: 0, chunkSize: Infinity });
    expect(city.blocks.length).toBeGreaterThan(1);
    expect(resume).toHaveBeenCalledTimes(1);
  } finally {
    clock.mockRestore();
    vi.unstubAllGlobals();
  }
});

it('uses a timer when the browser has no scheduler', async () => {
  vi.stubGlobal('scheduler', undefined);
  const timer = vi.spyOn(globalThis, 'setTimeout');
  try {
    const city = await generateCityChunked(bounds, options, context, seededRng(42), { minBlocks: 0, chunkSize: 7, budgetMs: Infinity });
    expect(timer).toHaveBeenCalledWith(expect.any(Function), 0);
    expect(city.blocks.length).toBeGreaterThan(7);
  } finally {
    timer.mockRestore();
    vi.unstubAllGlobals();
  }
});

it.each([
  [900, 'RIVER', false], [1200, 'NONE', false], [1200, 'RIVER', true], [1800, 'NONE', true],
] as const)('selects the plot loop for %i %s without changing the city', async (size, water, shouldPause) => {
  const r = size / 2;
  const area = { min: { x: -r, z: -r }, max: { x: r, z: r } };
  const settings = { ...options, layout: 'METROPOLIS', water } as const;
  const pause = vi.fn(async () => {});
  const actual = await generateCityChunked(area, settings, context, seededRng(42), { pause, budgetMs: 0 });
  // All but the few lots that take the place of an empty complex.
  expect(pause.mock.calls.length).toBeGreaterThanOrEqual(shouldPause ? actual.blocks.length * .9 : 0);
  expect(pause.mock.calls.length).toBeLessThanOrEqual(shouldPause ? actual.blocks.length : 0);
  const expected = generateCity(area, settings, context, seededRng(42));
  expect(JSON.stringify(actual)).toBe(JSON.stringify(expected));
}, 30000);
