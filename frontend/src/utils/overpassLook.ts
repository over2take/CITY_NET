import { courseOf } from './deckCourse';
import { deckAt, mapDecks, taperDecks } from './decks';
import { SIDEWALK_WIDTH } from './junctions';
import { DECK_THICKNESS, parseOverpassPoints, pointToSegmentDist, type OverpassRow } from './overpassHelpers';
import type { RoadSegment } from './roadHelpers';

// An overpass of City Gen 2.0: its lanes, and where its legs and lamps stand. For as many lanes as it's given, straight or around a bend.

type Station = { x: number; y: number; z: number };

/** The low wall between the two directions. */
export const BARRIER = { wide: .4, tall: .85 };
/** A leg is square, and two of them stand under the road, this far out toward its edges if no street runs along below. A single lane needs only one. */
export const LEG = { size: 1.3, out: .72 };
/** From one pair of legs or one lamp to the next. */
const LEG_GAP = 20, LAMP_GAP = 52;
/** No legs or lamps where the road is lower than this. Under it are its solid ends. */
const LEG_FROM = 4.5, LAMP_FROM = 2.4;
export const LAMP_TALL = 6.4;

/** How much of the walls along a raised road stands where its top is this high: none at the street, all of it a little way up. */
export const risen = (top: number) => Math.max(0, Math.min(1, (top - .35) / 1.3));

/** The width of one lane. */
export const laneWidth = (width: number, lanes: number) => (width - BARRIER.wide) / lanes;
/** How far from the middle the lines between the lanes of one direction are. */
export const laneLines = (width: number, lanes: number) =>
  Array.from({ length: Math.max(0, lanes / 2 - 1) }, (_, i) => BARRIER.wide / 2 + laneWidth(width, lanes) * (i + 1));
/** How far from the middle a car keeps. `slot` is 0, 1 or 2, from the inside out: cars know three places on any street. */
export const laneCenter = (width: number, lanes: number, slot: number) =>
  BARRIER.wide / 2 + laneWidth(width, lanes) * (Math.round(slot * (lanes / 2 - 1) / 2) + .5);
/** How far a lamp reaches to each side: over the middle of the lanes on that side. */
export const lampReach = (width: number) => (width + BARRIER.wide) / 4;

const along = (path: Station[]) => {
  const { length, places, at, on, seen } = courseOf(path);
  /** The top of the road there. */
  return { length, places, at, seen, top: (s: number) => on(s).y + DECK_THICKNESS / 2 };
};

/** Where the legs of a raised road stand: how far out from its middle on both sides, and the places along it. */
export interface Legs { side: number; at: number[] }

/** The tops of other raised roads, and of where ramps widen beside them, each this much wider than it is. */
const around = (others: OverpassRow[], margin: number) => [...others.map(o => mapDecks([{ ...o, width: o.width + 2 * margin }])), taperDecks(others, margin)];

/** Where a pair of legs stands along the deck. From the middle out, each as near as the last one lets it: so the first stand on both
 * sides of the street that passes under it, at the edge of its sidewalk. None in a street, on a sidewalk or down through a lower road.
 * A street that runs along under it stays open: they stand on both sides of that one, at the edges of its sidewalk. A ramp has one leg at each place. */
export function overpassLegs(path: Station[], width: number, streets: RoadSegment[], others: OverpassRow[], lanes?: number): Legs {
  const { length, places, top, at, seen } = along(path), middle = length / 2, legs: number[] = [];
  const corner = LEG.size * Math.SQRT1_2, below = around(others, corner), half = (r: RoadSegment) => (r.width ?? 4) / 2 + SIDEWALK_WIDTH;
  let side = lanes === 1 ? 0 : width / 2 * LEG.out;
  const [west, east, north, south] = [Math.min(...path.map(p => p.x)), Math.max(...path.map(p => p.x)), Math.min(...path.map(p => p.z)), Math.max(...path.map(p => p.z))];
  /** Those far from the whole road can't be in its way. A map has thousands. */
  const by = (r: RoadSegment, far = width + half(r) + 10) => Math.max(r.x1, r.x2) > west - far && Math.min(r.x1, r.x2) < east + far && Math.max(r.z1, r.z2) > north - far && Math.min(r.z1, r.z2) < south + far;
  const across = streets.filter(r => by(r)).filter(r => {
    const a = seen(r.x1, r.z1), b = seen(r.x2, r.z2), run = Math.abs(b.s - a.s), out = Math.max(Math.abs(a.side), Math.abs(b.side));
    const under = Math.min(length, Math.max(a.s, b.s)) - Math.max(0, Math.min(a.s, b.s));
    if (under < .5 || out + (r.width ?? 4) / 2 > width / 2 || Math.abs(b.side - a.side) > run * .1) return true;
    side = Math.max(side, out + half(r) + LEG.size / 2);
    return false;
  });
  /** Whether the road itself passes there on its way up or down, lower than at `s`: a loop goes over its own ramp. */
  const own = (s: number, x: number, z: number) => path.some((p, i) =>
    Math.abs(places[i] - s) > width * 1.5 + 4 && p.y < top(s) - DECK_THICKNESS / 2 - .05 && Math.hypot(p.x - x, p.z - z) < width / 2 + corner + 1.5);
  const free = (s: number) => [-1, 1].every(way => {
    const { x, z } = at(s, way * side);
    return !own(s, x, z) && across.every(r => pointToSegmentDist(x, z, r.x1, r.z1, r.x2, r.z2) >= half(r) + corner)
      && below.every(road => (deckAt(road, x, z) ?? Infinity) > top(s));
  });
  for (const way of [-1, 1]) {
    let last = legs.includes(middle) ? 0 : -LEG_GAP;
    for (let out = 0; out < middle && top(middle + way * out) >= LEG_FROM; out += .25) {
      if (out - last < LEG_GAP || !free(middle + way * out)) continue;
      legs.push(middle + way * out);
      last = out;
    }
    // An end up in the air rests on a last pair as near to it as one can stand.
    if (top(middle + way * middle) < LEG_FROM) continue;
    const least = Math.max(0, last + LEG_GAP / 2);
    let end = middle - LEG.size;
    while (end >= least && !free(middle + way * end)) end -= .25;
    if (end >= least) legs.push(middle + way * end);
  }
  return { side, at: legs.sort((a, b) => a - b) };
}

/** Whether another raised road goes on from its start and from its end, as high as it is there. */
export const goesOn = (path: Station[], others: OverpassRow[]) => [path[0], path[path.length - 1]].map(p => others.some(o =>
  Math.abs(o.height - p.y) < .01 && parseOverpassPoints(o.points).some(q => Math.hypot(q.x - p.x, q.z - p.z) < .01)));

/** Where a lamp stands along the deck, on the wall in its middle: evenly spread, about LAMP_GAP apart, so they go on evenly where one road goes on into the next. None that would stick up into another road passing over it. */
export function overpassLamps(path: Station[], width: number, others: OverpassRow[]): number[] {
  const { length, top, at } = along(path), above = around(others, lampReach(width) + .5), count = Math.max(1, Math.round(length / LAMP_GAP));
  return Array.from({ length: count }, (_, i) => length * (i + .5) / count).filter(s => {
    const { x, z } = at(s, 0);
    return top(s) >= LAMP_FROM && above.every(road => (deckAt(road, x, z) ?? -Infinity) < top(s));
  });
}

/** Those of its lamps that no gate or tower of a bridge stands in the way of. */
export const standing = (lamps: number[], { feet, depth }: { feet: number[]; depth: number }) => lamps.filter(s => feet.every(foot => Math.abs(foot - s) >= depth + 1));
