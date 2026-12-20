import { pointToSegmentDist } from '../../../utils/overpassHelpers';
import type { RoadSegment } from '../../types';
import { submergedSpans, segmentCrossing, type Polygon } from '../../water';

type Point = { x: number; z: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const ends = (r: RoadSegment) => [{ x: r.x1, z: r.z1 }, { x: r.x2, z: r.z2 }];
const gap = (p: Point, r: RoadSegment) => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2);

const segment = (a: Point, b: Point, width: number) => ({ x1: a.x, z1: a.z, x2: b.x, z2: b.z, width });

function overlaps(a: RoadSegment, b: RoadSegment, sidewalk: number) {
  const clearance = ((a.width ?? 4) + (b.width ?? 4)) / 2 + 2 * sidewalk;
  return !!segmentCrossing(a, b) || ends(a).some(p => gap(p, b) < clearance) ||
    ends(b).some(p => gap(p, a) < clearance);
}

interface JunctionProfile {
  inside?: (p: Point, margin: number) => boolean;
  reserved?: RoadSegment[];
  maxLocalWidth: number;
  minSpacing: number;
  sidewalk: number;
}

/** When two streets and a waterfront bend enclose a triangle too narrow
 * for both sidewalks, keep the wider approach and end the other at it.
 * Process by rank so a connection never depends on another pending trim. */
export function fitBankJunctions(roads: RoadSegment[], bank: RoadSegment[], profile: JunctionProfile, protectedEnds: Point[] = []) {
  if (!bank.length) return roads;
  const fitted = new Map<RoadSegment, RoadSegment>();
  const retained: { road: RoadSegment; mouth: Point; shore: RoadSegment }[] = [];
  const reserved = (p: Point) => protectedEnds.some(q => distance(p, q) < 0.001);
  const priority = (r: RoadSegment) => ends(r).some(reserved) ? Infinity : r.width ?? 0;
  const ranked = [...roads].sort((a, b) => priority(b) - priority(a));
  for (const road of ranked) {
    const [a, b] = ends(road);
    const width = road.width ?? 0;
    const trim = (mouth: Point, inland: Point) => {
      if (!width || width > profile.maxLocalWidth || reserved(mouth)) return mouth;
      const shore = bank.find(r => gap(mouth, r) < 0.001);
      if (!shore) return mouth;
      let nearest: Point | undefined;
      for (const other of retained) {
        if (other.shore !== shore && !ends(other.shore).some(p => gap(p, shore) < 0.001)) continue;
        const hit = segmentCrossing(road, other.road);
        if (!hit || distance(hit, inland) < profile.minSpacing) continue;
        const run = distance(hit, mouth);
        if (run < 0.001 || run > profile.minSpacing * 2 ||
          distance(hit, other.mouth) > profile.minSpacing * 2) continue;
        const room = ((shore.width ?? 0) + width) / 2 + 2 * profile.sidewalk;
        if (gap(hit, shore) >= room && distance(mouth, other.mouth) >= profile.minSpacing) continue;
        if (!nearest || run < distance(nearest, mouth)) nearest = hit;
      }
      if (!nearest) return mouth;
      // Never strand another side street between the proposed cut and the bank.
      const run = distance(nearest, mouth);
      const skipped = roads.some(r => {
        if (r === road) return false;
        const crossing = segmentCrossing(road, r);
        return crossing && distance(crossing, mouth) < run - 0.001;
      });
      return skipped ? mouth : nearest;
    };
    const start = trim(a, b), end = trim(b, a);
    const remaining = distance(a, b) - distance(a, start) - distance(b, end);
    const result = (start === a && end === b) || remaining < profile.minSpacing
      ? road : { ...road, x1: start.x, z1: start.z, x2: end.x, z2: end.z };
    fitted.set(road, result);
    for (const mouth of ends(result)) {
      const shore = bank.find(r => gap(mouth, r) < 0.001);
      if (shore) retained.push({ road: result, mouth, shore });
    }
  }
  return roads.map(r => fitted.get(r)!);
}

/** Fit a local surface T without rotating the through street or moving earlier
 * intersections. Only the free end of the approach may change direction. */
