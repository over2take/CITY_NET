import { sidewalkEdges } from '../../utils/streetSidewalks';
import { alleyPavement, pavedPassage } from '../../cityGen/v2/blocks/alleys';
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, act } from '@testing-library/react';
import * as THREE from 'three';
import { useFrame, type RootState } from '@react-three/fiber';
import { seededRng } from '../../cityGen/rng';

const mockDomElement = {
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
};

vi.mock('@react-three/fiber', () => ({
  useFrame: vi.fn(),
  useThree: () => ({
    camera: { position: new THREE.Vector3(), updateMatrixWorld: vi.fn() },
    gl: { domElement: mockDomElement },
    controls: { enabled: true, moveTo: vi.fn(), getTarget: vi.fn((v: any) => v), target: new THREE.Vector3(), update: vi.fn(), minPolarAngle: 0, maxPolarAngle: Math.PI },
  }),
}));

vi.mock('@react-three/drei', () => ({
  Line: ({ points }: any) => <line data-testid="road-line" />,
}));

vi.mock('three', async () => {
  const actual = await vi.importActual('three') as any;
  return { ...actual };
});

import { Roads, WaterBody, WaterBodies, GhostTraffic, DistrictInteractions } from '../MapElements';
import { siteCatalog } from '../../cityGen/v2/sites/siteCatalog';
import { Sidewalks } from '../Sidewalks';
import { streetSurfaces } from '../../utils/junctions';
import { mapStreets } from '../../utils/joinedStreets';
import { alleyRibbons, getClosestPointOnRoads } from '../../utils/roadHelpers';

const makeRoad = (overrides = {}): any => ({
  id: 1, x1: 0, z1: 0, x2: 10, z2: 0, width: 2, color: '#00ff00',
  ...overrides,
});

beforeEach(() => vi.clearAllMocks());

// ─── Roads ────────────────────────────────────────────────────────────────────

