import { expect, it } from 'vitest';
import { metropolisLayout } from '../../cityGen/metropolis';
import { seededRng } from '../../cityGen/rng';
import { applyRoundabouts } from '../../cityGen/roundabouts';
import { buildRoadRibbonGeometry } from '../roadHelpers';
import { streetSidewalks } from '../streetSidewalks';
import { planJunctions, streetSurfaces } from '../junctions';

const main = { x1: -50, z1: 0, x2: 50, z2: 0, width: 8 };
const side = { x1: 0, z1: -50, x2: 0, z2: 50, width: 4 };

it('cuts both long streets and rounds the corners without overlapping ribbons', () => {
  const { chains, patches } = streetSurfaces([main, side]);
  expect(patches).toHaveLength(1);
  expect(chains).toHaveLength(4);
  const [{ points }] = patches;
  expect(points).toHaveLength(28);
  for (const { points: ends, width } of chains) {
    const mouth = ends.find(p => Math.hypot(p.x, p.z) === 6)!;
    expect(points.filter(p => Math.hypot(p.x - mouth.x, p.z - mouth.z) === width / 2)).toHaveLength(2);
  }
  const geometry = buildRoadRibbonGeometry(chains, 1, 3, patches);
  expect(geometry.index!.count).toBe(24 + 28 * 3);
  expect(geometry.attributes.position.count).toBe(16 + 29);
  expect(buildRoadRibbonGeometry(chains, .08).index!.count).toBe(24);
});

it('keeps the far curb straight on a T including roads split at the junction', () => {
  const stem = { ...side, z1: 0 };
  const t = planJunctions([main, stem]);
  expect(t.patches).toHaveLength(1);
  expect(t.segments).toHaveLength(3);
  expect(Math.min(...t.patches[0].points.map(p => p.z))).toBe(-4);
  expect(planJunctions([{ ...main, x2: 0 }, { ...main, x1: 0 }, stem]).patches).toEqual(t.patches);
});

it('leaves bends, acute angles, close crossings and short clipped approaches alone', () => {
  for (const roads of [
    [main, { ...side, z2: 5 }],
    [main, { ...side, x2: 300 }],
    [main, side, { ...side, x1: 10, x2: 10 }],
    [{ ...main, x2: 0 }, { ...side, z1: 0 }],
    applyRoundabouts([main, side], [{ x: 0, z: 0, radius: 16 }]),
  ]) expect(streetSurfaces(roads).patches).toEqual([]);
});

it('rejects a narrow wedge even if the other three turns have room', () => {
  const arms = [0, 50, 150, 250].map(degrees => {
    const angle = degrees * Math.PI / 180;
    return { x1: 0, z1: 0, x2: 60 * Math.cos(angle), z2: 60 * Math.sin(angle), width: 4 };
  });
  expect(streetSurfaces(arms).patches).toHaveLength(0);
});

it('joins the curb pairs at the exact road boundary without drawing across the intersection', () => {
  const streets = streetSurfaces([main, side]);
  const patch = streets.patches[0];
  expect(patch.sidewalks).toHaveLength(4);
  expect(patch.sidewalks.flatMap(strip => strip.map(p => p.inner))).toEqual(patch.points);
  const { fill, curbs } = streetSidewalks(streets);
  expect(fill.index!.count).toBe((8 + 4 * 6) * 6);
  for (const geometry of [fill, curbs]) {
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      expect(Math.abs(pos.getX(i))).toBeGreaterThanOrEqual(2);
      expect(Math.abs(pos.getZ(i))).toBeGreaterThanOrEqual(4);
    }
  }
  for (const strip of patch.sidewalks) {
    for (const { inner, outer } of [strip[0], strip[6]]) {
      expect(Math.hypot(inner.x - outer.x, inner.z - outer.z)).toBeCloseTo(1.5);
    }
  }
});

it('retains the opposite sidewalk at a T and spaces seams along straight streets', () => {
  const t = streetSurfaces([main, { ...side, z1: 0 }]);
  const back = t.patches[0].sidewalks.find(strip => strip.length === 2);
  expect(back?.map(p => p.outer.z)).toEqual([-5.5, -5.5]);
  const { curbs } = streetSidewalks(streetSurfaces([{ ...main, x1: 0, x2: 9 }]));
  expect(curbs.attributes.position.count).toBe(20);
  expect(curbs.attributes.position.getX(4)).toBe(1.5);
  expect(curbs.attributes.position.getX(6)).toBe(4.5);
});

it('keeps both curbs outside a narrow diagonal crossing', () => {
  const { patches } = streetSurfaces([{ ...main, width: 3 }, { ...side, x1: -25, x2: 25, width: 3 }]);
  expect(patches).toHaveLength(1);
  for (const strip of patches[0].sidewalks) {
    for (const { inner, outer } of strip) {
      // Perpendicular clearance to the nearer of the two street centerlines.
      for (const [p, minimum] of [[inner, 1.5], [outer, 3]] as const) {
        const clearance = Math.min(Math.abs(p.z), Math.abs(2 * p.x - p.z) / Math.sqrt(5));
        expect(clearance).toBeGreaterThanOrEqual(minimum - 1e-6);
      }
    }
  }
});

