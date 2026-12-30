import { bridgeFrame } from '../cityGen/v2/crossings/styles';
import type { ThemeColors } from '../theme/themes';
import { standTowers } from './bridgeTowers';
import { deckParts, type Station } from './deckParts';
import { SIDEWALK_WIDTH } from './junctions';
import { BARRIER, LAMP_TALL, LEG, lampReach, risen, standing, type Legs } from './overpassLook';
import type { Mouth } from './raisedJunctions';
import { closedParts, placesIn, type Opening, type RampJoin } from './ramps';
import { DECK_THICKNESS, type BridgeLook } from './overpassHelpers';

/** From the middle of the deck's thickness to its top. */
const TOP = DECK_THICKNESS / 2;
/** A low wall along each side, with a lit line on its outside. */
const WALL = { wide: .32, tall: 1.05, lit: [.3, .46] as [number, number] };
/** The ends stand on solid ground up to here. */
const SOLID_TO = 3;

/** What stands on and under an overpass of City Gen 2.0: a wall along each side and one down its middle, legs, lamps, and its ends, solid
 * down to the street or, where they stay up in the air, closed. Over water a highway is a bridge, and can have gates or towers too.
 * `solid` is the dark structure with its lit strips, and `lines` its edges. */
export function overpassStructure({ path, width, look, legs, lamps, joined = [], open = [], join, mouths = [] }: {
  /** The middle of the deck, evenly spaced from one end to the other. */
  path: Station[]; width: number; look: BridgeLook;
  /** Where they stand along it. */
  legs: Legs; lamps: number[];
  /** Whether another raised road goes on from its start and from its end. */
  joined?: boolean[];
  /** Where ramps leave it or other roads join it, and no wall stands. */
  open?: Opening[];
  /** Where it stops at the side of another road. */
  mouths?: Mouth[];
  /** Where it leaves another road itself. */
  join?: RampJoin;
}, theme: ThemeColors, mark?: string) {
  const parts = deckParts(path, theme, mark), { length, places, way, light, deckAt, at, onDeck, bar, neon, block, wall, geometry } = deckParts(path, theme, mark, { onto: parts, road: true });
  const carried = standTowers(parts, width, look), towers = bridgeFrame(look, length, width, SIDEWALK_WIDTH);
  const outer = width / 2 + (look.walk ? SIDEWALK_WIDTH : 0);

  // The walls rise out of the road at its ends, and are left out where there is nothing of them yet.
  const size = (s: number) => risen(deckAt(s) + TOP);
  const run = places.filter((s, i) => [s, places[i - 1], places[i + 1]].some(p => p !== undefined && size(p) > 0));
  const stand = (low: number, high: number, along = run) => along.map(s => ({ s, low: deckAt(s) + TOP + low * size(s), high: deckAt(s) + TOP + high * size(s) }));
  if (run.length > 1) {
    for (const side of [-1, 1]) for (const part of closedParts(length, open, side)) {
      const along = placesIn(run, [Math.max(part[0], run[0]), Math.min(part[1], run[run.length - 1])]);
      wall(stand(0, WALL.tall, along), side * (outer - WALL.wide), side * outer);
      wall(stand(...WALL.lit, along), side * outer, side * (outer + .05), light);
    }
    if (look.lanes !== 1) for (const part of open.some(o => !o.side) ? closedParts(length, open, 0) : [null]) {
      wall(stand(0, BARRIER.tall, part ? placesIn(run, [Math.max(part[0], run[0]), Math.min(part[1], run[run.length - 1])]) : run), -BARRIER.wide / 2, BARRIER.wide / 2);
    }
  }
  for (const { y, edges } of mouths.filter(m => m.walls)) for (const { line, inward } of edges) {
    // Around the corner, and into the wall of the road it meets.
    const corner = deckParts(line.map(p => ({ ...p, y })), theme, mark, { onto: parts, road: true });
    const ends = (low: number, high: number) => corner.places.map(s => ({ s, low: y + TOP + low, high: y + TOP + high }));
    corner.wall(ends(0, WALL.tall), 0, inward * WALL.wide);
    corner.wall(ends(...WALL.lit), inward * -.05, 0, light);
  }
  if (join) {
    // On along its outer side to where it starts to widen.
    const y = path[0].y, side = join.off ? 1 : -1, wedge = deckParts([{ ...join.tip, y }, { ...join.outer, y }], theme, mark, { onto: parts, road: true });
    const ends = (low: number, high: number) => [0, wedge.length].map(s => ({ s, low: y + TOP + low, high: y + TOP + high }));
    wedge.wall(ends(0, WALL.tall), side * -WALL.wide, 0);
    wedge.wall(ends(...WALL.lit), 0, side * .05, light);
  }

  // Low ends stand on the ground, closed on all sides. One up in the air shows how thick the road is, unless the road goes on.
  const under = (s: number) => deckAt(s) - TOP;
  for (const [i, end] of [places, [...places].reverse()].entries()) {
    const low = end.slice(0, end.findIndex(s => under(s) > SOLID_TO));
    if (!low.length && !joined[i]) block(Math.abs(end[0] - .15), 0, under(end[0]) + .01, under(end[0]) + DECK_THICKNESS - .01, 2 * outer, .3);
    if (low.length > 1) wall(low.map(s => ({ s, low: 0, high: Math.max(0, under(s) - .01) })), .15 - outer, outer - .15);
  }

  // Two legs, or one under a ramp, and a beam across them that widens to carry the road. None where gates or cables carry it.
  for (const s of legs.at) {
    if (carried && s > carried[0] && s < carried[1]) continue;
    const top = under(s), foot = 2 * legs.side + LEG.size + .2;
    for (const side of legs.side ? [-1, 1] : [0]) block(s, side * legs.side, 0, top - .8, LEG.size, LEG.size);
    block(s, 0, top - .8, top, foot, 1.5, Math.max(foot, 2 * outer - .5), 1.9);
  }

  const reach = lampReach(width);
  for (const s of standing(lamps, towers)) {
    const y = deckAt(s) + TOP, along = way(s);
    block(s, 0, y + BARRIER.tall, y + LAMP_TALL, .22, .22);
    bar([at(s, -reach, y + LAMP_TALL), at(s, reach, y + LAMP_TALL)], .18, .16, along);
    for (const side of [-1, 1]) neon(onDeck(s - .75, side * reach, TOP + LAMP_TALL - .16), onDeck(s + .75, side * reach, TOP + LAMP_TALL - .16), { x: -along.z, z: along.x }, .3);
  }
  return geometry();
}
