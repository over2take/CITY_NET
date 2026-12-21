import { pivotEnds, streetGraph } from './network';
import { mergeParallelRun, turnBankTail } from './overlap';
import type { RoadSegment } from '../../types';
import { segmentCrossing, type Polygon } from '../../water';
import { distance, ends, gap, overlaps, returnLoop, segment, type Point } from './junctions';
import { streetClearance, type StitchProfile as Profile } from './stitching';

// Use the same curb fit as the map, including chains, intervening cuts and
// bridge feet. Only the public pipeline supplies this pure geometry query.
export type JunctionFit = (roads: RoadSegment[], landings: Point[]) => { patches: { center: Point }[] };

const eps = .001;
const at = (a: Point, b: Point, run: number) => {
  const t = run / distance(a, b);
  return { x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z) };
};
const same = (a: Point, b: Point) => distance(a, b) < eps;
const open = (p: Point, centers: Point[]) => centers.some(q => same(p, q));

// Near a clipped shore a perimeter street can be too short for a T.
// Move its empty end back onto dry land and make one continuous bend.
function dryBend(road: RoadSegment, tip: Point, far: Point, others: RoadSegment[], profile: Profile,
  edges: RoadSegment[], mouths: Point[], clear: (r: RoadSegment) => boolean) {
  const { bankWidth, sidewalk, maxGap } = profile;
  if (road.width !== bankWidth || !edges.length) return;
  const margin = bankWidth / 2 + sidewalk;
  for (const host of others) {
    if (!host.width || host.width > profile.maxLocalWidth || profile.reserved?.includes(host)) continue;
    for (const start of [true, false]) {
      const [cap, back] = start ? ends(host) : ends(host).reverse();
      if (open(cap, mouths) || distance(tip, cap) > maxGap || distance(back, cap) < 3 * margin ||
        !edges.some(e => gap(cap, e) < eps)) continue;
      const blockers = others.filter(r => r !== host);
      const forward = (a: Point, b: Point, c: Point) =>
        (b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z) >= .15 * distance(a, b) * distance(b, c);
      for (const cut of [margin + .5, 1.5 * margin, 2 * margin]) {
        const join = at(cap, back, cut);
        if (distance(tip, join) < margin || distance(tip, join) > maxGap ||
          !forward(far, tip, join) || !forward(tip, join, back)) continue;
        const removed = segment(cap, join, host.width);
        const link = segment(tip, join, bankWidth);
        if (!clear(link) || profile.blocked?.(removed) || segmentCrossing(removed, road) ||
          blockers.some(r => overlaps(link, r, sidewalk) || segmentCrossing(removed, r) ||
            ends(r).some(p => gap(p, removed) < eps))) continue;
        const tail = start ? segment(join, back, host.width) : segment(back, join, host.width);
        return { host, tail, link };
      }
    }
  }
}

