import { bridgeFrame } from '../../cityGen/v2/crossings/styles';
import { courseOf } from '../../utils/deckCourse';
import { SIDEWALK_WIDTH } from '../../utils/junctions';
import { DECK_THICKNESS, savedOverpasses, type OverpassRow } from '../../utils/overpassHelpers';
import { clearOf, raisedJunctions } from '../../utils/raisedJunctions';
import { BARRIER, lampReach, overpassLamps, standing } from '../../utils/overpassLook';

// STREET LIGHTS on the raised roads (2026-12-27, the user: "over pass lights need lighting effects"). Their lamps are part of the roads themselves
// (utils/overpassStructure.ts), and this is where the light of each falls: on the road under it, which may go up or down there.

/** One light of a raised road's lamp, over the middle of the lanes on its side. */
export interface RaisedLamp {
  x: number; z: number;
  /** The top of the road under it. */
  y: number;
  /** Along the road, and how steeply the road rises that way. */
  yaw: number; pitch: number;
  /** How wide its light on the road can be: from the wall in the middle to the one along the side, and never past the edge. */
  wide: number;
}

/** From where to where along the road its light falls. */
export const POOL = 13;

export function raisedLamps(overpasses: OverpassRow[]): RaisedLamp[] {
  const junctions = raisedJunctions(overpasses);
  return savedOverpasses(overpasses, []).flatMap(({ row, path, look }) => {
    if (!look?.lanes || look.lanes < 2) return [];
    const { width } = row, { length, at, on, way } = courseOf(path), top = (s: number) => on(s).y + DECK_THICKNESS / 2;
    const lamps = standing(overpassLamps(path, width, overpasses.filter(o => o.id !== row.id)).filter(clearOf(row.id, junctions)), bridgeFrame(look, length, width, SIDEWALK_WIDTH)), reach = lampReach(width);
    return lamps.flatMap(s => [-1, 1].map(side => ({
      ...at(s, side * reach), y: top(s), yaw: Math.atan2(-way(s).z, way(s).x),
      pitch: Math.atan2(top(s + POOL / 4) - top(s - POOL / 4), POOL / 2), wide: (width - BARRIER.wide) / 2,
    })));
  });
}
