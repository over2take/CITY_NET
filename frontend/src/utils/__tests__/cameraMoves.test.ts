import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { battleSpeed, citySpeed, feedFov, feedZoom, grabHeight, groundUnder, keyMove, lookPoint, viewFromAbove, wholeMapZoom } from '../cameraMoves';

/** How the cameras move, and how the stream's matches the GM's (the user, 2026-12-24). */

const camera = (from: number[], to: number[], fov = 50, aspect = 16 / 9) => {
  const c = new THREE.PerspectiveCamera(fov, aspect, 0.1, 5000);
  c.position.fromArray(from);
  c.lookAt(new THREE.Vector3().fromArray(to));
  c.updateMatrixWorld();
  return c;
};

describe('where a camera looks', () => {
  it('is straight ahead of it, as far as asked', () => {
    const c = camera([10, 200, 250], [40, 0, -30]);
    const p = lookPoint(c, 300);
    expect(p.distanceTo(c.position)).toBeCloseTo(300, 6);
    const seen = p.project(c);
    expect([seen.x, seen.y].map((n) => Math.abs(n) < 1e-9)).toEqual([true, true]);
  });
});

describe('dragging the map', () => {
  const ray = (y: number, down: number) => ({ origin: new THREE.Vector3(5, y, 7), direction: new THREE.Vector3(Math.sqrt(1 - down * down), -down, 0) });

  it('takes the ground under the mouse, at the level grabbed', () => {
    const r = ray(100, 0.6);
    const p = groundUnder(r, 20);
    expect(p.toArray().map((n) => +n.toFixed(6))).toEqual([+(5 + 0.8 * (80 / 0.6)).toFixed(6), 20, 7]);
  });

  it('never jumps across the map at the horizon, nor over it', () => {
    const at = (down: number) => groundUnder(ray(100, down), 0).x;
    expect(at(0.081)).toBeLessThan(1260);
    for (const down of [0.05, 0.001, 0, -0.5]) expect(at(down)).toBeLessThan(1300);
    expect(at(0.0801)).toBeCloseTo(at(0.0799), -1);
  });

  it('goes by a roof only when it is well under the camera', () => {
    expect([grabHeight(0, 200), grabHeight(60, 200), grabHeight(190, 200), grabHeight(400, 200)]).toEqual([0, 60, 100, 100]);
  });
});

describe('an area seen from above', () => {
  it.each([['wide', 900, 120, 16 / 9], ['deep', 120, 900, 16 / 9], ['in a narrow window', 600, 600, 0.6]] as const)('is all on the screen, and most of it: %s', (_, width, depth, aspect) => {
    const camera = new THREE.PerspectiveCamera(50, aspect, 0.1, 4000);
    const { x, z, height } = viewFromAbove([{ x: 50, z: -30 }, { x: 50 + width, z: -30 + depth }], camera);
    camera.position.set(x, height, z + 0.1);
    camera.lookAt(x, 0, z);
    camera.updateMatrixWorld();
    const seen = [[50, -30], [50 + width, -30 + depth]].map(([a, b]) => new THREE.Vector3(a, 0, b).project(camera));
    const far = Math.max(...seen.flatMap((p) => [Math.abs(p.x), Math.abs(p.y)]));
    expect(far).toBeGreaterThan(0.7);
    expect(far).toBeLessThan(0.8);
  });
  it('is never nearer than the generator starts, nor farther than the map is drawn', () => {
    expect(viewFromAbove([{ x: 0, z: 0 }, { x: 8, z: 4 }], { fov: 50, aspect: 1.5 })).toEqual({ x: 4, z: 2, height: 100 });
    expect(viewFromAbove([{ x: 0, z: 0 }, { x: 9000, z: 4 }], { fov: 50, aspect: 1.5 }).height).toBe(1800);
    // Nor farther than this person's RENDER DISTANCE lets them zoom out.
    expect(viewFromAbove([{ x: 0, z: 0 }, { x: 9000, z: 4 }], { fov: 50, aspect: 1.5 }, 400).height).toBe(400);
  });
});