// Two cuts on the same bridge approach can overlap even at right angles.
// Keep the bridge fixed and bow only the empty middle of the side street.
function separateCrossing(roads: RoadSegment[], link: RoadSegment, profile: Profile, centers: Point[],
  clear: (r: RoadSegment) => boolean, accept: (candidate: RoadSegment[], targets: Point[]) => boolean) {
  const [mouth, foot] = ends(link);
  if (open(mouth, centers)) return;
  const host = roads.find(r => ends(r).some(p => same(p, mouth)) && ends(r).some(p =>
    !same(p, mouth) && (p.x - mouth.x) * (mouth.x - foot.x) + (p.z - mouth.z) * (mouth.z - foot.z) >=
      .94 * distance(mouth, p) * distance(mouth, foot)));
  const back = host && ends(host).find(p => !same(p, mouth));
  const spacing = profile.minSpacing;
  if (!host || !back || distance(mouth, back) < 2 * spacing) return;
  for (const road of roads) {
    if (road === host || !road.width || road.width > profile.maxLocalWidth) continue;
    const hit = segmentCrossing(road, host);
    if (!hit || distance(hit, mouth) >= spacing || open(hit, centers)) continue;
    const [a, b] = ends(road);
    const others = roads.filter(r => r !== host && r !== road);
    for (const reach of [1.75 * spacing, 2 * spacing]) {
      if (Math.min(distance(a, hit), distance(b, hit)) < reach + spacing / 2) continue;
      const left = at(hit, a, reach), right = at(hit, b, reach);
      const removed = segment(left, right, road.width);
      if (others.some(r => segmentCrossing(removed, r) || ends(r).some(p => gap(p, removed) < eps))) continue;
      const center = at(mouth, back, spacing);
      const dx = (center.z - mouth.z) / spacing, dz = (mouth.x - center.x) / spacing;
      const transverse = (a.x - hit.x) * dx + (a.z - hit.z) * dz;
      if (Math.abs(transverse) < .87 * distance(a, hit)) continue;
      const sign = Math.sign(transverse);
      const corner = (n: number) => ({ x: center.x + n * dx, z: center.z + n * dz });
      const l = corner(.9 * spacing * sign), r = corner(-.9 * spacing * sign);
      if ([l, r].some(p => profile.inside?.(p, road.width! / 2 + profile.sidewalk) === false)) continue;
      const path = [a, left, l, r, right, b];
      const parts = path.slice(1).map((p, i) => segment(path[i], p, road.width!));
      if (parts.slice(1, 4).some(part => !clear(part) || others.some(s => overlaps(part, s, profile.sidewalk))) ||
        [parts[1], parts[3]].some(part => overlaps(part, host, profile.sidewalk))) continue;
      if (accept(roads.flatMap(s => s === road ? parts : s), [mouth, center])) return;
    }
  }
}

function firstContact(road: RoadSegment, others: RoadSegment[], tip: Point, far: Point) {
  const hits: Point[] = [];
  for (const other of others) {
    const hit = segmentCrossing(road, other);
    if (hit) hits.push(hit);
    for (const p of ends(other)) if (gap(p, road) < eps) hits.push(p);
    if (gap(far, other) < eps) hits.push(far);
  }
  return hits.sort((a, b) => distance(tip, a) - distance(tip, b))[0];
}

// Keep the bank's standard pavement through a two-arm turn. Put the
// change of width inside the next T, where both curb pairs can meet the
// correct approach widths. Never widen a whole through route by accident.
function bankCorner(roads: RoadSegment[], road: RoadSegment, start: boolean, profile: Profile,
  centers: Point[], clear: (r: RoadSegment) => boolean) {
  if (!road.width || road.width > profile.maxLocalWidth || profile.reserved?.includes(road)) return;
  const [corner, far] = start ? ends(road) : ends(road).reverse();
  const others = roads.filter(r => r !== road);
  const incident = others.filter(r => gap(corner, r) < eps);
  const bank = incident[0];
  if (incident.length !== 1 || bank.width !== profile.bankWidth || !ends(bank).some(p => same(p, corner))) return;
  const node = firstContact(road, others.filter(r => r !== bank), corner, far);
  if (!node || !open(node, centers) || distance(node, corner) < profile.bankWidth) return;
  // Only split at an actual endpoint. An interior crossing can be joined
  // back into a single chain during rendering and lose the width change.
  if (!others.some(r => ends(r).some(p => same(p, node)))) return;
  const wide = start ? segment(corner, node, profile.bankWidth) : segment(node, corner, profile.bankWidth);
  if (!clear(wide) || others.some(r => r !== bank && gap(node, r) >= eps &&
    overlaps(wide, r, profile.sidewalk))) return;
  if (same(node, far)) return roads.map(r => r === road ? wide : r);
  if (distance(node, far) < profile.minSpacing) return;
  const rest = start ? segment(node, far, road.width) : segment(far, node, road.width);
  return roads.flatMap(r => r === road ? (start ? [wide, rest] : [rest, wide]) : r);
}