export function fitSurfaceTurns(roads: RoadSegment[], bank: RoadSegment[], profile: JunctionProfile,
  water: Polygon[], protectedEnds: Point[]) {
  const network = [...roads, ...bank];
  const result: RoadSegment[] = [];
  for (const road of roads) {
    const width = road.width ?? 0;
    const fit = (mouth: Point, far: Point) => {
      if (!width || width > profile.maxLocalWidth || protectedEnds.some(p => distance(p, mouth) < .001)) return;
      const hosts = network.filter(r => r !== road && gap(mouth, r) < .001);
      if (hosts.length !== 1) return;
      const host = hosts[0];
      const [a, b] = ends(host);
      const length = distance(a, b), run = distance(mouth, far);
      if (!length || !run) return;
      const x = (b.x - a.x) / length, z = (b.z - a.z) / length;
      const dx = (far.x - mouth.x) / run, dz = (far.z - mouth.z) / run;
      const sine = x * dz - z * dx;
      if (Math.abs(sine) >= Math.sin(Math.PI / 3) || Math.abs(sine) < .5) return;
      // At a square T each curb needs the wider half-road plus a sidewalk
      // and the curve margin within its 45% share of the arm.
      const half = Math.max(width, host.width ?? 4) / 2;
      const corner = Math.max(profile.sidewalk + .15, Math.min(width, host.width ?? 4) / 2);
      const room = (half + corner) / .45 + .01;
      if (length < 2 * room || Math.min(distance(a, mouth), distance(b, mouth)) < .001) return;
      const along = Math.max(room, Math.min(length - room, distance(a, mouth)));
      // Cross by less than the node tolerance so rounding cannot detach the endpoint.
      const join = { x: a.x + along * x + Math.sign(sine) * z * 1e-8, z: a.z + along * z - Math.sign(sine) * x * 1e-8 };
      const depth = (room + .5) * Math.sign(sine);
      const knee = { x: join.x - depth * z, z: join.z + depth * x };
      if (profile.inside && !profile.inside(knee, width / 2 + profile.sidewalk)) return;
      const lead = segment(join, knee, width);
      if (!segmentCrossing(lead, host) || !segmentCrossing(host, lead)) return;
      for (const reach of [2.5, 2.25, 2, 1.75, 1.5, 1.25].map(scale => scale * profile.minSpacing)) {
        if (run < reach + profile.minSpacing) continue;
        const anchor = { x: mouth.x + reach * dx, z: mouth.z + reach * dz };
        const turn = segment(knee, anchor, width);
        const advance = reach * Math.abs(sine) - Math.abs(depth);
        if (advance < .2 * distance(knee, anchor) || distance(knee, anchor) < room) continue;
        const removed = segment(mouth, anchor, width);
        const blocked = network.some(other => {
          if (other === road || other === host) return false;
          return segmentCrossing(removed, other) || gap(join, other) < room - .001 ||
            [lead, turn].some(part => overlaps(part, other, profile.sidewalk));
        });
        if (blocked || [lead, turn].some(r => submergedSpans(water, r).length ||
          profile.reserved?.some(other => overlaps(r, other, profile.sidewalk)))) continue;
        return [lead, turn, segment(anchor, far, width)];
      }
    };
    const [a, b] = ends(road);
    const parts = fit(a, b) ?? fit(b, a)?.reverse().map(r => segment(ends(r)[1], ends(r)[0], width));
    if (parts) {
      network.splice(network.indexOf(road), 1, ...parts);
      result.push(...parts);
    } else result.push(road);
  }
  return result;
}

/** Continue a free end to the first transverse street, or reserve a return
 * loop. The flat side of the loop gives the stem a full three-arm junction. */
export function finishLocalEnds(roads: RoadSegment[], profile: JunctionProfile, water: Polygon[],
  protectedEnds: Point[]) {
  const inside = profile.inside ?? (() => true);
  const network = roads.slice();
  for (const [i, road] of roads.entries()) {
    const width = road.width ?? 0;
    if (!width || width > profile.maxLocalWidth) continue;
    for (const start of [true, false]) {
      const current = network[i];
      const [p, q] = start ? ends(current) : ends(current).reverse();
      const length = distance(p, q);
      const margin = width / 2 + profile.sidewalk;
      if (!length || !inside(p, margin) || protectedEnds.some(a => distance(a, p) < .001)) continue;
      const others = network.filter(r => r !== current);
      if (others.some(r => gap(p, r) < .001)) continue;
      const x = (p.x - q.x) / length, z = (p.z - q.z) / length;
      const at = (run: number, side = 0) => ({ x: p.x + x * run - z * side, z: p.z + z * run + x * side });
      const ray = segment(p, at(profile.minSpacing * 1.5), width);
      const first = others.flatMap(r => {
        const hit = segmentCrossing(ray, r);
        return hit ? [{ r, run: distance(hit, p) }] : [];
      }).sort((a, b) => a.run - b.run)[0];
      if (first) {
        const [a, b] = ends(first.r);
        const across = Math.abs(x * (b.z - a.z) - z * (b.x - a.x)) / distance(a, b);
        const tip = at(first.run + 1e-8);
        const extension = segment(p, tip, width);
        if (across < Math.sin(Math.PI / 3) || !inside(tip, 0) ||
          submergedSpans(water, extension).length) continue;
        if (profile.reserved?.some(r => overlaps(extension, r, profile.sidewalk))) continue;
        if (first.run > profile.sidewalk && (Math.min(distance(tip, a), distance(tip, b)) < profile.minSpacing ||
          others.some(r => r !== first.r && gap(tip, r) < profile.minSpacing))) continue;
        network[i] = start ? segment(tip, q, width) : segment(q, tip, width);
        continue;
      }
      const radius = profile.minSpacing;
      if (length < radius || others.some(r => gap(p, r) < radius)) continue;
      const points = [at(0, -radius), at(0, radius), at(radius, radius), at(1.7 * radius, .7 * radius),
        at(2 * radius), at(1.7 * radius, -.7 * radius), at(radius, -radius)];
      const loop = points.map((a, j) => segment(a, points[(j + 1) % points.length], width));
      if (points.some(a => !inside(a, margin)) || loop.some(part => submergedSpans(water, part).length ||
        [...others, ...profile.reserved ?? []].some(other => overlaps(part, other, profile.sidewalk)))) continue;
      network.push(...loop);
    }
  }
  return network;
}
