import { describe, expect, it } from 'vitest';
import { generateCity } from '../../cityGen/index';
import { seededRng } from '../../cityGen/rng';
import type { CityGenParams } from '../../cityGen/types';
import { curbLines, fillLoops, joinDrawn, joinStreets, mapStreets } from '../joinedStreets';
import { streetSurfaces } from '../junctions';
import { bridgeLandings } from '../overpassHelpers';
import type { RoadSegment } from '../roadHelpers';
import { sidewalkEdges, streetSidewalks } from '../streetSidewalks';

type Point = { x: number; z: number };
const road = (x1: number, z1: number, x2: number, z2: number, width = 4): RoadSegment => ({ x1, z1, x2, z2, width, joined: 1 });
const main = road(-50, 0, 50, 0, 8), side = road(0, -50, 0, 50);
const old = (r: RoadSegment): RoadSegment => {
  const copy = { ...r };
  delete copy.joined;
  return copy;
};
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const loopArea = (loops: { points: Point[] }[]) => loops.reduce((sum, { points }) => sum + points.reduce((s, p, i) => {
  const q = points[(i + 1) % points.length];
  return s + (p.x * q.z - q.x * p.z) / 2;
}, 0), 0);
const fillArea = ({ positions: p, indices }: ReturnType<typeof fillLoops>) => {
  let area = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => 3 * indices[i + k]);
    area += Math.abs((p[b] - p[a]) * (p[c + 2] - p[a + 2]) - (p[c] - p[a]) * (p[b + 2] - p[a + 2])) / 2;
  }
  return area;
};
/** Where each center line starts and ends, along x then z. */
const spans = (roads: RoadSegment[]) => joinStreets(roads).lanes.map(({ points }) => [points[0], points[points.length - 1]]
  .sort((a, b) => a.x - b.x || a.z - b.z).map(p => [+p.x.toFixed(2), +p.z.toFixed(2)])).sort((a, b) => a[0][0] - b[0][0] || a[0][1] - b[0][1]);

describe('mapStreets', () => {
  it('draws roads without the mark exactly as before', () => {
    const roads = [main, side].map(old), landings = [{ x: 50, z: 0 }];
    expect(mapStreets(roads, landings)).toEqual(streetSurfaces(roads, landings));
    expect(mapStreets(roads.map(r => ({ ...r, joined: 0 })))).not.toHaveProperty('joined');
  });

  it('gives each road to one of the two, so none is drawn twice', () => {
    const far = old(road(200, 0, 300, 0));
    const { chains, patches, joined } = mapStreets([main, far, side]);
    expect({ chains, patches }).toMatchObject(streetSurfaces([far]));
    expect(joined).toEqual(joinStreets([main, side]));
  });

  it('leaves the curb open where a bridge lands', () => {
    // Lines on the end of the street or past it, as far in from its sides as the bridge goes.
    const atEnd = (landings: Point[]) => curbLines(mapStreets([main], landings).joined!, 3)
      .filter(line => line.every(p => p.x > 49.9) && line.some(p => Math.abs(p.z) < 3.9)
        || line.every(p => p.x > 49.9 && Math.abs(p.z) < 4.1) && line[0].z * line[1].z < 0).length;
    expect(atEnd([{ x: 50, z: 0 }])).toBe(0);
    expect(atEnd([])).toBeGreaterThan(2);
    expect(atEnd([{ x: 51, z: 0 }])).toBe(atEnd([]));
  });

  it('runs the sidewalk past the end of the street on both sides of a bridge', () => {
    const { joined } = mapStreets([main], [{ x: 50, z: 0 }]);
    const past = curbLines(joined!, 3).filter(line => line.every(p => p.x > 49.9)).map(line => line.map(p => [+p.x.toFixed(1), Math.abs(+p.z.toFixed(1))]).sort().join(' '));
    // Beside the bridge, then across its own end, on the left and on the right.
    for (const edge of ['50,4 51.5,4', '51.5,4 51.5,5.5']) expect(past.filter(line => line === edge)).toHaveLength(2);
  });

  it('stops the sidewalk in line with the street where the bridge has one', () => {
    const { joined } = mapStreets([main], [{ x: 50, z: 0, walk: true }]);
    expect(curbLines(joined!, 3).filter(line => line.some(p => p.x > 50.01))).toEqual([]);
    expect(Math.max(...joined!.strips.flatMap(l => l.points).map(p => p.x))).toBeCloseTo(50);
    expect(mapStreets([main], [{ x: 50, z: 0, walk: false }])).toEqual(mapStreets([main], [{ x: 50, z: 0 }]));
  });

  it('draws no seam between slabs across the end of a bridge', () => {
    // A bank street at a slant, whose sidewalk runs into the side of the bridge.
    const roads = [road(-40, -14, 0, 0, 6), road(0, 0, 40, 14, 6), road(0, 0, 0, 7, 7), road(0, 0, 0, -40, 7)];
    const seams = (landings: Parameters<typeof mapStreets>[1]) => curbLines(mapStreets(roads, landings).joined!, .1)
      .filter(([a, b]) => Math.abs(apart(a, b) - 1.5) < .001 && a.z < 6.99 !== b.z < 6.99)
      .filter(([a, b]) => Math.abs(a.x + (b.x - a.x) * (6.99 - a.z) / (b.z - a.z)) < 4.99);
    expect(seams([])).not.toEqual([]);
    expect(seams([{ x: 0, z: 7, walk: true }])).toEqual([]);
  });
});

