// Where each generated sign's picture is on the one image they all share, public/signs/sheet.webp. The pictures are the ones the owner picked
// (2026-12-25). They are drawn ahead of time, so everyone sees the same ones whatever fonts their computer has.

export const SHEET = { url: '/signs/sheet.webp', width: 4096, height: 4096 };

export interface Cell { x: number; y: number; width: number; height: number }
interface Row extends Cell { across: number; count: number; /** How high a sign is for a width of 1. */ long: number }
const row = (x: number, y: number, width: number, height: number, across: number, count: number): Row => ({ x, y, width, height, across, count, long: height / width });

export const CELLS = {
  /** Up the side of a tall building. The last ten are NASA's travel posters, "Courtesy NASA/JPL-Caltech". */
  banner: row(0, 0, 448, 1008, 9, 14),
  screen: row(0, 2016, 768, 512, 3, 3),
  /** The seven shop signs a GM can also place by hand. */
  shop: row(2304, 2016, 256, 192, 7, 7),
  /** Out from a corner, read from along the street: a word, or a company. */
  blade: row(0, 2528, 128, 768, 8, 8),
  corp: row(1024, 2528, 128, 768, 8, 8),
  poster: row(2048, 2528, 256, 384, 8, 13),
  /** White on the image, these get their color on the map. */
  neon: row(0, 3296, 512, 256, 8, 16),
  door: row(0, 3808, 512, 128, 8, 16),
  /** Lines of light are drawn without a picture, so this is all white, and a soft round light. */
  line: row(2312, 2224, 48, 48, 1, 1),
  halo: row(2400, 2224, 124, 124, 1, 1),
};
export type CellKind = keyof typeof CELLS;

export function cellOf(kind: CellKind, index: number): Cell {
  const { x, y, width, height, across } = CELLS[kind];
  return { x: x + (index % across) * width, y: y + Math.floor(index / across) * height, width, height };
}

/** The color of the light around each banner, from its own strongest colors. */
export const BANNER_LIGHT = ['#7ce9ff', '#ff9e37', '#ff8281', '#33ffe4', '#a8a8ff', '#a8b5ff', '#ff5c79', '#ffc53b', '#ffa49e', '#ff5b3c', '#ffca9f', '#ff8d6b', '#f2ffd1', '#ffe2cb'];
/** The neon colors, the same in every theme. */
export const NEON = ['#ff2d78', '#5df2ff', '#ffcf3f', '#a4ff4f', '#ff7a2e', '#7d5dff', '#28ffd6'];
