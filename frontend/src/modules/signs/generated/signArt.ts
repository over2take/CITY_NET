import type { SignedBuilding, PlacedSign } from './placeSigns';
import { CELLS, type CellKind } from './sheet';

// SIGN_ART: the GM's own pictures in place of the app's (2026-12-26). The server keeps one for each sign that has one, for every map
// (backend/signArt.js), and the browser of whoever picked it cuts it to its sign, so nobody else ever loads a big file.

/** The signs with a picture of their own. Names over doors are words, so they aren't here. */
export type ArtKind = Extract<CellKind, 'banner' | 'screen' | 'poster' | 'blade' | 'corp' | 'neon' | 'shop'>;
export type Fit = 'zoom' | 'fill' | 'tile' | 'whole';
export interface SignArt {
  kind: ArtKind; cell: number;
  /** The picture cut to its sign. */
  url: string;
  /** The picture as it was picked. Only the GM is told. */
  original?: string;
  fit: Fit;
  /** How many are side by side when it is repeated. */
  across: number;
  /** The color of the light around it. */
  light: string;
}
export interface ArtPlace { kind: ArtKind; cell: number }
export const artKey = ({ kind, cell }: { kind: string; cell: number }) => `${kind}:${cell}`;

const all = (kind: ArtKind): ArtPlace[] => Array.from({ length: CELLS[kind].count }, (_, cell) => ({ kind, cell }));
/** The tabs of SIGN_ART.EXE. */
export const ART_TABS: { name: string; one: string; places: ArtPlace[] }[] = [
  { name: 'BANNERS', one: 'BANNER', places: all('banner') },
  { name: 'SCREENS', one: 'SCREEN', places: all('screen') },
  { name: 'POSTERS', one: 'POSTER', places: all('poster') },
  { name: 'TALL', one: 'TALL SIGN', places: [...all('blade'), ...all('corp')] },
  { name: 'NEON', one: 'NEON SIGN', places: all('neon') },
  { name: 'SHOPS', one: 'SHOP SIGN', places: all('shop') },
];

export const FITS: { fit: Fit; name: string; says: string }[] = [
  { fit: 'zoom', name: 'ZOOM TO FIT', says: 'FILLS THE SIGN AND KEEPS ITS SHAPE. WHAT STICKS OUT IS CUT OFF.' },
  { fit: 'fill', name: 'FILL', says: 'STRETCHED TO FILL THE SIGN. NOTHING IS CUT OFF.' },
  { fit: 'tile', name: 'TILE', says: 'REPEATED OVER THE SIGN.' },
  { fit: 'whole', name: 'WHOLE PICTURE', says: 'ALL OF IT SHOWS, WITH ITS OWN COLORS AROUND IT.' },
];
export const MOST_ACROSS = 6;

interface Size { width: number; height: number }
export interface Rect extends Size { x: number; y: number }

/** Where a picture goes on its sign, once or many times. For WHOLE PICTURE the first one is what shows around it. */
export function fitted(picture: Size, sign: Size, fit: Fit, across: number): Rect[] {
  const middle = (k: number): Rect => ({ x: (sign.width - picture.width * k) / 2, y: (sign.height - picture.height * k) / 2, width: picture.width * k, height: picture.height * k });
  const wide = sign.width / picture.width, high = sign.height / picture.height;
  if (fit === 'fill') return [{ x: 0, y: 0, ...sign }];
  if (fit === 'whole') return [middle(Math.max(wide, high)), middle(Math.min(wide, high))];
  if (fit === 'zoom') return [middle(Math.max(wide, high))];
  // One row is in the middle, and the rest go up and down from it.
  const width = sign.width / across, height = width * picture.height / picture.width, rows = Math.ceil(Math.max(0, sign.height / height - 1) / 2);
  return Array.from({ length: rows * 2 + 1 }, (_, row) => Array.from({ length: across }, (_, column) => ({ x: column * width, y: (sign.height - height) / 2 + (row - rows) * height, width, height }))).flat();
}

type Point = [x: number, y: number, z: number];
/** Whether a building stands between two points. */
function blocked(buildings: SignedBuilding[], from: Point, to: Point): boolean {
  const way = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  return buildings.some(b => b.parts.some(p => {
    const c = Math.cos(p.rotation), s = Math.sin(p.rotation), dx = from[0] - p.x, dz = from[2] - p.z;
    let start = 0, end = 1;
    for (const [at, move, least, most] of [[dx * c - dz * s, way[0] * c - way[2] * s, -p.width / 2, p.width / 2], [from[1], way[1], p.y, p.y + p.height], [dx * s + dz * c, way[0] * s + way[2] * c, -p.depth / 2, p.depth / 2]]) {
      if (Math.abs(move) < 1e-9) { if (at < least || at > most) return false; continue; }
      const a = (least - at) / move, b = (most - at) / move;
      start = Math.max(start, Math.min(a, b));
      end = Math.min(end, Math.max(a, b));
    }
    return start < end;
  }));
}

/** Where to stand to see a sign with this picture: before the biggest that nothing is in the way of. Null when this city has none. */
export function standBefore({ kind, cell }: ArtPlace, signs: PlacedSign[], buildings: SignedBuilding[], aspect = 1.6): { from: Point; pos: Point } | null {
  const shown = signs.filter(s => s.kind === kind && s.cell === cell).sort((a, b) => b.width * b.height - a.width * a.height).slice(0, 30);
  // Far enough to see all of it if there is such a place, and closer only when there isn't.
  for (const near of [1, .7]) for (const s of shown) {
    const far = Math.max(s.height * 1.25, s.width * 1.5, 6) * Math.max(1, 1.3 / aspect) * near;
    for (const turn of [.35, -.35, .1, .7, -.7]) {
      const from: Point = [s.x + Math.sin(s.yaw + turn) * far, Math.max(2.2, s.y - s.height * .28), s.z + Math.cos(s.yaw + turn) * far];
      if (!blocked(buildings, from, [s.x + Math.sin(s.yaw) * .8, s.y, s.z + Math.cos(s.yaw) * .8])) return { from, pos: [s.x, s.y, s.z] };
    }
  }
  const s = shown[0];
  return s ? { from: [s.x + Math.sin(s.yaw) * 6, s.y, s.z + Math.cos(s.yaw) * 6], pos: [s.x, s.y, s.z] } : null;
}
