import { sidewalkEdges } from '../../utils/streetSidewalks';
import { alleyPavement, pavedPassage } from '../../cityGen/v2/blocks/alleys';
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import * as THREE from 'three';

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

import { Roads, WaterBody, WaterBodies, DistrictInteractions } from '../MapElements';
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

  it('keeps water behind an eased road wherever it goes around a bend, not only at its start', () => {
    const bodies = [{ id: 1, points_json: JSON.stringify([{ x: 40, z: 40 }, { x: 60, z: 40 }, { x: 60, z: 60 }, { x: 40, z: 60 }]) }];
    const overpasses = [{ points: JSON.stringify([{ x: -40, z: 0, eased: true }, { x: 20, z: 0 }, { x: 50, z: 20 }, { x: 50, z: 90 }]) }];
    const { container } = render(<WaterBodies waterBodies={bodies} overpasses={overpasses} />);
    expect(container.querySelector('shaderMaterial')!.getAttribute('polygonOffsetFactor')).toBe('0');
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
