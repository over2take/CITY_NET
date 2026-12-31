import { DECK_THICKNESS, savedOverpasses, type OverpassRow } from './overpassHelpers';
import { raisedJunctions } from './raisedJunctions';
import { rampJoins, type RampJoin } from './ramps';
import { SIDEWALK_WIDTH } from './junctions';
import { glide } from './tokenMotion';

// Standing on the raised roads: the height of the road above a spot, and where on the map the pointer is, a road's top before the street
// below it. Made of the very tiles the roads are drawn from, so whatever stands on one stands on what is seen, however wide, steep or
// bent it is. There is no "under": what is put where a road passes over is on that road (owner, 2026-12-24). Nothing of it is saved.

/** One flat, sloped piece of a road's top: its middle, the way it runs, and how far it reaches along and to each side. A `pointed` one is that wide
 * at its middle and comes to a point at its back. */
interface Strip { x: number; y: number; z: number; ux: number; uz: number; grade: number; back: number; ahead: number; half: number; pointed?: boolean;
  /** Its corners, where it is a level piece of its own shape. */
  shape?: { x: number; z: number }[] }
/** The tops of the map's raised roads; null where there are none to stand on, as on a battle map. */
export type Decks = Strip[] | null;

export interface Spot { x: number; z: number }
/** As much of a ray as this reads. */
interface Ray { origin: { x: number; y: number; z: number }; direction: { x: number; y: number; z: number } }

/** Where a flush ramp widens beside the road it leaves, piece by piece around a bend, and this much farther out. Each is a hair over the road and over the
 * next piece, so there is no gap between them. */
const taperDeck = ({ edge, rim }: RampJoin, margin = 0): Strip[] => edge.slice(1).map((q, i) => {
  const past = (a: Spot, b: Spot, by = .01) => ({ x: b.x + (b.x - a.x) * by, z: b.z + (b.z - a.z) * by });
  const long = Math.hypot(rim[i + 1].x - q.x, rim[i + 1].z - q.z), out = { x: (rim[i + 1].x - q.x) / long * margin, z: (rim[i + 1].z - q.z) / long * margin };
  const [r, s] = [rim[i], rim[i + 1]].map(p => ({ x: p.x + out.x, z: p.z + out.z }));
  return { x: q.x, y: (q.y + edge[i].y) / 2 + DECK_THICKNESS / 2, z: q.z, ux: 1, uz: 0, grade: 0, back: 0, ahead: 0, half: 0,
    shape: [past(r, edge[i]), past(edge[i], past(s, q)), past(r, s), r] };
});
/** All of those on a map, for what stands below them. */
export const taperDecks = (overpasses: OverpassRow[], margin: number): Strip[] => rampJoins(overpasses).filter(join => join.edge.length > 2).flatMap(join => taperDeck(join, margin));

/** The tops of saved bridges and overpasses. `sidewalks`: whether those with a sidewalk show it. */
export const mapDecks = (overpasses: OverpassRow[], sidewalks = true): Strip[] => [
  ...savedOverpasses(overpasses, []).flatMap(({ row, points, look, tiles }) => {
    const half = row.width / 2 + (look?.walk && sidewalks ? SIDEWALK_WIDTH : 0);
    /** A ramp between two raised roads reaches a little into both. */
    const into = look?.lanes === 1 && points[0].y !== undefined ? .3 : 0;
    /** How far a tile reaches past its end: over the seam, where rounding can leave a hair's gap, and the gap on the outside of a bend. */
    const corner = (i: number) => {
      if (i < 1 || i >= tiles.length) return into;
      const turn = Math.abs(Math.atan2(Math.sin(tiles[i].yaw - tiles[i - 1].yaw), Math.cos(tiles[i].yaw - tiles[i - 1].yaw)));
      return Math.min(half, half * Math.tan(turn / 2) + 0.01);
    };
    return tiles.map((t, i) => {
      const reach = (t.length * Math.cos(t.pitch)) / 2;
      return {
        x: t.x, y: t.y + DECK_THICKNESS / 2, z: t.z, ux: Math.cos(t.yaw), uz: -Math.sin(t.yaw), grade: Math.tan(t.pitch),
        back: reach + corner(i), ahead: reach + corner(i + 1), half,
      };
    });
  }),
  // Where a ramp widens beside the road it leaves.
  ...rampJoins(overpasses).flatMap((join): Strip[] => {
    const { ramp, tip, inner, outer, edge } = join;
    if (edge.length > 2) return taperDeck(join);
    const x = (inner.x + outer.x) / 2, z = (inner.z + outer.z) / 2, long = Math.hypot(x - tip.x, z - tip.z);
    return [{ x, y: ramp.height + DECK_THICKNESS / 2, z, ux: (x - tip.x) / long, uz: (z - tip.z) / long, grade: 0, back: long, ahead: .01, half: ramp.width / 2 + .01, pointed: true }];
  }),
  // The rounded corners where one joins another.
  ...raisedJunctions(overpasses).flatMap(({ at, mouths }) => mouths.map(({ mouth: { y, shape } }) => ({
    x: at.x, y: y + DECK_THICKNESS / 2, z: at.z, ux: 1, uz: 0, grade: 0, back: 0, ahead: 0, half: 0, shape,
  }))),
];

