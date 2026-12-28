import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { edgesFrom, fadeGem, gemColors, gemShapes, liftOff, sideColor, SOLID, turnGem, type Side } from '../tokenGem';

const SIDES: Side[] = ['player', 'enemy', 'friendly'];
const spun = (side: Side, frames: number, seconds: number, speed = 1) => {
  const turn = new THREE.Group(), core = new THREE.Group();
  for (let i = 1; i <= frames; i++) turnGem(side, turn, core, { seconds: seconds / frames, time: seconds * i / frames, speed, size: [2, 3, 4] });
  return { turn, core };
};
const flat = (e: THREE.Euler) => [e.x, e.y, e.z];
const near = (list: number[]) => list.map((n) => expect.closeTo(n, 6));

describe('the shapes of the tokens', () => {
  it('a player and an enemy are eight-sided, a friendly a four-sided pyramid as tall as before', () => {
    const size = (side: Side) => { const g = gemShapes(side).body.clone(); g.computeBoundingBox(); return g.boundingBox!.getSize(new THREE.Vector3()).toArray(); };
    expect(size('player')).toEqual(near([1, 1, 1]));
    expect(size('enemy')).toEqual(near([1, 1, 1]));
    expect(size('friendly')).toEqual(near([1, 0.8, 1]));
  });

  it.each(SIDES)('every part of a %s has the middle of the token, so they are drawn in the order they are named', (side) => {
    for (const shape of Object.values(gemShapes(side))) {
      expect(shape.boundingSphere!.center.toArray()).toEqual([0, 0, 0]);
      expect(shape.boundingSphere!.radius).toBeGreaterThan(0.6);
    }
  });

  it.each(SIDES)('the core of a %s stays inside its body, however large it beats', (side) => {
    const core = gemShapes(side).core.attributes.position;
    const beat = side === 'friendly' ? 1.18 : side === 'enemy' ? 1.06 : 1;
    const p = new THREE.Vector3();
    for (let i = 0; i < core.count; i++) {
      p.fromBufferAttribute(core, i).multiplyScalar(beat);
      if (side === 'friendly') {
        expect(Math.abs(p.y)).toBeLessThan(0.4);
        expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual((0.4 - p.y) * 0.5 / 0.8 + 1e-6);
      } else expect(Math.abs(p.x) + Math.abs(p.y) + Math.abs(p.z)).toBeLessThan(0.55);
    }
  });

  it('the core of a friendly sits low, where there is room for it', () => {
    const g = gemShapes('friendly').core.clone();
    g.computeBoundingBox();
    expect((g.boundingBox!.min.y + g.boundingBox!.max.y) / 2).toBeCloseTo(-0.08, 5);
  });

  it('is made once for all the tokens of a side', () => {
    expect(gemShapes('enemy')).toBe(gemShapes('enemy'));
    expect(gemShapes('enemy')).not.toBe(gemShapes('player'));
  });
});

describe('how they turn', () => {
  it('as far in a second as they did at 60 frames, whatever the screen draws', () => {
    for (const frames of [30, 60, 144]) {
      expect(flat(spun('player', frames, 1).turn.rotation)).toEqual(near([0, 1.2, 0.6]));
      expect(flat(spun('enemy', frames, 1).turn.rotation)).toEqual(near([0, 2.4, 1.2]));
      expect(flat(spun('friendly', frames, 1).turn.rotation)).toEqual(near([Math.sin(1.5) * Math.PI * 0.2, 3, 1.2]));
    }
  });

  it('faster while one comes or goes', () => {
    expect(flat(spun('enemy', 10, 1, 5).turn.rotation)).toEqual(near([0, 12, 6]));
  });

  it('each as large as it is asked to be, its core with it', () => {
    for (const side of SIDES) {
      const { turn, core } = spun(side, 10, 1);
      expect(turn.scale.toArray()).toEqual([2, 3, 4]);
      if (side === 'player') expect(core.scale.toArray()).toEqual([1, 1, 1]);
    }
  });

  it('a friendly bobs; the others stay at their height', () => {
    expect(spun('friendly', 10, 0.5).turn.position.y).toBeCloseTo(Math.sin(1.5) * 0.2, 6);
    expect(spun('enemy', 10, 0.5).turn.position.y).toBe(0);
    expect(spun('player', 10, 0.5).turn.position.y).toBe(0);
  });

  it('the core of a player turns the other way from its outside', () => {
    const { turn, core } = spun('player', 10, 0.7);
    const seen = turn.quaternion.clone().multiply(core.quaternion);
    expect(seen.angleTo(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -0.84, -0.42)))).toBeCloseTo(0, 5);
  });

  it('the cores of the other two beat', () => {
    expect(spun('friendly', 1, Math.PI / 4).core.scale.x).toBeCloseTo(1.18, 6);
    expect(spun('friendly', 1, Math.PI * 3 / 4).core.scale.x).toBeCloseTo(0.66, 6);
    expect(spun('enemy', 1, Math.PI / 8).core.scale.x).toBeCloseTo(1.06, 6);
    expect(spun('enemy', 1, Math.PI * 3 / 8).core.scale.x).toBeCloseTo(0.74, 6);
  });
});

