import { bridgePoints, comesDown, DECK_THICKNESS, pointToSegmentDist, raisedPath, sampleOverpassPath, wholeDecks, type OverpassPoint, type OverpassRow } from '../utils/overpassHelpers';
import { laneCenter, risen } from '../utils/overpassLook';
import { rampJoins, rampSplits, type RampJoin } from '../utils/ramps';
import { courseOf } from '../utils/deckCourse';
import { raisedJunctions } from '../utils/raisedJunctions';
import { CROSSING, type Deck, type Point, type Road } from './network';

// The raised roads of the map as the cars drive on them: a highway as one road whatever water it goes out over, cut where its ramps leave it and where another joins it.

/** The middle of the outer lane beside a ramp, where the ramp starts to widen: its cars come from there, or go there. */
export function besideRamp({ road, tip, along, off }: RampJoin, lanes: number) {
  const inward = (road.width / 2 - laneCenter(road.width, lanes, 2)) * (off ? -1 : 1);
  return { x: tip.x - along.z * inward, z: tip.z + along.x * inward };
}

/** From there along the ramp as it widens, up to where it has all of its width: with the road, around a bend too. */
function ontoRamp(join: RampJoin, lanes: number): Point[] {
  const start = besideRamp(join, lanes), { edge, rim, road, ramp } = join, last = edge.length - 1, lane = laneCenter(road.width, lanes, 2) - road.width / 2;
  return [{ ...start, y: edge[0].y }, ...edge.slice(1, -1).map((p, k) => {
    const i = k + 1, t = i / last, long = Math.hypot(rim[i].x - p.x, rim[i].z - p.z), out = lane + (ramp.width / 2 - lane) * t * t * (3 - 2 * t);
    return { x: p.x + (rim[i].x - p.x) / long * out, y: p.y, z: p.z + (rim[i].z - p.z) / long * out };
  })];
}

const onIt = (p: { x: number; z: number }, line: { x: number; z: number }[]) => line.slice(1).some((q, i) => pointToSegmentDist(p.x, p.z, line[i].x, line[i].z, q.x, q.z) < .1);

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** A raised road in the pieces its ramps cut it into. */
function cutAt(deck: Deck & { walls: number[] }, joins: { x: number; z: number; name: string }[]): Deck[] {
  const { path, walls, ends } = deck, a = path[0], b = path[path.length - 1], course = courseOf(path), length = course.bent ? course.length : Math.hypot(b.x - a.x, b.z - a.z);
  const far = (p: { x: number; z: number }) => (course.bent ? course.seen(p.x, p.z).s : ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / length);
  const places = joins.map(({ name, ...p }) => ({ name, at: far(p) })).filter(({ at }) => at > 1 && at < length - 1).sort((p, q) => p.at - q.at);
  const stations = path.map((p, i) => ({ p, at: course.bent ? course.places[i] : far(p), wall: walls[i] }));
  const between = (at: number) => {
    const i = Math.max(1, stations.findIndex(s => s.at >= at)), [from, to] = [stations[i - 1], stations[i]], t = (at - from.at) / Math.max(.001, to.at - from.at);
    return { p: { x: lerp(from.p.x, to.p.x, t), y: lerp(from.p.y, to.p.y, t), z: lerp(from.p.z, to.p.z, t) }, at, wall: lerp(from.wall, to.wall, t) };
  };
  const stops = [{ name: ends![0], at: 0 }, ...places, { name: ends![1], at: length }];
  return stops.slice(1).map((to, i) => {
    const from = stops[i], part = [i ? between(from.at) : stations[0], ...stations.filter(s => s.at > from.at + .1 && s.at < to.at - .1), i < places.length ? between(to.at) : stations[stations.length - 1]];
    return { ...deck, path: part.map(s => s.p), walls: part.map(s => s.wall), ends: [from.name, to.name] };
  });
}

