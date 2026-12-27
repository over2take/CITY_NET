import { describe, it, expect } from 'vitest';
import { besidePortrait, clickAway, comesOut, dragged, held, readCrop, seeThrough, squareOf, startingCrop, type Pixels, type PortraitCrop } from '../portraitCrop';

// Where a face is in a picture (2026-12-27): read, started, moved, and the background clicked away. Pictures here are drawn by letter.

const CROP: PortraitCrop = { x: 0.5, y: 0.5, z: 1, line: 0, a: 1, open: false };
const INKS: Record<string, number[]> = { '.': [0, 0, 0, 0], a: [10, 10, 200, 255], b: [22, 20, 200, 255], c: [34, 30, 200, 255], d: [60, 10, 200, 255], P: [230, 150, 120, 255], w: [10, 10, 200, 30] };
const picture = (rows: string[]): Pixels => ({ width: rows[0].length, height: rows.length, data: new Uint8ClampedArray(rows.flatMap((r) => [...r].flatMap((k) => INKS[k]))) });
const solid = ({ data, width, height }: Pixels) => Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => data[(y * width + x) * 4 + 3]));

describe('a crop as the server sends it', () => {
  it('JSON or read already', () => {
    expect(readCrop(JSON.stringify(CROP))).toEqual(CROP);
    expect(readCrop({ ...CROP, cut: '/a.png' })).toEqual({ ...CROP, cut: '/a.png' });
  });
  it('none for anything else', () => {
    for (const bad of [null, undefined, '', '{', '3', {}, { ...CROP, x: '1' }, { ...CROP, z: 0 }, { ...CROP, a: 0 }, { ...CROP, line: null }]) expect(readCrop(bad)).toBeNull();
  });
});

describe('where a picture starts', () => {
  it('one with a background is whole, inside the ring', () => {
    const p = picture(['aaaa', 'aPPa']);
    expect(seeThrough(p)).toBe(false);
    expect(startingCrop(p)).toEqual({ x: 0.5, y: 0.5, z: 1, line: 0, a: 2, open: false });
  });
  it('a corner gone is not a see-through background', () => {
    const rows = Array.from({ length: 10 }, () => 'a'.repeat(10));
    expect(seeThrough(picture(['......aaaa', ...rows.slice(1)]))).toBe(false);
    expect(seeThrough(picture(['.......aaa', ...rows.slice(1)]))).toBe(true);
    expect(seeThrough(picture(['wwwwwwwaaa', ...rows.slice(1)]))).toBe(true);
  });
  it('a cut-out person: over their head from side to side, the picture\'s bottom on the circle\'s, the head over its top', () => {
    const p = picture(['..........', '..........', '.....PPP..', '.....PPP..', '....PPPPP.', '....PPPPP.', 'PPPPPPPPP.', 'PPPPPPPPP.', 'PPPPPPPPP.', 'PPPPPPPPP.']);
    const crop = startingCrop(p);
    expect(crop.open).toBe(true);
    expect(crop.x).toBeCloseTo(0.6, 5);
    expect(crop.z).toBeCloseTo(1.19 / 0.8, 5);
    // The circle's bottom is the picture's, and from there to the top of the head is 1.19 circles.
    expect(crop.y + 0.5 / crop.z).toBeCloseTo(1, 5);
    expect((1 - 0.2) * crop.z).toBeCloseTo(1.19, 5);
  });
  it('a tall one counts in its shorter side; a small figure is not blown up past 1.7; an empty picture starts whole', () => {
    const tall = startingCrop(picture([...Array(4).fill('..........'), ...Array(16).fill('..PPPPPP..')]));
    expect(tall).toMatchObject({ a: 0.5, z: expect.closeTo((1.19 * 10) / 16, 5) });
    expect(tall.y + (0.5 * 0.5) / tall.z).toBeCloseTo(1, 5);
    expect(startingCrop(picture([...Array(8).fill('..........'), '...PPPP...', '...PPPP...'])).z).toBe(1.7);
    expect(startingCrop(picture(['....', '....']))).toEqual({ x: 0.5, y: 0.5, z: 1, line: 0, a: 2, open: true });
  });
});

