import type { Block } from '../../types';
import { areaOf } from '../sites/blockGround';

export type Point = Pick<Block, 'x' | 'z'>;
/** A side runs from its point to the next one in the ring. */
export interface Side extends Point {
  /** 0 along the middle of a river, where no street runs. */
  width: number;
  /** Which cut made it. Both sides of a cut carry the same number. The edge of the city has none. */
  seam?: number;
}

export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);
/** Turned the way a part on the map is, whose rotation runs counterclockwise from above. */
export const turn = ({ x, z }: Point, angle: number): Point => {
  const c = Math.cos(angle), s = Math.sin(angle);
  return { x: x * c + z * s, z: z * c - x * s };
};
export const heading = (a: Point, b: Point) => Math.atan2(a.z - b.z, b.x - a.x);
/** A grid looks the same after a quarter turn, so every grid's angle is within an eighth of a turn. */
export const gridAngle = (angle: number) => angle - Math.round(angle / (Math.PI / 2)) * Math.PI / 2;
export const gridsApart = (a: number, b: number) => Math.abs(gridAngle(a - b));

export const sidesOf = <T extends Point>(ring: T[]) => ring.map((from, i) => ({ from, to: ring[(i + 1) % ring.length] }));
export const size = (ring: Point[]) => Math.abs(areaOf(ring));

export function middleOf(ring: Point[]): Point {
  let sum = 0, x = 0, z = 0;
  for (const { from, to } of sidesOf(ring)) {
    const part = from.x * to.z - to.x * from.z;
    sum += part;
    x += (from.x + to.x) * part;
    z += (from.z + to.z) * part;
  }
  return { x: x / (3 * sum), z: z / (3 * sum) };
}

/** The line that runs along the points, through the middle of them. */
export function lineAlong(points: Point[]): { at: Point; along: Point } {
  const at = { x: 0, z: 0 };
  for (const p of points) { at.x += p.x / points.length; at.z += p.z / points.length; }
  let xx = 0, zz = 0, xz = 0;
  for (const p of points) {
    const x = p.x - at.x, z = p.z - at.z;
    xx += x * x; zz += z * z; xz += x * z;
  }
  const angle = Math.atan2(2 * xz, xx - zz) / 2;
  return { at, along: { x: Math.cos(angle), z: Math.sin(angle) } };
}

/** How far along a direction the points reach, from the first to the last. */
export function spread(points: Point[], along: Point) {
  const places = points.map(p => p.x * along.x + p.z * along.z);
  return Math.max(...places) - Math.min(...places);
}

export interface Line { at: Point; along: Point }
/** Which side of a line a point is on, and how far from it. */
export const beside = ({ at, along }: Line, p: Point) => (p.x - at.x) * along.z - (p.z - at.z) * along.x;

/** The two parts of a ring on either side of a line, and where the line enters and leaves it. Only a ring without
 * inward corners is cut, and every part of one has none either. */
export function cutRing(ring: Side[], line: Line, seam: Required<Pick<Side, 'width' | 'seam'>>) {
  const left: Side[] = [], right: Side[] = [], ends: Point[] = [];
  for (const { from, to } of sidesOf(ring)) {
    const a = beside(line, from), b = beside(line, to), here = a >= 0;
    (here ? left : right).push(from);
    if (here === b >= 0) continue;
    const share = a / (a - b), corner = { x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share };
    ends.push(corner);
    // The new side starts here for the part this ring leaves. For the other, the old side goes on.
    (here ? left : right).push({ ...corner, ...seam });
    (here ? right : left).push({ ...from, ...corner });
  }
  return ends.length === 2 ? { parts: [left, right] as const, ends: ends as [Point, Point] } : undefined;
}