export function trafficDecks(rows: OverpassRow[], roads: Road[]): Deck[] {
  const joins = rampJoins(rows), splits = rampSplits(rows), junctions = raisedJunctions(rows), whole = wholeDecks(rows).map(row => ({ row, points: bridgePoints(row) })).filter(({ points }) => points.length > 1);
  const lanesOf = (points: OverpassPoint[]) => points[0].look?.lanes;
  /** The place where a ramp and its road meet, by how far along the road it is. Two ramps across from each other there share it. */
  const nameOf = ({ road, tip }: RampJoin) => {
    const [{ x, z }] = bridgePoints(road), path = raisedPath(road), course = path.length > 1 ? courseOf(path) : null;
    return `join ${road.id} ${Math.round(course?.bent ? course.seen(tip.x, tip.z).s : Math.hypot(tip.x - x, tip.z - z))}`;
  };
  /** Where a road goes on as ramps. */
  const splitOf = (row: OverpassRow, end: number) => splits.find(s => (s.ramp === row ? s.end === end : s.road.id === row.id && s.roadEnd === end)), splitName = (s: typeof splits[number]) => `split ${s.road.id} ${s.roadEnd}`;
  // Which of the whole roads each one is part of.
  const partOf = (id: number) => { const row = rows.find(r => r.id === id)!; return whole.find(w => w.row.id === id) ?? whole.find(w => w.row.height === row.height && onIt(bridgePoints(row)[0], w.points)); };
  return whole.flatMap(({ row, points }, i): Deck[] => {
    const others = whole.filter((_, k) => k !== i).map(w => w.points);
    const sampled = sampleOverpassPath(points, { height: row.height, rampLength: row.ramp_length, rampLengthStart: row.ramp_length_start ?? undefined, rampLengthEnd: row.ramp_length_end ?? undefined }, roads, 4, others);
    if (sampled.length < 2) return [];
    // The middle of a car over the middle of the deck. A deck that ends in the street is buried a little there.
    const lift = points[0].eased || points[0].look ? .38 : .33, path: Point[] = sampled.map(({ x, y, z }) => ({ x, y: y + lift, z })), lanes = lanesOf(points);
    const [start, end] = comesDown(row), mine = joins.filter(({ ramp }) => ramp === row), parts = [splitOf(row, 0), splitOf(row, 1)];
    const ends: NonNullable<Deck['ends']> = [start ? null : `start ${row.id} ${i}`, end ? null : `end ${row.id} ${i}`];
    parts.forEach((split, k) => { if (split) ends[k] = splitName(split); });
    if (mine.length) {
      const [first, last] = ([0, 1] as const).map(k => mine.find(j => j.end === k)), beside = (join?: RampJoin) => (join ? ontoRamp(join, lanesOf(bridgePoints(join.road)) ?? 2).map(p => ({ ...p, y: p.y + lift })) : []);
      if (first) ends[0] = nameOf(first);
      if (last) ends[1] = nameOf(last);
      return [{ path: [...beside(first), ...path, ...beside(last).reverse()], width: row.width, way: mine.some(j => j.off === (j.end === 1)) ? -1 : 1, ends }];
    }
    // One that stops at another goes on to the middle of it, where they meet.
    const crossed = junctions.map((j, k) => ({ ...j, name: `${CROSSING}${k}` })).filter(j => partOf(j.through)?.row === row || j.side === row.id);
    for (const { side, off, on, at, name } of crossed) {
      if (side !== row.id || (Number.isFinite(off) && Number.isFinite(on))) continue;
      const first = !Number.isFinite(off);
      path[first ? 'unshift' : 'push']({ ...at, y: row.height + lift });
      sampled[first ? 'unshift' : 'push']({ ...at, y: row.height });
      ends[first ? 0 : 1] = name;
    }
    const deck = { path, width: row.width || 4, lanes, walls: sampled.map(s => (lanes ? risen(s.y + DECK_THICKNESS / 2) : 0)), ends };
    const own = new Map(joins.filter(({ road }) => road.id === row.id).map(join => [nameOf(join), { ...join.tip, name: nameOf(join) }]));
    const cuts = [...own.values(), ...crossed.filter(j => !ends.includes(j.name)).map(({ at, name }) => ({ ...at, name }))];
    return cuts.length ? cutAt(deck, cuts) : [deck];
  });
}
