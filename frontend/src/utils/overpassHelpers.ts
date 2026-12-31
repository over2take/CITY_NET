export type BridgeStyle = 'plain' | 'gates' | 'cable' | 'needle' | 'arches' | 'suspension';

/** How a City Gen 2.0 bridge looks. The generator's own choice is saved with the bridge's first point, and what
 * someone picked instead beside it. A bridge without either is drawn as it always was. */
export interface BridgeLook {
  style: BridgeStyle;
  /** The tallest building nearby. Its towers go by it. */
  sky: number;
  /** The first and last place along the deck where a gate stands clear of streets and buildings. */
  banks: [number, number];
  /** The sidewalk carries on over the bridge. */
  walk: boolean;
  /** How high it stands above the road, if someone set it. */
  tall?: number;
  /** An overpass has lanes, both ways counted together: a wall between the two and one along each side, and lamps. Of the bridges only a highway's has.
   * With one it is a ramp, one way, beside the road it leaves (ramps.ts). */
  lanes?: number;
}

/** A ramp widens beside the road it leaves over this length. */
export const RAMP_TAPER = 30;

export interface OverpassPoint {
  x: number;
  z: number;
  eased?: boolean;
  look?: BridgeLook;
  /** On the first point of one drawn by hand: it joins what it crosses at the same height (raisedJunctions.ts). */
  joins?: boolean;
  /** On the first point of one drawn as a highway: nothing joins it flat. What ends at it gets ramps, and what crosses it goes over or under. */
  highway?: boolean;
  /** On the first point of a raised road someone made in DRAW_ROADS: it stays when a city is made again, and the generator's own don't. */
  hand?: boolean;
  /** On the first point of a ramp that belongs to a shape between a highway and what it crosses: which, and where (rampShapes.ts). */
  shape?: { name: string; x: number; z: number };
  /** On the first point of a highway that came with a shape put down where there was none: that shape, and the streets that came with it (freeShapes.ts). */
  piece?: { x: number; z: number; turn: number; low: 'street' | 'highway'; roads: [number, number, number, number][] };
  /** How high its deck is there, the middle of its thickness, on every point of one whose height changes along the way: a ramp between two raised
   * roads, or one that climbs over another. Without them it is as high as its row says, with a slope at each end. */
  y?: number;
}

/** Whether someone drew a raised road. A new city goes around it (purge-region in backend/routes/locations.js reads the same mark). */
export const isDrawn = ({ points }: { points: string | OverpassPoint[] }) => !!parseOverpassPoints(points)[0]?.hand;
/** A raised road as it is saved when someone made it. */
export const byHand = <T extends { points: string | OverpassPoint[] }>(row: T): T => {
  const [first, ...rest] = parseOverpassPoints(row.points);
  return first ? { ...row, points: [{ ...first, hand: true }, ...rest] } : row;
};

/** Whether a raised road is a highway: one drawn as one, or the one METROPOLIS makes, which is saved in pieces without a slope. */
export const isHighway = ({ points, ramp_length }: { points: string | OverpassPoint[]; ramp_length?: number }) => {
  const first = parseOverpassPoints(points)[0];
  return !!first?.highway || (ramp_length === 0 && (first?.look?.lanes ?? 0) > 1 && !first.joins);
};

/** The height at each place along a path that has its own at every point; null for one that hasn't. `cum` is how far along each point is. */
const ownHeights = (points: OverpassPoint[], cum: number[]) => points.some(p => p.y === undefined) ? null : (s: number) => {
  let i = 1;
  while (i < cum.length - 1 && cum[i] < s) i++;
  const t = Math.max(0, Math.min(1, (s - cum[i - 1]) / Math.max(cum[i] - cum[i - 1], .001)));
  return points[i - 1].y! + (points[i].y! - points[i - 1].y!) * t;
};

const measured = (points: OverpassPoint[]) => {
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  return cum;
};

