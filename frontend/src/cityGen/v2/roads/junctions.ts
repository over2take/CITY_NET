import { distance, ends, gap, overlaps, segment, streetGraph, type Point } from './network';
import type { RoadSegment } from '../../types';
import { submergedSpans, segmentCrossing, type Polygon } from '../../water';

export { distance, ends, gap, overlaps, segment, type Point } from './network';

export interface JunctionProfile {
  history?: number;
  maxGap?: number;
  blocked?: (part: RoadSegment) => boolean;
  inside?: (p: Point, margin: number) => boolean;
  reserved?: RoadSegment[];
  bankWidth?: number;
  maxLocalWidth: number;
  minSpacing: number;
  sidewalk: number;
  /** Streets run at any angle here and meet others as they are laid: none bends to end square, and none ends in a loop. */
  leaning?: boolean;
}

/** The strip between a bank and the road along it is nowhere wider than this. */
const STRIP = 12;

/** A street that runs up to a bank ends where it crosses the road along it, and stays as
 * straight as it was laid. What lies between that road and the bank is no street of its own.
 * `offBank` is how far a point is from the nearest bank. */
export function meetBank(roads: RoadSegment[], bank: RoadSegment[], offBank: (p: Point) => number): RoadSegment[] {
  if (!bank.length) return roads;
  return roads.flatMap(road => {
    const line = ends(road), size = distance(line[0], line[1]);
    const beside = (from: Point, tip: Point) => Array.from({ length: Math.ceil(distance(from, tip) / 4) }, (_, i) => {
      const t = 4 * i / distance(from, tip);
      return offBank({ x: tip.x + (from.x - tip.x) * t, z: tip.z + (from.z - tip.z) * t });
    }).every(off => off < STRIP);
    let crossings: Point[] | undefined;
    const [a, b] = line.map((tip, i) => {
      if (offBank(tip) > .05) return tip;
      // The road along the bank can also end right on this one, at the edge of the map.
      crossings ??= bank.flatMap(r => segmentCrossing(road, r) ?? ends(r).filter(p => gap(p, road) < .05));
      const [first = line[1 - i]] = [...crossings].sort((p, q) => distance(p, tip) - distance(q, tip));
      return beside(first, tip) ? first : tip;
    });
    if (a === line[0] && b === line[1]) return [road];
    // Nothing is left of it when both its ends come to the same place, or pass each other.
    const left = (b.x - a.x) * (line[1].x - line[0].x) + (b.z - a.z) * (line[1].z - line[0].z) > .001 * size;
    return left ? [{ ...road, x1: a.x, z1: a.z, x2: b.x, z2: b.z }] : [];
  });
}

/** An end that is almost at a bend of the road along the bank goes to it. Joined later, the bend would come to the end instead, and the
 * road along the bank would leave every other street that meets it there. */
