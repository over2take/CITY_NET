import type { RoadSegment } from '../../types';

type Point = { x: number; z: number };

interface WayProfile {
  /** The narrowest street it follows. */
  least: number;
  /** Whether a place is at the edge of the city. */
  atEdge: (p: Point) => boolean;
  /** The least there is between its two ends in a straight line. */
  span: number;
}

/** Two streets that end this near each other meet there. */
const SAME = 1.5;
/** The sharpest it bends at one place, as a cosine, and what a bend costs: as much as this many times the way it turns. */
const SHARPEST = .64, BEND = 900;
/** The least of its length that is a straight line from end to end, and the most it may cost for each unit of that. */
const STRAIGHT = .6, DEAREST = 6;
/** A little for a long one: this much more length is worth as much as costing one more. */
const LONGER = 4000;

const gap = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);

/** The ways along the wide streets from one edge of the city to another, each with the fewest and widest bends there are between its ends. The best first. */
export function waysAcross(streets: readonly RoadSegment[], { least, atEdge, span }: WayProfile): Point[][] {
  const places: Point[] = [], next = new Map<number, number[]>();
  const placeOf = (p: Point) => { const i = places.findIndex(q => gap(p, q) < SAME); return i < 0 ? places.push(p) - 1 : i; };
  for (const { x1, z1, x2, z2, width = 4 } of streets) {
    if (width < least) continue;
    const a = placeOf({ x: x1, z: z1 }), b = placeOf({ x: x2, z: z2 });
    if (a === b) continue;
    next.set(a, [...next.get(a) ?? [], b]);
    next.set(b, [...next.get(b) ?? [], a]);
  }
  const found: { score: number; line: Point[] }[] = [];
  for (const start of next.keys()) {
    if (!atEdge(places[start])) continue;
    // By street and the way it is taken: what a bend costs depends on where it comes from.
    const cost = new Map<string, number>(), from = new Map<string, string>();
    const open = next.get(start)!.map(b => ({ cost: gap(places[start], places[b]), a: start, b }));
    for (const { cost: c, a, b } of open) cost.set(`${a} ${b}`, c);
    while (open.length) {
      open.sort((p, q) => q.cost - p.cost);
      const { cost: spent, a, b } = open.pop()!, key = `${a} ${b}`;
      if (spent > cost.get(key)!) continue;
      if (atEdge(places[b])) {
        const line = [places[b]];
        for (let k: string | undefined = key; k; k = from.get(k)) line.unshift(places[Number(k.split(' ')[0])]);
        const long = line.slice(1).reduce((sum, p, i) => sum + gap(line[i], p), 0), straight = gap(line[0], places[b]);
        // It ends at the edge, wherever it comes to it.
        if (straight >= span && straight >= long * STRAIGHT && spent / long < DEAREST) found.push({ score: spent / long - long / LONGER, line });
        continue;
      }
      const in1 = { x: places[b].x - places[a].x, z: places[b].z - places[a].z }, long1 = Math.hypot(in1.x, in1.z);
      for (const d of next.get(b)!) {
        const out = { x: places[d].x - places[b].x, z: places[d].z - places[b].z }, long2 = Math.hypot(out.x, out.z);
        const cos = (in1.x * out.x + in1.z * out.z) / long1 / long2, total = spent + long2 + (1 - cos) * BEND, way = `${b} ${d}`;
        if (d === a || cos < SHARPEST || total >= (cost.get(way) ?? Infinity)) continue;
        cost.set(way, total);
        from.set(way, key);
        open.push({ cost: total, a: b, b: d });
      }
    }
  }
  return found.sort((a, b) => a.score - b.score).map(({ line }) => line);
}

/** The same line with each corner cut off and rounded, as wide as `radius` or as there is room for. */
export function rounded(line: readonly Point[], radius: number): Point[] {
  const out = [line[0]];
  for (let i = 1; i < line.length - 1; i++) {
    const [a, b, c] = [line[i - 1], line[i], line[i + 1]], before = gap(a, b), after = gap(b, c);
    const u = { x: (a.x - b.x) / before, z: (a.z - b.z) / before }, v = { x: (c.x - b.x) / after, z: (c.z - b.z) / after };
    const turn = Math.PI - Math.acos(Math.max(-1, Math.min(1, u.x * v.x + u.z * v.z)));
    if (turn < .02) { out.push(b); continue; }
    const cut = Math.min(radius * Math.tan(turn / 2), before * .48, after * .48);
    const p = { x: b.x + u.x * cut, z: b.z + u.z * cut }, q = { x: b.x + v.x * cut, z: b.z + v.z * cut };
    for (let k = 0; k <= 8; k++) {
      const t = k / 8, near = (1 - t) ** 2, mid = 2 * t * (1 - t), far = t * t;
      out.push({ x: near * p.x + mid * b.x + far * q.x, z: near * p.z + mid * b.z + far * q.z });
    }
  }
  return [...out, line[line.length - 1]];
}
