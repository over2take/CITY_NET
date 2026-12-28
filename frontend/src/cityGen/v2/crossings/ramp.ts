import { elevationAt, RAMP_TAPER, type OverpassPoint } from '../../../utils/overpassHelpers';
import type { Obstacle, OverpassSpec, RoadSegment } from '../../types';
import { segmentCrossing, submergedSpans, type Polygon } from '../../water';
import { apart, cornersOf, footprintOf, standingOn } from './clearance';

type Point = { x: number; z: number };

/** A raised road as a ramp sees it. */
export interface RaisedRoad {
  /** The ground under it, as wide as its deck. */
  strip: RoadSegment & { width: number };
  height: number;
  /** Along it, the stretch over land that the ramp stays beside, and the part at its full height. */
  land: [number, number];
  level: [number, number];
}

interface RampProfile {
  width: number;
  /** From the middle of the raised road to the middle of its ramp where that meets the street. */
  out: number;
  /** The least there is from the middle of the street to where the ramp leaves the ground, and the most. */
  foot: [number, number];
  maxGrade: number;
  /** A street passes under it only where it is at least this high. */
  headroom: number;
  sidewalk: number;
}

/** What a ramp has to stay clear of. */
interface RampSurroundings {
  /** Streets that can't be moved. The one it comes down to is no hindrance. */
  streets: RoadSegment[];
  buildings: Obstacle[];
  /** Its low end stands on land. Higher up it may pass over water, as its road does. */
  water: Polygon[];
  /** Where nothing of it may be. */
  outside: Polygon[];
}

/** A ramp between a raised road and a street that passes under it, one lane and one way. */
export interface Ramp {
  /** From the raised road down to the street. */
  deck: OverpassSpec;
  /** From the middle of the street to where it leaves the ground. */
  link: RoadSegment;
  /** The ground under it, from there to where a street can pass below. */
  low: RoadSegment;
  /** All of its ground, from the street to where it starts to part from its road. */
  ground: RoadSegment;
}

/** How long a road takes to come down on one eased slope, and how far from its foot a street can pass under it. */
export function descent(height: number, maxGrade: number, headroom: number) {
  const ramp = 1.5 * (height + .2) / maxGrade;
  let climb = 0;
  while (elevationAt(climb, 2 * ramp, height, ramp, false, false, ramp, ramp, true) < headroom) climb += .5;
  return { ramp, climb };
}

/** A row of streets side by side, one of them with ramps. Those beside it move to where the ramps are high enough to pass under, but no nearer than `least` to the
 * next, and none leaves the `room` they have. The first and the last stay. A ramp without room for that is left out. */
export function makeWay(streets: readonly number[], at: number, ramps: Ramp[], [from, to]: [number, number], least: number, margin: number) {
  const moved = [...streets];
  const kept = ramps.filter(({ low }) => {
    const way = low.x2 > low.x1 ? 1 : -1, next = at + way, x = Math[way > 0 ? 'max' : 'min'](...cornersOf(low).map(p => p.x)) + way * margin;
    if ((moved[next] - x) * way >= 0) return true;
    if (next === 0 || next === streets.length - 1 || x < from || x > to || (moved[next + way] - x) * way < least) return false;
    moved[next] = x;
    return true;
  });
  return { streets: moved, ramps: kept };
}

/** How far the outer edge of a ramp is from the middle of a road that runs east to west, at each place along that. `ground` starts at the street. */
export function rampEdge({ x1, z1, x2, z2, width = 0 }: RoadSegment, road: (x: number) => number) {
  const grade = (z2 - z1) / (x2 - x1), side = Math.sign(z1 - road(x1)), half = width / 2 * Math.hypot(1, grade);
  return (x: number) => side * (z1 + grade * (x - x1) - road(x)) + half;
}

const at = (p: Point, d: Point, s: number): Point => ({ x: p.x + d.x * s, z: p.z + d.z * s });
const piece = (p: Point, q: Point, width: number): RoadSegment => ({ x1: p.x, z1: p.z, x2: q.x, z2: q.z, width });

