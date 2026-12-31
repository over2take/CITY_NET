import { laneCenter } from '../utils/overpassLook';

// The streets as the cars see them (2026-12-26). Read from the roads on the map, whoever made them: cut where they meet, joined into
// a network of streets and the places where they meet, with the roundabouts found by their shape, as nothing marks those on a saved map.

export interface Point { x: number; y: number; z: number }
type Flat = { x: number; z: number };
export interface Road { x1: number; z1: number; x2: number; z2: number; width?: number }

/** A raised road, as a line over the ground. */
export interface Deck {
  path: Point[];
  width: number;
  /** Its marked lanes, both ways together, and how much of its walls stands at each point: cars keep to the lanes between them. */
  lanes?: number;
  walls?: number[];
  /** Cars go only this way along it, in the middle of it: a ramp. */
  way?: 1 | -1;
  /** What each end meets: a street, or, high up, only another raised road with the same name there. */
  ends?: [string | null, string | null];
}

/** What the name of a place starts with where raised roads cross, and cars turn as they do on a street. At the other named ones they only drive on, or up and down a ramp. */
export const CROSSING = 'cross ';

/** A point of a street, with its width there and the lanes marked on it. */
interface Station extends Point { width: number; lanes?: number; wall: number }

/** One street from one place where streets meet to the next. */
export interface Street {
  id: number;
  line: Station[];
  cum: number[];
  length: number;
  width: number;
  hubs: [number, number];
  /** The number of its roundabout, -1 for any other street. */
  ring: number;
  way?: 1 | -1;
  high: boolean;
  /** How busy it is, 1 for an average street, and how many of the cars go there for it. */
  busy: number;
  weight: number;
  lanes: Lane[];
}

/** One lane of a street, one way. Its slots count from the middle of the road out, and on a roundabout from its inside out. */
export interface Lane {
  id: number;
  street: Street;
  dir: 1 | -1;
  slot: number;
  line: Point[];
  cum: number[];
  length: number;
  hub: Hub;
  from: Hub;
}

/** Where streets meet, or one ends. */
export interface Hub { id: number; high: boolean; arms: Street[]; lanes: Lane[] }

export interface Network { streets: Street[]; hubs: Hub[]; rings: number }

/** How high a car's middle is over the ground: the road is at .05 and a car .22 tall. */
export const ON_STREET = .18;

const flat = (a: Flat, b: Flat) => Math.hypot(b.x - a.x, b.z - a.z);
/** How far along a line each of its points is. */
export function lengths(line: Point[]) {
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y, line[i].z - line[i - 1].z));
  return cum;
}

/** The point `s` along a line, the way it goes there, and the piece it is on. */
export function spot(line: Point[], cum: number[], s: number) {
  let piece = 1;
  while (piece < cum.length - 1 && cum[piece] < s) piece++;
  const a = line[piece - 1], b = line[piece], length = Math.max(cum[piece] - cum[piece - 1], 1e-6), t = Math.max(0, Math.min(1, (s - cum[piece - 1]) / length));
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / length, dy: (b.y - a.y) / length, dz: (b.z - a.z) / length, piece, t };
}

/** The way a line goes on the ground at its start or its end. */
export function heading(line: Point[], end: boolean) {
  const [a, b] = end ? line.slice(-2) : line, length = flat(a, b) || 1;
  return { x: (b.x - a.x) / length, z: (b.z - a.z) / length };
}

interface Piece { a: Flat; b: Flat; width: number; cuts: number[] }

/** Where a point is beside a piece of road: how far along it from 0 to 1, how far from it, and how long the piece is. */
function beside(p: Flat, { a, b }: Piece) {
  const dx = b.x - a.x, dz = b.z - a.z, t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz);
  return { t, away: Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t), length: Math.hypot(dx, dz) };
}

const alongRoad = ({ a, b }: Piece, t: number): Flat => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });

