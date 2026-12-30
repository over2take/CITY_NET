import { streetGraph } from './network';
import type { RoadSegment } from '../../types';
import { segmentCrossing, submergedSpans, type Polygon } from '../../water';
import { distance, ends, gap, overlaps, segment, type JunctionProfile, type Point } from './junctions';

export type StitchProfile = JunctionProfile & { maxGap: number; bankWidth: number;
  /** A street that stays on its line: no end of it moves for a better corner. */
  still?: (road: RoadSegment) => boolean };
type Arm = { road: RoadSegment; tip: Point; far: Point; start: boolean };

const epsilon = .001;
const direction = (a: Point, b: Point) => {
  const length = distance(a, b);
  return { x: (b.x - a.x) / length, z: (b.z - a.z) / length };
};
const dot = (a: Point, b: Point) => a.x * b.x + a.z * b.z;
const at = (p: Point, u: Point, run: number) => ({ x: p.x + u.x * run, z: p.z + u.z * run });
const arms = (road: RoadSegment): Arm[] => {
  const [a, b] = ends(road);
  return [{ road, tip: a, far: b, start: true }, { road, tip: b, far: a, start: false }];
};

// Keep each input's orientation. Only the last stretch before a junction bends.
function redirect({ road, far, start }: Arm, anchor: Point, node: Point) {
  const width = road.width!;
  return start ? [segment(node, anchor, width), segment(anchor, far, width)] :
    [segment(far, anchor, width), segment(anchor, node, width)];
}

// A short terminal bank can double back beside a street that already
// takes traffic to the edge. Stop at that street's mouth if it is the
// first contact on the way back and the two form a continuous bend.
function foldBankTails(roads: RoadSegment[], profile: StitchProfile, fixed: (p: Point) => boolean) {
  const { bankWidth, minSpacing } = profile;
  let network = roads;
  for (const road of roads) {
    if (road.width !== bankWidth || !network.includes(road)) continue;
    for (const { tip, far } of arms(road)) {
      if (fixed(tip) || network.some(r => r !== road && gap(tip, r) < epsilon)) continue;
      const neighbors = network.filter(r => r !== road && gap(far, r) < epsilon);
      const next = neighbors.length === 1 && neighbors[0].width === bankWidth ? neighbors[0] : undefined;
      const end = next && ends(next).some(p => distance(p, far) < epsilon) && ends(next).find(p => distance(p, far) > epsilon);
      const others = network.filter(r => r !== road && r !== next);
      const contacts = others.flatMap(r => ends(r).flatMap(p => {
        const host = gap(p, road) < epsilon ? road : next && gap(p, next) < epsilon ? next : undefined;
        return host ? [{ p, r, host }] : [];
      })).sort((a, b) => distance(tip, a.p) - distance(tip, b.p));
      const hit = contacts[0];
      if (!hit || hit.r.width === bankWidth || fixed(hit.p) || distance(tip, hit.p) > 2 * minSpacing) continue;
      const back = hit.host === road ? far : end;
      const onward = ends(hit.r).find(p => distance(p, hit.p) > epsilon);
      if (!back || !onward || distance(hit.p, back) < bankWidth ||
        dot(direction(back, hit.p), direction(hit.p, onward)) < .8) continue;
      const cut = hit.host === road ? [segment(tip, hit.p, bankWidth)] :
        [road, segment(far, hit.p, bankWidth)];
      if (cut.some(part => profile.blocked?.(part) || others.some(r => {
        if (r === hit.r) return false;
        const cross = segmentCrossing(part, r);
        return cross || ends(r).some(p => gap(p, part) < epsilon);
      }))) continue;
      const retained = distance(ends(hit.host)[0], back) < epsilon
        ? segment(back, hit.p, bankWidth) : segment(hit.p, back, bankWidth);
      network = network.flatMap(r => r === hit.host ? retained : r === road ? [] : r);
      break;
    }
  }
  return network;
}

