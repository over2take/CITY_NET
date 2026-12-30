import { drawnOverpasses } from '../../../utils/drawnOverpass';
// @vitest-environment node
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { THEMES } from '../../../theme/themes';
import { savedOverpasses, type BridgeLook, type OverpassRow } from '../../../utils/overpassHelpers';
import { LAMP_TALL } from '../../../utils/overpassLook';
import { lightPieces } from '../lightMesh';
import { POOL, raisedLamps } from '../raisedLamps';

/** 180 long, up 9 on ramps of 70, 9 wide unless told otherwise. */
const raised = (more: Partial<BridgeLook> = {}, row: Partial<OverpassRow> = {}, from = { x: -90, z: 0 }, to = { x: 90, z: 0 }) => ({ id: 1, height: 9, width: 9, ramp_length: 70, ramp_length_start: 70, ramp_length_end: 70, pillar_spacing: 16, ...row,
  points: JSON.stringify([{ ...from, eased: true, look: { style: 'plain', sky: 0, banks: [0, 180], walk: false, lanes: 4, ...more } }, to]) }) as unknown as OverpassRow;
const none = { lamps: [], crossings: [], stops: [], machines: [] };
const flats = (row: OverpassRow, glow = true) => lightPieces({ ...none, raised: raisedLamps([row]) }, THEMES.classic, glow);
const spot = (m: THREE.Matrix4) => { const at = new THREE.Vector3(), size = new THREE.Vector3(); m.decompose(at, new THREE.Quaternion(), size); return { at, size }; };

describe('the lights of raised roads', () => {
  it('two for each lamp, over the lanes on both sides, at the top of the road there', () => {
    const lights = raisedLamps([raised()]), xs = [...new Set(lights.map(l => Math.round(l.x)))].sort((a, b) => a - b);
    expect(xs).toEqual([-60, 0, 60]);
    expect(lights).toHaveLength(2 * xs.length);
    // A quarter of the road and its middle wall out, and as wide as the lanes on that side.
    for (const l of lights) { expect(Math.abs(l.z)).toBeCloseTo(2.35); expect(l.wide).toBeCloseTo(4.3); expect(Math.abs(l.z) + l.wide / 2).toBeLessThanOrEqual(4.5 + 1e-9); }
    const at = (x: number) => lights.find(l => Math.round(l.x) === x)!;
    expect(at(0).y).toBeCloseTo(9.25);
    expect(at(0).pitch).toBeCloseTo(0);
    expect(at(-60).pitch).toBeGreaterThan(.1);
    expect(at(60).pitch).toBeCloseTo(-at(-60).pitch);
  });

  it.each([[{ x: -90, z: 0 }, { x: 90, z: 0 }], [{ x: 50, z: 90 }, { x: 50, z: -90 }], [{ x: 60, z: 60 }, { x: -60, z: -66 }]])('its light lies on the road, whichever way it goes and on the slopes (%j to %j)', (from, to) => {
    const row = raised({}, {}, from, to), [{ path }] = savedOverpasses([row], []), length = Math.hypot(to.x - from.x, to.z - from.z), way = { x: (to.x - from.x) / length, z: (to.z - from.z) / length };
    const top = (p: THREE.Vector3) => { const f = ((p.x - from.x) * way.x + (p.z - from.z) * way.z) / length * (path.length - 1), i = Math.floor(f); return path[i].y + (path[i + 1].y - path[i].y) * (f - i) + .25; };
    const pools = flats(row).flats.filter(f => f.way[0] === 0);
    expect(pools).toHaveLength(6);
    for (const { place } of pools) for (const x of [-.25, 0, .25]) for (const y of [-.5, .5]) {
      const p = new THREE.Vector3(x, y, 0).applyMatrix4(place), side = (p.z - from.z) * way.x - (p.x - from.x) * way.z;
      expect(p.y - top(p)).toBeGreaterThan(0);
      expect(p.y - top(p)).toBeLessThan(.25);
      expect(Math.abs(side)).toBeLessThanOrEqual(4.51);
    }
    expect(spot(pools[0].place).size.x).toBeCloseTo(POOL);
  });

  it('the strip at each end of the arm is lit, with a glow around it, and without GROUND GLOW only the strip', () => {
    const { boxes, flats: shine } = flats(raised()), lights = raisedLamps([raised()]);
    expect(boxes.map(b => b.way[0])).toEqual(lights.map(() => 1));
    const { at } = spot(boxes[0].place);
    expect(at.y - lights[0].y).toBeCloseTo(LAMP_TALL - .17);
    expect(shine.map(f => f.way[0])).toEqual(lights.flatMap(() => [0, 1]));
    expect(spot(shine[1].place).at.distanceTo(at)).toBeCloseTo(0);
    const plain = flats(raised(), false);
    expect([plain.boxes.length, plain.flats.length]).toEqual([lights.length, 0]);
  });

  it('none where there is no lamp: a bridge, a ramp of one lane, by a gate, or under another road', () => {
    expect(raisedLamps([raised({ lanes: undefined })])).toEqual([]);
    expect(raisedLamps([raised({ lanes: 1 })])).toEqual([]);
    expect(raisedLamps([{ ...raised(), points: JSON.stringify([{ x: -90, z: 0 }, { x: 90, z: 0 }]) } as unknown as OverpassRow])).toEqual([]);
    const all = raisedLamps([raised()]).length;
    // Gates at 30 and 90, where two of its lamps would be.
    expect(raisedLamps([raised({ style: 'gates', banks: [30, 90] })])).toHaveLength(all - 4);
    const above = { ...raised({}, { height: 14 }, { x: 0, z: -90 }, { x: 0, z: 90 }), id: 2 };
    expect(raisedLamps([raised(), above]).filter(l => l.y < 10 && Math.abs(l.z) < 3)).toHaveLength(all - 2);
  });
});