/** How high a saved raised road is at a place along it. */
export const rowElevation = (points: OverpassPoint[], row: { height: number; ramp_length: number; ramp_length_start?: number | null; ramp_length_end?: number | null }) => {
  const cum = measured(points);
  return ownHeights(points, cum) ?? ((s: number) => elevationAt(s, cum[cum.length - 1], row.height, row.ramp_length, false, false,
    row.ramp_length_start ?? undefined, row.ramp_length_end ?? undefined, points[0]?.eased));
};

/** Whether a raised road comes down to the street at its start and at its end. A highway's pieces stay up at one or both. */
export const comesDown = ({ ramp_length, ramp_length_start, ramp_length_end }: { ramp_length?: number; ramp_length_start?: number | null; ramp_length_end?: number | null }) =>
  [ramp_length_start ?? ramp_length, ramp_length_end ?? ramp_length].map(ramp => ramp !== 0);

/** Where a bridge meets its streets, and whether the sidewalk goes on over it. */
export const bridgeLandings = (row: Parameters<typeof bridgePoints>[0] & Parameters<typeof comesDown>[0]) => {
  const points = bridgePoints(row), down = comesDown(row);
  return points[0]?.eased ? [points[0], points[points.length - 1]].filter((_, i) => down[i]).map(({ x, z }) => ({ x, z, walk: !!points[0].look?.walk })) : [];
};

export interface OverpassParams {
  height: number;        // target deck elevation
  width: number;         // deck width
  rampLength: number;    // horizontal run of each end ramp (used when start/end not split)
  rampLengthStart?: number; // override for start ramp only
  rampLengthEnd?: number;   // override for end ramp only
  pillarSpacing: number; // distance between pillar centres along the deck
}

export interface DeckTile {
  x: number; y: number; z: number; // centre of the tile (y = elevation of deck mid)
  length: number;                  // true (sloped) tile length
  yaw: number;                     // rotation about Y so local +x follows the path
  pitch: number;                   // rotation about local Z (positive = rising along +x)
  isRamp: boolean;                 // true when the tile is on a sloped section
}

export interface OverpassPillar {
  x: number; z: number;
  height: number; // ground to deck underside
}

export interface OverpassGeometry {
  tiles: DeckTile[];
  pillars: OverpassPillar[];
  totalLength: number;
}

const MIN_PILLAR_HEIGHT = 1.5; // don't spawn stubby pillars under low ramp ends
const PILLAR_RADIUS = 0.8;
const PILLAR_CLEARANCE = 1.0;

/** Distance from point (px,pz) to segment (x1,z1)-(x2,z2). */
export const pointToSegmentDist = (px: number, pz: number, x1: number, z1: number, x2: number, z2: number): number => {
  const dx = x2 - x1, dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  let t = 0;
  if (lenSq > 0) t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  const cx = x1 + t * dx, cz = z1 + t * dz;
  return Math.hypot(px - cx, pz - cz);
};

/** True if pt sits within tol of any road segment endpoint (an existing junction node). */
export const isEndpointConnected = (
  pt: OverpassPoint,
  roads: Array<{ x1: number; z1: number; x2: number; z2: number }>,
  tol = 2
): boolean => {
  for (const r of roads) {
    if (Math.hypot(pt.x - r.x1, pt.z - r.z1) <= tol) return true;
    if (Math.hypot(pt.x - r.x2, pt.z - r.z2) <= tol) return true;
  }
  return false;
};

/** True if pt sits within tol of any segment along another overpass path. */
export const isEndpointConnectedToOverpass = (
  pt: OverpassPoint,
  otherPaths: OverpassPoint[][],
  tol = 3
): boolean => {
  for (const path of otherPaths) {
    for (let i = 1; i < path.length; i++) {
      if (pointToSegmentDist(pt.x, pt.z, path[i - 1].x, path[i - 1].z, path[i].x, path[i].z) <= tol) return true;
    }
  }
  return false;
};

/**
 * Snap an endpoint onto the centreline of the nearest other overpass deck, the
 * same way road segments join at shared centreline nodes. Running the joining
 * deck through to the centreline makes angled junctions fully overlap with no
 * notches or gaps. Returns null when nothing is in range.
 */
