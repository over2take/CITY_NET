import type { RoadSegment } from './roadHelpers';

/** The stretch of a street that lies within `reach` of another, as distances from its start. */
type Covered = (r: RoadSegment, by: RoadSegment, reach: number) => [number, number] | undefined;

/** An older crossing this close to where the newer streets begin has no room left for its corners. */
const ROOM = 18;
const lengthOf = (r: RoadSegment) => Math.hypot(r.x2 - r.x1, r.z2 - r.z1);
const part = (r: RoadSegment, from: number, to: number): RoadSegment => {
  const long = lengthOf(r), at = (d: number) => (d <= 0 ? [r.x1, r.z1] : d >= long ? [r.x2, r.z2] : [r.x1 + (r.x2 - r.x1) * d / long, r.z1 + (r.z2 - r.z1) * d / long]);
  const [x1, z1] = at(from), [x2, z2] = at(to);
  return { ...r, x1, z1, x2, z2 };
};

/** Which street each piece is of. Pieces that carry on from each other, with nothing else there, are one. */
function streetsOf(roads: RoadSegment[]) {
  const up = new Map(roads.map(r => [r, r])), whole = (r: RoadSegment): RoadSegment => { while (up.get(r) !== r) r = up.get(r)!; return r; }, meet = new Map<string, RoadSegment[]>();
  for (const r of roads) for (const [x, z] of [[r.x1, r.z1], [r.x2, r.z2]]) {
    const key = `${Math.round(x * 10)},${Math.round(z * 10)}`;
    meet.set(key, [...meet.get(key) ?? [], r]);
  }
  for (const here of meet.values()) if (here.length === 2) up.set(whole(here[0]), whole(here[1]));
  return whole;
}

/**
 * The links of ramps come to a street at a slant and are short, which the older way of drawing a crossing has no answer for. So the
 * part of an older street around them is drawn the newer way, with any crossing near it, and the rest of it as it always was.
 * `seams` are where one goes over into the other. `walk` is the width of a sidewalk.
 */
export function aroundLinks(roads: RoadSegment[], links: RoadSegment[], covered: Covered, walk: number) {
  const old = roads.filter(r => !links.includes(r) && lengthOf(r) > 1e-3), near = new Map<RoadSegment, [number, number]>(), whole = streetsOf(old);
  const band = (a: RoadSegment, b: RoadSegment) => ((a.width ?? 4) + (b.width ?? 4)) / 2 + 2 * walk, queue: RoadSegment[] = [];
  const take = (r: RoadSegment, stretch: [number, number] | undefined) => {
    if (!stretch) return;
    const had = near.get(r), now: [number, number] = had ? [Math.min(had[0], stretch[0]), Math.max(had[1], stretch[1])] : stretch;
    if (had && now[0] > had[0] - .01 && now[1] < had[1] + .01) return;
    near.set(r, now);
    if (!queue.includes(r)) queue.push(r);
  };
  for (const link of links) if (lengthOf(link) > 1e-3) for (const r of old) take(r, covered(r, link, band(r, link)));
  for (let r = queue.shift(); r; r = queue.shift()) {
    const here = part(r, ...near.get(r)!);
    for (const other of old) {
      // That one's turn comes too, and takes as much of this one.
      if (whole(other) !== whole(r) && covered(here, other, band(r, other) + ROOM)) take(other, covered(other, r, band(r, other)));
    }
  }
  const rest: RoadSegment[] = [], joined: RoadSegment[] = [...links], seams: { x: number; z: number; walk: true }[] = [];
  for (const r of roads) {
    const stretch = near.get(r);
    if (!stretch) { if (!links.includes(r)) rest.push(r); continue; }
    // A piece too short to see goes with the rest.
    const long = lengthOf(r), from = stretch[0] < 1 ? 0 : stretch[0], to = stretch[1] > long - 1 ? long : stretch[1], mid = part(r, from, to);
    joined.push(mid);
    if (from > 0) rest.push(part(r, 0, from));
    if (to < long) rest.push(part(r, to, long));
  }
  const is = (x: number, z: number) => (r: RoadSegment) => Math.min(Math.hypot(r.x1 - x, r.z1 - z), Math.hypot(r.x2 - x, r.z2 - z)) < .05;
  for (const r of joined.slice(links.length)) for (const [x, z] of [[r.x1, r.z1], [r.x2, r.z2]]) if (rest.some(is(x, z))) seams.push({ x, z, walk: true });
  return { rest, joined, seams };
}
