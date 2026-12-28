import { describe, expect, it } from 'vitest';
import { FITS as THEIR_FITS, MOST_ACROSS as THEIR_MOST, SIGNS } from '../../../../../../backend/signArt.js';
import type { PlacedSign, SignedBuilding } from '../placeSigns';
import { CELLS, type CellKind } from '../sheet';
import { ART_TABS, FITS, fitted, MOST_ACROSS, standBefore, type Rect } from '../signArt';

const SIGN = { width: 400, height: 1000 };
const ends = (r: Rect) => [r.x, r.y, r.x + r.width, r.y + r.height].map(v => Math.round(v * 100) / 100 + 0);

describe('the signs a GM can change', () => {
  it('are the ones the server knows, and the fits too', () => {
    const count: Record<string, number> = {};
    for (const { places } of ART_TABS) for (const { kind, cell } of places) count[kind] = Math.max(count[kind] ?? 0, cell + 1);
    expect(count).toEqual(SIGNS);
    for (const [kind, many] of Object.entries(SIGNS)) expect(CELLS[kind as CellKind].count, kind).toBe(many);
    expect(FITS.map(f => f.fit)).toEqual(THEIR_FITS);
    expect(MOST_ACROSS).toBe(THEIR_MOST);
  });
});

describe('how a picture fits its sign', () => {
  const wide = { width: 200, height: 100 };
  it('ZOOM TO FIT fills it, keeps its shape and is in the middle', () => {
    expect(fitted(wide, SIGN, 'zoom', 2).map(ends)).toEqual([[-800, 0, 1200, 1000]]);
    expect(fitted({ width: 100, height: 1000 }, SIGN, 'zoom', 2).map(ends)).toEqual([[0, -1500, 400, 2500]]);
  });
  it('FILL stretches it', () => { expect(fitted(wide, SIGN, 'fill', 2).map(ends)).toEqual([[0, 0, 400, 1000]]); });
  it('WHOLE PICTURE shows all of it, over itself filling the sign', () => {
    expect(fitted(wide, SIGN, 'whole', 2).map(ends)).toEqual([[-800, 0, 1200, 1000], [0, 400, 400, 600]]);
  });
  it.each([1, 2, 3, 6])('TILE covers the sign, %i across, a whole one in the middle', across => {
    for (const picture of [wide, { width: 100, height: 100 }, { width: 90, height: 700 }]) {
      const tiles = fitted(picture, SIGN, 'tile', across), width = SIGN.width / across, height = width * picture.height / picture.width;
      expect(Math.min(...tiles.map(t => t.y))).toBeLessThanOrEqual(1e-6);
      expect(Math.max(...tiles.map(t => t.y + t.height))).toBeGreaterThanOrEqual(1000 - 1e-6);
      expect([...new Set(tiles.map(t => Math.round(t.x)))]).toHaveLength(across);
      for (const t of tiles) expect([t.width, t.height]).toEqual([width, height]);
      expect(tiles.some(t => Math.abs(t.y + t.height / 2 - 500) < 1e-6)).toBe(true);
      // No more than it takes.
      expect(tiles.length / across).toBeLessThan(1000 / height + 3);
    }
  });
});

describe('where to stand to see a sign', () => {
  const sign = (more: Partial<PlacedSign> = {}): PlacedSign => ({ kind: 'banner', cell: 2, x: 0, y: 12, z: 5.2, yaw: 0, width: 8, height: 18, tint: 0, motion: 'still', seed: 0, ...more });
  const box = (x: number, z: number, width: number, depth: number, height = 30, rotation = 0): SignedBuilding => ({ zone: 'CORPO', signs: true, parts: [{ x, y: 0, z, width, height, depth, rotation, flat: true }] });
  const own = box(0, 0, 10, 10), place = { kind: 'banner', cell: 2 } as const;

  it('before it, facing it, above the ground, with nothing in the way', () => {
    const there = standBefore(place, [sign()], [own])!;
    expect(there.pos).toEqual([0, 12, 5.2]);
    expect(there.from[2]).toBeGreaterThan(20);
    expect(there.from[1]).toBeGreaterThan(2);
  });
  it('from the other side when a building stands there, turned or not', () => {
    const right = standBefore(place, [sign()], [own])!.from;
    expect(right[0]).toBeGreaterThan(0);
    for (const rotation of [0, 1.2]) expect(standBefore(place, [sign()], [own, box(6, 18, 5, 5, 30, rotation)])!.from[0], `${rotation}`).toBeLessThan(0);
    // A long wall turned along the way there is only in the way as it stands.
    expect(standBefore(place, [sign()], [own, box(14, 18, 24, .5, 30, Math.PI / 2)])!.from[0]).toBeGreaterThan(0);
    // One too low to hide it isn't in the way.
    expect(standBefore(place, [sign()], [own, box(6, 18, 5, 5, 3)])!.from).toEqual(right);
  });
  it('the biggest one with this picture, or a smaller one when that can\'t be seen', () => {
    const little = sign({ x: 100, width: 4, height: 9 }), signs = [little, sign(), sign({ x: 50, cell: 3, width: 20, height: 40 })];
    expect(standBefore(place, signs, [own])!.pos[0]).toBe(0);
    expect(standBefore(place, signs, [own, box(0, 9, 60, 1, 60)])!.pos[0]).toBe(100);
  });
  it('right before it when nothing else will do, and nowhere when no sign has it', () => {
    expect(standBefore(place, [sign()], [own, box(0, 9, 90, 1, 60)])!.from).toEqual([0, 12, 11.2]);
    expect(standBefore({ kind: 'neon', cell: 0 }, [sign()], [own])).toBeNull();
  });
  it('farther back on a narrow screen', () => {
    expect(standBefore(place, [sign()], [own], .5)!.from[2]).toBeGreaterThan(standBefore(place, [sign()], [own], 1.6)!.from[2] + 10);
  });
});