export const snapToOverpassEdge = (
  pt: OverpassPoint,
  others: Array<{ points: OverpassPoint[]; width: number }>,
  tol = 3
): OverpassPoint | null => {
  let best: { cx: number; cz: number; dist: number } | null = null;
  for (const o of others) {
    const pts = o.points;
    for (let i = 1; i < pts.length; i++) {
      const x1 = pts[i - 1].x, z1 = pts[i - 1].z, x2 = pts[i].x, z2 = pts[i].z;
      const dx = x2 - x1, dz = z2 - z1;
      const lenSq = dx * dx + dz * dz;
      let t = 0;
      if (lenSq > 0) t = Math.max(0, Math.min(1, ((pt.x - x1) * dx + (pt.z - z1) * dz) / lenSq));
      const cx = x1 + t * dx, cz = z1 + t * dz;
      const dist = Math.hypot(pt.x - cx, pt.z - cz);
      if (dist <= tol + o.width / 2 && (!best || dist < best.dist)) {
        best = { cx, cz, dist };
      }
    }
  }
  if (!best) return null;
  return { x: best.cx, z: best.cz };
};

/**
 * Deck elevation at arclength s along the path.
 * slope = height / rampLength stays constant; short roads simply peak lower
 * (slopes meet in the middle) and connected ends skip their ramp entirely.
 */
export const elevationAt = (
  s: number,
  totalLength: number,
  height: number,
  rampLength: number,
  connectedStart = false,
  connectedEnd = false,
  rampLengthStart?: number,
  rampLengthEnd?: number,
  eased = false,
): number => {
  const rl0 = rampLengthStart ?? rampLength;
  const rl1 = rampLengthEnd   ?? rampLength;
  if (eased) {
    // Road top 0.05 minus half the deck thickness. Horizontal tangents at both joins. An end without a ramp stays up.
    const t = Math.max(0, Math.min(1, rl0 > 0 ? s / rl0 : 1, rl1 > 0 ? (totalLength - s) / rl1 : 1));
    return -0.2 + (height + 0.2) * t * t * (3 - 2 * t);
  }
  const elevStart = rl0 === 0 || connectedStart ? height : Math.min(height, (height / rl0) * s);
  const elevEnd   = rl1 === 0 || connectedEnd   ? height : Math.min(height, (height / rl1) * (totalLength - s));
  return Math.min(elevStart, elevEnd);
};

/** Parse an overpass row's points column (JSON string from the DB or an array). */
export const parseOverpassPoints = (raw: string | OverpassPoint[]): OverpassPoint[] => {
  if (Array.isArray(raw)) return raw;
  try { const p = JSON.parse(raw); return Array.isArray(p) ? p : []; } catch { return []; }
};

/**
 * Sample an overpass path into evenly spaced 3D points on the deck surface —
 * used by traffic animation so cars climb the ramps and cross the deck.
 */
export const sampleOverpassPath = (
  points: OverpassPoint[],
  params: Pick<OverpassParams, 'height' | 'rampLength' | 'rampLengthStart' | 'rampLengthEnd'>,
  existingRoads: Array<{ x1: number; z1: number; x2: number; z2: number }> = [],
  step = 4,
  otherOverpassPaths: OverpassPoint[][] = [],
): Array<{ x: number; y: number; z: number }> => {
  if (!points || points.length < 2) return [];
  const connectedStart = params.rampLengthStart !== undefined ? false
    : isEndpointConnectedToOverpass(points[0], otherOverpassPaths);
  const connectedEnd = params.rampLengthEnd !== undefined ? false
    : isEndpointConnectedToOverpass(points[points.length - 1], otherOverpassPaths);

  const cum: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  }
  const totalLength = cum[cum.length - 1];
  if (totalLength < 0.5) return [];
  const own = ownHeights(points, cum);

  const samples: Array<{ x: number; y: number; z: number }> = [];
  const count = Math.max(2, Math.ceil(totalLength / (points[0].eased ? 3 : step)) + 1);
  for (let k = 0; k < count; k++) {
    const s = (k / (count - 1)) * totalLength;
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const segLen = Math.max(cum[i] - cum[i - 1], 0.001);
    const t = (s - cum[i - 1]) / segLen;
    samples.push({
      x: points[i - 1].x + (points[i].x - points[i - 1].x) * t,
      y: own ? own(s) : elevationAt(s, totalLength, params.height, params.rampLength, connectedStart, connectedEnd, params.rampLengthStart, params.rampLengthEnd, points[0].eased),
      z: points[i - 1].z + (points[i].z - points[i - 1].z) * t,
    });
  }
  return samples;
};