describe('Roads', () => {
  it('draws saved service lanes at their true width and heading with two edges', () => {
    const lanes = [
      alleyPavement({ x: 0, z: 0, w: 80, d: 10, slope: -.1, lots: [] }, 0),
      alleyPavement({ x: 1, z: 2, w: 7, d: 60, lots: [] }, 1),
    ];
    const { surfaces, edges } = alleyRibbons(JSON.parse(JSON.stringify(lanes)), []);
    expect(edges).toHaveLength(4);
    const [a, b, c] = surfaces[0].points;
    expect(Math.hypot(b.x - c.x, b.z - c.z)).toBeCloseTo(2.5);
    expect((a.x + surfaces[0].points[3].x) / 2).toBeCloseTo(-40);
    expect((b.z + c.z) / 2).toBeCloseTo(-4);
    expect(surfaces[1].points[0].z).toBeCloseTo(-28);
    expect(surfaces[1].points[0].x - surfaces[1].points[3].x).toBeCloseTo(2.5);
    const { container } = render(<Roads streets={streetSurfaces([])} alleys={lanes} />);
    expect(container.querySelectorAll('[name="service-alleys"] mesh')).toHaveLength(3);
  });

  it('narrows old and new service paving to 1.25 local lanes and matches court walks', () => {
    const lane = { x: 0, z: 0, w: 80, d: 6 };
    const saved = alleyPavement({ ...lane, lots: [] }, 0);
    expect(saved).toMatchObject({ width: 80, depth: 2.5 });
    const walk = pavedPassage(lane, 0, 'court_walk');
    expect(walk).toMatchObject({ width: 80, depth: 2.5, temp_block_id: 'gen_walk_0' });
    expect(alleyRibbons([walk], []).surfaces[0].points[0].z).toBe(-1.25);
    const current = alleyRibbons([saved], []);
    expect(current.accents).toHaveLength(22);
    for (const depth of [7, 10, 12]) expect(alleyRibbons([{ ...saved, depth }], [])).toEqual(current);
  });

  it('keeps service paint on the shoulders after reload and off pedestrian paths', () => {
    const lane = { x: 0, z: 0, w: 70, d: 6 };
    const marked = alleyPavement({ ...lane, marked: true, lots: [] }, 0);
    const { accents } = alleyRibbons(JSON.parse(JSON.stringify([marked])), []);
    const paint = accents.filter(a => Math.abs(a.center.z) > 1.25);
    expect(paint.length).toBeGreaterThan(0);
    for (const { points } of paint) for (const p of points) {
      expect(Math.abs(p.z)).toBeGreaterThan(1.25);
      expect(Math.abs(p.z)).toBeLessThan(3);
    }
    for (const site of [lane, { ...lane, w: 6, d: 70 }]) {
      const walk = pavedPassage(site, 0, 'court_walk');
      expect(walk.shape).toBe('court_walk');
      expect(Math.min(walk.width, walk.depth)).toBe(2.5);
      const result = alleyRibbons([walk], []);
      const legacy = { ...walk, width: site.w, depth: site.d };
      expect(alleyRibbons([legacy], [])).toEqual(result);
      expect(result.accents).toEqual([]);
      expect(result.joints.length).toBeGreaterThan(10);
    }
  });

  it('gives footpaths short slabs and reserves drains and utility covers for service lanes', () => {
    const lane = { x: 0, z: 0, width: 72, depth: 8 };
    const service = alleyRibbons([{ ...lane, shape: 'alley' }], []);
    const walk = alleyRibbons([{ ...lane, shape: 'court_walk' }], []);
    expect(walk.surfaces).toEqual(service.surfaces);
    expect(walk.joints.length).toBeGreaterThan(service.joints.length);
    expect(walk.accents).toHaveLength(0);
    expect(service.accents).toHaveLength(4 + 10 + 8);
    expect(alleyRibbons([{ ...lane, width: 7, depth: 6 }], []).joints).toEqual([]);
    expect(alleyRibbons([{ ...lane, shape: 'alley' }], [])).toEqual(service);
  });

  it.each([0, -.1, .2])('ends pavement and both stripes flush with unequal sidewalks at slope %s', slope => {
    const streets = streetSurfaces([
      { x1: -40, z1: -50, x2: -40, z2: 50, width: 4 },
      { x1: 40, z1: 50, x2: 40, z2: -50, width: 8 },
    ]);
    const lane = alleyPavement({ x: 0, z: 0, w: 80, d: 10, slope, lots: [] }, 0);
    const { surfaces, edges, joints, accents } = alleyRibbons([lane], sidewalkEdges(streets));
    for (const p of [...joints, ...accents].flatMap(patch => patch.points)) {
      expect(p.x).toBeGreaterThanOrEqual(-36.5);
      expect(p.x).toBeLessThanOrEqual(34.5);
      expect(Math.abs(p.z - slope * p.x) / Math.hypot(1, slope)).toBeLessThan(1.25);
    }
    for (const { points } of [...surfaces, ...edges]) {
      for (const [i, p] of points.entries()) expect(p.x).toBeCloseTo(i === 0 || i === 3 ? -36.5 : 34.5);
    }
  });

  it('ends a vertical lane at the outer edges of both walks', () => {
    const streets = streetSurfaces([-30, 30].map(z => ({ x1: -40, x2: 40, z1: z, z2: z, width: 6 })));
    const lane = alleyPavement({ x: 0, z: 0, w: 7, d: 60, lots: [] }, 0);
    const { surfaces, edges, joints, accents } = alleyRibbons([lane], sidewalkEdges(streets));
    for (const p of [...joints, ...accents].flatMap(patch => patch.points)) {
      expect(Math.abs(p.z)).toBeLessThan(25.5);
      expect(Math.abs(p.x)).toBeLessThan(1.25);
    }
    for (const { points } of [...surfaces, ...edges]) {
      for (const p of points) expect(Math.abs(p.z)).toBeCloseTo(25.5);
    }
  });

  it('draws the 2.0 streets as one more surface, with sidewalks even where they are the only ones', () => {
    const plain = makeRoad({ x2: 60 }), joined = makeRoad({ z1: 40, z2: 40, x2: 60, joined: 1 });
    const meshes = (roads: any[]) => render(<Roads streets={mapStreets(roads)} />).container.querySelectorAll('mesh').length;
    expect(meshes([plain, joined])).toBe(meshes([plain]) + 1);
    const walks = (roads: any[]) => render(<Sidewalks streets={mapStreets(roads)} />).container.querySelectorAll('mesh').length;
    expect([[plain], [joined], []].map(walks)).toEqual([1, 1, 0]);
  });

  it('draws the center lines after the pavement from every side', () => {
    const { container } = render(<Roads streets={mapStreets([makeRoad(), makeRoad({ z1: 40, z2: 40, joined: 1 })])} />);
    const [old, joined, lines, ...more] = [...container.querySelectorAll('mesh')].map(m => Number(m.getAttribute('renderorder') ?? 0));
    expect(more).toEqual([]);
    expect(lines).toBeGreaterThan(Math.max(old, joined));
  });

  it('renders the instanced mesh container', () => {
    // Roads uses instanced mesh which requires a real WebGL context;
    // verify the component mounts without crashing at the JSX level.
    // The useEffect guard bails when refs lack Three.js API methods (jsdom).
    const { container } = render(<Roads streets={streetSurfaces([])} />);
    expect(container).toBeDefined();
  });
});