const CELL = 24;
/** Every pair of pieces that could touch, once each. A large city has thousands of pieces, so they are looked up by where they are. */
function* nearby(pieces: Piece[]): Generator<[Piece, Piece]> {
  const cells = new Map<number, number[]>();
  const box = ({ a, b, width }: Piece) => [a.x, b.x, a.z, b.z].map((v, i, all) => Math.floor((i % 2 ? Math.max(v, all[i - 1]) + width / 2 : Math.min(v, all[i + 1]) - width / 2) / CELL));
  for (let i = 0; i < pieces.length; i++) {
    const [x0, x1, z0, z1] = box(pieces[i]), met = new Set<number>();
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const key = x * 65536 + z, here = cells.get(key);
      if (!here) { cells.set(key, [i]); continue; }
      for (const j of here) met.add(j);
      here.push(i);
    }
    for (const j of met) yield [pieces[j], pieces[i]];
  }
}

/** The roads cut wherever they meet, and where one ends on another or a raised road comes down. */
function cutRoads(roads: Road[], feet: Flat[]) {
  const pieces: Piece[] = roads.map(r => ({ a: { x: r.x1, z: r.z1 }, b: { x: r.x2, z: r.z2 }, width: r.width || 4, cuts: [] })).filter(({ a, b }) => flat(a, b) > .05);
  const ends = new Map<string, number>(), key = (p: Flat) => `${Math.round(p.x * 4)},${Math.round(p.z * 4)}`;
  for (const { a, b } of pieces) for (const p of [a, b]) ends.set(key(p), (ends.get(key(p)) ?? 0) + 1);
  for (const [one, other] of nearby(pieces)) {
    const ax = one.b.x - one.a.x, az = one.b.z - one.a.z, bx = other.b.x - other.a.x, bz = other.b.z - other.a.z, det = ax * bz - az * bx;
    if (Math.abs(det) > 1e-6) {
      const x = other.a.x - one.a.x, z = other.a.z - one.a.z, t = (x * bz - z * bx) / det, u = (x * az - z * ax) / det;
      if (Math.min(t, u) > 1e-4 && Math.max(t, u) < 1 - 1e-4) { one.cuts.push(t); other.cuts.push(u); continue; }
    }
    // An end that stops on a road, or just short of it as a hand's does, joins it.
    for (const [ending, road] of [[one, other], [other, one]]) for (const end of ['a', 'b'] as const) {
      const p = ending[end], { t, away, length } = beside(p, road);
      if (t * length < .3 || (1 - t) * length < .3 || away > road.width / 2 || (away > .05 && ends.get(key(p))! > 1)) continue;
      road.cuts.push(t);
      ending[end] = alongRoad(road, t);
    }
  }
  for (const foot of feet) for (const road of pieces) {
    const { t, away, length } = beside(foot, road);
    if (away < .6 && t * length > .3 && (1 - t) * length > .3) road.cuts.push(t);
  }
  return pieces.flatMap(road => {
    const places = [0, ...road.cuts.sort((p, q) => p - q), 1].map(t => alongRoad(road, t));
    return places.slice(1).map((b, i) => ({ a: places[i], b, width: road.width }));
  });
}

interface Node { x: number; z: number; links: number[]; high: boolean }
interface Link { a: number; b: number; width: number; deck?: Deck; way?: 1 | -1 }