/**
 * Turn a drawn path into deck tiles + pillars.
 * - Tiles follow the polyline, subdivided to ~tileLength so ramps read as smooth slopes.
 * - Pillars go under the elevated deck at pillarSpacing intervals, skipping any
 *   whose footprint would land on an existing road.
 */
export const buildOverpassGeometry = (
  points: OverpassPoint[],
  params: OverpassParams,
  existingRoads: Array<{ x1: number; z1: number; x2: number; z2: number; width?: number }> = [],
  opts: { connectedStart?: boolean; connectedEnd?: boolean; tileLength?: number; otherOverpasses?: Array<{ points: OverpassPoint[]; width: number; height?: number }> } = {}
): OverpassGeometry => {
  const { height, width, rampLength, rampLengthStart, rampLengthEnd, pillarSpacing } = params;
  const tileLength = opts.tileLength ?? 3;
  const otherOverpasses = opts.otherOverpasses ?? [];
  const otherPaths = otherOverpasses.map(o => o.points);
  // Suppress the ground ramp only when an end merges into ANOTHER ELEVATED overpass.
  // Roads are at ground level, so proximity to a road endpoint must not suppress the ramp.
  const connectedStart = rampLengthStart !== undefined ? false
    : (opts.connectedStart ?? isEndpointConnectedToOverpass(points[0], otherPaths));
  const connectedEnd = rampLengthEnd !== undefined ? false
    : (opts.connectedEnd ?? isEndpointConnectedToOverpass(points[points.length - 1], otherPaths));

  if (!points || points.length < 2) return { tiles: [], pillars: [], totalLength: 0 };

  // When an end merges into another overpass, snap it flush to that deck's side edge.
  if (connectedStart) {
    const snapped = snapToOverpassEdge(points[0], otherOverpasses);
    if (snapped) points = [snapped, ...points.slice(1)];
  }
  if (connectedEnd) {
    const snapped = snapToOverpassEdge(points[points.length - 1], otherOverpasses);
    if (snapped) points = [...points.slice(0, points.length - 1), snapped];
  }

  // Cumulative arclength at each path point
  const cum: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  }
  const totalLength = cum[cum.length - 1];
  if (totalLength < 0.5) return { tiles: [], pillars: [], totalLength: 0 };

  const elev = ownHeights(points, cum) ?? ((s: number) => elevationAt(s, totalLength, height, rampLength, connectedStart, connectedEnd, rampLengthStart, rampLengthEnd, points[0].eased));
  const posAt = (s: number): OverpassPoint => {
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const segLen = Math.max(cum[i] - cum[i - 1], 0.001);
    const t = (s - cum[i - 1]) / segLen;
    return {
      x: points[i - 1].x + (points[i].x - points[i - 1].x) * t,
      z: points[i - 1].z + (points[i].z - points[i - 1].z) * t,
    };
  };

  // --- Deck tiles ---
  const tiles: DeckTile[] = [];
  const tileCount = Math.max(1, Math.ceil(totalLength / tileLength));
  const step = totalLength / tileCount;
  for (let i = 0; i < tileCount; i++) {
    const s0 = i * step, s1 = (i + 1) * step;
    const p0 = posAt(s0), p1 = posAt(s1);
    const y0 = elev(s0), y1 = elev(s1);
    const run = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    if (run < 0.01) continue;
    const rise = y1 - y0;
    tiles.push({
      x: (p0.x + p1.x) / 2,
      y: (y0 + y1) / 2,
      z: (p0.z + p1.z) / 2,
      length: Math.hypot(run, rise),
      yaw: Math.atan2(-(p1.z - p0.z), p1.x - p0.x),
      pitch: Math.atan2(rise, run),
      isRamp: Math.abs(rise) > 0.001,
    });
  }

  // --- Pillars ---
  const pillars: OverpassPillar[] = [];
  const spacing = Math.max(pillarSpacing, 2);
  for (let s = spacing / 2; s < totalLength; s += spacing) {
    const y = elev(s);
    if (y < MIN_PILLAR_HEIGHT) continue;
    const p = posAt(s);
    const collides = existingRoads.some(r =>
      pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2) < (r.width ?? 4) / 2 + PILLAR_RADIUS + PILLAR_CLEARANCE
    );
    if (collides) continue;

    // A pillar is a solid column from the ground to its deck, so it would spear
    // any lower deck crossing beneath it. Skip those. A deck passing overhead is
    // fine — the pillar simply stands under it.
    const piercesOther = otherOverpasses.some(o => {
      if (o.height !== undefined && o.height > y) return false;
      for (let i = 1; i < o.points.length; i++) {
        const d = pointToSegmentDist(p.x, p.z, o.points[i - 1].x, o.points[i - 1].z, o.points[i].x, o.points[i].z);
        if (d < (o.width ?? 4) / 2 + PILLAR_RADIUS + PILLAR_CLEARANCE) return true;
      }
      return false;
    });
    if (piercesOther) continue;

    // The same goes for its own lower stretches, where a path passes over itself.
    const piercesItself = Array.from({ length: tileCount }, (_, i) => i * step).some(from => {
      const middle = from + step / 2;
      if (Math.abs(middle - s) < width * 1.5 || elev(middle) > y - DECK_THICKNESS) return false;
      const a = posAt(from), b = posAt(from + step);
      return pointToSegmentDist(p.x, p.z, a.x, a.z, b.x, b.z) < width / 2 + PILLAR_RADIUS + PILLAR_CLEARANCE;
    });
    if (piercesItself) continue;

    pillars.push({ x: p.x, z: p.z, height: y });
  }

  return { tiles, pillars, totalLength };
};

