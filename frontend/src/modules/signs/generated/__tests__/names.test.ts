import { describe, expect, it, vi } from 'vitest';
import { drawNames, nameCells, nameLines, NAMES_SIZE } from '../names';

describe('the image with the buildings\' names', () => {
  it('has each name once, and is only as high as it needs to be', () => {
    const { cells, width, height } = nameCells(['A', 'B', 'A', 'C', 'D', 'E']);
    expect([...cells.keys()]).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect([width, height]).toEqual([2048, 256]);
    expect(cells.get('E')).toEqual({ x: 0, y: 128, width: 512, height: 128 });
  });

  it.each([64, 65, 256, 257, 1024, 1025, 6000])('%i names fit without overlapping', count => {
    const { cells, height } = nameCells(Array.from({ length: count }, (_, i) => `N${i}`)), at = new Set([...cells.values()].map(c => `${c.x},${c.y}`));
    expect(cells.size).toBe(Math.min(count, 4096));
    expect(at.size).toBe(cells.size);
    expect(height).toBeLessThanOrEqual(NAMES_SIZE);
    for (const c of cells.values()) expect(c.x + c.width <= NAMES_SIZE && c.y + c.height <= height && c.width === 4 * c.height).toBe(true);
  });

  it('a long name goes on two lines, at the space nearest its middle', () => {
    expect(nameLines('THE AFTERGLOW')).toEqual(['THE AFTERGLOW']);
    expect(nameLines('VIC\'S ARMS AND AMMUNITION')).toEqual(['VIC\'S ARMS AND', 'AMMUNITION']);
    expect(nameLines('SUPERCALIFRAGILISTIC')).toEqual(['SUPERCALIFRAGILISTIC']);
  });

  it('draws them in capitals, no wider than their place', () => {
    const drawn: { text: string; size: number }[] = [], size = () => parseFloat(pen.font);
    const pen = { font: '', measureText: (text: string) => ({ width: text.length * size() }), fillText: (text: string) => { drawn.push({ text, size: size() }); }, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {} };
    const get = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(pen as never);
    const canvas = drawNames(nameCells(['Zed', 'The Long Goodbye', 'Slaughterhouse']));
    get.mockRestore();
    expect([canvas.width, canvas.height]).toEqual([2048, 128]);
    expect([...new Set(drawn.map(d => d.text))]).toEqual(['ZED', 'THE LONG', 'GOODBYE', 'SLAUGHTERHOUSE']);
    for (const { text, size: s } of drawn) expect(text.length * s).toBeLessThanOrEqual(512 * .92 + .01);
  });
});