/** The roundabouts: where pieces that turn evenly go all the way around one point. */
function findRings(nodes: Node[], links: Link[]) {
  const found: { x: number; z: number; r: number; links: Set<number> }[] = [];
  nodes.forEach((n, i) => {
    for (const p of n.links) for (const q of n.links) {
      if (p >= q || links[p].deck || links[q].deck || Math.abs(links[p].width - links[q].width) > .01) continue;
      const [a, b] = [p, q].map(l => nodes[links[l].a === i ? links[l].b : links[l].a]), d = 2 * (a.x * (n.z - b.z) + n.x * (b.z - a.z) + b.x * (a.z - n.z));
      if (Math.abs(d) < 1e-3) continue;
      const [A, N, B] = [a, n, b].map(c => c.x * c.x + c.z * c.z);
      const x = (A * (n.z - b.z) + N * (b.z - a.z) + B * (a.z - n.z)) / d, z = (A * (b.x - n.x) + N * (a.x - b.x) + B * (n.x - a.x)) / d, r = Math.hypot(x - n.x, z - n.z);
      if (r > 45 || r < 3 || Math.max(flat(a, n), flat(b, n)) > r) continue;
      let ring = found.find(f => Math.hypot(f.x - x, f.z - z) < .3 && Math.abs(f.r - r) < .3);
      if (!ring) found.push(ring = { x, z, r, links: new Set() });
      ring.links.add(p).add(q);
    }
  });
  const turned = (f: (typeof found)[number]) => [...f.links].reduce((sum, l) => sum + 2 * Math.asin(Math.min(1, flat(nodes[links[l].a], nodes[links[l].b]) / 2 / f.r)), 0);
  return found.filter(f => turned(f) > 6);
}

/** How far a lane keeps from the middle of the road at a point of it: in the middle of a marked lane as the walls come up, freely before that. */
export function laneOffset({ width, lanes, wall }: Pick<Station, 'width' | 'lanes' | 'wall'>, slot: number, count: number) {
  const free = ((slot + .5) / count * .46 + .02) * width;
  return lanes ? free + (laneCenter(width, lanes, count > 1 ? slot * 2 / (count - 1) : 0) - free) * wall : free;
}

const laneCount = (street: Street) => {
  const marked = Math.min(...street.line.map(p => p.lanes ?? Infinity));
  if (street.way) return 1;
  if (street.ring >= 0) return street.width < 3.5 ? 1 : 2;
  return marked < Infinity ? Math.max(1, marked / 2) : street.width < 4.6 ? 1 : street.width < 8.4 ? 2 : 3;
};

/** How far apart two places still are the same one, on the street and at the foot of a raised road. */
const SAME = .3, FOOT = .7;