// Use the same road and sidewalk footprint throughout both searches.
export function streetClearance(profile: StitchProfile, water: Polygon[]) {
  const { sidewalk } = profile;
  const edges = water.flatMap(({ points }) => points.map((p, i) => segment(p, points[(i + 1) % points.length], 0)));
  const clear = (r: RoadSegment) => !profile.blocked?.(r) && !profile.reserved?.some(s => overlaps(r, s, sidewalk)) &&
    !submergedSpans(water, r).length && !edges.some(s => overlaps(r, s, sidewalk / 2));
  return { edges, clear };
}

/** Surface streets only. Decks, flat bridge links and existing map objects are
 * obstacles, never candidates. Recheck against accepted changes as we go. */
export function stitchStreets(roads: RoadSegment[], profile: StitchProfile, water: Polygon[], landings: Point[]) {
  const { minSpacing, sidewalk, maxGap, bankWidth } = profile;
  const { edges, clear } = streetClearance(profile, water);
  const fixed = (p: Point) => landings.some(q => distance(p, q) < epsilon);
  let network = foldBankTails(roads, profile, fixed).slice();

  // Treat opposing T mouths too close for independent curb cuts as a
  // single four-way crossing. Keep the through street and all prior hits.
  for (const host of roads) {
    const [a, b] = ends(host);
    if (distance(a, b) < 2 * minSpacing || !network.includes(host) || profile.reserved?.includes(host)) continue;
    const axis = direction(a, b);
    const candidates = network.filter(r => r !== host && r.width && r.width <= profile.maxLocalWidth)
      .flatMap(arms).filter(({ tip, far }) => gap(tip, host) < epsilon && !fixed(tip) &&
        distance(tip, far) > minSpacing * 2.5 && Math.abs(dot(axis, direction(tip, far))) < .25)
      .sort((l, r) => distance(a, l.tip) - distance(a, r.tip));
    for (let i = 1; i < candidates.length; i++) {
      const left = candidates[i - 1], right = candidates[i];
      const delta = distance(left.tip, right.tip);
      if (delta < epsilon || delta >= minSpacing || !network.includes(left.road) ||
        dot(direction(left.tip, left.far), direction(right.tip, right.far)) > -.9) continue;
      const center = at(a, axis, (distance(a, left.tip) + distance(a, right.tip)) / 2);
      if (Math.min(distance(a, center), distance(b, center)) < minSpacing) continue;
      const others = network.filter(r => r !== host && r !== left.road && r !== right.road);
      if (others.some(r => gap(center, r) < minSpacing)) continue;
      const anchor = ({ tip, far }: Arm) => at(tip, direction(tip, far), minSpacing * 1.75);
      const safe = (part: RoadSegment) => clear(part) && !others.some(r => overlaps(part, r, sidewalk));
      if ([left, right].some(arm => others.some(r =>
        segmentCrossing(segment(anchor(arm), arm.tip, arm.road.width!), r)))) continue;

      // Equal widths make a single continuous traffic path. A point in the
      // middle of a span is unambiguous even after polyline consolidation.
      if (left.road.width === right.road.width) {
        const first = anchor(left), last = anchor(right);
        const across = segment(first, last, left.road.width!);
        if (!safe(across) || Math.abs(dot(axis, direction(first, last))) > .4 ||
          !segmentCrossing(across, host)) continue;
        const tail = (arm: Arm, p: Point) => arm.start ?
          segment(p, arm.far, arm.road.width!) : segment(arm.far, p, arm.road.width!);
        network = network.flatMap(r => r === left.road ? [tail(left, first), across] :
          r === right.road ? tail(right, last) : r);
      } else {
        // Keep dissimilar widths on distinct chains. Spread their turns
        // enough for the avenue to have a full curb between the two cuts.
        const bend = (arm: Arm, sign: number) => {
          const target = at(center, axis, sign * minSpacing * .55);
          const p = anchor(arm);
          const u = direction(p, target);
          if (Math.abs(dot(axis, u)) > .4 || Math.min(distance(a, target), distance(b, target)) < minSpacing ||
            others.some(r => gap(target, r) < minSpacing)) return;
          const end = at(target, u, 1e-8);
          if (safe(segment(p, end, arm.road.width!))) return redirect(arm, p, end);
        };
        const first = bend(left, -1), second = bend(right, 1);
        if (first && second) network = network.flatMap(r => r === left.road ? first : r === right.road ? second : [r]);
      }
    }
  }

  // A nearly straight bank can still have a vertex at the mouth. Two
  // separate bank arms leave no straight back for a T. Replace only a
  // shallow, unobstructed bend and aim the last approach at its chord.
  // Where streets lean they go straight to the bend instead.
  if (!profile.leaning) for (const road of network.slice()) {
    if (!road.width || road.width === bankWidth || !network.includes(road) || profile.still?.(road)) continue;
    for (const arm of arms(road)) {
      const { tip, far, start } = arm;
      if (fixed(tip) || distance(tip, far) < 3 * minSpacing) continue;
      const incident = network.filter(r => r !== road && gap(tip, r) < epsilon);
      // A short approach to a bend can run out of room even if the T
      // lands just before the vertex. Include the nearer bank arm only
      // when no other street or landing depends on that bend.
      if (incident.length === 1 && incident[0].width === bankWidth) {
        const host = incident[0];
        const [near] = ends(host).sort((p, q) => distance(p, tip) - distance(q, tip));
        if (distance(near, tip) >= minSpacing || fixed(near)) continue;
        const adjacent = network.filter(r => r !== host && r !== road && gap(near, r) < epsilon);
        if (adjacent.length !== 1 || adjacent[0].width !== bankWidth ||
          !ends(adjacent[0]).some(p => distance(p, near) < epsilon)) continue;
        incident.push(adjacent[0]);
      }
      if (incident.length !== 2 || incident.some(r => r.width !== bankWidth)) continue;
      const vertex = ends(incident[0]).find(p => ends(incident[1]).some(q => distance(p, q) < epsilon));
      if (!vertex || fixed(vertex)) continue;
      const [a, b] = incident.map(r => ends(r).find(p => distance(p, vertex) > epsilon));
      if (!a || !b || Math.min(distance(a, tip), distance(b, tip)) < bankWidth) continue;
      const bank = segment(a, b, bankWidth);
      if (distance(a, b) < minSpacing * 2 || gap(tip, bank) > sidewalk ||
        gap(vertex, bank) > sidewalk || !clear(bank)) continue;
      const axis = direction(a, b);
      const offset = dot(axis, { x: tip.x - a.x, z: tip.z - a.z });
      const center = at(a, axis, Math.max(minSpacing, Math.min(distance(a, b) - minSpacing, offset)));
      if (distance(center, tip) > bankWidth) continue;
      const inward = direction(tip, far);
      const side = Math.sign(axis.x * inward.z - axis.z * inward.x);
      const along = Math.max(-.30, Math.min(.30, dot(axis, inward)));
      const across = side * Math.sqrt(1 - along * along);
      const turn = { x: axis.x * along - axis.z * across, z: axis.z * along + axis.x * across };
      const node = at(center, turn, -1e-8);
      const others = network.filter(r => r !== road && !incident.includes(r));
      if ([bank, ...incident].some(r => others.some(other => {
        const hit = segmentCrossing(r, other);
        return (hit && distance(hit, a) > epsilon && distance(hit, b) > epsilon) ||
          ends(other).some(p => gap(p, r) < epsilon && distance(p, a) > epsilon && distance(p, b) > epsilon);
      }))) continue;
      const knee = at(center, turn, minSpacing * 1.25);
      const anchor = at(tip, inward, minSpacing * 2);
      const path = start ? [node, knee, anchor, far] : [far, anchor, knee, node];
      const parts = path.slice(1).map((p, i) => segment(path[i], p, road.width!));
      const moved = start ? parts.slice(0, 2) : parts.slice(1);
      if (dot(turn, direction(knee, anchor)) < .25 || gap(anchor, bank) < minSpacing ||
        profile.inside?.(knee, 0) === false || moved.some(r => !clear(r)) ||
        others.some(r => gap(anchor, r) < minSpacing || segmentCrossing(segment(tip, anchor, road.width!), r) ||
          moved.some(part => overlaps(part, r, sidewalk)))) continue;
      network = network.flatMap(r => r === road ? parts : r === incident[0] ? bank : r === incident[1] ? [] : r);
      break;
    }
  }

  // A free bank can point past the end of a perimeter street. Project onto
  // the usable part of nearby streets and prefer a short, shallow turn.
  for (const road of network.slice()) {
    if (road.width !== bankWidth || !network.includes(road)) continue;
    for (const arm of arms(road)) {
      const { tip, far } = arm;
      const others = network.filter(r => r !== road);
      if (fixed(tip) || others.some(r => gap(tip, r) < epsilon)) continue;
      const forward = direction(far, tip);
      const recent = profile.history && streetGraph(network, profile.reserved).recent(road, tip, profile.history);
      const options = others.flatMap(host => {
        if (host.width === bankWidth || gap(tip, host) > maxGap) return [];
        const [a, b] = ends(host);
        const length = distance(a, b);
        if (length < 2 * minSpacing) return [];
        const axis = direction(a, b);
        const projection = dot(axis, { x: tip.x - a.x, z: tip.z - a.z });
        const along = Math.max(minSpacing, Math.min(length - minSpacing, projection));
        return [0, -.25, .25, -.4, .4].flatMap(scale => {
          const offset = along + scale * distance(tip, at(a, axis, along));
          if (offset < minSpacing || length - offset < minSpacing) return [];
          const node = at(a, axis, offset);
          const run = distance(node, tip);
          if ((recent && recent(host, node)) || run < bankWidth || run > maxGap || profile.inside?.(node, 0) === false) return [];
          const u = direction(tip, node);
          const cosine = dot(u, forward);
          if (cosine < .5 || Math.abs(dot(u, axis)) > .4) return [];
          const link = segment(tip, node, bankWidth);
          if (!clear(link) || others.some(r => r !== host && (gap(node, r) < minSpacing ||
            overlaps(link, r, sidewalk)))) return [];
          return [{ node, score: run + (1 - cosine) * minSpacing }];
        });
      });
      const best = options.sort((a, b) => a.score - b.score)[0];
      if (!best) {
        // At the shore, an edge street often ends exactly at the water.
        // Cut back its unoccupied cap for a dry bend instead of a short T.
        for (const edge of others.flatMap(arms)) {
          if (!edge.road.width || edge.road.width > profile.maxLocalWidth || fixed(edge.tip) ||
            distance(edge.tip, tip) > maxGap || distance(edge.tip, edge.far) < 2 * minSpacing ||
            !edges.some(r => gap(edge.tip, r) < epsilon)) continue;
          const axis = direction(edge.tip, edge.far);
          const node = at(edge.tip, axis, bankWidth / 2 + sidewalk + .8);
          if ((recent && recent(edge.road, node)) || distance(tip, node) > maxGap || distance(tip, node) < bankWidth ||
            dot(forward, direction(tip, node)) < .65 || dot(axis, direction(tip, node)) < .1) continue;
          const link = segment(tip, node, bankWidth);
          const trim = segment(edge.tip, node, edge.road.width);
          if (!clear(link) || profile.blocked?.(trim) ||
            others.some(r => r !== edge.road && (overlaps(link, r, sidewalk) || segmentCrossing(trim, r)))) continue;
          network[network.indexOf(edge.road)] = edge.start ? segment(node, edge.far, trim.width!) :
            segment(edge.far, node, trim.width!);
          network.push(link);
          break;
        }
        continue;
      }
      const extra = arm.start ? segment(best.node, tip, bankWidth) : segment(tip, best.node, bankWidth);
      network.push(extra);
    }
  }
  return network;
}
