import type { OverpassRow } from '../../../utils/overpassHelpers';
import { inWater, linksOf, planShape, shapeCrossings, type Building, type Crossing, type Plan, type Shape, type ShapeMap, type ShapeRoad } from '../../../utils/rampShapes';
import { stageRng } from '../../rng';
import type { Obstacle, OverpassSpec, RoadSegment } from '../../types';
import type { Polygon } from '../../water';
import { trimTails } from './cutStreets';
import { groundUnder } from './curvedHighway';

type Point = { x: number; z: number };

interface InterchangeInput {
  /** The shapes the GM ticked. */
  shapes: readonly Shape[];
  seed: number;
  /** The streets as they will be, which make way for a ramp where they have to. */
  streets: RoadSegment[];
  /** Those that can't: what leads to a highway or a bridge, and all that was there before. */
  firm: RoadSegment[];
  /** The highway, in one piece or more, each with its look. */
  highway: OverpassSpec[];
  /** Every other raised road. */
  bridges: OverpassSpec[];
  locations: Obstacle[];
  water: Polygon[];
  /** Whether a place is inside the city. */
  inside: (p: Point) => boolean;
  /** The least there is between the ramps of two shapes. */
  apart: number;
}

/** Why a shape that was ticked is nowhere: there is no place for one, no room at any, or others got them. */
export type Missing = 'place' | 'room' | 'taken';
export interface Interchanges {
  decks: OverpassSpec[];
  streets: RoadSegment[];
  /** The ground under the ramps, and inside their loops. */
  ground: RoadSegment[];
  loops: Loop[];
  placed: { shape: Shape; at: Point }[];
  missing: Partial<Record<Shape, Missing>>;
}
export interface Loop extends Point { r: number }

const gap = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);

/** The middle of a ramp that goes most of the way around, and the room inside it. */
export function loopOf(path: readonly Point[], half: number): Loop | undefined {
  let turned = 0;
  const arc: Point[] = [];
  for (let i = 1; i < path.length - 1; i++) {
    const [p, q, r] = [path[i - 1], path[i], path[i + 1]], a = Math.atan2(q.z - p.z, q.x - p.x), b = Math.atan2(r.z - q.z, r.x - q.x);
    const turn = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    turned += turn;
    if (Math.abs(turn) > .035 * (gap(q, r) || 1)) arc.push(q);
  }
  if (Math.abs(turned) < 3.6 || arc.length < 6) return;
  // Halfway between the sides of the part that bends.
  const [x, z] = (['x', 'z'] as const).map(axis => (Math.min(...arc.map(p => p[axis])) + Math.max(...arc.map(p => p[axis]))) / 2);
  return { x, z, r: Math.min(...path.map(p => gap(p, { x, z }))) - half - .8 };
}

/** A round piece of ground, near enough, as straight ones. */
const roundGround = ({ x, z, r }: Loop): RoadSegment[] => [.4, .8, 1.2].map(a => ({ x1: x - r * Math.cos(a), z1: z, x2: x + r * Math.cos(a), z2: z, width: 2 * r * Math.sin(a) }));

/** Ramps between a highway and the streets it passes over or that end at it, in the shapes that are ticked: as many as there is room for, at the widest streets
 * first and never two right beside each other. Which one goes where is by the seed, in a stream of its own. */
export function planInterchanges({ shapes, seed, streets, firm, highway, bridges, locations, water, inside, apart }: InterchangeInput): Interchanges {
  const rows = [...highway, ...bridges].map((deck, i) => ({ ...deck, id: i + 1 }) as OverpassRow), rng = stageRng(seed, 'ramps');
  const buildings = locations.map((o, i) => ({ ...o, id: i + 1, parent_id: null, height: Number((o as Partial<Building>).height) || 1e4 }) as Building);
  const start: ShapeMap = { roads: [...streets, ...firm], overpasses: rows, buildings, water }, fixed = new Set<ShapeRoad>(firm);
  const all = shapeCrossings(start).filter(c => !c.low.roads.some(r => fixed.has(r)));
  /** A shape there, if it has room and stays on land, in the city and off everything that can't move. */
  const fits = (c: Crossing, shape: Shape, map: ShapeMap): Plan | undefined => {
    const plan = planShape(c, shape, map), lines = [...plan.rows.map(row => row.points), ...linksOf(plan.rows, plan.roads).map(r => [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }])];
    if (plan.problem || plan.hits.length || plan.cut.some(r => fixed.has(r))) return;
    return lines.every(line => line.every(inside) && !line.slice(1).some((p, i) => inWater(water, line[i], p, 6))) ? plan : undefined;
  };

  let map = start;
  const taken: Point[] = [], decks: OverpassSpec[] = [], ground: RoadSegment[] = [], loops: Loop[] = [], placed: Interchanges['placed'] = [];
  const widest = [...all].sort((a, b) => b.low.width - a.low.width || a.at.x - b.at.x || a.at.z - b.at.z);
  for (const { at } of widest) {
    // Drawn for each place, so what is at one doesn't change with what fits at another.
    const order = shapes.map(shape => ({ shape, by: rng() })).sort((a, b) => a.by - b.by);
    if (taken.some(p => gap(p, at) < apart)) continue;
    const here = shapeCrossings(map).find(c => gap(c.at, at) < 1);
    for (const { shape } of here ? order : []) {
      if (!here!.shapes.includes(shape)) continue;
      const plan = fits(here!, shape, map), own = plan?.rows.flatMap(({ points }) => points.filter((_, i) => i % 3 === 0));
      if (!plan || own!.some(p => taken.some(q => gap(p, q) < apart))) continue;
      taken.push(...own!);
      placed.push({ shape, at });
      const cut = new Set(plan.cut), was = plan.cut.flatMap(r => [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }]), added = new Set(plan.roads);
      for (const link of linksOf(plan.rows, plan.roads)) { added.delete(link); fixed.add(link); }
      const roads = trimTails([...map.roads.filter(r => !cut.has(r)), ...plan.roads], added, was);
      const made = plan.rows.map(row => {
        const deck: OverpassSpec & { id?: number } = { ...row, ramp_length_start: row.ramp_length_start ?? 0, ramp_length_end: row.ramp_length_end ?? 0 };
        delete deck.id;
        return deck;
      });
      map = { ...map, roads, overpasses: [...map.overpasses, ...made.map((deck, i) => ({ ...deck, id: map.overpasses.length + 1 + i }) as OverpassRow)] };
      decks.push(...made);
      for (const { points, width } of plan.rows) {
        ground.push(...groundUnder(points, width));
        const loop = loopOf(points, width / 2);
        if (loop && loop.r > 0) loops.push(loop);
      }
      break;
    }
  }
  const missing: Interchanges['missing'] = {};
  for (const shape of shapes) {
    if (placed.some(p => p.shape === shape)) continue;
    const places = all.filter(c => c.shapes.includes(shape));
    missing[shape] = !places.length ? 'place' : places.some(c => fits(c, shape, start)) ? 'taken' : 'room';
  }
  const kept = new Set<ShapeRoad>(firm);
  return { decks, streets: map.roads.filter(r => !kept.has(r)), ground: [...ground, ...loops.flatMap(roundGround)], loops, placed, missing };
}
