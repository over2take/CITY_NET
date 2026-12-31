import { act, render } from '@testing-library/react';
import { useFrame, type RootState } from '@react-three/fiber';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seededRng } from '../../cityGen/rng';
import type { Building } from '../../traffic/busy';
import { MOST_CARS } from '../../traffic/drive';
import type { TrafficLevel } from '../../traffic/levels';
import { GhostTraffic } from '../GhostTraffic';

/** The cars as they are drawn. How they drive is tested in traffic/. */
vi.mock('@react-three/fiber', () => ({ useFrame: vi.fn() }));

const road = (x1: number, z1: number, x2: number, z2: number) => ({ x1, z1, x2, z2, width: 6 });
const CROSS = [road(-90, 0, 90, 0), road(0, -90, 0, 90)];
const HIGHWAY = [{ id: 1, points: [{ x: -200, z: 300, look: { style: 'plain' as const, sky: 0, banks: [0, 400] as [number, number], walk: false, lanes: 4 } }, { x: 200, z: 300 }],
  width: 14.8, height: 9, pillar_spacing: 20, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0 }];

beforeEach(() => { vi.clearAllMocks(); vi.spyOn(Math, 'random').mockImplementation(seededRng(7)); });
afterEach(() => vi.restoreAllMocks());

interface Props { roads: typeof CROSS; overpasses?: typeof HIGHWAY; buildings?: Building[]; level?: TrafficLevel }
/** The cars on this map. `after` draws so many frames of this many seconds, and gives where each car is then. */
function cars(first: Props) {
  const view = render(<GhostTraffic {...first} />), mesh = view.container.querySelector('instancedmesh')!;
  let shown: { at: THREE.Vector3; size: THREE.Vector3; way: THREE.Vector3; color: THREE.Color }[] = [];
  const set = (i: number, more: object) => { shown[i] = Object.assign(shown[i] ?? {}, more); };
  const drawn = Object.assign(mesh, {
    setMatrixAt: (i: number, m: THREE.Matrix4) => {
      const at = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3();
      m.decompose(at, turn, size);
      set(i, { at, size, way: new THREE.Vector3(1, 0, 0).applyQuaternion(turn) });
    },
    setColorAt: (i: number, color: THREE.Color) => set(i, { color: color.clone() }), instanceMatrix: {}, count: -1,
  });
  return {
    after(frames: number, delta = .05) {
      for (let i = 0; i < frames; i++) { shown = []; act(() => vi.mocked(useFrame).mock.lastCall![0]({} as RootState, delta)); }
      expect(drawn.count).toBe(shown.length);
      return shown;
    },
    change: (props: Props) => view.rerender(<GhostTraffic {...props} />),
  };
}

describe('GhostTraffic', () => {
  it('draws nothing on a map without streets', () => {
    expect(cars({ roads: [] }).after(5)).toEqual([]);
  });

  it('draws each car on its street, along the way it goes', () => {
    const shown = cars({ roads: CROSS }).after(100);
    expect(shown).toHaveLength(25);
    for (const { at, size, way } of shown) {
      expect(Math.min(Math.abs(at.x), Math.abs(at.z))).toBeLessThan(3);
      expect(at.y).toBeCloseTo(.18);
      expect([size.y, size.z]).toEqual([expect.closeTo(.44), expect.closeTo(.6)]);
      expect(size.x).toBeGreaterThanOrEqual(1.1);
      expect(size.x).toBeLessThanOrEqual(1.8);
      if (Math.abs(at.x) > 8) expect(Math.abs(way.x)).toBeCloseTo(1);
    }
  });

  it('draws them on top of a highway too, in its lanes', () => {
    const up = cars({ roads: CROSS, overpasses: HIGHWAY }).after(100).filter(c => c.at.y > 5);
    expect(up.length).toBeGreaterThan(5);
    // A car is .22 tall and the road's top is at 9.25.
    const places = up.map(({ at }) => { expect(+(at.y - .11).toFixed(2)).toBe(9.27); return +Math.abs(at.z - 300).toFixed(1); }), inLane = places.filter(n => n === 2 || n === 5.6);
    // One that passes another is between the two lanes for a moment.
    for (const n of places) expect(n >= 2 && n <= 5.6).toBe(true);
    expect(inLane.length / places.length).toBeGreaterThan(.6);
  });

  it('fades them in', () => {
    const { after } = cars({ roads: CROSS }), bright = (list: { color: THREE.Color }[]) => Math.max(...list.map(({ color }) => Math.max(color.r, color.g, color.b)));
    expect(bright(after(1))).toBeLessThan(.2);
    expect(bright(after(40))).toBe(1);
  });

  it('drives no further than a moment after a while in another tab', () => {
    const { after } = cars({ roads: CROSS }), before = after(60).map(c => c.at), far = after(1, 600).map((c, i) => c.at.distanceTo(before[i]));
    expect(Math.max(...far)).toBeGreaterThan(1);
    expect(far.filter(d => d < 4).length).toBeGreaterThan(22);
  });

  it('draws as many as the GM wants', () => {
    const one = cars({ roads: CROSS, level: 'BUSY' });
    expect(one.after(60)).toHaveLength(33);
    one.change({ roads: CROSS, level: 'QUIET' });
    expect(one.after(200)).toHaveLength(13);
    const many = cars({ roads: Array.from({ length: 60 }, (_, i) => road(-500, i * 40, 500, i * 40)), level: 'BUSY' });
    const all = many.after(40).length;
    // One or two are between streets.
    expect(all).toBeGreaterThan(MOST_CARS - 10);
    expect(all).toBeLessThanOrEqual(MOST_CARS);
  });

  it('leaves them where they are when a token moves, and as a street is added somewhere else', () => {
    const token = (x: number): Building => ({ id: 1, shape: 'rhombus', x, z: 0, width: 1, height: 1, depth: 1 });
    const one = cars({ roads: CROSS, buildings: [token(0)] }), places = () => one.after(1, 0).map(({ at }) => at.toArray().map(n => n.toFixed(3)).join()).sort();
    one.after(60);
    const before = places();
    one.change({ roads: CROSS, buildings: [token(9)] });
    expect(places()).toEqual(before);
    one.change({ roads: [...CROSS, road(300, -50, 300, 50)], buildings: [token(9)] });
    expect(places().filter(p => before.includes(p)).length).toBeGreaterThan(18);
  });

  it('has more of them by a building put down there', () => {
    const roads = [road(-200, 0, 200, 0), road(-200, 300, 200, 300)], one = cars({ roads }), near = () => one.after(1).filter(c => c.at.z > 150).length;
    one.after(60);
    expect(near()).toBeLessThan(45);
    one.change({ roads, buildings: [-120, 0, 120].map((x, id) => ({ id: id + 1, name: 'MARKETS', x, z: 312, width: 14, depth: 14, height: 6 })) });
    one.after(200);
    expect(near()).toBeGreaterThan(45);
  });
});
