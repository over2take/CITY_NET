import { bridgeSite, type BridgeSite, type InTheWay } from '../cityGen/v2/crossings/looks';
import { bridgeFrame, LEAST } from '../cityGen/v2/crossings/styles';
import { parseWaterBodies } from '../cityGen/water';
import { STYLES, type Bridge, type BridgeRow } from './bridges';
import { SIDEWALK_WIDTH } from './junctions';
import { isTokenShape } from './mapExportBounds';
import { bridgePoints, parseOverpassPoints, straightEnds, type BridgeLook, type BridgeStyle, type OverpassRow } from './overpassHelpers';
import type { RoadSegment } from './roadHelpers';

// How a bridge looks, picked in EDIT_BRIDGE (owner, 2026-12-24): its style, the height of its towers and its sidewalk. Whatever isn't picked is
// automatic: the generator's own choice, and on an older or hand-drawn bridge the look it always had.

interface Place { x: number; z: number; width: number; depth: number; y?: number; height?: number; rotation?: number; shape: string }

/** What fits on a saved bridge, by what is on the map around it now. Null for a bent one: styles are for straight bridges. */
export const siteOf = ({ id, row }: Bridge, map: { roads: RoadSegment[]; locations: Place[]; waterBodies: unknown[]; overpasses: BridgeRow[] }): BridgeSite | null => {
  const ends = straightEnds(parseOverpassPoints(row.points));
  if (!ends) return null;
  const raised = map.overpasses.filter(o => o.id !== id).flatMap(o => parseOverpassPoints(o.points).flatMap((b, i, all) => {
    const a = all[i - 1];
    return a ? [{ x1: a.x, z1: a.z, x2: b.x, z2: b.z, width: o.width }] : [];
  }));
  const span = { ...row, points: ends, ramp_length_start: row.ramp_length_start ?? row.ramp_length, ramp_length_end: row.ramp_length_end ?? row.ramp_length };
  return bridgeSite(span, { streets: map.roads, buildings: map.locations.filter(l => !isTokenShape(l.shape)), water: parseWaterBodies(map.waterBodies), raised },
    { sidewalk: SIDEWALK_WIDTH, near: 45, give: 12 });
};

/** What the form has picked. Null is automatic. */
export interface PickedLook { style: BridgeStyle | null; tall: number | null; walk: boolean | null }
export const pickedLook = (row: BridgeRow): PickedLook =>
  ({ style: row.style ?? null, tall: row.tower_height ?? null, walk: row.has_sidewalk == null ? null : !!row.has_sidewalk });

/** The columns a look is saved in. */
export type LookColumns = Pick<OverpassRow, 'style' | 'tower_height' | 'has_sidewalk' | 'stands'>;

export interface LookForm {
  /** The bridge with this on it, to draw it before it is saved. */
  columns: LookColumns;
  /** How it looks then. None on an older bridge without a style. */
  look?: BridgeLook;
  /** Its height above the road, and as it would be by itself. */
  tall: number;
  /** What the slider may be set to. */
  range: [number, number];
  /** Whether the sidewalk goes over, and whether it would by itself. */
  walk: boolean;
  autoWalk: boolean;
  /** What is in its way. */
  problem?: InTheWay;
}

/** No tower is higher than this (HEIGHT in backend/bridges/details.js). */
const HIGHEST = 120;

/** What the form shows for what is picked. A style is given its place once, when it is picked: what is built around it later doesn't move it. */
export function lookForm(row: BridgeRow, site: BridgeSite, { style, tall, walk }: PickedLook): LookForm {
  const place = () => {
    const { sky, banks, walk: over } = site.stand({ style: style! }).look;
    return JSON.stringify({ sky, banks, walk: over });
  };
  const stands = !style ? null : style === row.style && row.stands ? row.stands : place();
  const columns: LookColumns = { style, tower_height: tall, has_sidewalk: walk, stands };
  const shown = (more: Partial<LookColumns>) => bridgePoints({ points: row.points, ...columns, ...more })[0].look;
  const look = shown({}), auto = shown({ tower_height: null, has_sidewalk: null });
  if (!look || !auto) return { columns, tall: 0, range: [0, 0], walk: false, autoWalk: false };
  const heightOf = (l: BridgeLook) => bridgeFrame(l, site.length, row.width, SIDEWALK_WIDTH).tall;
  // Exactly as it is drawn: where it stands, and at the height it has now.
  const { problem } = site.stand({ ...look, tall: heightOf(look) });
  return {
    columns, look, tall: heightOf(look), range: [LEAST[look.style], Math.min(HIGHEST, Math.max(40, Math.ceil(heightOf(auto) * 2.5)))],
    walk: look.walk, autoWalk: auto.walk, problem,
  };
}

const REASONS: Record<InTheWay, string> = {
  street: 'A STREET IS IN THE WAY', building: 'A BUILDING IS IN THE WAY', raised: 'ANOTHER RAISED ROAD IS IN THE WAY', short: 'THE BRIDGE IS TOO SHORT',
};
/** Why a style can't stand here, in words. */
export const whyNot = (style: BridgeStyle, problem: InTheWay) => `${STYLES[style]}: ${REASONS[problem]}`;

/** What the server is sent: only what was changed. A picked style takes its place along. */
export const lookChanges = (row: BridgeRow, picked: PickedLook, { columns }: LookForm) => {
  const was = pickedLook(row);
  return {
    ...(picked.style !== was.style ? { style: picked.style, stands: columns.stands ? JSON.parse(columns.stands) : null } : {}),
    ...(picked.tall !== was.tall ? { tower_height: picked.tall } : {}),
    ...(picked.walk !== was.walk ? { has_sidewalk: picked.walk } : {}),
  };
};