// Only prune after all connections have had a chance to use a shore cap.
// Walk back to the first contact. A through street becomes a T, or a T
// becomes a continuous corner. Never cut past another street or landing.
function trimStub(roads: RoadSegment[], road: RoadSegment, start: boolean, profile: Profile,
  edges: RoadSegment[], mouths: Point[]) {
  const width = road.width;
  if (!width || width > profile.bankWidth || profile.reserved?.includes(road)) return;
  const [tip, far] = start ? ends(road) : ends(road).reverse();
  const shore = edges.some(s => gap(tip, s) < eps);
  if (!shore && profile.inside?.(tip, eps) === false) return;
  const others = roads.filter(s => s !== road);
  if (others.some(s => gap(tip, s) < eps)) return;
  const node = firstContact(road, others, tip, far);
  if (!node || distance(tip, node) > profile.maxGap || open(node, mouths)) return;
  const stub = segment(tip, node, width);
  if (profile.blocked?.({ ...stub, width: width + 2 * profile.sidewalk }) ||
    profile.reserved?.some(s => overlaps(stub, s, profile.sidewalk))) return;
  const keep = !same(node, far);
  if (keep && distance(node, far) < width) return;
  const arms = others.filter(s => gap(node, s) < eps).flatMap(ends).filter(p => !same(p, node));
  if (keep) arms.push(far);
  if (arms.length < 2 || arms.length > 4) return;
  if (arms.length === 2) {
    const [a, b] = arms;
    // Don't replace a dead end with a tight hairpin or a parallel seam.
    if ((a.x - node.x) * (b.x - node.x) + (a.z - node.z) * (b.z - node.z) >
      .5 * distance(a, node) * distance(b, node)) return;
  }
  const tail = start ? segment(node, far, width) : segment(far, node, width);
  const candidate = keep ? roads.map(r => r === road ? tail : r) : others;
  return { node, candidate, bend: arms.length === 2 };
}

// At an exact three-way endpoint a floating-point crossing calculation
// can miss one pair of arms. Give a straight, equal-width back of a T
// one continuous centerline. Only accept if that opens the missing curb.
function straightBack(roads: RoadSegment[], arms: RoadSegment[], tip: Point, profile: Profile) {
  if (!arms[0].width || arms[0].width !== arms[1].width ||
    arms.some(r => profile.reserved?.includes(r) || !ends(r).some(p => same(p, tip)))) return;
  const [a, b] = arms.map(r => ends(r).find(p => !same(p, tip)));
  if (!a || !b) return;
  const back = segment(a, b, arms[0].width);
  if (gap(tip, back) > 1e-8 || profile.blocked?.(back)) return;
  return roads.flatMap(r => r === arms[0] ? back : r === arms[1] ? [] : r);
}

/** Only retry missing mouths. Lock the first intersection behind each tip,
 * try the shortest correction first, and commit a change only if the new
 * curb fits and all previously open junctions are still open. */
