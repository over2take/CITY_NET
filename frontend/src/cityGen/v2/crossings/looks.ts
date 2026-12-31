import { elevationAt, type BridgeLook, type BridgeStyle, type OverpassPoint } from '../../../utils/overpassHelpers';
import type { OverpassSpec, RoadSegment } from '../../types';
import { submergedSpans, type Polygon } from '../../water';
import { apart, footprintOf, standingOn, type Footprint } from './clearance';
import { bridgeFrame } from './styles';

interface Structure { x: number; z: number; width: number; depth: number; y?: number; height?: number; rotation?: number }

/** What stands around a bridge. */
interface Surroundings {
  streets: RoadSegment[]; buildings: Structure[]; water: Polygon[];
  /** Other raised roads. */
  raised: RoadSegment[];
}

interface Room {
  sidewalk: number;
  /** Buildings this far past the bridge's ends still count toward its skyline. */
  near: number;
  /** How far out over the water a gate may move to stand clear of the street. */
  give: number;
  /** A highway has this many lanes, both ways counted together. */
  lanes?: number;
}

interface LookProfile extends Room {
  /** A shorter bridge gets gates, a longer one a cable tower. */
  gatesUnder: number;
  /** One longer than this runs on over the water without a tower. */
  plainFrom: number;
  /** As many has an overpass. */
  lanes: number;
}

/** What a bridge is asked to look like. Without a height it goes by the skyline, without a word on the sidewalk by the room there is, and
 * without banks it is given the best place now. One that already stands has its own. */
export interface AskedLook { style: BridgeStyle; tall?: number; walk?: boolean; banks?: [number, number] }
/** Why a look doesn't fit. */
export type InTheWay = 'street' | 'building' | 'raised' | 'short';

/** One straight bridge where it stands, and what fits on it. */
export interface BridgeSite {
  length: number;
  /** It crosses water. */
  wet: boolean;
  /** It is a highway's, up in the air at both ends. */
  high: boolean;
  /** There is room for a sidewalk on both sides. */
  walk: boolean;
  /** The look asked for, placed on this bridge, and what is in its way if it doesn't fit. */
  stand(asked: AskedLook): { look: BridgeLook; problem?: InTheWay };
}

/** Half the deck's thickness. */
const HALF_DEPTH = .25;
const STEP = .5;

const topOf = (o: Structure) => (Number(o.y) || 0) + (Number(o.height) || 0);

/** Look at one bridge and what is around it. The generator asks this for each of its own, and EDIT_BRIDGE for the one in the form;
 * it needs nothing from either, so a bridge placed by hand can ask the same. */
