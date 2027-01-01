import type { Cell } from './sheet';

// The names people gave their buildings, in lights over the doors. The shared image can't have them, so they go on a small one of their own,
// made when a map with names is drawn.

/** The names' image is this wide, and at most as high. */
export const NAMES_SIZE = 2048;

export interface NameSheet { width: number; height: number; cells: Map<string, Cell> }

/** A place for each name, four times as wide as high. The more names there are, the smaller they get, so the image never grows. */
export function nameCells(names: string[]): NameSheet {
  const all = [...new Set(names)];
  let width = 512;
  while (width > 64 && all.length > (NAMES_SIZE / width) * (NAMES_SIZE / (width / 4))) width /= 2;
  const height = width / 4, across = NAMES_SIZE / width, most = across * (NAMES_SIZE / height);
  const cells = new Map(all.slice(0, most).map((name, i) => [name, { x: (i % across) * width, y: Math.floor(i / across) * height, width, height }]));
  return { width: NAMES_SIZE, height: Math.max(height, Math.ceil(cells.size / across) * height), cells };
}

/** A long name goes on two lines, broken at the space nearest its middle. */
export function nameLines(name: string): string[] {
  const middle = name.length / 2, spaces = [...name.matchAll(/ /g)].map(m => m.index);
  if (name.length <= 14 || !spaces.length) return [name];
  const at = spaces.reduce((best, i) => (Math.abs(i - middle) < Math.abs(best - middle) ? i : best));
  return [name.slice(0, at), name.slice(at + 1)];
}

/** The names drawn in white, as on the shared image: their color comes on the map. */
export function drawNames({ width, height, cells }: NameSheet): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  g.fillStyle = g.shadowColor = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const [name, cell] of cells) {
    const lines = nameLines(name.toUpperCase()), room = cell.width * .92, high = cell.height * (lines.length > 1 ? .4 : .72);
    const font = (size: number) => `${size}px "Arial Black", Impact, sans-serif`;
    g.font = font(high);
    const size = high * Math.min(1, room / Math.max(1, ...lines.map(line => g.measureText(line).width)));
    g.save();
    g.beginPath();
    g.rect(cell.x, cell.y, cell.width, cell.height);
    g.clip();
    g.font = font(size);
    g.shadowBlur = cell.height * .09;
    // Twice, so the light around the letters is strong enough to see.
    for (let i = 0; i < 2; i++) lines.forEach((line, k) => g.fillText(line, cell.x + cell.width / 2, cell.y + cell.height * (lines.length > 1 ? .28 + k * .46 : .5)));
    g.restore();
  }
  return canvas;
}