/** A saved bridge or overpass, as the server sends it. */
export interface OverpassRow {
  id: number;
  points: string | OverpassPoint[]; // JSON array of {x, z}
  height: number;
  width: number;
  ramp_length: number;
  ramp_length_start?: number | null;
  ramp_length_end?: number | null;
  pillar_spacing: number;
  /** What someone picked in place of the generator's choice. Empty is automatic. */
  style?: BridgeStyle | null;
  tower_height?: number | null;
  has_sidewalk?: number | boolean | null;
  /** Where the picked style stands, found when it was picked: the rest of its look, as JSON. */
  stands?: string | null;
}

export const DECK_THICKNESS = 0.5;

/** How far a hand's line may stray and still be straight. */
const STRAY = 0.5;
/** The two ends of a straight path, or null for a bent one or one with heights of its own along the way. A straight line drawn by hand has a point every few steps. */
export const straightEnds = (points: OverpassPoint[]): [OverpassPoint, OverpassPoint] | null => {
  const a = points[0], b = points[points.length - 1];
  if (points.length < 2 || (a.x === b.x && a.z === b.z) || points.some(p => p.y !== undefined)) return null;
  return points.every(p => pointToSegmentDist(p.x, p.z, a.x, a.z, b.x, b.z) <= STRAY) ? [a, b] : null;
};

const parseStand = (raw?: string | null): Omit<BridgeLook, 'style'> | undefined => {
  try { return JSON.parse(raw || 'null') ?? undefined; } catch { return undefined; }
};