describe('the surface', () => {
  it('fills the pavement and the sidewalks once each, around every block', () => {
    const block = [road(0, 0, 60, 0), road(60, 0, 60, 40, 8), road(60, 40, 0, 40), road(0, 40, 0, 0), road(30, 0, 30, 40)];
    const { curbs, walks, strips } = joinStreets(block);
    expect(curbs.filter(l => loopArea([l]) < 0)).toHaveLength(2);
    expect(fillArea(fillLoops(curbs))).toBeCloseTo(loopArea(curbs), 1);
    expect(fillArea(fillLoops(strips))).toBeCloseTo(loopArea(walks) - loopArea(curbs), 1);
  });

  it('keeps an island inside a hole', () => {
    const square = (r: number, hole = false) => {
      const points = [{ x: -r, z: -r }, { x: r, z: -r }, { x: r, z: r }, { x: -r, z: r }];
      return { points: hole ? points.reverse() : points, open: points.map(() => false) };
    };
    const { positions, indices } = fillLoops([square(20), square(10, true), square(5)]);
    expect(fillArea({ positions, indices })).toBeCloseTo(1600 - 400 + 100);
    expect(positions).toHaveLength(12 * 3);
  });

  it.each([['RIVER', 5137], ['COAST', 7], ['NONE', 731]] as const)('leaves no gap or overlap in a whole city, %s %i', (water, seed) => {
    const params = { layout: 'METROPOLIS', sectionType: 'MIXED', water, overpassDensity: 'heavy', overpasses: true } as unknown as CityGenParams;
    // One too narrow for a highway, and one where it comes down to the streets at both ends.
    const cities = [145, 170].map(x => generateCity({ min: { x: -x, z: -180 }, max: { x, z: 180 } } as Parameters<typeof generateCity>[0], params, { locations: [], roads: [] } as unknown as Parameters<typeof generateCity>[2], seededRng(seed)));
    expect(cities.map(city => city.overpasses.some(o => o.ramp_length === 0))).toEqual([false, true]);
    for (const city of cities) for (const walk of [true, false]) {
      const landings = city.overpasses.flatMap(bridgeLandings);
      expect(landings.length).toBeGreaterThan(1);
      const { chains, joined } = mapStreets(city.roads, landings.map(l => ({ ...l, walk })));
      expect(chains).toEqual([]);
      for (const loops of [joined!.curbs, joined!.strips]) expect(Math.abs(fillArea(fillLoops(loops)) - loopArea(loops))).toBeLessThan(.05);
    }
  });
});

describe('the curbs', () => {
  it('runs a slab seam straight across the sidewalk every three units, corners included', () => {
    const joined = joinStreets([main, side]);
    const outline = [...joined.curbs, ...joined.walks].reduce((n, l) => n + l.points.length, 0);
    const seams = curbLines(joined, 3).slice(outline);
    const around = joined.curbs[0].points.reduce((sum, p, i, all) => sum + apart(p, all[(i + 1) % all.length]), 0);
    expect(Math.abs(seams.length - around / 3)).toBeLessThanOrEqual(1);
    const onEdge = (p: Point, loops: typeof joined.walks) => loops.some(({ points }) => points.some((a, i) => {
      const b = points[(i + 1) % points.length], length = apart(a, b);
      const t = ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / length;
      return t > -.1 && t < length + .1 && Math.abs((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)) / length < .1;
    }));
    for (const [a, b] of seams) {
      expect(apart(a, b)).toBeCloseTo(1.5, 5);
      expect(onEdge(a, joined.curbs) && onEdge(b, joined.walks)).toBe(true);
    }
  });

  it('adds to the sidewalks the map already has', () => {
    const count = (roads: RoadSegment[]) => {
      const { fill, curbs } = streetSidewalks(mapStreets(roads));
      const at = fill.attributes.position, reach = Math.max(...fill.index!.array);
      expect(reach).toBe(at.count - 1);
      return [at.count, fill.index!.count, curbs.attributes.position.count];
    };
    const far = old(road(200, 0, 300, 0)), both = count([main, side, far]), a = count([main, side]), b = count([far]);
    expect(Math.min(...a, ...b)).toBeGreaterThan(0);
    expect(both).toEqual(a.map((n, i) => n + b[i]));
  });

  it('stops service alleys at the new sidewalks, but not at an open end', () => {
    const edges = sidewalkEdges(mapStreets([main], [{ x: 50, z: 0 }]));
    const across = (x: number) => edges.filter(e => Math.abs(e.x1 - x) < .1 && Math.abs(e.x2 - x) < .1);
    expect(edges.filter(e => Math.abs(Math.abs(e.z1) - 5.5) < .05 && Math.abs(e.z1 - e.z2) < .05)).toHaveLength(2);
    expect(across(-51.5)).toHaveLength(1);
    expect(across(50)).toHaveLength(0);
  });
});

