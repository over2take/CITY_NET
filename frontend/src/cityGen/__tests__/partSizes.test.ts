import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { architectureCatalog } from '../architectureCatalog';
import { architectureParts } from '../architecture';
import { boundsOf, stretched } from '../v2/sites/partSizes';
import { siteCatalog } from '../v2/sites/siteCatalog';

/** How large turned parts are, checked against what three.js makes of them. */

const part = (more = {}) => ({ x: 3, y: 2, z: -4, width: 2, height: 10, depth: 6, shape: 'box', ...more });
type Part = ReturnType<typeof part> & { rotation?: number; rotation_x?: number; rotation_z?: number };
const turnOf = (p: Part) => new THREE.Euler(p.rotation || 0, 0, 0).set(p.rotation_x || 0, p.rotation || 0, p.rotation_z || 0, 'YXZ');
const drawn = (p: Part, geometry: THREE.BufferGeometry) => {
  const mesh = new THREE.Mesh(geometry);
  mesh.position.set(p.x, p.y + p.height / 2, p.z);
  mesh.rotation.copy(turnOf(p));
  mesh.scale.set(p.width, p.height, p.depth);
  mesh.updateMatrixWorld();
  return new THREE.Box3().setFromObject(mesh, true);
};

describe('the room parts take', () => {
  it.each([[{}], [{ rotation: .7 }], [{ rotation_x: .4 }], [{ rotation_z: -1.1 }], [{ rotation: 2, rotation_x: .5, rotation_z: .9 }]])('is what the map draws, turned %j', turn => {
    for (const [shape, geometry] of [['box', new THREE.BoxGeometry()], ['cylinder', new THREE.CylinderGeometry(.5, .5, 1, 180)], ['sphere', new THREE.SphereGeometry(.5, 180, 90)]] as const) {
      const p = part({ shape, ...turn }), box = drawn(p, geometry), room = boundsOf([p]);
      for (const at of ['x', 'y', 'z'] as const) {
        expect(room[at].min, shape + at).toBeCloseTo(box.min[at], 1);
        expect(room[at].max, shape + at).toBeCloseTo(box.max[at], 1);
        expect(room[at].size).toBeCloseTo(room[at].max - room[at].min);
        expect(room[at].middle).toBeCloseTo((room[at].max + room[at].min) / 2);
      }
    }
  });

  it('a premade structure stands on the ground, and is as high as it looks', () => {
    for (const { name, parts } of siteCatalog) expect(Math.abs(boundsOf(parts()).y.min), name).toBeLessThan(.25);
    const { y } = boundsOf(siteCatalog.find(d => d.name === 'Tanks and Pipes')!.parts());
    expect(y.max).toBeGreaterThan(6);
    expect(y.max).toBeLessThan(13);
  });
});

describe('a stretched structure', () => {
  it('leaves an upright part as it always was', () => {
    for (const p of architectureCatalog.flatMap(plan => architectureParts(plan, { x: 0, z: 0, w: plan.width, d: plan.depth }, 'south')).filter(p => !p.rotation && !p.rotation_x && !p.rotation_z)) {
      const { y, width, height, depth } = stretched(p as Part, { x: 2, y: 3, z: .5 });
      expect([y, width, height, depth]).toEqual([p.y * 3, p.width * 2, p.height * 3, p.depth * .5].map(v => expect.closeTo(v, 6)));
    }
  });

  it('makes a pipe that lies along it longer and keeps its middle, whichever way it is turned', () => {
    const pipe = part({ shape: 'cylinder', width: 1, depth: 1, height: 20, y: -6, rotation_z: Math.PI / 2 }), long = stretched(pipe, { x: 2, y: 1, z: 1 });
    expect(long.height).toBeCloseTo(40);
    expect(long.width).toBeCloseTo(1);
    expect(long.y + long.height / 2).toBeCloseTo(4);
    expect(stretched({ ...pipe, rotation: Math.PI / 2 }, { x: 2, y: 1, z: 1 }).height).toBeCloseTo(20);
    expect(stretched({ ...pipe, rotation: Math.PI / 2 }, { x: 1, y: 1, z: 3 }).height).toBeCloseTo(60);
  });
});
