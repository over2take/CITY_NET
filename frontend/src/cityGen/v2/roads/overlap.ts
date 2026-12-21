import type { RoadSegment } from '../../types';
import { segmentCrossing } from '../../water';
import { distance, ends, gap, overlaps, segment, type Point } from './junctions';
import type { StitchProfile } from './stitching';

const eps = .001;

// A straight street can weave in and out of the same bank many times.
// Measure the length of shared pavement along the street, including
// parallel centerlines that never actually cross.
function sharedPavement(road: RoadSegment, bank: RoadSegment[]) {
  const [a, b] = ends(road);
  const length = distance(a, b);
  const x = (b.x - a.x) / length, z = (b.z - a.z) / length;
  const station = (p: Point) => (p.x - a.x) * x + (p.z - a.z) * z;
  const offset = (p: Point) => (p.x - a.x) * z - (p.z - a.z) * x;
  const sections = bank.flatMap(r => {
    const [p, q] = ends(r).sort((u, v) => station(u) - station(v));
    const start = station(p), end = station(q);
    const reach = (road.width! + r.width!) / 2;
    if (end <= 0 || start >= length || end - start < .76 * distance(p, q)) return [];
    const d = offset(p), e = offset(q);
    if (Math.min(d, e) >= reach || Math.max(d, e) <= -reach) return [];
    const slope = (e - d) / (end - start);
    const lo = Math.max(0, start, Math.abs(d) > reach ? start + (Math.sign(d) * reach - d) / slope : start);
    const hi = Math.min(length, end, Math.abs(e) > reach ? start + (Math.sign(e) * reach - d) / slope : end);
    return hi > lo ? [{ r, lo, hi }] : [];
  });
  return { sections, station, length };
}

function contact(a: RoadSegment, b: RoadSegment) {
  return segmentCrossing(a, b) ?? ends(a).find(p => gap(p, b) < eps) ?? ends(b).find(p => gap(p, a) < eps);
}

type Cut = { p: Point; at: number; cross?: RoadSegment; bank?: Point };

/** Replace a duplicate surface run only between proven connections to the
 * same continuous bank. Keep bridge links, every feeder and both outer
 * street ends. The caller verifies the actual curb openings before adoption. */
export function mergeParallelRun(road: RoadSegment, roads: RoadSegment[], profile: StitchProfile,
  mouths: Point[], clear: (r: RoadSegment) => boolean,
  accept: (candidate: RoadSegment[], targets: Point[]) => boolean) {
  const { bankWidth, maxGap, minSpacing, sidewalk } = profile;
  const width = road.width;
  if (!width || width > profile.maxLocalWidth || profile.reserved?.includes(road)) return;
  const [a, b] = ends(road);
  if (distance(a, b) < minSpacing) return;
  function overlapsCorridor(r: RoadSegment) {
    return ends(r).some(p => gap(p, road) <= maxGap) || [a, b].some(p => gap(p, r) <= maxGap) ||
      !!segmentCrossing(r, road);
  }
  // A continuous waterfront is preferred. Inland, a wider surface
  // avenue can carry the same run. An elevated route cannot.
  const nearby = roads.filter(r => (r.width ?? 0) >= bankWidth &&
    !profile.reserved?.includes(r) && overlapsCorridor(r));
  const bank = nearby.filter(r => r.width === bankWidth);
  const { sections, station, length } = sharedPavement(road, bank.length ? bank : nearby);
  if (!sections.length) return;
  // A nearby road on another shore is never a substitute for the original.
  const path = new Set([sections[0].r]);
  for (const r of path) {
    for (const s of bank) {
      if (!path.has(s) && ends(r).some(p => ends(s).some(q => distance(p, q) < eps))) path.add(s);
    }
  }
  const run = sections.filter(s => path.has(s.r));
  const lo = Math.min(...run.map(s => s.lo)), hi = Math.max(...run.map(s => s.hi));
  const shared = run.reduce((sum, s) => sum + s.hi - s.lo, 0);
  if (shared < bankWidth + sidewalk || shared < (hi - lo) / 2) return;

  const route = [...path];
  const others = roads.filter(r => r !== road && !path.has(r));
  const cuts: Cut[] = [];
  for (const p of [a, b]) {
    if (route.some(r => gap(p, r) < eps)) cuts.push({ p, at: station(p) });
  }
  const feeders = new Set<RoadSegment>();
  for (const cross of others) {
    const p = segmentCrossing(road, cross);
    if (!p || profile.reserved?.includes(cross)) continue;
    const join = route.map(r => contact(cross, r)).find(q => q && distance(q, p) <= maxGap);
    if (!join) continue;
    feeders.add(cross);
    const at = station(p);
    if (at >= minSpacing / 2 && length - at >= minSpacing / 2) cuts.push({ p, at, cross, bank: join });
  }
  const left = cuts.filter(c => c.at <= lo + eps).sort((u, v) => v.at - u.at)[0];
  const right = cuts.filter(c => c.at >= hi - eps).sort((u, v) => u.at - v.at)[0];
  if (!left || !right || lo - left.at > 2 * maxGap || right.at - hi > 2 * maxGap) return;
  const removed = segment(left.p, right.p, width);
  if (profile.blocked?.(removed) || mouths.some(p => gap(p, removed) < eps) ||
    profile.reserved?.some(r => overlaps(removed, r, sidewalk))) return;
  // Reject any cut that would strand a side street, even if it only just
  // touches the old road and has no rendered junction yet.
  if (others.some(r => contact(removed, r) && !feeders.has(r) &&
    !ends(r).some(p => gap(p, removed) < eps && route.some(s => gap(p, s) < eps)))) return;

  const tail = (cut: Cut, start: boolean, shift: boolean) => {
    if (!cut.cross || !cut.bank) return [];
    const far = start ? a : b;
    const dir = start ? -1 : 1;
    // Keep a tiny overrun at a T on a fractional grid.
    const dx = dir * (b.x - a.x) / length, dz = dir * (b.z - a.z) / length;
    const node = { x: cut.p.x - dx * 1e-8, z: cut.p.z - dz * 1e-8 };
    if (!shift || distance(cut.p, cut.bank) >= minSpacing) {
      return [start ? segment(far, node, width) : segment(node, far, width)];
    }
    // Two junctions too close together. Move this T inland on the
    // transverse street and bend only the empty last part of its approach.
    const separation = distance(cut.p, cut.bank);
    const reach = 2 * minSpacing;
    if (separation < eps || distance(cut.p, far) < reach + minSpacing) return;
    const center = { x: cut.bank.x + (cut.p.x - cut.bank.x) * (1.25 * minSpacing) / separation,
      z: cut.bank.z + (cut.p.z - cut.bank.z) * (1.25 * minSpacing) / separation };
    if (gap(center, cut.cross) > eps || profile.inside?.(center, 0) === false) return;
    const anchor = { x: cut.p.x + dx * reach, z: cut.p.z + dz * reach };
    const end = { x: center.x - dx * 1e-8, z: center.z - dz * 1e-8 };
    const turn = start ? segment(anchor, end, width) : segment(end, anchor, width);
    if (!clear(turn) || roads.some(r => r !== road && r !== cut.cross &&
      (contact(segment(anchor, cut.p, width), r) || overlaps(turn, r, sidewalk)))) return;
    return start ? [segment(a, anchor, width), turn] : [turn, segment(anchor, b, width)];
  };
  for (const shift of [false, true]) {
    if (shift && ![left, right].some(c => c.bank && distance(c.p, c.bank) < minSpacing)) break;
    const first = tail(left, true, shift), last = tail(right, false, shift);
    if (!first || !last) continue;
    const targets: Point[] = [];
    if (first.length) targets.push(ends(first[first.length - 1])[1]);
    if (last.length) targets.push(ends(last[0])[0]);
    const candidate = roads.flatMap(r => r === road ? [...first, ...last] : r);
    // A terminal bank sample or feeder may itself end on the old road.
    // Verify each such end still has a neighbor after both cuts.
    if (roads.some(r => r !== road && ends(r).some(p => gap(p, removed) < eps &&
      !candidate.some(s => s !== r && gap(p, s) < eps)))) continue;
    if (accept(candidate, targets)) return;
  }
}