/** The path of a saved bridge or overpass, with how it looks on its first point: the generator's choice, and over it what someone picked. */
export const bridgePoints = (row: Pick<OverpassRow, 'points' | 'style' | 'tower_height' | 'has_sidewalk' | 'stands'>): OverpassPoint[] => {
  const points = parseOverpassPoints(row.points), ends = straightEnds(points), own = points[0]?.look;
  const place = (row.style && parseStand(row.stands)) || own, style = row.style ?? own?.style;
  if (!ends || !place || !style) return points;
  // A style that was picked says nothing about lanes. A highway keeps its own.
  const look: BridgeLook = { ...place, style, walk: row.has_sidewalk == null ? place.walk : !!row.has_sidewalk, ...(own?.lanes ? { lanes: own.lanes } : {}),
    ...(row.tower_height ? { tall: row.tower_height } : {}) };
  return [{ ...ends[0], look }, ends[1]];
};

/** Each highway as one road from end to end. It is saved in pieces, as each stretch of it over water is a bridge, but the cars drive on, and there is only one. */
export const wholeDecks = <T extends { points: string | OverpassPoint[]; ramp_length?: number; ramp_length_end?: number | null }>(rows: T[]): T[] => {
  const level = rows.flatMap(row => {
    const ends = row.ramp_length === 0 && straightEnds(parseOverpassPoints(row.points));
    return ends ? [{ row, a: ends[0], b: ends[1] }] : [];
  });
  type Piece = (typeof level)[number];
  const next = (p: Piece) => level.find(q => Math.hypot(q.a.x - p.b.x, q.a.z - p.b.z) < .01 && pointToSegmentDist(p.b.x, p.b.z, p.a.x, p.a.z, q.b.x, q.b.z) < .01);
  const later = new Set(level.map(next));
  return rows.flatMap(row => {
    const first = level.find(p => p.row === row);
    if (!first) return [row];
    if (later.has(first)) return [];
    let last = first;
    for (let after = next(last); after; after = next(last)) last = after;
    return [last === first ? row : { ...row, points: [first.a, last.b], ramp_length_end: last.row.ramp_length_end }];
  });
};

/** The middle of a deck from one end to the other, by the very tiles tokens stand on. */
const tilePath = (tiles: DeckTile[]) => {
  const end = (t: DeckTile, way: 1 | -1) => {
    const flat = way * Math.cos(t.pitch) * t.length / 2;
    return { x: t.x + flat * Math.cos(t.yaw), y: t.y + way * Math.sin(t.pitch) * t.length / 2, z: t.z - flat * Math.sin(t.yaw) };
  };
  return [...tiles.map(t => end(t, -1)), end(tiles[tiles.length - 1], 1)];
};

/** The geometry of every saved bridge and overpass, each joined to the others as it is drawn. One that is a model of its own has a `look`, and its `path`. */
export const savedOverpasses = (rows: OverpassRow[], roads: Parameters<typeof buildOverpassGeometry>[2]) => {
  // Height travels with each parsed path so pillar placement can tell a deck
  // it would spear from one that merely passes overhead.
  const all = (rows || []).map(o => ({ points: bridgePoints(o), width: o.width || 4, height: o.height }));
  return (rows || []).flatMap((row, idx) => {
    const { points } = all[idx];
    if (points.length < 2) return [];
    const params = {
      height: row.height, width: row.width,
      rampLength: row.ramp_length,
      rampLengthStart: row.ramp_length_start ?? undefined,
      rampLengthEnd: row.ramp_length_end ?? undefined,
      pillarSpacing: row.pillar_spacing,
    };
    const built = buildOverpassGeometry(points, params, roads, { otherOverpasses: all.filter((_, i) => i !== idx) });
    // Gates and towers only stand on a straight one.
    const look = built.tiles.length && (points.length === 2 || points[0].look?.style === 'plain') ? points[0].look : undefined;
    return [{ row, points, params, look, path: look ? tilePath(built.tiles) : [], ...built }];
  });
};

const paths = new WeakMap<OverpassRow, { x: number; y: number; z: number }[]>();
/** The middle of a raised road with the look of 2.0. Empty for an older one. */
export const raisedPath = (row: OverpassRow) => {
  let path = paths.get(row);
  if (!path) paths.set(row, path = savedOverpasses([row], [])[0]?.path ?? []);
  return path;
};
