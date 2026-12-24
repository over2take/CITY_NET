import { elevationAt, type BridgeLook, type BridgeStyle, type OverpassPoint } from '../../../utils/overpassHelpers';
import type { OverpassSpec, RoadSegment } from '../../types';
import { submergedSpans, type Polygon } from '../../water';
import { apart, footprintOf, type Footprint } from './clearance';
import { bridgeFrame } from './styles';

interface Structure { x: number; z: number; width: number; depth: number; y?: number; height?: number; rotation?: number }

interface LookProfile {
  sidewalk: number;
  /** A shorter bridge gets gates, a longer one a cable tower. */
  gatesUnder: number;
  /** Buildings this far past the bridge's ends still count toward its skyline. */
  near: number;
  /** How far out over the water a gate may move to stand clear of the street. */
  give: number;
}

/** Half the deck's thickness. */
const HALF_DEPTH = .25;
const STEP = .5;

const boxOf = (o: Structure): Footprint => {
  const turn = Number(o.rotation) || 0, x = Math.cos(turn), z = -Math.sin(turn);
  return { x: o.x, z: o.z, axes: [{ x, z, radius: (Number(o.width) || 0) / 2 }, { x: -z, z: x, radius: (Number(o.depth) || 0) / 2 }] };
};
const topOf = (o: Structure) => (Number(o.y) || 0) + (Number(o.height) || 0);

/** Choose how each finished bridge looks. The longest that has room for a needle tower is the city's landmark.
 * Runs last, draws no random numbers and moves nothing, so a seed gives the same city whatever its bridges look like. */
export function planLooks(spans: OverpassSpec[], { streets, buildings, water }: {
  streets: RoadSegment[]; buildings: Structure[]; water: Polygon[];
}, { sidewalk, gatesUnder, near, give }: LookProfile): OverpassSpec[] {
  const lines = spans.map(({ points: [a, b], width }) => ({ x1: a.x, z1: a.z, x2: b.x, z2: b.z, width }));
  const all = spans.map((span, i) => {
    const line = lines[i], [a, b] = span.points, length = Math.hypot(b.x - a.x, b.z - a.z);
    const dx = (b.x - a.x) / length, dz = (b.z - a.z) / length, wet = submergedSpans(water, line);
    const middle = { x: a.x + dx * length / 2, z: a.z + dz * length / 2 };
    const around = buildings.filter(o => Math.hypot(o.x - middle.x, o.z - middle.z) < length / 2 + near);
    const sky = Math.max(0, ...around.map(topOf));
    const deckAt = (s: number) => elevationAt(Math.max(0, Math.min(length, s)), length, span.height,
      span.ramp_length, false, false, span.ramp_length_start, span.ramp_length_end, true);
    // The sidewalk goes over unless something stands in its way. What fits under the deck doesn't.
    const wide = footprintOf(line, sidewalk);
    const walk = !around.some(o => {
      const box = boxOf(o);
      if (apart(wide, box)) return false;
      const at = (o.x - a.x) * dx + (o.z - a.z) * dz;
      const half = box.axes.reduce((sum, axis) => sum + axis.radius * Math.abs(axis.x * dx + axis.z * dz), 0);
      return topOf(o) > Math.min(deckAt(at - half), deckAt(at + half)) - HALF_DEPTH;
    });
    const blocked = [
      ...streets.filter(r => r.x1 !== r.x2 || r.z1 !== r.z2).map(r => footprintOf(r, sidewalk)),
      ...around.map(boxOf),
      ...lines.filter(other => other !== line).map(other => footprintOf(other, sidewalk)),
    ];
    const clear = (s: number, depth: number, reach: number) => {
      const box = footprintOf({ x1: a.x + dx * (s - depth), z1: a.z + dz * (s - depth),
        x2: a.x + dx * (s + depth), z2: a.z + dz * (s + depth), width: 2 * reach }, 0);
      return blocked.every(o => apart(box, o));
    };
    const look = (style: BridgeStyle, banks: [number, number]): BridgeLook => ({ style, sky: Math.round(sky * 10) / 10, banks, walk });
    const as = (styles: BridgeStyle[]): BridgeLook | undefined => {
      if (to - from < 4 * gate.depth) return;
      return styles.map(style => look(style, [from, to])).find(chosen => {
        const { feet, depth, reach, side } = bridgeFrame(chosen, length, span.width, sidewalk);
        return feet.every(s => clear(s, depth, reach)) && clear((from + to) / 2, (to - from) / 2, side);
      });
    };

    // Gates stand by the water's edge, and step out over it until they clear the sidewalk along the bank.
    // Room for a sidewalk is kept even where there is none, so either way they stay where they are.
    const plain = look('plain', [0, length]);
    const gate = bridgeFrame({ ...plain, style: 'gates', walk: true }, length, span.width, sidewalk);
    const bank = (edge: number, inward: 1 | -1) => {
      const first = inward > 0 ? Math.max(gate.depth, edge - gate.depth) : Math.min(length - gate.depth, edge + gate.depth);
      for (let moved = 0; moved <= give; moved += STEP) {
        const s = Math.round((first + inward * moved) * 100) / 100;
        if (clear(s, gate.depth, gate.reach)) return s;
      }
      // No room for a gate. A tower farther out may still fit.
      return Math.round(first * 100) / 100;
    };
    const from = wet.length ? bank(wet[0].t0 * length, 1) : 0, to = wet.length ? bank(wet[wet.length - 1].t1 * length, -1) : 0;
    return { span, length, plain, as };
  });
  const landmark = [...all].sort((p, q) => q.length - p.length).find(bridge => bridge.as(['needle']));
  return all.map(bridge => {
    const { span, length, plain, as } = bridge;
    const chosen = as(bridge === landmark ? ['needle'] : length < gatesUnder ? ['gates', 'cable'] : ['cable', 'gates']);
    const start: OverpassPoint = { ...span.points[0], look: chosen ?? plain };
    return { ...span, points: [start, ...span.points.slice(1)] };
  });
}