export function network(roads: Road[], decks: Deck[]): Network {
  const nodes: Node[] = [], cells = new Map<string, number[]>(), named = new Map<string, number>(), links: Link[] = [];
  const nodeAt = (p: Flat, slack: number, name?: string | null) => {
    if (name) {
      if (!named.has(name)) named.set(name, nodes.push({ x: p.x, z: p.z, links: [], high: !name.startsWith(CROSSING) }) - 1);
      return named.get(name)!;
    }
    const cx = Math.round(p.x), cz = Math.round(p.z);
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (const n of cells.get(`${cx + i},${cz + k}`) ?? []) if (flat(nodes[n], p) < slack) return n;
    const n = nodes.push({ x: p.x, z: p.z, links: [], high: false }) - 1, key = `${cx},${cz}`;
    cells.set(key, [...cells.get(key) ?? [], n]);
    return n;
  };
  const link = (a: number, b: number, width: number, deck?: Deck) => {
    // A road drawn twice is one road.
    if (a === b || (!deck && nodes[a].links.some(l => !links[l].deck && (links[l].a === b || links[l].b === b)))) return;
    const l = links.push({ a, b, width, deck }) - 1;
    nodes[a].links.push(l);
    nodes[b].links.push(l);
  };
  const feet = decks.flatMap(({ path, ends }) => [path[0], path[path.length - 1]].filter((_, i) => !ends?.[i]));
  for (const { a, b, width } of cutRoads(roads, feet)) link(nodeAt(a, SAME), nodeAt(b, SAME), width);
  for (const deck of decks) link(nodeAt(deck.path[0], FOOT, deck.ends?.[0]), nodeAt(deck.path[deck.path.length - 1], FOOT, deck.ends?.[1]), deck.width, deck);
  // A short street that leads from where streets meet to the foot of a ramp goes the ramp's way too: there is nothing else to drive there for.
  nodes.forEach((n, i) => {
    const [ramp, street] = n.links.map(l => links[l]).sort((p, q) => (q.deck?.way ? 1 : 0) - (p.deck?.way ? 1 : 0));
    if (n.links.length !== 2 || !ramp.deck?.way || street.deck || nodes[street.a === i ? street.b : street.a].links.length < 3) return;
    const up = (ramp.a === i) === (ramp.deck.way === 1);
    street.way = (street.b === i) === up ? 1 : -1;
  });
  const rings = findRings(nodes, links), ringOf = links.map((_, i) => rings.findIndex(r => r.links.has(i)));

  // Pieces end to end become one street, up to the next place where streets meet.
  const stops = nodes.map(({ links: [p, q], links: { length }, high }) => high || length !== 2 || ringOf[p] !== ringOf[q] || !!links[p].deck?.way || !!links[q].deck?.way);
  const streets: Street[] = [], done = new Set<number>();
  const walk = (from: number, first: number) => {
    const line: Station[] = [];
    let at = from, l = first;
    for (;;) {
      done.add(l);
      const { a, b, width, deck } = links[l], to = a === at ? b : a;
      const piece: Station[] = deck ? deck.path.map((p, i) => ({ ...p, width, lanes: deck.lanes, wall: deck.walls?.[i] ?? 0 })) : [nodes[a], nodes[b]].map(({ x, z }) => ({ x, y: ON_STREET, z, width, wall: 0 }));
      if (a !== at) piece.reverse();
      for (const p of piece) {
        const last = line[line.length - 1];
        // Where a street gets narrower, it is that narrow from the joint on.
        if (last && flat(last, p) < .02) Object.assign(last, { width: Math.min(last.width, p.width), lanes: last.lanes ?? p.lanes });
        else line.push(p);
      }
      at = to;
      if (stops[at] || at === from) break;
      l = nodes[at].links.find(k => k !== l)!;
      if (done.has(l)) break;
    }
    if (line.length < 2) return;
    const cum = lengths(line), { deck, a, way = deck?.way } = links[first];
    streets.push({ id: streets.length, line, cum, length: cum[cum.length - 1], width: Math.min(...line.map(p => p.width)), hubs: [from, at], ring: ringOf[first],
      way: way && (a === from ? way : -way as 1 | -1), high: line.some(p => p.y > 1), busy: 1, weight: 1, lanes: [] });
  };
  nodes.forEach((n, i) => { if (stops[i]) for (const l of n.links) if (!done.has(l)) walk(i, l); });
  links.forEach((l, i) => { if (!done.has(i)) walk(l.a, i); });

  const cut = stopShort(nodes, streets), { hubOf, kept } = joinClose(nodes, streets, cut);
  let id = 0;
  for (const street of kept) {
    const hubs = street.hubs.map(hubOf) as [Hub, Hub], line = trimmed(street, cut(street, 0), cut(street, 1)), count = laneCount(street), ring = rings[street.ring];
    for (const hub of hubs) hub.arms.push(street);
    // Around a roundabout everybody goes the same way: on the right, so against the clock from above.
    const [p, q] = street.line, turn = ring ? (p.x - ring.x) * (q.z - ring.z) - (p.z - ring.z) * (q.x - ring.x) : 0;
    for (const dir of [1, -1] as const) {
      if (street.way ? street.way !== dir : ring && dir === Math.sign(turn)) continue;
      const stations = dir === 1 ? line : [...line].reverse();
      for (let slot = 0; slot < count; slot++) {
        const lane = stations.map((s, i) => {
          const a = stations[Math.max(0, i - 1)], b = stations[Math.min(stations.length - 1, i + 1)], length = flat(a, b) || 1;
          const off = street.way ? 0 : ring ? (count > 1 ? (slot - .5) * .46 : .08) * s.width : laneOffset(s, slot, count);
          return { x: s.x - (b.z - a.z) / length * off, y: s.y, z: s.z + (b.x - a.x) / length * off };
        }), along = lengths(lane), [from, hub] = dir === 1 ? hubs : [hubs[1], hubs[0]];
        street.lanes.push({ id: id++, street, dir, slot, line: lane, cum: along, length: along[along.length - 1], hub, from });
        hub.lanes.push(street.lanes[street.lanes.length - 1]);
      }
    }
  }
  return { streets: kept, hubs: [...new Set(kept.flatMap(s => s.hubs.map(hubOf)))], rings: rings.length };
}