export function bridgeSite(span: OverpassSpec, { streets, buildings, water, raised }: Surroundings, { sidewalk, near, give, lanes }: Room): BridgeSite {
  const [a, b]: OverpassPoint[] = span.points, length = Math.hypot(b.x - a.x, b.z - a.z);
  const line = { x1: a.x, z1: a.z, x2: b.x, z2: b.z, width: span.width };
  const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length, wet = submergedSpans(water, line);
  const middle = { x: a.x + dx * length / 2, z: a.z + dz * length / 2 };
  const around = buildings.filter(o => Math.hypot(o.x - middle.x, o.z - middle.z) < length / 2 + near);
  const sky = Math.round(Math.max(0, ...around.map(topOf)) * 10) / 10;
  const deckAt = (s: number) => elevationAt(Math.max(0, Math.min(length, s)), length, span.height,
    span.ramp_length, false, false, span.ramp_length_start, span.ramp_length_end, a.eased);
  // The sidewalk goes over unless something stands in its way. What fits under the deck doesn't.
  const wide = footprintOf(line, sidewalk);
  const walk = !lanes && !around.some(o => {
    const box = standingOn(o);
    if (apart(wide, box)) return false;
    const at = (o.x - a.x) * dx + (o.z - a.z) * dz;
    const half = box.axes.reduce((sum, axis) => sum + axis.radius * Math.abs(axis.x * dx + axis.z * dz), 0);
    return topOf(o) > Math.min(deckAt(at - half), deckAt(at + half)) - HALF_DEPTH;
  });
  const long = (r: RoadSegment) => r.x1 !== r.x2 || r.z1 !== r.z2;
  const obstacles: [InTheWay, Footprint[]][] = [
    ['street', streets.filter(long).map(r => footprintOf(r, sidewalk))],
    ['building', around.map(standingOn)],
    ['raised', raised.filter(long).map(r => footprintOf(r, sidewalk))],
  ];
  /** What stands within `depth` along the deck and `reach` to either side of a place on it. */
  const inWay = (s: number, depth: number, reach: number) => {
    const box = footprintOf({ x1: a.x + dx * (s - depth), z1: a.z + dz * (s - depth),
      x2: a.x + dx * (s + depth), z2: a.z + dz * (s + depth), width: 2 * reach }, 0);
    return obstacles.find(([, all]) => all.some(o => !apart(box, o)))?.[0];
  };

  // Gates stand by the water's edge, and step out over it until they clear the sidewalk along the bank.
  // Room for a sidewalk is kept even where there is none, so either way they stay where they are.
  const gate = bridgeFrame({ style: 'gates', sky, banks: [0, length], walk: true }, length, span.width, sidewalk);
  const bank = (edge: number, inward: 1 | -1) => {
    const first = inward > 0 ? Math.max(gate.depth, edge - gate.depth) : Math.min(length - gate.depth, edge + gate.depth);
    for (let moved = 0; moved <= give; moved += STEP) {
      const s = Math.round((first + inward * moved) * 100) / 100;
      if (!inWay(s, gate.depth, gate.reach)) return s;
    }
    // No room for a gate. A tower farther out may still fit.
    return Math.round(first * 100) / 100;
  };
  // Over dry land there is no edge to stand by, so the ends will do.
  let banks: [number, number] | undefined;
  const findBanks = () => banks ??= [bank((wet[0]?.t0 ?? 0) * length, 1), bank((wet[wet.length - 1]?.t1 ?? 1) * length, -1)];

  return {
    length, walk, wet: wet.length > 0, high: !!lanes,
    stand({ style, tall, walk: over = walk, banks: stood }) {
      const look: BridgeLook = { style, sky, banks: style === 'plain' ? [0, length] : stood ?? findBanks(), walk: over, ...(tall ? { tall } : {}), ...(lanes ? { lanes } : {}) };
      const blocked = over && !walk ? 'building' : undefined;
      if (style === 'plain') return { look, problem: blocked };
      const [from, to] = look.banks, { feet, depth, reach, side } = bridgeFrame(look, length, span.width, sidewalk);
      if (to - from < 4 * gate.depth) return { look, problem: 'short' };
      const problem = blocked ?? feet.map(s => inWay(s, depth, reach)).find(Boolean) ?? inWay((from + to) / 2, (to - from) / 2, side);
      return { look, problem };
    },
  };
}

/** Choose how each finished bridge looks. The longest that has room for a needle tower is the city's landmark, the highway's before any other.
 * A sidewalk needs a street to come from, so a road whose ends stay up in the air has none. That is a highway, and it keeps its lanes over the water.
 * Runs last, draws no random numbers and moves nothing, so a seed gives the same city whatever its bridges look like. */
export function planLooks(spans: OverpassSpec[], around: Omit<Surroundings, 'raised'>, { gatesUnder, plainFrom, lanes, ...room }: LookProfile): OverpassSpec[] {
  const lines = spans.map(({ points, width }) => points.slice(1).map((b, i) => ({ x1: points[i].x, z1: points[i].z, x2: b.x, z2: b.z, width })));
  // A ramp is a part of the road it leaves, and comes with the look it has.
  const own = ({ points: [first] }: { points: OverpassPoint[] }) => !!first.look;
  const all = spans.map((span, i) => {
    const site = bridgeSite(span, { ...around, raised: lines.flatMap((line, k) => (k === i ? [] : line)) }, { ...room, ...(span.ramp_length ? {} : { lanes }) });
    /** The first of these that fits. An overpass on dry land gets lanes instead. */
    const as = (styles: BridgeStyle[]) => site.wet && site.length < plainFrom ? styles.map(style => site.stand({ style })).find(({ problem }) => !problem)?.look : undefined;
    return { span, site, as };
  });
  const landmark = all.filter(({ span }) => !own(span)).sort((p, q) => Number(q.site.high) - Number(p.site.high) || q.site.length - p.site.length).find(bridge => bridge.as(['needle']));
  return all.map(bridge => {
    const { span, site, as } = bridge;
    if (own(span)) return span;
    const chosen = as(bridge === landmark ? ['needle'] : site.length < gatesUnder ? ['gates', 'cable'] : ['cable', 'gates']);
    const plain = () => ({ ...site.stand({ style: 'plain' }).look, ...(site.wet ? {} : { lanes }) });
    const start: OverpassPoint = { ...span.points[0], look: chosen ?? plain() };
    return { ...span, points: [start, ...span.points.slice(1)] };
  });
}