// ─── WaterBody ────────────────────────────────────────────────────────────────

describe('WaterBody', () => {
  it('renders without crashing', () => {
    const body = { id: 1, trail: [{ x: 0, z: 0 }, { x: 5, z: 0 }, { x: 5, z: 5 }], color: '#0044ff' };
    expect(() => render(<WaterBody body={body} />)).not.toThrow();
  });
});

// ─── WaterBodies ──────────────────────────────────────────────────────────────

describe('WaterBodies', () => {
  it('keeps water behind low eased ramps without changing other bodies or manual decks', () => {
    const bodies = [0, 30].map(x => ({ id: x, points_json: JSON.stringify([
      { x, z: -10 }, { x: x + 15, z: -10 }, { x: x + 15, z: 10 }, { x, z: 10 },
    ]) }));
    const overpasses = [0, 30].map(x => ({ points: JSON.stringify([
      { x: x - 5, z: 0, eased: x === 0 }, { x: x + 20, z: 0 },
    ]) }));
    const { container } = render(<WaterBodies waterBodies={bodies} overpasses={overpasses} />);
    const materials = Array.from(container.querySelectorAll('shaderMaterial'));
    expect(materials.map(m => m.getAttribute('polygonOffsetFactor'))).toEqual(['0', '-4']);
    expect(materials.map(m => m.getAttribute('polygonOffsetUnits'))).toEqual(['0', '-4']);
  });

  it('keeps water behind a dock standing in it, whose quay it would cover, and changes no other water', () => {
    const bodies = [-60, 60].map(x => ({ id: x, points_json: JSON.stringify([
      { x: x - 40, z: -40 }, { x: x + 40, z: -40 }, { x: x + 40, z: 40 }, { x: x - 40, z: 40 },
    ]) }));
    const dock = siteCatalog.find(d => d.name === 'Shipping Dock')!.parts().map(p => ({ ...p, x: p.x + 60 }));
    const factors = (locations: typeof dock) => [...render(<WaterBodies waterBodies={bodies} locations={locations} />).container.querySelectorAll('shaderMaterial')].map(m => m.getAttribute('polygonOffsetFactor'));
    expect(factors(dock)).toEqual(['-4', '0']);
    expect(factors([])).toEqual(['-4', '-4']);
  });

  it('renders without crashing with empty array', () => {
    expect(() => render(<WaterBodies waterBodies={[]} />)).not.toThrow();
  });

  it('renders without crashing with water bodies', () => {
    const bodies = [{ id: 1, trail: [{ x: 0, z: 0 }, { x: 5, z: 0 }], color: '#0044ff' }];
    expect(() => render(<WaterBodies waterBodies={bodies} />)).not.toThrow();
  });
});

// ─── GhostTraffic ─────────────────────────────────────────────────────────────