/** Whether any of a piece of road is in one of these areas, by its middle and its two sides. */
const covered = (r: RoadSegment, areas: Polygon[], margin: number) => {
  const long = Math.hypot(r.x2 - r.x1, r.z2 - r.z1), x = (r.z1 - r.z2) / long, z = (r.x2 - r.x1) / long, half = (r.width ?? 4) / 2 + margin;
  return [-half, 0, half].some(side => submergedSpans(areas, { x1: r.x1 + x * side, z1: r.z1 + z * side, x2: r.x2 + x * side, z2: r.z2 + z * side }).length);
};

/** One ramp, or nothing if it doesn't fit. It leaves its road on the given side, 1 for the right as the road runs, and lies before the street or, with
 * `way` 1, after it. The ramps on both sides of the street meet it at one place, so together they make a crossing there. */
export function planRamp({ strip, height, land, level }: RaisedRoad, street: RoadSegment, side: 1 | -1, way: 1 | -1,
  { width, out, foot, maxGrade, headroom, sidewalk }: RampProfile, { streets, buildings, water, outside }: RampSurroundings): Ramp | undefined {
  const cross = segmentCrossing(strip, street);
  if (!cross) return;
  const length = Math.hypot(strip.x2 - strip.x1, strip.z2 - strip.z1), run = Math.hypot(street.x2 - street.x1, street.z2 - street.z1);
  const along = { x: way * (strip.x2 - strip.x1) / length, z: way * (strip.z2 - strip.z1) / length };
  const place = (p: Point) => way * ((p.x - strip.x1) * along.x + (p.z - strip.z1) * along.z), between = (s: number, [low, high]: [number, number]) => s >= low && s <= high;
  if (!between(place(cross), land)) return;
  const away = { x: -side * way * along.z, z: side * way * along.x };
  const down = { x: (street.x2 - street.x1) / run, z: (street.z2 - street.z1) / run };
  // The place on the street, with some of it left on both sides.
  const mouth = at(cross, down, out / (down.x * away.x + down.z * away.z)), room = width / 2 + sidewalk;
  const from = (mouth.x - street.x1) * down.x + (mouth.z - street.z1) * down.z;
  if (from < room || from > run - room) return;

  const { ramp, climb } = descent(height, maxGrade, headroom), under = footprintOf(street, sidewalk);
  const others = streets.map(r => footprintOf(r, sidewalk)), standing = buildings.map(standingOn);
  for (let s = foot[0]; s <= foot[1]; s += .5) {
    // Straight from there to the edge of its road, where it is as high as that.
    const long = s + ramp, gap = out - strip.width / 2, turn = Math.asin(gap / Math.hypot(long, width / 2)) - Math.atan2(width / 2, long);
    const dir = { x: along.x * Math.cos(turn) - away.x * Math.sin(turn), z: along.z * Math.cos(turn) - away.z * Math.sin(turn) };
    const start = at(mouth, dir, s), top = at(mouth, dir, long), low = piece(start, at(start, dir, climb), width);
    const link = piece(mouth, start, width), ground = piece(mouth, at(top, dir, RAMP_TAPER), width);
    // It parts from its road only where that is level, and not on a bridge.
    const parts = place(top) + way * (RAMP_TAPER + width / 2);
    if (!between(parts, level) || !between(parts, land) || !apart(footprintOf(low, 0), under)) continue;
    if ([link, low].some(r => others.some(o => !apart(footprintOf(r, 0), o)) || covered(r, water, sidewalk))) continue;
    if (covered(ground, outside, 0) || standing.some(o => !apart(footprintOf(ground, 1), o))) continue;
    const points: OverpassPoint[] = [{ ...top, eased: true, look: { style: 'plain', sky: 0, banks: [0, ramp], walk: false, lanes: 1 } }, start];
    return { link, low, ground, deck: { points, width, height, pillar_spacing: 20, ramp_length: ramp, ramp_length_start: 0, ramp_length_end: ramp } };
  }
}
