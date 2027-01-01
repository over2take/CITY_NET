import { bridgeFrame } from '../cityGen/v2/crossings/styles';
import { parseWaterBodies, submergedSpans, type WaterPolygon } from '../cityGen/water';
import { bridgePoints, isDrawn, isHighway, parseOverpassPoints, wholeDecks, type BridgeStyle, type OverpassPoint, type OverpassRow } from './overpassHelpers';
import { SIDEWALK_WIDTH } from './junctions';
import { isRamp } from './ramps';
import { isDescribed } from './placeMarks';

// A bridge works like a building: it has a name, a story, a photo and GM notes, it is clicked and it is found in QUICK_ACCESS. A raised road
// over dry land is a piece of street and has none of that (owner, 2026-12-24). Both are saved as overpasses, so the water below tells them apart.

/** A raised road as the server sends it, with what people say about it. */
export interface BridgeRow extends OverpassRow {
  name?: string | null;
  description?: string | null;
  npcs?: string | null;
  photo_url?: string | null;
  isFavorite?: number | boolean | null;
  isDanger?: number | boolean | null;
  /** How many battle maps it has, and the scale of each (utils/battlePlaces.ts). */
  battle_maps?: number;
  map_scale_multiplier?: string | null;
}

export interface Bridge {
  id: number;
  row: BridgeRow;
  /** Its name, or BRIDGE and its number until someone names it. */
  label: string;
  /** Someone named it or wrote about it. */
  known: boolean;
  /** From end to end along the road. */
  length: number;
  /** Halfway along it, on its road. A bent one can go around the middle of its room. */
  middle: { x: number; z: number };
  /** Its towers above the road; 0 without any. */
  tall: number;
  /** The room it takes on the map, as a building's: its middle, and the ground up. */
  box: { x: number; y: number; z: number; width: number; height: number; depth: number };
}

const crossesWater = (points: OverpassPoint[], water: WaterPolygon[]) => points.some((b, i) => {
  const a = points[i - 1];
  return !!a && submergedSpans(water, { x1: a.x, z1: a.z, x2: b.x, z2: b.z }).length > 0;
});

/** How long a path is, and the place halfway along it. */
const measure = (points: OverpassPoint[]) => {
  const stretches = points.slice(1).map((b, i) => ({ a: points[i], b, long: Math.hypot(b.x - points[i].x, b.z - points[i].z) }));
  const length = stretches.reduce((sum, s) => sum + s.long, 0);
  let left = length / 2;
  const half = stretches.find(s => { if (left <= s.long) return true; left -= s.long; return false; }) ?? stretches[0];
  const t = half.long ? left / half.long : 0;
  return { length, middle: { x: half.a.x + (half.b.x - half.a.x) * t, z: half.a.z + (half.b.z - half.a.z) * t } };
};

/** What a new city's raised roads are, for the line that says it is done. One without a slope of its own is a highway, or one that says so, and where it crosses water a bridge as well. */
export function raisedNote(paths: Array<{ points: OverpassPoint[]; ramp_length?: number }>, waterBodies: unknown[]): string {
  const roads = paths.filter(o => !isRamp(o)), water = parseWaterBodies(waterBodies), dry = roads.filter(({ points }) => !crossesWater(points, water));
  const isHigh = (o: (typeof roads)[number]) => o.ramp_length === 0 || isHighway(o), high = wholeDecks(roads.filter(isHigh)).length;
  return ([[roads.length - dry.length, 'BRIDGE', 'S'], [high, 'HIGHWAY', 'S'], [paths.length - roads.length, 'RAMP', 'S'],
    [dry.filter(o => !isHigh(o)).length, 'OVERPASS', 'ES']] as const)
    .map(([n, name, more]) => !n ? '' : ` / ${n} ${name}${n === 1 ? '' : more}`).join('');
}

const isKnown = (row: BridgeRow) => !!row.name || isDescribed(row);

/**
 * The bridges among a map's raised roads, in the order they were built. One that has been given something stays a bridge even if its water is
 * taken away. Named ones count too, so naming one doesn't change the number of the next. A ramp belongs to its highway, over water too.
 */
export function mapBridges(overpasses: BridgeRow[], waterBodies: unknown[]): Bridge[] {
  const water = parseWaterBodies(waterBodies);
  const found: Bridge[] = [];
  for (const row of overpasses) {
    const points = bridgePoints(row);
    if (points.length < 2 || isRamp(row)) continue;
    const known = isKnown(row);
    if (!known && !row.photo_url && !row.isDanger && !row.isFavorite && !row.battle_maps && !crossesWater(points, water)) continue;
    const [xs, zs] = [points.map(p => p.x), points.map(p => p.z)];
    const [west, east, north, south] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const { length, middle } = measure(points);
    const tall = points[0].look ? bridgeFrame(points[0].look, length, row.width, SIDEWALK_WIDTH).tall : 0;
    found.push({
      id: row.id, row, known, label: row.name || `BRIDGE ${found.length + 1}`,
      length, middle, tall,
      box: { x: (west + east) / 2, y: 0, z: (north + south) / 2, width: east - west + row.width, height: row.height + tall, depth: south - north + row.width },
    });
  }
  return found;
}

/** Which bridge is picked. With its path: loading another map can bring a different bridge with the same id, and what was picked is gone. */
export interface PickedBridge { id: number; points: OverpassRow['points'] }
export const findBridge = (bridges: Bridge[], picked: PickedBridge | null): Bridge | undefined =>
  picked ? bridges.find(b => b.id === picked.id && b.row.points === picked.points) : undefined;

/** How many bridges with something about them a REGENERATE takes down: with its streets and river gone, a bridge goes by the same rule as they do
 * (backend/routes/locations.js, purge-region). */
export const knownBridgesIn = (bridges: Bridge[], inside: (x: number, z: number) => boolean, keepDrawn = false) => bridges.filter(({ known, row }) => {
  const points = parseOverpassPoints(row.points), [a, b] = points;
  const mid = points.length === 2 ? { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 } : points[Math.floor(points.length / 2)];
  return known && inside(mid.x, mid.z) && !(keepDrawn && isDrawn(row));
}).length;

/** Where a ping on it goes: its road, and no larger than a building's. By its length it would be a ring over half the city. */
export const bridgePing = ({ middle, row }: Bridge) => ({ ...middle, y: row.height, size: row.width * 2 });

/** What the stream camera frames. It backs off by a building's longest side, which for a bridge is far too much. */
export const bridgeShot = ({ box, length }: Bridge) => ({ ...box, width: length / 4, depth: length / 4 });

export const STYLES: Record<BridgeStyle, string> = {
  needle: 'NEEDLE TOWER', gates: 'NEON GATES', cable: 'CABLE TOWER', arches: 'ARCHES', suspension: 'SUSPENSION', plain: 'PLAIN',
};

/** What kind of bridge it is, in words. An older or hand-drawn one has no look of its own. */
export const bridgeKind = (row: BridgeRow): string => {
  const look = bridgePoints(row)[0]?.look;
  return look ? STYLES[look.style] : 'BRIDGE';
};