it.each([0, Math.PI / 5])('cuts straight slabs square to both legs of a bend rotated by %f', angle => {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const streets = streetSurfaces([
    { x1: -18 * cos, z1: -18 * sin, x2: 0, z2: 0, width: 4 },
    { x1: 0, z1: 0, x2: -18 * sin, z2: 18 * cos, width: 4 },
  ]);
  const { curbs } = streetSidewalks(streets);
  const pos = curbs.attributes.position;
  let seams = 0;
  for (let i = 0; i < pos.count; i += 2) {
    const x = pos.getX(i + 1) - pos.getX(i);
    const z = pos.getZ(i + 1) - pos.getZ(i);
    if (Math.hypot(x, z) > 10) continue; // long curb outline
    expect(Math.hypot(x, z)).toBeCloseTo(1.5, 5);
    expect(Math.min(Math.abs(x * cos + z * sin), Math.abs(z * cos - x * sin))).toBeCloseTo(0, 5);
    seams++;
  }
  // Two stations fall inside the corner on the shorter side, one per leg.
  expect(seams).toBe(22);
});

it.each([42, 731, 2026])('fits generated junctions without moving roads for seed %i', seed => {
  const { roads } = metropolisLayout({ min: { x: -350, z: -300 }, max: { x: 350, z: 300 } }, false, seededRng(seed));
  const copy = structuredClone(roads);
  const { patches } = streetSurfaces(roads);
  expect(roads).toEqual(copy);
  expect(patches.length).toBeGreaterThan(25);
  for (const { center, points } of patches) {
    for (const [i, p] of points.entries()) {
      const q = points[(i + 1) % points.length];
      expect((p.x - center.x) * (q.z - center.z) - (p.z - center.z) * (q.x - center.x)).toBeGreaterThan(0);
    }
  }
});

it('rounds the curb up to a bridge mouth without changing unmarked short stubs', () => {
  const mouth = { x: 0, z: 4.5 };
  const roads = [{ x1: -6, x2: 12, z1: 0, z2: 0, width: 6 },
    { x1: 0, x2: 0, z1: -50, z2: 0, width: 6 },
    { x1: 0, x2: 0, z1: 0, z2: 4.5, width: 6 }];
  expect(streetSurfaces(roads).patches).toHaveLength(0);
  const { patches } = streetSurfaces(roads, [mouth]);
  expect(patches).toHaveLength(1);
  for (const x of [-3, 3]) expect(patches[0].points).toContainEqual({ x, z: mouth.z });
});

it('tapers a wide approach into the actual bank width at a bridge', () => {
  const roads = [
    { x1: -70, z1: 10, x2: -22, z2: 0, width: 9 },
    { x1: -22, z1: 0, x2: 22, z2: 0, width: 6 },
    { x1: 0, z1: -60, x2: 0, z2: 0, width: 4 },
    { x1: 0, z1: 0, x2: 0, z2: 4.5, width: 4 },
  ];
  expect(streetSurfaces(roads).chains.every(c => !c.widths)).toBe(true);
  const fitted = streetSurfaces(roads, [{ x: 0, z: 4.5 }]);
  const bend = fitted.chains.find(c => c.widths)!;
  expect(bend.widths).toEqual([9, 6, 6]);
  const road = buildRoadRibbonGeometry([bend]).attributes.position;
  const walk = streetSidewalks({ chains: [bend], patches: [] }).fill.attributes.position;
  expect(road.getZ(4)).toBeCloseTo(3);
  expect(walk.getZ(4)).toBeCloseTo(3);
  expect(walk.getZ(5)).toBeCloseTo(4.5);
});

it('ends a bridge patch on the exact edges of the outgoing bend', () => {
  const streets = streetSurfaces([
    { x1: -25, z1: 0, x2: 5, z2: 0, width: 6 },
    { x1: 5, z1: 0, x2: 25, z2: 10, width: 6 },
    { x1: 0, z1: -60, x2: 0, z2: 0, width: 6 },
    { x1: 0, z1: 0, x2: 0, z2: 4.5, width: 6 },
  ], [{ x: 0, z: 4.5 }]);
  const next = streets.chains.find(c => c.points[0].x === 5)!;
  const vertices = buildRoadRibbonGeometry([next]).attributes.position;
  for (const i of [0, 1]) {
    expect(streets.patches[0].points.some(p =>
      Math.hypot(p.x - vertices.getX(i), p.z - vertices.getZ(i)) < 1e-5)).toBe(true);
  }
});

it('opens a diagonal bank only when the bridge foot has room for both curbs', () => {
  const roads = (run: number) => [{ x1: -40, x2: 40, z1: -27, z2: 27, width: 6 },
    { x1: 0, x2: 0, z1: -50, z2: 0, width: 4 },
    { x1: 0, x2: 0, z1: 0, z2: run, width: 4 }];
  expect(streetSurfaces(roads(7.5)).patches).toHaveLength(0);
  expect(streetSurfaces(roads(4), [{ x: 0, z: 4 }]).patches).toHaveLength(0);
  const { patches } = streetSurfaces(roads(7.5), [{ x: 0, z: 7.5 }]);
  expect(patches).toHaveLength(1);
  for (const x of [-2, 2]) expect(patches[0].points).toContainEqual({ x, z: 7.5 });
});