/** How far each street stops short of where it meets the others, so that nobody waits in the middle. */
function stopShort(nodes: Node[], streets: Street[]) {
  interface Arm { street: Street; end: 0 | 1; x: number; z: number }
  const arms: Arm[][] = nodes.map(() => []), cuts = new Map<Street, [number, number]>(streets.map(s => [s, [0, 0]]));
  for (const street of streets) for (const end of [0, 1] as const) {
    const line = end ? [...street.line].reverse() : street.line, a = line[0], b = line.find(p => flat(a, p) >= 2) ?? line[line.length - 1], length = flat(a, b) || 1;
    arms[street.hubs[end]].push({ street, end, x: (b.x - a.x) / length, z: (b.z - a.z) / length });
  }
  arms.forEach((here, n) => {
    if (here.length < 2) return;
    for (const a of here) {
      let cut = .4;
      if (!nodes[n].high) for (const b of here) {
        const cos = a.x * b.x + a.z * b.z, sin = Math.sqrt(Math.max(0, 1 - cos * cos));
        if (a !== b && sin > .3) cut = Math.max(cut, Math.min(12, (b.street.width / 2 + a.street.width / 2 * Math.max(0, cos)) / sin + .5));
      }
      cuts.get(a.street)![a.end] = cut;
    }
  });
  return (street: Street, end: 0 | 1) => cuts.get(street)![end];
}

/** The places where streets meet. Two with no room for a car between them are one, and the street between them is part of it. */
function joinClose(nodes: Node[], streets: Street[], cut: (street: Street, end: 0 | 1) => number) {
  const group = nodes.map((_, i) => i), inside = new Set<Street>(), hubs = new Map<number, Hub>();
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])));
  const onRing = new Set(streets.filter(s => s.ring >= 0).flatMap(s => s.hubs));
  for (const s of streets) {
    if (s.high || s.way || s.hubs.some(h => onRing.has(h) || nodes[h].high) || cut(s, 0) + cut(s, 1) <= s.length - 2) continue;
    inside.add(s);
    group[root(s.hubs[0])] = root(s.hubs[1]);
  }
  const hubOf = (n: number) => {
    const r = root(n);
    if (!hubs.has(r)) hubs.set(r, { id: hubs.size, high: nodes[r].high, arms: [], lanes: [] });
    return hubs.get(r)!;
  };
  return { hubOf, kept: streets.filter(s => !inside.has(s)) };
}

/** A street without what is cut from both of its ends. A short one keeps a little of itself. */
function trimmed({ line, cum, length }: Street, from: number, to: number): Station[] {
  if (length - from - to < 1.2) {
    const k = Math.max(0, length - 1.2) / Math.max(.01, from + to);
    from *= k;
    to *= k;
  }
  const at = (s: number): Station => {
    const { x, y, z, piece, t } = spot(line, cum, s), a = line[piece - 1], b = line[piece];
    return { x, y, z, width: a.width + (b.width - a.width) * t, lanes: a.lanes ?? b.lanes, wall: a.wall + (b.wall - a.wall) * t };
  };
  return [at(from), ...line.filter((_, i) => cum[i] > from + .05 && cum[i] < length - to - .05), at(length - to)];
}
