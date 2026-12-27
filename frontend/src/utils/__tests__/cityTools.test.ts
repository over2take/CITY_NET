import { describe, expect, it } from 'vitest';
import { settingsNote } from '../cityTools';

describe("MAP_SETTINGS' note (2026-12-27)", () => {
  it.each([
    [5, {}, '5 FT'],
    ['2.5', { SIDEWALKS: true, SIGNAGE: false }, '2.5 FT · SIDEWALKS'],
    [5, { SIDEWALKS: true, SIGNAGE: false, 'MESH LINES': true }, '5 FT · 2 ON'],
  ])('%s with %o says %s', (scale, on, says) => expect(settingsNote(scale, on)).toBe(says));
});