describe('center lines', () => {
  it('stop at the sidewalk line of the street they meet', () => {
    expect(spans([main, side])).toEqual([[[-50, 0], [-3.5, 0]], [[0, -50], [0, -5.5]], [[0, 5.5], [0, 50]], [[3.5, 0], [50, 0]]]);
  });

  it('run on through a bend, a change of width and a long curve of short pieces', () => {
    expect(joinStreets([road(-40, 0, 0, 0), road(0, 0, 30, 30)]).lanes).toHaveLength(1);
    expect(joinStreets([road(-40, 0, 0, 0), road(0, 0, 40, 0, 8)]).lanes).toHaveLength(1);
    const at = (i: number) => [30 * Math.cos(i / 12), 30 * Math.sin(i / 12)];
    const curve = Array.from({ length: 20 }, (_, i) => road(at(i)[0], at(i)[1], at(i + 1)[0], at(i + 1)[1]));
    const { lanes } = joinStreets(curve);
    expect(lanes).toHaveLength(1);
    expect(lanes[0].points).toHaveLength(21);
  });

  it('break for a side street but not for the road going straight ahead', () => {
    // The main street is in two pieces that meet where the side street joins.
    const roads = [road(-50, 0, 0, 0, 8), road(0, 0, 50, 0, 8), road(0, 0, 0, 50)];
    expect(spans(roads)).toEqual([[[-50, 0], [-3.5, 0]], [[0, 5.5], [0, 50]], [[3.5, 0], [50, 0]]]);
  });

  it('keep one line where two streets lie on each other, the wider one\'s', () => {
    for (const roads of [[road(0, 0, 40, 0), road(0, .6, 60, .6, 8)], [road(0, .6, 60, .6, 8), road(0, 0, 40, 0)]]) {
      expect(spans(roads)).toEqual([[[0, .6], [60, .6]]]);
    }
    expect(joinStreets([road(0, 0, 40, 0), road(0, .6, 40, .6)]).lanes).toHaveLength(1);
  });

  it('carry on over a small gap between ends, and past a road with no length', () => {
    expect(joinStreets([road(-40, 0, 0, 0), road(.2, .2, 30, 30)]).lanes).toHaveLength(1);
    expect(joinStreets([road(-40, 0, 0, 0), road(0, 0, 30, 30), road(0, 0, 0, 0)]).lanes).toHaveLength(1);
  });

  it('stop once for streets that overlap, in whatever order they come', () => {
    const along = (roads: RoadSegment[]) => spans(roads).filter(([a, b]) => a[1] === 0 && b[1] === 0);
    const wide = road(0, -30, 0, 30, 12), beside = road(1, -30, 1, 30), later = road(25, -30, 25, 30);
    for (const roads of [[main, later, wide, beside], [main, beside, wide, later]]) {
      expect(along(roads)).toEqual([[[-50, 0], [-7.5, 0]], [[7.5, 0], [21.5, 0]], [[28.5, 0], [50, 0]]]);
    }
  });

  it('run past the end of a street that never reaches them', () => {
    expect(spans([road(0, 0, 20, 0), road(10, -20, 50, 20)])).toEqual([[[0, 0], [20, 0]], [[10, -20], [50, 20]]]);
  });

  it('leave out a stray mark between two junctions, and a road with no length', () => {
    const near = (x: number) => road(x, -30, x, 30);
    expect(spans([road(-40, 0, 40, 0), near(0), near(8.5), road(20, 20, 20, 20)]).filter(([a, b]) => a[1] === 0 && b[1] === 0))
      .toEqual([[[-40, 0], [-3.5, 0]], [[12, 0], [40, 0]]]);
  });
});

describe('joinDrawn', () => {
  const drawn = [old(road(0, 2, 0, 30)), old(road(0, 30, 30, 30))];
  it('marks every road of a drawing that meets a 2.0 street', () => {
    expect(joinDrawn(drawn, [main]).map(r => r.joined)).toEqual([1, 1]);
    expect(joinDrawn([old(road(10, -20, 10, 20))], [main])[0].joined).toBe(1);
    // The street's own end runs into the side of the drawn road.
    expect(joinDrawn([old(road(52, -20, 52, 20))], [main])[0].joined).toBe(1);
  });
  it('leaves a drawing alone away from them, or on older roads', () => {
    expect(joinDrawn([old(road(0, 8, 0, 30))], [main])[0]).not.toHaveProperty('joined');
    expect(joinDrawn(drawn, [old(main)])).toBe(drawn);
  });
});