describe('over the street', () => {
  it.each(SIDES)('no part of a %s dips into it, whichever way it has turned and however large it is drawn', (side) => {
    const p = new THREE.Vector3();
    const halo = gemShapes(side).halo.attributes.position;
    let lowest = Infinity;
    for (const [size, middle] of [[1.875, 0.5], [6, 0.5], [3.75, 1.875]]) {
      const turn = new THREE.Group(), core = new THREE.Group();
      for (let i = 0; i < 400; i++) {
        turnGem(side, turn, core, { seconds: 0.13, time: i * 0.13, speed: 1, size: [size, size, size] });
        turn.updateMatrix();
        for (let v = 0; v < halo.count; v++) lowest = Math.min(lowest, middle + liftOff(side, size, middle) + p.fromBufferAttribute(halo, v).applyMatrix4(turn.matrix).y);
      }
    }
    expect(lowest).toBeGreaterThan(0);
    // Nor does it float far above it.
    expect(lowest).toBeLessThan(0.4);
  });

  it('one that is high enough already stays where it is', () => {
    expect(liftOff('enemy', 1.875, 5)).toBe(0);
    expect(liftOff('enemy', 0, 0.5)).toBe(0);
  });
});

describe('what they are painted', () => {
  const light = (c: THREE.Color) => c.r + c.g + c.b;
  it('the body its color as it is, the edges and the core lighter', () => {
    const c = gemColors('player', '#8800ff', false);
    expect(c.body.getHexString()).toBe('8800ff');
    expect(light(c.core)).toBeGreaterThan(light(c.body));
    expect(light(c.edge)).toBeGreaterThan(light(c.core));
    expect(light(c.coreEdge)).toBeGreaterThan(light(c.edge));
  });

  it('an enemy has a dark core, its edges as clear as its outside', () => {
    const c = gemColors('enemy', '#ff0000', false);
    expect(c.core.getHexString()).toBe('1a0000');
    expect(c.coreEdge.equals(c.edge)).toBe(true);
    // In a color of its own, as dark, of that.
    const { r, g, b } = gemColors('enemy', '#0000ff', false).core;
    expect([r, g, b]).toEqual([0, 0, expect.closeTo(0.0103, 4)]);
  });

  it('an NPC is its side\'s color till the GM gives it one', () => {
    expect([sideColor('enemy'), sideColor('friendly', null), sideColor('enemy', ''), sideColor('enemy', '#8800ff')]).toEqual(['#ff0000', '#00ccff', '#ff0000', '#8800ff']);
  });

  it('white edges when selected, on the core only of an enemy', () => {
    for (const side of SIDES) expect(gemColors(side, '#8800ff', true).edge.getHexString()).toBe('ffffff');
    expect(gemColors('enemy', '#ff0000', true).coreEdge.getHexString()).toBe('ffffff');
    expect(gemColors('player', '#8800ff', true).coreEdge.getHexString()).not.toBe('ffffff');
  });
});

it('its edges are clear close up and gone on the smallest, so its color is seen', () => {
  expect(edgesFrom(1.875, 20)).toBe(1);
  expect(edgesFrom(1.875, 80)).toBeCloseTo(0.25, 2);
  // From 120 on a token grows with the distance, so it looks no smaller.
  expect(edgesFrom(1.875 * 3, 360)).toBeCloseTo(0.08, 2);
  expect(edgesFrom(0.1, 400)).toBe(0);
});

it('fades every part by its own share, and leaves what has none alone', () => {
  const part = (solid?: number, edge = false) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ opacity: 0.33 })); if (solid) Object.assign(m.userData, { solid, edge }); return m; };
  const turn = new THREE.Group(), core = new THREE.Group();
  turn.add(part(SOLID.halo), part(SOLID.body), core, part(), part(SOLID.edge, true));
  core.add(part(SOLID.core));
  fadeGem(0.5, 0.2, turn, core);
  const seen = (o: THREE.Object3D) => (o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>).material?.opacity;
  expect(turn.children.map(seen)).toEqual([0.09, 0.4, undefined, 0.33, 0.1]);
  expect(seen(core.children[0])).toBeCloseTo(0.475);
});