export function retryJunctions(roads: RoadSegment[], profile: Profile, water: Polygon[],
  links: RoadSegment[], fit: JunctionFit, lotClear: (part: RoadSegment) => boolean = () => true) {
  const { sidewalk, minSpacing, maxGap } = profile;
  const { edges, clear } = streetClearance(profile, water);
  const feet = links.map(r => ends(r)[1]);
  const mouths = links.map(r => ends(r)[0]);
  const inspect = (streets: RoadSegment[]) => fit([...streets, ...links], feet).patches.map(p => p.center);
  let network = roads;
  let centers = inspect(roads);
  let graph: ReturnType<typeof streetGraph> | undefined;
  const commit = (candidate: RoadSegment[], targets: Point[], bend?: Point) => {
    const next = inspect(candidate);
    if (targets.some(p => !open(p, next)) || centers.some(p => !(bend && same(p, bend)) && !open(p, next))) return false;
    centers = next;
    network = candidate;
    graph = undefined;
    return true;
  };

  for (const road of roads) mergeParallelRun(road, network, profile, mouths, clear, commit);

  // A short local chord can duplicate a bank around a single bend.
  // Only omit it when both ends already have a continuous way around,
  // the whole detour lies inside its footprint, and nobody joins mid-block.
  for (const road of network.slice()) {
    if (!road.width || road.width > profile.maxLocalWidth) continue;
    const [a, b] = ends(road);
    if (distance(a, b) > maxGap * 2 || [a, b].some(p => open(p, centers) || open(p, mouths))) continue;
    const bank = network.filter(r => r.width === profile.bankWidth);
    if ([a, b].some(p => bank.some(r => ends(r).some(q => same(p, q))) &&
      bank.filter(r => gap(p, r) < eps).length === 1)) continue;
    const shared = bank.filter(r => gap(a, r) < eps).some(first =>
      bank.some(last => gap(b, last) < eps && (last === first || ends(first).some(p =>
        ends(last).some(q => same(p, q)) && gap(p, road) <= (road.width ?? 0) / 2 + sidewalk))));
    // A clipped stub with a free end entirely inside the bank adds
    // no destination. Keep it if even one other street uses that end.
    const buried = (tip: Point, back: Point) => distance(tip, back) <= maxGap &&
      bank.some(r => gap(back, r) < eps && gap(tip, r) <= (profile.bankWidth - road.width!) / 2) &&
      !network.some(r => r !== road && gap(tip, r) < eps);
    if (!shared && !buried(a, b) && !buried(b, a)) continue;
    if (profile.blocked?.(road) || network.some(r => {
      if (r === road) return false;
      const hit = segmentCrossing(r, road);
      const interior = (p: Point) => !same(a, p) && !same(b, p) && gap(p, road) < eps;
      return (hit && interior(hit)) || ends(r).some(interior);
    })) continue;
    const candidate = network.filter(r => r !== road);
    commit(candidate, []);
  }

  // A bank sample just beside a T can leave no straight edge for one
  // curb. Move that one bend along its current tangent. The approach,
  // its target, and both outer ends remain at their original positions.
  for (const road of network.slice()) {
    if (!road.width || road.width === profile.bankWidth || !network.includes(road)) continue;
    for (const tip of ends(road)) {
      if (open(tip, centers) || open(tip, mouths)) continue;
      const bank = network.find(r => r.width === profile.bankWidth && gap(tip, r) < eps);
      if (!bank) continue;
      const [bend, fixed] = ends(bank).sort((a, b) => distance(tip, a) - distance(tip, b));
      if (distance(tip, bend) >= minSpacing || same(tip, bend) || open(bend, mouths)) continue;
      const incident = network.filter(r => r !== bank && gap(bend, r) < eps);
      if (incident.length !== 1 || incident[0].width !== profile.bankWidth) continue;
      const next = incident[0];
      const end = ends(next).find(p => !same(p, bend));
      if (!end || !ends(next).some(p => same(p, bend))) continue;
      const others = network.filter(r => r !== bank && r !== next && r !== road);
      const attached = (r: RoadSegment) => [fixed, end].some(p => gap(p, r) < eps);
      const cuts = (r: RoadSegment) => others.some(s => {
        const hit = segmentCrossing(r, s);
        return (hit && !same(hit, fixed) && !same(hit, end)) ||
          ends(s).some(p => !same(p, fixed) && !same(p, end) && gap(p, r) < eps);
      });
      if (cuts(bank) || cuts(next)) continue;
      for (const reach of [minSpacing, minSpacing * 1.25]) {
        const elbow = at(fixed, bend, distance(tip, fixed) + reach);
        if ((end.x - elbow.x) * (bend.x - fixed.x) + (end.z - elbow.z) * (bend.z - fixed.z) <= 0 ||
          segmentCrossing(segment(elbow, end, profile.bankWidth), road) || distance(elbow, end) < profile.bankWidth || gap(elbow, next) > sidewalk ||
          distance(elbow, bend) > minSpacing || profile.inside?.(elbow, profile.bankWidth / 2 + sidewalk) === false) continue;
        const first = segment(fixed, elbow, profile.bankWidth);
        const second = segment(elbow, end, profile.bankWidth);
        if ([first, second].some(part => cuts(part) || !clear(part) ||
          others.some(r => !attached(r) && overlaps(part, r, sidewalk)))) continue;
        const replace = (r: RoadSegment) => {
          const [a, b] = ends(r);
          return same(a, bend) ? segment(elbow, b, profile.bankWidth) : segment(a, elbow, profile.bankWidth);
        };
        const candidate = network.map(r => r === bank || r === next ? replace(r) : r);
        if (commit(candidate, [tip])) break;
      }
    }
  }

  for (const link of links) separateCrossing(network, link, profile, centers, clear, commit);

  // Each original end gets one bounded search. New bends never spawn work.
  for (const original of roads) {
    if (!original.width || !network.includes(original) || profile.reserved?.includes(original)) continue;
    const width = original.width;
    let road = original;
    end: for (const start of [true, false]) {
      const [tip, far] = start ? ends(road) : ends(road).reverse();
      const length = distance(tip, far);
      if (length < width || open(tip, centers)) continue;
      const landing = links.find(link => same(ends(link)[0], tip));
      if (landing && width > profile.maxLocalWidth) continue;
      const others = network.filter(r => r !== road);
      let touching = others.filter(r => gap(tip, r) < eps);
      if (landing) {
        // A fifth arm can run right over the bank. Only that extra
        // street may move, keeping the opposing traffic lead fixed.
        const foot = ends(landing)[1];
        const approach = (p: Point) => (p.x - tip.x) * (tip.x - foot.x) + (p.z - tip.z) * (tip.z - foot.z) >=
          .94 * distance(p, tip) * distance(tip, foot);
        if (approach(far)) continue;
        touching = touching.filter(r => r.width !== profile.bankWidth &&
          ends(r).some(p => !same(p, tip) && approach(p)));
        if (touching.length !== 1) continue;
      }
      // A two-arm elbow is intentional. Do not detach a shared endpoint,
      // including another street which happens to end on the same bank.
      if (!landing && touching.length === 2) {
        const candidate = straightBack(network, touching, tip, profile);
        if (candidate) commit(candidate, [tip]);
        continue;
      }
      if (!landing && (touching.length > 1 || touching.some(r => ends(r).some(p => same(p, tip))))) continue;
      if (!touching.length && profile.inside?.(tip, eps) === false) continue;
      // A bank may end just short of a wide avenue. Measure the exposed
      // gap to its pavement, with an absolute cap of two street spacings.
      const reachFor = (r: RoadSegment) => width === profile.bankWidth && (r.width ?? 0) > width
        ? Math.min(2 * minSpacing, maxGap + r.width! / 2) : maxGap;
      const recent = !touching.length && profile.history
        ? (graph ??= streetGraph(network, profile.reserved)).recent(road, tip, profile.history) : undefined;
      const hosts = touching.length ? touching : others.filter(r => gap(tip, r) <= reachFor(r))
        .sort((a, b) => gap(tip, a) - gap(tip, b));
      for (const host of hosts) {
        if (profile.reserved?.includes(host)) continue;
        const [a, b] = ends(host);
        const run = distance(a, b);
        const room = (Math.max(width, host.width ?? 4) / 2 +
          Math.max(sidewalk + .15, Math.min(width, host.width ?? 4) / 2)) / .45 + .05;
        if (run < room * 2) continue;
        const x = (b.x - a.x) / run, z = (b.z - a.z) / run;
        const along = (tip.x - a.x) * x + (tip.z - a.z) * z;
        const side = Math.sign((far.z - a.z) * x - (far.x - a.x) * z);
        if (!side) continue;
        const outward = (p: Point, n: number) => ({ x: p.x - side * z * n, z: p.z + side * x * n });
        const blockers = others.filter(r => r !== host);
        // A short last leg may not have room for another bend. Square
        // it to the cross street, keeping its one existing elbow fixed.
        if (!landing && touching.length && length <= 2 * room && !open(far, mouths)) {
          const incident = blockers.filter(r => gap(far, r) < eps);
          const elbow = incident[0];
          const alongHost = (far.x - a.x) * x + (far.z - a.z) * z;
          const center = at(a, b, alongHost);
          const next = elbow && ends(elbow).find(p => !same(p, far));
          if (incident.length === 1 && next && ends(elbow).some(p => same(p, far)) &&
            alongHost >= room && alongHost <= run - room && distance(center, far) >= room &&
            distance(center, tip) <= minSpacing && profile.inside?.(center, 0) !== false &&
            (far.x - next.x) * (center.x - far.x) + (far.z - next.z) * (center.z - far.z) >=
              .5 * distance(far, next) * distance(center, far)) {
            const part = start ? segment(center, far, width) : segment(far, center, width);
            if (clear(part) && !blockers.some(r => r !== elbow &&
              (segmentCrossing(road, r) || ends(r).some(p => gap(p, road) < eps) || overlaps(r, part, sidewalk))) &&
              commit(network.map(r => r === road ? part : r), [center])) {
              road = part;
              continue end;
            }
          }
        }
        const safe = (r: RoadSegment) => clear(r) &&
          !blockers.some(s => overlaps(r, s, sidewalk));
        const accept = (path: Point[], node: Point) => {
          const anchor = path[path.length - 1];
          const removed = segment(tip, anchor, width);
          const prior = segmentCrossing(removed, host);
          // The last few units can overshoot the intended T. Only trim a
          // crossing within the host's own street and sidewalk footprint.
          if (prior && distance(prior, tip) > (host.width ?? 4) / 2 + sidewalk) return;
          if (blockers.some(r => {
            const hit = segmentCrossing(removed, r);
            return (hit && !same(hit, tip)) || ends(r).some(p => !same(p, tip) && gap(p, removed) < eps);
          })) return;
          const moved = path.slice(1).map((p, i) => segment(path[i], p, width));
          if (moved.some((r, i) => !safe(r) || (i > 0 && segmentCrossing(r, host)))) return;
          const route = [...path, far];
          if (!start) route.reverse();
          const parts = route.slice(1).map((p, i) => segment(route[i], p, width));
          const candidate = network.flatMap(r => r === road ? parts : r);
          if (!commit(candidate, landing ? [node, tip] : [node])) return;
          road = start ? parts[parts.length - 1] : parts[0];
          return true;
        };

        // Aim at the nearest usable frontage, then try either side of a
        // crowded cut. A tiny overrun puts a float-rounded T on the host.
        const crossing = !touching.length && segmentCrossing(road, host);
        if (crossing && distance(tip, crossing) <= (host.width ?? 4) / 2 + sidewalk &&
          distance(far, crossing) > 2 * room && accept([outward(crossing, -1e-8), at(crossing, far, room + .5)], crossing)) {
          continue end;
        }
        const offset = Math.max(room, Math.min(run - room, along));
        const choices = landing ? [along - minSpacing, along + minSpacing, along - 20, along + 20] :
          [offset, along - minSpacing, along + minSpacing, run / 2];
        if (!touching.length) choices.push(along - room / 2, along + room / 2, room, run - room);
        for (const pos of choices) {
          if (pos < room || pos > run - room) continue;
          const center = at(a, b, pos);
          const node = outward(center, -1e-8);
          if (recent?.(host, center) || distance(tip, center) > (touching.length && !landing ? minSpacing : reachFor(host)) + eps ||
            profile.inside?.(center, 0) === false || blockers.some(r => gap(center, r) < room)) continue;

          // Extend a free end directly when it already faces the street.
          const forward = ((tip.x - far.x) * (center.x - tip.x) + (tip.z - far.z) * (center.z - tip.z)) / length;
          if (!touching.length && forward > .5 * distance(tip, center) &&
            distance(tip, center) >= room && accept([node, tip], center)) continue end;
          if (length > 2 * room && distance(tip, center) < room) {
            const anchor = at(tip, far, room + .5);
            const advance = side * ((anchor.z - center.z) * x - (anchor.x - center.x) * z);
            if (advance > .94 * distance(anchor, center) && accept([node, anchor], center)) continue end;
          }

          // A short oblique end may not have room for two new bends.
          // Reuse its empty last stretch and approach in one straight line.
          if (!touching.length && length > 2 * width) {
            const anchor = at(tip, far, Math.min(room, length / 2));
            const advance = side * ((anchor.z - center.z) * x - (anchor.x - center.x) * z);
            const runIn = distance(anchor, center);
            if (advance >= .87 * runIn && runIn >= room && forward >= 0 &&
              accept([node, anchor], center)) continue end;
          }
          const knee = outward(center, room + .5);
          if (profile.inside?.(knee, width / 2 + sidewalk) === false) continue;
          for (const reach of [2, 2.5, 1.5]) {
            const cut = reach * minSpacing;
            if (length < cut + room || cut < room * 2) continue;
            const anchor = at(tip, far, cut);
            const bend = distance(knee, anchor);
            const advance = side * ((anchor.z - knee.z) * x - (anchor.x - knee.x) * z);
            if (bend < width || advance < .5 * bend ||
              (anchor.x - knee.x) * (far.x - tip.x) + (anchor.z - knee.z) * (far.z - tip.z) < .5 * bend * length) continue;
            if (accept([node, knee, anchor], center)) continue end;
          }
        }
      }
      if (touching.length || landing) continue;
      const turn = turnBankTail(road, tip, far, others, profile, clear, recent);
      if (turn && commit(turn.candidate, [turn.node])) break;
      const bend = dryBend(road, tip, far, others, profile, edges, mouths, clear);
      if (bend && !recent?.(bend.host, ends(bend.link)[1])) {
        const candidate = [...network.map(r => r === bend.host ? bend.tail : r), bend.link];
        if (commit(candidate, [])) continue;
      }

      // Last resort for local streets only. Size the loop from the actual
      // curb budget so a small map can still turn traffic around safely.
      const radius = (width / 2 + Math.max(width / 2, sidewalk + .15)) / .45 + .5;
      if (width > profile.maxLocalWidth || length < radius || 2 * radius > maxGap) continue;
      const dx = (tip.x - far.x) / length, dz = (tip.z - far.z) / length;
      const { points, loop } = returnLoop((run, side = 0) =>
        ({ x: tip.x + dx * run - dz * side, z: tip.z + dz * run + dx * side }), radius, width);
      if (points.some(p => profile.inside?.(p, width / 2 + sidewalk) === false) ||
        loop.some(r => !clear(r) || others.some(s => overlaps(r, s, sidewalk)))) continue;
      const candidate = [...network, ...loop];
      commit(candidate, [tip]);
    }
  }
  for (const road of network.slice()) {
    if (!network.includes(road)) continue;
    for (const start of [true, false]) {
      const trim = trimStub(network, road, start, profile, edges, mouths);
      if (!trim) continue;
      const { candidate, node, bend } = trim;
      if (commit(candidate, bend ? [] : [node], bend ? node : undefined)) break;
    }
  }
  for (const road of network.slice()) {
    if (!network.includes(road)) continue;
    for (const start of [true, false]) {
      const candidate = bankCorner(network, road, start, profile, centers, clear);
      if (candidate && commit(candidate, [])) break;
    }
  }
  if (profile.history && profile.inside) {
    const rules = { ...profile, history: profile.history, inside: profile.inside, reserved: profile.reserved ?? [] };
    pivotEnds(network, mouths, rules, part => clear(part) && lotClear(part),
      (candidate, center) => commit(candidate, [center]));
  }
  return network;
}