export function meetBends(roads: RoadSegment[], bank: RoadSegment[], reach: number): RoadSegment[] {
  const bends = bank.flatMap(ends);
  return roads.flatMap(road => {
    const [a, b] = ends(road).map(tip => bends.filter(p => distance(p, tip) < reach).sort((p, q) => distance(p, tip) - distance(q, tip))[0] ?? tip);
    return distance(a, b) > .5 ? [{ ...road, x1: a.x, z1: a.z, x2: b.x, z2: b.z }] : [];
  });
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
        if (blocked || [lead, turn].some(r => profile.blocked?.(r) || submergedSpans(water, r).length ||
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

export function returnLoop(at: (run: number, side?: number) => Point, radius: number, width: number) {
  const points = [at(0, -radius), at(0, radius), at(radius, radius), at(1.7 * radius, .7 * radius),
    at(2 * radius), at(1.7 * radius, -.7 * radius), at(radius, -radius)];
  const loop = points.map((a, j) => segment(a, points[(j + 1) % points.length], width));
  return { points, loop };
}

/** Continue a free end to the first transverse street, or reserve a return
 * loop. The flat side of the loop gives the stem a full three-arm junction. */
export function finishLocalEnds(roads: RoadSegment[], profile: JunctionProfile, water: Polygon[],
  protectedEnds: Point[], clear?: (part: RoadSegment) => boolean) {
  const inside = profile.inside ?? (() => true);
  const network = roads.slice();
  for (const [i, road] of roads.entries()) {
    const width = road.width ?? 0;
    if (!width || (width > profile.maxLocalWidth && width !== profile.bankWidth)) continue;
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
      // A tilted avenue can leave a stub shorter than its own half-width.
      // Look back through that stub as well as forward across a gap.
      const ray = segment(at(-Math.min(profile.maxLocalWidth, length / 2)), at(profile.minSpacing * 1.5), width);
      const first = others.flatMap(r => {
        const hit = segmentCrossing(ray, r);
        if (!hit) return [];
        const run = (hit.x - p.x) * x + (hit.z - p.z) * z;
        return run < -(r.width ?? 4) / 2 - profile.sidewalk ? [] : [{ r, hit, run }];
      }).sort((a, b) => a.run - b.run)[0];
      if (first) {
        const [a, b] = ends(first.r);
        const across = Math.abs(x * (b.z - a.z) - z * (b.x - a.x)) / distance(a, b);
        const beyond = at(first.run + 1e-8);
        const tip = inside(beyond, 0) ? beyond : first.hit;
        const extension = segment(p, tip, width);
        if (first.run > 0) {
          if (profile.history && streetGraph(network, profile.reserved).recent(current, p, profile.history)(first.r, tip)) continue;
          // Check both edges of the driving surface as well as the center.
          // A bank sidewalk can follow the shore right up to the boundary.
          if ([-width / 2, width / 2].some(side =>
            submergedSpans(water, segment(at(0, side), at(first.run, side), width)).length)) continue;
        }
        if (across < Math.sin(Math.PI / 3) || !inside(tip, 0) ||
          submergedSpans(water, extension).length) continue;
        if (profile.blocked?.(extension) || profile.reserved?.some(r => overlaps(extension, r, profile.sidewalk))) continue;
        // Ends already inside the receiving pavement belong to that road.
        // The surface stage resolves any competing opposite approach.
        const insideMouth = first.run <= (first.r.width ?? 4) / 2 + profile.sidewalk;
        if (!insideMouth && (Math.min(distance(tip, a), distance(tip, b)) < profile.minSpacing ||
          others.some(r => r !== first.r && gap(tip, r) < profile.minSpacing))) continue;
        network[i] = start ? segment(tip, q, width) : segment(q, tip, width);
        continue;
      }
      if (profile.leaning) continue;
      const radius = profile.minSpacing;
      // Give the nearest-frontage search a chance before using a loop.
      const reach = profile.maxGap;
      if (reach && others.some(r => gap(p, r) <= reach)) continue;
      if (width > profile.maxLocalWidth || length < radius || others.some(r => gap(p, r) < radius)) continue;
      const { points, loop } = returnLoop(at, radius, width);
      if (points.some(a => !inside(a, margin)) || loop.some(part => clear?.(part) === false || profile.blocked?.(part) || submergedSpans(water, part).length ||
        [...others, ...profile.reserved ?? []].some(other => overlaps(part, other, profile.sidewalk)))) continue;
      network.push(...loop);
    }
  }
  return network;
}

/** Give a fixed bridge link a straight waterfront crossing. Move only the
 * nearest bank bend, leaving deck, flat link and inland street untouched. */
export function fitLandingStreets(roads: RoadSegment[], links: RoadSegment[], bankWidth: number,
  profile: JunctionProfile, water: Polygon[]) {
  let network = roads;
  const edges = water.flatMap(({ points }) => points.map((p, i) =>
    segment(p, points[(i + 1) % points.length], 0)));
  for (const link of links) {
    const [mouth, foot] = ends(link);
    const host = network.find(r => r.width === bankWidth && gap(mouth, r) < .001);
    if (!host) continue;
    const [a, b] = ends(host);
    const length = distance(a, b), run = distance(mouth, foot);
    if (!length || !run) continue;
    const dx = (foot.x - mouth.x) / run, dz = (foot.z - mouth.z) / run;
    const tangent = { x: (b.x - a.x) / length, z: (b.z - a.z) / length };
    const skew = dx * tangent.x + dz * tangent.z;
    const reach = bankWidth + profile.sidewalk / 2 + Math.max(0, (link.width ?? 4) - bankWidth) / 2;
    if (Math.abs(skew) > .8 || (Math.abs(skew) < .35 &&
      Math.min(distance(a, mouth), distance(b, mouth)) >= reach)) continue;

    // Keep some of the bank's direction while opening the acute corners.
    const along = Math.max(-.23, Math.min(.23, skew));
    const across = Math.sign(dx * tangent.z - dz * tangent.x) * Math.sqrt(1 - along * along);
    const x = dx * along - dz * across, z = dz * along + dx * across;
    const replaced = new Set([host]);
    const pieces: RoadSegment[] = [];
    const arm = (end: Point, sign: number) => {
      const elbow = { x: mouth.x + sign * reach * x, z: mouth.z + sign * reach * z };
      if (profile.inside && !profile.inside(elbow, bankWidth / 2 + profile.sidewalk)) return;
      let outer = end;
      if (distance(end, mouth) < reach + bankWidth) {
        // At an existing bend the inland street also ends here. Only
        // consume the next bank arm, retaining every road at the fixed node.
        const neighbors = network.filter(r => r !== host && gap(end, r) < .001 &&
          (distance(end, mouth) >= .001 || r.width === bankWidth));
        if (neighbors.length !== 1 || neighbors[0].width !== bankWidth) return;
        const next = neighbors[0];
        const far = ends(next).find(p => distance(p, end) > .001);
        if (!far || !ends(next).some(p => distance(p, end) < .001)) return;
        replaced.add(next);
        outer = far;
      }
      if (distance(outer, elbow) < bankWidth || (outer.x - elbow.x) * sign * x +
        (outer.z - elbow.z) * sign * z < .5 * distance(outer, elbow)) return;
      pieces.push(sign < 0 ? segment(outer, elbow, bankWidth) : segment(elbow, outer, bankWidth));
      return elbow;
    };
    const left = arm(a, -1), right = arm(b, 1);
    if (!left || !right) continue;
    pieces.splice(1, 0, segment(left, right, bankWidth));
    const outside = network.filter(r => !replaced.has(r));
    const fixed = [mouth, ends(pieces[0])[0], ends(pieces[2])[1]];
    const shared = (p: Point) => fixed.some(q => distance(p, q) < .001);
    const cutsAccess = (r: RoadSegment) => outside.some(other => {
      const hit = segmentCrossing(r, other);
      return (hit && !shared(hit)) || ends(other).some(p => !shared(p) && gap(p, r) < .001);
    });
    if ([...replaced, ...pieces].some(cutsAccess) || pieces.some(r =>
      profile.blocked?.(r) || submergedSpans(water, r).length || edges.some(edge => overlaps(r, edge, profile.sidewalk / 2)))) continue;
    network = network.flatMap(r => r === host ? pieces : replaced.has(r) ? [] : [r]);
  }
  return network;
}

/** A short spur between a bridge approach and its own bank creates two
 * competing junctions. Join the approach inland instead, keeping the
 * path to the waterfront via the landing. */
export function fitLandingSpurs(roads: RoadSegment[], links: RoadSegment[], profile: JunctionProfile, water: Polygon[]) {
  let network = roads;
  const mouths = links.map(r => ends(r)[0]);
  for (const link of links) {
    const [mouth, foot] = ends(link);
    // Only the arm following the bridge axis can be its traffic approach.
    const approach = network.find(r => r.width !== profile.bankWidth && ends(r).some(p => distance(p, mouth) < .001) &&
      ends(r).some(p => distance(p, mouth) > .001 &&
        (p.x - mouth.x) * (mouth.x - foot.x) + (p.z - mouth.z) * (mouth.z - foot.z) >=
        .94 * distance(p, mouth) * distance(mouth, foot)));
    if (!approach) continue;
    const inland = ends(approach).find(p => distance(p, mouth) > .001);
    if (!inland) continue;
    const length = distance(mouth, inland);
    for (const road of network) {
      if (road === approach || road.width === profile.bankWidth || !road.width) continue;
      const shared = ends(road).some(p => distance(p, mouth) < .001);
      if (shared && road.width > profile.maxLocalWidth) continue;
      const hit = shared ? mouth : segmentCrossing(road, approach);
      if (!hit || distance(hit, mouth) > 2 * profile.minSpacing) continue;
      const [p, q] = ends(road);
      const reverse = distance(hit, p) > distance(hit, q);
      const [tip, far] = reverse ? [q, p] : [p, q];
      // A clipped boulevard can graze a loose bank end and then stop at
      // the water. Retain the bank as the through route to the perimeter.
      const loose = !shared && distance(hit, mouth) < profile.minSpacing && network.find(r => {
        if (r.width !== profile.bankWidth) return false;
        const crossing = segmentCrossing(r, road);
        return crossing && ends(r).some(end => distance(end, tip) < 1.5 * profile.minSpacing &&
          distance(crossing, end) < profile.sidewalk && !network.some(s => s !== r && gap(end, s) < .001));
      });
      if ((!shared && distance(hit, tip) < .001) || distance(hit, tip) > (loose ? 4 : 2.5) * profile.minSpacing ||
        mouths.some(m => distance(m, tip) < .001 && distance(m, mouth) > .001) ||
        (!loose && !network.some(r => r.width === profile.bankWidth && gap(tip, r) < .001))) continue;
      const others = network.filter(r => r !== road && r !== approach);
      if (others.some(r => r.width !== profile.bankWidth && gap(tip, r) < .001)) continue;
      const run = Math.max(distance(hit, mouth), profile.minSpacing * (loose ? 1.375 : 1.25));
      if (length < run + profile.minSpacing) continue;
      const join = { x: mouth.x + (inland.x - mouth.x) * run / length,
        z: mouth.z + (inland.z - mouth.z) * run / length };
      const reach = profile.minSpacing * (shared || loose ? 2.5 : 2);
      const remaining = distance(hit, far);
      if (remaining < reach + profile.minSpacing) continue;
      const anchor = { x: hit.x + (far.x - hit.x) * reach / remaining,
        z: hit.z + (far.z - hit.z) * reach / remaining };
      const removed = segment(tip, anchor, road.width);
      if (profile.blocked?.(removed) || others.some(r => {
        const cross = segmentCrossing(removed, r);
        if (r === loose && cross && ends(r).some(p => distance(p, cross) < profile.sidewalk)) return false;
        return (cross && distance(cross, tip) > .001) || ends(r).some(p =>
          gap(p, removed) < .001 && distance(p, tip) > .001);
      })) continue;
      const end = { x: join.x + (join.x - anchor.x) * 1e-9, z: join.z + (join.z - anchor.z) * 1e-9 };
      const turn = segment(end, anchor, road.width);
      const alignment = Math.abs((anchor.x - end.x) * (inland.x - mouth.x) +
        (anchor.z - end.z) * (inland.z - mouth.z));
      if (alignment > .5 * length * distance(anchor, end)) continue;
      if (profile.blocked?.(turn) || submergedSpans(water, turn).length ||
        [...others, ...profile.reserved ?? []].some(r => overlaps(turn, r, profile.sidewalk))) continue;
      const parts = reverse ? [segment(far, anchor, road.width), segment(anchor, end, road.width)] :
        [turn, segment(anchor, far, road.width)];
      network = network.flatMap(r => r === road ? parts : [r]);
      break;
    }
  }
  return network;
}