describe('the keys', () => {
  it('W and the up arrow are the same, and so are the others', () => {
    for (const [letter, arrow] of [['KeyW', 'ArrowUp'], ['KeyA', 'ArrowLeft'], ['KeyS', 'ArrowDown'], ['KeyD', 'ArrowRight']]) expect(keyMove([letter])).toEqual(keyMove([arrow]));
    expect(keyMove(['KeyW'])).toEqual({ right: 0, forward: 1 });
    expect(keyMove(['KeyA'])).toEqual({ right: -1, forward: 0 });
    expect(keyMove(['KeyD'])).toEqual({ right: 1, forward: 0 });
  });

  it('no faster on a diagonal, and nowhere for two that undo each other or a key that is none of theirs', () => {
    const { right, forward } = keyMove(['KeyD', 'ArrowDown'])!;
    expect([Math.hypot(right, forward).toFixed(6), right > 0, forward < 0]).toEqual(['1.000000', true, true]);
    for (const held of [[], ['KeyA', 'KeyD'], ['KeyQ']]) expect(keyMove(held)).toBeNull();
  });

  it('quicker from high up, and never so slow or so fast that it is no use', () => {
    expect([citySpeed(200), citySpeed(100), citySpeed(2), citySpeed(5000)].map(Math.round)).toEqual([110, 55, 15, 900]);
    // Half of what is seen, a second, at any zoom.
    expect([battleSpeed({ width: 1600, height: 900 }, 2), battleSpeed({ width: 1600, height: 900 }, 9)]).toEqual([225, 50]);
  });
});

describe('a whole battle map', () => {
  it('fits the window, tall or wide, with room around it', () => {
    const size = { width: 1600, height: 900 };
    for (const shape of [0.4, 1, 16 / 9, 4]) {
      const zoom = wholeMapZoom(size, shape);
      const [w, h] = [200 * shape * zoom / size.width, 200 * zoom / size.height];
      expect(Math.max(w, h), String(shape)).toBeCloseTo(0.92, 6);
    }
    expect(wholeMapZoom({ width: 40, height: 40 }, 1)).toBe(0.5);
    expect(wholeMapZoom({ width: 9000, height: 9000 }, 1)).toBe(20);
  });
});

describe('the stream shows what the GM sees', () => {
  const windows = [{ width: 1920, height: 1080 }, { width: 2560, height: 1080 }, { width: 1200, height: 1100 }, { width: 700, height: 1200 }];
  const feeds = [{ width: 1920, height: 1080 }, { width: 1280, height: 720 }, { width: 1080, height: 1920 }];

  it.each([[false, 1], [true, 0.8]])('in the city: every corner of their view is in the feed, one side of it filled (letterbox %s)', (letterbox, shown) => {
    for (const gm of windows) for (const feed of feeds) {
      const theirs = camera([10, 200, 250], [0, 0, 0], 50, gm.width / gm.height);
      const ours = camera([10, 200, 250], [0, 0, 0], feedFov(50, gm, feed, letterbox), feed.width / feed.height);
      const corner = new THREE.Vector3(1, 1, 0.5).unproject(theirs).project(ours);
      const [x, y] = [corner.x, corner.y / shown];
      expect(Math.max(x, y), JSON.stringify([gm, feed])).toBeLessThan(1.0001);
      // As large as it fits: only the bars, never both sides, leave room.
      expect(Math.max(corner.x / shown, y), JSON.stringify([gm, feed])).toBeGreaterThan(0.9999);
    }
  });

  it('with the GM\'s own angle of view where the windows are alike', () => {
    expect(feedFov(50, windows[0], feeds[1], false)).toBeCloseTo(50, 9);
  });

  it('on a battle map, in a window of any size: as much of it as they see', () => {
    // The same zoom in a window two thirds the size showed two thirds of the map.
    expect(feedZoom(6, windows[0], feeds[1], false)).toBeCloseTo(4, 9);
    expect(feedZoom(6, windows[0], feeds[0], false)).toBe(6);
    expect(feedZoom(6, windows[0], feeds[0], true)).toBeCloseTo(4.8, 9);
    for (const gm of windows) for (const feed of feeds) {
      const zoom = feedZoom(6, gm, feed, false);
      expect(feed.width / zoom).toBeGreaterThan(gm.width / 6 - 1e-9);
      expect(feed.height / zoom).toBeGreaterThan(gm.height / 6 - 1e-9);
    }
  });
});