it('lights a road around its bend: over its lanes, and the way it runs there', () => {
  const points = Array.from({ length: 41 }, (_, i) => { const t = i / 40 * Math.PI / 2; return { x: 100 * Math.sin(t), z: 100 - 100 * Math.cos(t), ...(i ? {} : { eased: true, look: { style: 'plain', sky: 0, banks: [0, 157], walk: false, lanes: 4 } as BridgeLook }) }; });
  const lamps = raisedLamps([{ id: 1, points, height: 8, width: 9, ramp_length: 40, pillar_spacing: 12 }]);
  expect(lamps.length).toBeGreaterThan(3);
  for (const { x, z, yaw } of lamps) {
    // As far from the middle of the road, on one side and the other.
    expect(Math.abs(Math.hypot(x, z - 100) - 100)).toEqual(expect.closeTo(9.4 / 4, 1));
    const out = Math.atan2(z - 100, x);
    expect(Math.abs(Math.cos(out) * Math.cos(yaw) - Math.sin(out) * Math.sin(yaw))).toBeLessThan(.03);
  }
});

it('has no light in the middle of a junction with another raised road, where no lamp stands', () => {
  const line = (points: [number, number][]) => points.map(([x, z]) => ({ x, z })), saved = (lines: { x: number; z: number }[][]) =>
    drawnOverpasses(lines, { height: 8, width: 9, ramp: 40 }, { roads: [], overpasses: [] }).rows.map((r, i) => ({ ...r, id: i + 1 }));
  // Three lamps along it, and the one in its middle is where the other one ends.
  const one = line([[-78, 0], [78, 0]]), other = line([[0, 78], [0, 1]]);
  expect(raisedLamps(saved([one])).filter(l => Math.abs(l.x) < 1)).toHaveLength(2);
  expect(raisedLamps(saved([one, other])).filter(l => Math.hypot(l.x, l.z) < 12)).toEqual([]);
});