const within = (shape: Spot[], x: number, z: number) => shape.reduce((inside, a, i) => {
  const b = shape[(i + 1) % shape.length];
  return (a.z > z) !== (b.z > z) && x < a.x + (b.x - a.x) * (z - a.z) / (b.z - a.z) ? !inside : inside;
}, false);

/** How far along a strip a spot is from its middle, or null if it isn't on it. */
const along = (s: Strip, x: number, z: number): number | null => {
  if (s.shape) return within(s.shape, x, z) ? 0 : null;
  const a = (x - s.x) * s.ux + (z - s.z) * s.uz;
  const across = (z - s.z) * s.ux - (x - s.x) * s.uz;
  return a >= -s.back && a <= s.ahead && Math.abs(across) <= s.half * (s.pointed ? 1 + a / s.back : 1) ? a : null;
};

/** The top of the road above a spot, the higher one where two cross, none of them over `most`; null if there is none. */
export const deckAt = (decks: Decks, x: number, z: number, most = Infinity): number | null => {
  let top: number | null = null;
  for (const s of decks ?? []) {
    const a = along(s, x, z);
    if (a === null) continue;
    const y = s.y + s.grade * a;
    if (y <= most) top = Math.max(top ?? -Infinity, y);
  }
  return top;
};

/** The height something put at `y` stands at: on the road above it, unless it was put higher still. */
export const standAt = (decks: Decks, y: number, x: number, z: number): number => Math.max(y, deckAt(decks, x, z) ?? -Infinity);

/** Where a ray first meets the map: the top of a raised road, or the street. Null if it goes up into the sky. */
export const landing = (decks: Decks, { origin: o, direction: d }: Ray, shift: Spot = { x: 0, z: 0 }): Spot | null => {
  const [ox, oz] = [o.x + shift.x, o.z + shift.z];
  let far = -o.y / d.y;
  if (!(far >= 0 && far < Infinity)) return null;
  for (const s of decks ?? []) {
    // How fast it comes down on the strip, which itself rises or falls along the way.
    const closing = d.y - s.grade * (d.x * s.ux + d.z * s.uz);
    if (closing >= 0) continue;
    const k = (s.y + s.grade * ((ox - s.x) * s.ux + (oz - s.z) * s.uz) - o.y) / closing;
    if (k > 0 && k < far && along(s, ox + k * d.x, oz + k * d.z) !== null) far = k;
  }
  return { x: ox + far * d.x, z: oz + far * d.z };
};

/** How far to one side of the pointer's ray the foot of a token at `at` is, as it is picked up: moved by that much, the ray lands where the
 * token stands, so it stays under the pointer and doesn't jump off its road. */
export const grab = (decks: Decks, { origin: o, direction: d }: Ray, at: Spot): Spot => {
  if (!d.y) return { x: 0, z: 0 };
  const k = ((deckAt(decks, at.x, at.z) ?? 0) - o.y) / d.y;
  return { x: at.x - (o.x + k * d.x), z: at.z - (o.z + k * d.z) };
};

/** One frame of a token's height, its middle `rest` above its foot: it glides up or down to where it is going, and on the way it is never
 * under the road above it. */
export const tokenHeight = (now: number, rest: number, decks: Decks, y: number, to: Spot, at: Spot, seconds: number): number => {
  const next = glide(now, standAt(decks, y, to.x, to.z) + rest, seconds);
  const road = deckAt(decks, at.x, at.z);
  return road === null ? next : Math.max(next, road + rest);
};