// A parallel shoreline can run through the pavement without a single
// centerline crossing. Cut back to adjacent contacts when possible.
export function trimWaterTails(roads: RoadSegment[], profile: Profile, water: Polygon[], mouths: Point[],
  fits: (candidate: RoadSegment[], bends: Point[]) => boolean) {
  if (!water.length) return roads;
  const { edges } = streetClearance(profile, water);
  let network = roads;
  const graph = streetGraph(roads, profile.reserved);
  for (const road of roads) {
    const run = graph.runs.get(road);
    if (!run || !road.width || !network.includes(road)) continue;
    for (const { a, b } of run) {
      const span = distance(a, b);
      const x = (b.x - a.x) / span, z = (b.z - a.z) / span;
      const along = (p: Point) => (p.x - a.x) * x + (p.z - a.z) * z;
      const side = (p: Point) => Math.abs((p.z - a.z) * x - (p.x - a.x) * z);
      const margin = road.width / 2 + profile.sidewalk;
      const wet = edges.flatMap(e => {
        const [p, q] = ends(e);
        if (Math.abs((q.x - p.x) * z - (q.z - p.z) * x) > eps || side(p) >= margin - eps) return [];
        const lo = Math.max(0, Math.min(along(p), along(q)));
        const hi = Math.min(span, Math.max(along(p), along(q)));
        return hi - lo > eps ? [{ lo, hi }] : [];
      });
      if (!wet.length) continue;
      const cut = segment(a, b, road.width);
      if (mouths.some(p => gap(p, cut) < eps) || profile.reserved?.some(r => overlaps(cut, r, profile.sidewalk))) continue;
      const [first, last] = ends(road);
      const width = road.width;
      const trim = (left: Point, right: Point) => {
        const keep: RoadSegment[] = [];
        if (!same(first, left)) keep.push(segment(first, left, width));
        if (!same(last, right)) keep.push(segment(right, last, width));
        const candidate = network.flatMap(r => r === road ? keep : r);
        const bends = [a, b].filter(p => p.arms.length === 3 && (same(p, left) || same(p, right)));
        if (fits(candidate, bends)) return candidate;
        // Break a through record at the next real junction so width
        // fitting around this new bend cannot move the far curb.
        const split = streetGraph(candidate, profile.reserved);
        const local = candidate.flatMap(r => {
          const run = split.runs.get(r);
          if (!run || run.length < 2 || !r.width) return r;
          const [u, v] = ends(r);
          for (const p of bends) {
            const node = same(u, p) ? run[0].b : same(v, p) ? run[run.length - 1].a : undefined;
            if (node) return [segment(u, node, r.width), segment(node, v, r.width)];
          }
          return r;
        });
        if (fits(local, bends)) return local;
        // A short spur ending at the water can be the only remaining
        // arm on that side. Do not carry it into a hairpin.
        const stubs = candidate.filter(r => {
          const run = graph.runs.get(r);
          if (run?.length !== 1 || profile.reserved?.some(s => overlaps(r, s, profile.sidewalk))) return false;
          const { a, b } = run[0];
          const [tip, joint] = a.arms.length === 1 ? [a, b] : [b, a];
          return tip.arms.length === 1 && distance(tip, joint) < profile.minSpacing &&
            bends.some(p => same(joint, p)) && edges.some(e => gap(tip, e) < eps);
        });
        if (!stubs.length) return;
        const clipped = candidate.filter(r => !stubs.includes(r));
        if (fits(clipped, bends)) return clipped;
      };
      const lo = Math.min(...wet.map(w => w.lo)), hi = Math.max(...wet.map(w => w.hi));
      // Keep long dry approaches or an existing corner that would
      // otherwise become a disconnected stub. Leave the entire cap dry.
      const cap = (p: typeof a, q: Point, room: number, fallback = false) => {
        if (!fallback && (room <= profile.maxGap || p.arms.length === 3)) return p;
        for (let d = room - margin; d > profile.minSpacing; d -= margin) {
          const stop = at(p, q, d);
          if (edges.every(e => gap(stop, e) >= margin)) return stop;
        }
        return p;
      };
      const left = cap(a, b, lo), right = cap(b, a, span - hi);
      const preferred = trim(left, right);
      if (preferred) { network = preferred; break; }
      // Joining two long chains at the bend can invalidate a distant
      // curb. Retain the dry part only if it has room for the original T.
      const u = cap(a, b, lo, true), v = cap(b, a, span - hi, true);
      if (u !== left || v !== right) {
        const fallback = trim(u, v);
        if (fallback) { network = fallback; break; }
      }
    }
  }
  return network;
}