describe('GhostTraffic', () => {
  it('renders without crashing with empty roads', () => {
    expect(() => render(<GhostTraffic roads={[]} />)).not.toThrow();
  });

  it('renders without crashing with roads', () => {
    expect(() => render(<GhostTraffic roads={[makeRoad(), makeRoad({ id: 2, x2: 20 })]} />)).not.toThrow();
  });

  /** Where every car is over a few minutes of driving. */
  function drive(roads: ReturnType<typeof makeRoad>[], overpasses: object[] = []) {
    const random = vi.spyOn(Math, 'random').mockImplementation(seededRng(7));
    const { container } = render(<GhostTraffic roads={roads} overpasses={overpasses} />);
    const cars: THREE.Vector3[] = [];
    Object.assign(container.querySelector('instancedmesh')!, {
      setMatrixAt: (_: number, m: THREE.Matrix4) => cars.push(new THREE.Vector3().setFromMatrixPosition(m)),
      setColorAt: () => {}, instanceMatrix: {},
    });
    const frame = vi.mocked(useFrame).mock.lastCall![0];
    for (let i = 0; i < 200; i++) frame({} as RootState, .5);
    random.mockRestore();
    return cars;
  }
  const farthest = (cars: THREE.Vector3[]) => Math.max(...cars.map(c => Math.abs(c.z)));

  it('drives on top of a highway from one end to the other, in its lanes, while the street below stays in use', () => {
    const look = { style: 'plain', sky: 0, banks: [0, 400], walk: false, lanes: 4 };
    const cars = drive([makeRoad({ x1: -200, x2: 200, width: 9, joined: 1 })],
      [{ points: [{ x: -200, z: 0, look }, { x: 200, z: 0 }], width: 14.8, height: 9, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0 }]);
    const [up, down] = [cars.filter(c => c.y > 5), cars.filter(c => c.y <= 5)];
    // A car is .22 tall and the road's top is at 9.25.
    expect([...new Set(up.map(c => (c.y - .11).toFixed(2)))]).toEqual(['9.27']);
    expect([...new Set(up.map(c => Math.abs(c.z).toFixed(1)))].sort()).toEqual(['2.0', '5.6']);
    for (const list of [up, down]) {
      expect(list.length).toBeGreaterThan(1000);
      expect(Math.min(...list.map(c => c.x))).toBeLessThan(-190);
      expect(Math.max(...list.map(c => c.x))).toBeGreaterThan(190);
    }
    expect(Math.max(...down.map(c => c.y))).toBeCloseTo(.18);
  });

  it('drives down to the street where a highway comes to its end', () => {
    const look = { style: 'plain', sky: 0, banks: [0, 100], walk: false, lanes: 4 }, piece = (from: number, to: number, start: number, end: number) =>
      ({ points: JSON.stringify([{ x: from, z: 0, look, ...(start || end ? { eased: true } : {}) }, { x: to, z: 0 }]), width: 14.8, height: 9, ramp_length: 0, ramp_length_start: start, ramp_length_end: end });
    const links = [makeRoad({ x1: -206, x2: -200, width: 14.8, joined: 1 }), makeRoad({ id: 2, x1: 200, x2: 206, width: 14.8, joined: 1 })];
    const seen = (overpasses: object[]) => {
      const cars = drive(links, overpasses), height = (from: number, to: number) => cars.filter(c => c.x >= from && c.x < to).map(c => c.y);
      return { flat: height(-300, -200).concat(height(200.01, 300)), low: height(-200, -180), high: height(-90, 90) };
    };
    const whole = seen([piece(-200, -60, 76, 0), piece(-60, 60, 0, 0), piece(60, 200, 0, 76)]);
    // On the level of the street over the last bit to it, from there up the slope, and level all the way between them.
    expect([Math.min(...whole.flat), Math.max(...whole.flat)]).toEqual([expect.closeTo(.18), expect.closeTo(.18)]);
    expect(Math.max(...whole.low)).toBeLessThan(2);
    expect(Math.min(...whole.high)).toBeCloseTo(9.38);
    // With one that stays up it is the end of the road, and the street there has cars of its own.
    const half = seen([piece(-200, 200, 76, 0)]);
    expect(half.flat.length).toBeGreaterThan(0);
    expect(Math.max(...half.flat)).toBeCloseTo(.18);
  });

  it('drives on where a highway goes out over water on a bridge of its own', () => {
    const look = { style: 'plain', sky: 0, banks: [0, 100], walk: false, lanes: 4 }, ends = [-150, -50, 50, 150];
    const cars = drive([makeRoad({ x1: 0, z1: 400, x2: 40, z2: 400 })], [0, 1, 2].map(i => ({ id: i, points: JSON.stringify([{ x: ends[i], z: 0, look }, { x: ends[i + 1], z: 0 }]),
      width: 14.8, height: 9, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0 })));
    // Each frame gives every car its place, in the same order.
    const count = cars.length / 200, trips: number[] = [];
    for (let car = 0; car < count; car++) for (let i = 1, from = cars[car].x; i <= 200; i++) {
      const [last, at] = [cars[car + (i - 1) * count], cars[car + i * count]];
      if (at && last.y > 5 && at.y > 5 && Math.abs(at.x - last.x) < 60) continue;
      if (last.y > 5) trips.push(Math.abs(last.x - from));
      from = at?.x;
    }
    expect(Math.max(...trips)).toBeGreaterThan(200);
  });

  it('keeps cars off the sidewalk where a 2.0 street gets narrower', () => {
    const cars = drive([makeRoad({ x2: 200, width: 6, joined: 1 }), makeRoad({ id: 2, x1: 200, x2: 400, width: 4, joined: 1 })]);
    // A car is 0.3 wide, so its middle has to stay 0.15 inside the curb.
    expect(farthest(cars.filter(c => c.x > 200))).toBeLessThanOrEqual(1.85);
    expect(farthest(cars.filter(c => c.x < 190))).toBeGreaterThan(2);
  });

  it('keeps cars off the sidewalk beside the foot of a bridge on an older map', () => {
    const cars = drive([
      makeRoad({ x1: 0, z1: 0, x2: 0, z2: 5, width: 5 }), makeRoad({ id: 2, x1: -200, x2: 0, width: 6 }), makeRoad({ id: 3, x1: -400, x2: -200, width: 4 }),
    ], [{ points: [{ x: 0, z: 5, eased: true }, { x: 0, z: 90, eased: true }], width: 5, height: 9, ramp_length: 30 }]);
    expect(farthest(cars.filter(c => c.x < -200))).toBeLessThanOrEqual(1.85);
  });
});