// A terminal bank running into the side of a wider avenue has no room
// to turn at the tip. Retreat along its previous leg until the complete
// T fits, keeping the last occupied junction and the avenue fixed.
export function turnBankTail(road: RoadSegment, tip: Point, far: Point, others: RoadSegment[],
  profile: StitchProfile, clear: (r: RoadSegment) => boolean,
  recent?: (host: RoadSegment, point: Point) => boolean) {
  const { bankWidth, maxGap, sidewalk, minSpacing } = profile;
  if (road.width !== bankWidth || distance(tip, far) > 2 * minSpacing) return;
  const incident = others.filter(r => gap(far, r) < eps);
  const prev = incident[0];
  if (incident.length !== 1 || prev.width !== bankWidth || !ends(prev).some(p => distance(p, far) < eps)) return;
  const [a, b] = ends(prev);
  const start = distance(a, far) < eps;
  const back = start ? b : a;
  for (const host of others) {
    if (!host.width || host.width <= bankWidth || gap(tip, host) > (bankWidth + host.width) / 2 ||
      profile.reserved?.includes(host)) continue;
    const [u, v] = ends(host);
    const run = distance(u, v);
    if (!run) continue;
    const x = (v.x - u.x) / run, z = (v.z - u.z) / run;
    const side = (p: Point) => (p.z - u.z) * x - (p.x - u.x) * z;
    const step = side(back) - side(far);
    if (Math.abs(step) < .5 * distance(back, far)) continue;
    const room = Math.max(minSpacing, (host.width + bankWidth) / .9 + .5);
    const t = (Math.sign(side(back)) * room - side(far)) / step;
    if (t < 0 || t >= 1) continue;
    const knee = { x: far.x + (back.x - far.x) * t, z: far.z + (back.z - far.z) * t };
    const along = (knee.x - u.x) * x + (knee.z - u.z) * z;
    if (along < room || along > run - room || distance(knee, back) < bankWidth ||
      distance(knee, far) > minSpacing || room > maxGap) continue;
    // Cross the centerline by a rounding tolerance so the same
    // junction is detected at fractional map offsets.
    const epsilon = Math.sign(side(knee)) * 1e-8;
    const node = { x: u.x + x * along + z * epsilon, z: u.z + z * along - x * epsilon };
    const turn = start ? segment(node, knee, bankWidth) : segment(knee, node, bankWidth);
    const cut = segment(knee, far, bankWidth);
    if (recent?.(host, node) || profile.inside?.(node, 0) === false || !clear(turn) || !clear(cut) || !clear(road) ||
      others.some(r => r !== prev && r !== host && (contact(cut, r) || contact(road, r) || overlaps(turn, r, sidewalk)))) continue;
    const kept = start ? segment(knee, back, bankWidth) : segment(back, knee, bankWidth);
    return { candidate: others.map(r => r === prev ? kept : r).concat(turn), node };
  }
}
