import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { nameCells } from '../names';
import type { PlacedSign } from '../placeSigns';
import { BANNER_LIGHT, CELLS, SHEET, cellOf, type CellKind } from '../sheet';
import { frameMeshes, signData, signMesh, signUniforms } from '../signMesh';

const sign = (kind: CellKind, more: Partial<PlacedSign> = {}): PlacedSign => ({ kind, cell: 0, x: 1, y: 2, z: 3, yaw: 0, width: 4, height: 5, tint: 0, motion: 'still', seed: .25, ...more });
const NONE = nameCells([]);

describe('the shared image', () => {
  it('is there, and no two pictures on it share a place', () => {
    const file = readFileSync(`public${SHEET.url}`);
    expect(file.toString('latin1', 8, 12)).toBe('WEBP');
    const all = (Object.keys(CELLS) as CellKind[]).flatMap(kind => Array.from({ length: CELLS[kind].count }, (_, i) => ({ kind, i, ...cellOf(kind, i) })));
    for (const [k, a] of all.entries()) {
      expect(a.x >= 0 && a.y >= 0 && a.x + a.width <= SHEET.width && a.y + a.height <= SHEET.height, `${a.kind} ${a.i}`).toBe(true);
      for (const b of all.slice(k + 1)) expect(a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height, `${a.kind} ${a.i} and ${b.kind} ${b.i}`).toBe(false);
    }
    expect(BANNER_LIGHT).toHaveLength(CELLS.banner.count);
  });

  it('the shop signs a GM places by hand are still there on their own', () => {
    for (const name of ['noodle-bar', 'cyber-clinic', 'motel', 'bar-open', 'pawn-shop', 'net-cafe', 'danger-zone']) expect(existsSync(`public/signs/${name}.svg`), name).toBe(true);
  });
});

describe('what each sign tells the shader', () => {
  it('the lights first, so none washes over a sign', () => {
    expect([...signData([sign('neon'), sign('halo'), sign('door'), sign('halo')], NONE).way].filter((_, i) => i % 4 === 2)).toEqual([2, 2, 1, 1]);
  });

  it('where its picture is, a little in from the edges, and the one a banner or a screen changes to', () => {
    const { cell, next } = signData([sign('banner', { cell: 12, motion: 'change' }), sign('screen', { cell: 2 }), sign('poster', { cell: 4 })], NONE);
    const at = (list: Float32Array, i: number) => [Math.round(list[i * 4] * SHEET.width - 1.5), Math.round(list[i * 4 + 1] * SHEET.height - 1.5)], of = (kind: CellKind, i: number) => { const c = cellOf(kind, i); return [c.x, c.y]; };
    expect([at(cell, 0), at(next, 0)]).toEqual([of('banner', 12), of('banner', 1)]);
    expect([at(cell, 1), at(next, 1)]).toEqual([of('screen', 2), of('screen', 0)]);
    expect([at(cell, 2), at(next, 2)]).toEqual([of('poster', 4), of('poster', 4)]);
    expect(cell[2] * SHEET.width).toBeCloseTo(CELLS.banner.width - 3, 1);
  });

  it('its color, how it moves, what it is and its own number', () => {
    const { tint, way } = signData([sign('neon', { tint: 1, motion: 'flicker' }), sign('banner', { motion: 'change' }), sign('poster'), sign('line')], NONE);
    expect([...tint.slice(0, 3)].map(v => Math.round(v * 255))).toEqual([0x5d, 0xf2, 0xff]);
    expect([...way]).toEqual([1, .25, 1, 0, 2, .25, 3, 0, 0, .25, 0, 0, 0, .25, 4, 0]);
    const light = signData([sign('halo', { banner: 1 })], NONE).tint;
    expect([...light].map(v => Math.round(v * 255))).toEqual([0xff, 0x9e, 0x37]);
  });

  it('a picture of the GM\'s own keeps its colors, moves as the app\'s did, and lights the wall in its own', () => {
    const own = (kind: 'neon' | 'banner', cell: number) => ({ kind, cell, url: '', fit: 'zoom' as const, across: 2, light: '#00ff80' });
    const { way, tint } = signData([sign('halo', { banner: 1 }), sign('halo', { banner: 2 }), sign('neon'), sign('neon', { cell: 1 }), sign('banner', { cell: 1 }), sign('neon', { name: 'X' })], nameCells(['X']), [own('neon', 0), own('banner', 1)]);
    expect([...way].filter((_, i) => i % 4 === 2)).toEqual([2, 2, 0, 1, 3, 1]);
    expect([...tint.slice(0, 3)].map(v => Math.round(v * 255))).toEqual([0, 255, 128]);
    expect([...tint.slice(3, 6)].map(v => Math.round(v * 255))).toEqual([0xff, 0x82, 0x81]);
  });

  it('a name comes from the names\' image, and a picture stands in for one there was no room for', () => {
    const names = nameCells(['X', 'Mama Lo\'s']), { cell, next, way } = signData([sign('door', { name: 'Mama Lo\'s' }), sign('door', { cell: 3, name: 'Gone' })], names);
    expect([way[3], way[7]]).toEqual([1, 0]);
    expect(Math.round(cell[0] * names.width - 1.5)).toBe(512);
    expect([...next.slice(0, 4)]).toEqual([...cell.slice(0, 4)]);
    expect(Math.round(cell[4] * SHEET.width - 1.5)).toBe(cellOf('door', 3).x);
  });

  it('stands where it was put, turned the way it faces, or flat on the ground facing up', () => {
    const { place } = signData([sign('neon', { yaw: Math.PI / 2 }), sign('neon', { yaw: Math.PI / 2, down: true })], NONE), m = (i: number) => new THREE.Matrix4().fromArray(place, i * 16);
    const out = (i: number) => new THREE.Vector3(0, 0, 1).transformDirection(m(i)).toArray().map(v => Math.round(v) + 0);
    expect(new THREE.Vector3().setFromMatrixPosition(m(0)).toArray()).toEqual([1, 2, 3]);
    expect(new THREE.Vector3().setFromMatrixScale(m(0)).toArray().map(v => +v.toFixed(4))).toEqual([4, 5, 1]);
    expect([out(0), out(1)]).toEqual([[1, 0, 0], [0, 1, 0]]);
  });
});

describe('what is drawn', () => {
  it('one mesh for all the signs, always drawn and never in the way of a click', () => {
    const mesh = signMesh(Array.from({ length: 500 }, () => sign('neon')), NONE, signUniforms()), hits: THREE.Intersection[] = [];
    mesh.raycast(new THREE.Raycaster(new THREE.Vector3(1, 2, 9), new THREE.Vector3(0, 0, -1)), hits);
    expect(mesh.count).toBe(500);
    expect(mesh.frustumCulled).toBe(false);
    expect(hits).toEqual([]);
    // What stands far away fades with the map's fog, as the buildings do.
    expect((mesh.material as THREE.ShaderMaterial).fog).toBe(true);
    expect((mesh.material as THREE.ShaderMaterial).depthWrite).toBe(false);
  });

  it('one more for the boxes they hang on, with lines around the big ones only', () => {
    const { boxes, edges } = frameMeshes([{ x: 0, y: 5, z: 0, yaw: 0, width: 4, height: 6, depth: .2 }, { x: 9, y: 5, z: 0, yaw: 0, width: .1, height: 2, depth: .1 }]);
    expect(boxes.count).toBe(2);
    const at = edges.geometry.getAttribute('position');
    expect(at.count).toBe(24);
    expect(Math.max(...Array.from({ length: 24 }, (_, i) => at.getY(i)))).toBe(8);
  });
});