// ─── DistrictInteractions ─────────────────────────────────────────────────────

describe('DistrictInteractions', () => {
  const baseProps = {
    view: 'list',
    locations: [],
    onSelectionChange: vi.fn(),
    roadTrail: [],
    setRoadTrail: vi.fn(),
    waterTrail: [],
    setWaterTrail: vi.fn(),
    onWaterDrawEnd: vi.fn(),
    roadDrawMode: 'freehand',
    snapToGrid: false,
    drawingRoadWidth: 2,
    isBatchSelecting: false,
    setSelectedIds: vi.fn(),
    rhombusState: { active: false, color: '#00ff00', name: '', description: '', hp_max: 0 },
    setRhombusState: vi.fn(),
    userName: 'GHOST',
    refreshLocations: vi.fn(),
    token: '',
  };

  it('renders without crashing in list view', () => {
    expect(() => render(<DistrictInteractions {...baseProps} />)).not.toThrow();
  });

  it('renders without crashing in draw_roads view', () => {
    expect(() => render(<DistrictInteractions {...baseProps} view="draw_roads" />)).not.toThrow();
  });

  it('renders without crashing in draw_water view', () => {
    expect(() => render(<DistrictInteractions {...baseProps} view="draw_water" />)).not.toThrow();
  });
});

// ─── getClosestPointOnRoads ───────────────────────────────────────────────────

describe('getClosestPointOnRoads', () => {
  it('returns input coords when no roads', () => {
    const result = getClosestPointOnRoads(5, 10, []);
    expect(result).toEqual({ x: 5, z: 10 });
  });

  it('snaps to the closest road within maxSnapDistance', () => {
    const road = makeRoad({ x1: 0, z1: 0, x2: 20, z2: 0 });
    const result = getClosestPointOnRoads(10, 3, [road], 15);
    expect(result.z).toBeCloseTo(0, 1);
    expect(result.x).toBeCloseTo(10, 1);
  });

  it('returns input coords when all roads are beyond maxSnapDistance', () => {
    const road = makeRoad({ x1: 100, z1: 100, x2: 200, z2: 100 });
    const result = getClosestPointOnRoads(5, 5, [road], 10);
    expect(result).toEqual({ x: 5, z: 5 });
  });

  it('handles multiple roads and picks the closest', () => {
    const roads = [
      makeRoad({ id: 1, x1: 0, z1: 0, x2: 20, z2: 0 }),
      makeRoad({ id: 2, x1: 0, z1: 50, x2: 20, z2: 50 }),
    ];
    const result = getClosestPointOnRoads(10, 2, roads, 15);
    // Should snap to the first road (z=0) not the second (z=50)
    expect(result.z).toBeCloseTo(0, 1);
  });
});
