import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asFile, cutPicture, keepPicture, type Picture } from '../cutPicture';
import { CELLS } from '../sheet';

/** What was drawn, on which size of canvas. A test has no real canvas: how it looks is checked in a browser. */
let drawn: { on: string; at: number[] }[], shades: string[], color: number[];
const picture = (width: number, height: number) => ({ width, height }) as unknown as Picture;
beforeEach(() => {
  drawn = [];
  shades = [];
  color = [40, 80, 20, 255];
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    return { drawImage: (_: unknown, ...at: number[]) => drawn.push({ on: `${this.width}x${this.height}`, at: at.map(v => Math.round(v * 10) / 10 + 0) }), fillRect: () => shades.push(`${this.width}x${this.height}`), getImageData: () => ({ data: color }) } as never;
  });
});
afterEach(() => vi.restoreAllMocks());
const BANNER = `${CELLS.banner.width}x${CELLS.banner.height}`, place = { kind: 'banner', cell: 3 } as const;

describe('cutting a picture to its sign', () => {
  it('the size of the sign, and the light in its color as bright as it goes', () => {
    const { canvas, light } = cutPicture(picture(448, 1008), place, 'zoom', 2);
    expect([canvas.width, canvas.height]).toEqual([CELLS.banner.width, CELLS.banner.height]);
    expect(drawn).toEqual([{ on: BANNER, at: [0, 0, 448, 1008] }, { on: '1x1', at: [0, 0, 1, 1] }]);
    expect(light).toBe('#80ff40');
    color = [0, 0, 0, 0];
    expect(cutPicture(picture(448, 1008), place, 'zoom', 2).light).toBe('#ffffff');
  });
  it('WHOLE PICTURE: its colors blurred and darker behind it, then all of it', () => {
    cutPicture(picture(100, 100), place, 'whole', 2);
    expect(drawn.map(d => d.on)).toEqual(['12x27', BANNER, BANNER, '1x1']);
    expect(drawn[1].at).toEqual([0, 0, 448, 1008]);
    expect(drawn[2].at).toEqual([0, 280, 448, 448]);
    expect(shades).toEqual([BANNER]);
  });
  it('TILE: a hair wider, so no line shows between two', () => {
    cutPicture(picture(448, 1008), place, 'tile', 2);
    expect(drawn.slice(0, 2).map(d => d.at)).toEqual([[0, -252, 224.5, 504.5], [224, -252, 224.5, 504.5]]);
  });
});

describe('keeping it as it was picked', () => {
  it('a big one is made smaller, a small one stays, and a very thin one keeps a side', () => {
    expect([[4096, 1024], [300, 200], [9000, 1]].map(([w, h]) => { const c = keepPicture(picture(w, h)); return [c.width, c.height]; })).toEqual([[2048, 512], [300, 200], [2048, 1]]);
  });
  it('as a file, or an error when the browser can\'t', async () => {
    const canvas = document.createElement('canvas'), blob = new Blob(['x']);
    canvas.toBlob = (done, type) => done(type === 'image/webp' ? blob : null);
    await expect(asFile(canvas)).resolves.toBe(blob);
    canvas.toBlob = done => done(null);
    await expect(asFile(canvas)).rejects.toThrow();
  });
});