describe('moved and zoomed', () => {
  it('one with a background never shows past its edge, on its longer side too', () => {
    expect(held({ ...CROP, x: 0, y: 1, z: 0.7 })).toEqual({ ...CROP, x: 0.5, y: 0.5, z: 1 });
    expect(held({ ...CROP, x: 0, y: 1, z: 2 })).toMatchObject({ x: 0.25, y: 0.75 });
    expect(held({ ...CROP, a: 2, x: 0, y: 0 })).toMatchObject({ x: 0.25, y: 0.5 });
    expect(held({ ...CROP, a: 0.5, x: 0, y: 0 })).toMatchObject({ x: 0.5, y: 0.25 });
  });
  it('a cut-out one goes anywhere on it, within the zoom and the line there are', () => {
    expect(held({ ...CROP, open: true, x: -1, y: 0.1, z: 0.2, line: 4 })).toEqual({ ...CROP, open: true, x: 0, y: 0.1, z: 0.7, line: 1 });
    expect(held({ ...CROP, open: true, z: 9, line: -4 })).toMatchObject({ z: 4, line: -1.4 });
  });
  it('dragged right, the circle is further left on it: by the circle\'s own width, the picture under the pointer', () => {
    const wide = { ...CROP, open: true, z: 2, a: 2 };
    expect(dragged(wide, 0.5, 0)).toMatchObject({ x: 0.5 - 0.5 / 2 / 2, y: 0.5 });
    expect(dragged({ ...wide, a: 0.5 }, 0, 0.5)).toMatchObject({ x: 0.5, y: 0.5 - 0.5 / 2 / 2 });
  });
  it('comes out over the ring with no background, until the line is all the way up', () => {
    expect([[true, 0], [true, -1.2], [true, -1.4], [false, 0]].map(([open, line]) => comesOut({ open: open as boolean, line: line as number }))).toEqual([true, true, false, false]);
  });
});

describe('the background clicked away', () => {
  it('all like it that touches, a slow change of shade too, never the person or a patch apart; the edge softened', () => {
    const p = picture(['abcPaa', 'abcPaa', 'abPPPa', 'abPPPP']);
    expect(clickAway(p, 0.4, 0.9)).toBe(true);
    const left = solid(p);
    expect(left.map((r) => r.slice(0, 2))).toEqual([[0, 0], [0, 0], [0, 0], [0, 0]]);
    expect([left[0][2], left[0][4], left[3][4]]).toEqual([0, 255, 255]);
    // Beside what went: fainter, and still there.
    expect([left[0][3], left[2][2]]).toEqual([89, 89]);
  });
  it('stops at a big jump, and far from where it began', () => {
    const step = picture(['aadd', 'aadd', 'aadd']);
    clickAway(step, 0, 0);
    expect(solid(step)[1]).toEqual([0, 0, 89, 255]);
    const long = Array.from({ length: 20 }, (_, i) => [i * 12, i * 6, 0, 255]).flat();
    const p: Pixels = { width: 20, height: 1, data: new Uint8ClampedArray(long) };
    clickAway(p, 0, 0);
    // 18 a step: the ninth is 144 off, the tenth 162.
    expect(solid(p)[0].slice(0, 11)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 89, 255]);
  });
  it('no hairline between two cleared patches, and never round from one row to the next', () => {
    const p = picture(['aaPaaa', 'aaPaaa', 'aaPaaa']);
    clickAway(p, 0, 0);
    expect(solid(p)[1].slice(3)).toEqual([255, 255, 255]);
    clickAway(p, 5, 1);
    expect(solid(p).flat().every((n) => n === 0)).toBe(true);
    const wrap = picture(['PPPPa', 'aPPPP']);
    clickAway(wrap, 4, 0);
    expect(solid(wrap)[1][0]).toBe(255);
  });
  it('nothing where nothing is, or off it', () => {
    const p = picture(['.a', 'aa']);
    for (const [x, y] of [[0, 0], [-1, 0], [0, -1], [2, 0], [0, 2]]) expect(clickAway(p, x, y)).toBe(false);
    expect(solid(p)).toEqual([[0, 255], [255, 255]]);
  });
});

describe('in a square box', () => {
  it('one with a background fills it, the circle side to side', () => {
    expect(squareOf(CROP)).toEqual({ width: '100%', height: '100%', left: '0%', top: '0%' });
    expect(squareOf({ ...CROP, a: 2, x: 0.25 })).toEqual({ width: '200%', height: '100%', left: '0%', top: '0%' });
    expect(squareOf({ ...CROP, a: 0.5, y: 0.75, z: 2 })).toEqual({ width: '200%', height: '400%', left: '-50%', top: '-250%' });
  });
  it('one coming out over the ring has room for their head: the circle\'s bottom is the box\'s', () => {
    const box = squareOf({ ...CROP, open: true });
    expect(box.width).toBe('75.76%');
    expect(parseFloat(box.top) + parseFloat(box.height)).toBeCloseTo(100, 1);
    expect(squareOf({ ...CROP, open: true, line: -1.4 }).width).toBe('100%');
    // As far up as CROP.EXE shows: half its canvas and half the circle, which is 0.612 of it.
    expect(100 / parseFloat(box.width)).toBeGreaterThanOrEqual((0.5 + 0.306) / 0.612);
  });
});

it('CROP.EXE opens beside the portrait, on the screen', () => {
  expect(besidePortrait({ x: 100, y: 60 }, 1366)).toEqual({ x: 315, y: 100 });
  expect(besidePortrait({ x: 700, y: 60 }, 1366).x).toBe(776);
  expect(besidePortrait({ x: 20, y: 60 }, 400).x).toBe(0);
});
