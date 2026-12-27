import { render } from '@testing-library/react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { THEMES, ThemeContext, type ThemeName } from '../../../theme/themes';
import * as joined from '../../../utils/joinedStreets';
import type { OverpassRow } from '../../../utils/overpassHelpers';
import type { SignRow } from '../../signs/generated/fromMap';
import * as mesh from '../lightMesh';
import * as place from '../placeLights';
import { StreetLights } from '../StreetLights';

const roads = [{ x1: -200, z1: 0, x2: 200, z2: 0, width: 6 }, { x1: 0, z1: -200, x2: 0, z2: 200, width: 6 }], JOINED = roads.map(r => ({ ...r, joined: 1 }));
const shop: SignRow = { id: 1, x: 40, y: 0, z: 12, width: 30, height: 12, depth: 14, shape: 'box', name: 'MARKETS', structure_type: 'MARKETS' }, token: SignRow = { id: 9, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, shape: 'rhombus', name: 'Wren' };
const props = { roads, streets: joined.mapStreets(roads), overpasses: [], water: [], locations: [shop, token], density: 1, glow: true };
const LIGHTS: place.Lights = { lamps: [{ x: 0, z: 0, yaw: 0, reach: 3, rank: 0 }], crossings: [{ x: 5, z: 0, yaw: 0, width: 6 }], stops: [{ x: 0, z: 20, yaw: 1, tint: 0 }], machines: [{ x: 0, z: 40, yaw: 2, tint: 2 }] };
afterEach(() => vi.restoreAllMocks());

describe('what is drawn', () => {
  const kinds = (glow: boolean) => { const { boxes, flats } = mesh.lightPieces(LIGHTS, THEMES.classic, glow); return [boxes, flats].map(list => list.map(p => p.way[0]).sort()); };
  it('a pole, a foot, an arm and a strip of light for a lamp, with its light on the street and around it', () => {
    const { boxes, flats } = mesh.lightPieces({ ...LIGHTS, crossings: [], stops: [], machines: [] }, THEMES.classic, true), size = new THREE.Vector3(), at = new THREE.Vector3();
    expect(boxes.map(b => b.way[0])).toEqual([0, 0, 0, 1]);
    expect(flats.map(f => f.way[0])).toEqual([0, 1]);
    for (const { place: m } of boxes) { m.decompose(at, new THREE.Quaternion(), size); expect(at.y).toBeGreaterThan(0); expect(at.y - size.y / 2).toBeGreaterThanOrEqual(-1e-6); }
    // The arm goes over the street, up toward its end.
    boxes[2].place.decompose(at, new THREE.Quaternion(), size);
    expect(at.z).toBeCloseTo(1.45);
    expect(new THREE.Vector3(0, 0, .5).applyMatrix4(boxes[2].place).y).toBeGreaterThan(new THREE.Vector3(0, 0, -.5).applyMatrix4(boxes[2].place).y);
  });
  it('without GROUND GLOW the same things, and only the crossings are left on the street', () => {
    expect(kinds(true)).toEqual([[0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 3], [0, 0, 0, 1, 2]]);
    expect(kinds(false)).toEqual([kinds(true)[0], [2]]);
  });
  it.each(Object.keys(THEMES) as ThemeName[])('in the colors of %s: a crossing and a lamp stand out from their street, and the light from its pole', name => {
    const theme = THEMES[name], { boxes, flats } = mesh.lightPieces(LIGHTS, theme, true), bright = (c: number[]) => c[0] * .3 + c[1] * .59 + c[2] * .11;
    const [back, border] = [theme.background, theme.border].map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)), street = back.map((v, i) => v + (border[i] - v) * .7);
    expect(Math.abs(bright(flats.find(f => f.way[0] === 2)!.color) - bright(street))).toBeGreaterThan(.15);
    expect(bright(boxes[3].color)).toBeGreaterThan(bright(boxes[0].color) + .1);
    // Its foot, pole and arm are far darker than the street behind them.
    for (const part of boxes.slice(0, 3)) expect(bright(part.color)).toBeLessThan(bright(street) * .45);
    for (const p of [...boxes, ...flats]) for (const v of p.color) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
  });
  it('two meshes for all of it, which no click hits, the flat one after the street and before the cars', () => {
    const [solid, flat] = mesh.lightMeshes(LIGHTS, THEMES.classic, true);
    expect([solid.count, flat.count]).toEqual([12, 5]);
    expect([solid.frustumCulled, flat.frustumCulled]).toEqual([false, false]);
    expect(flat.renderOrder).toBe(1);
    const hits: THREE.Intersection[] = [];
    for (const one of [solid, flat]) one.raycast(new THREE.Raycaster(new THREE.Vector3(0, 20, 0), new THREE.Vector3(0, -1, 0)), hits);
    expect(hits).toEqual([]);
  });
});

describe('on the map', () => {
  it('placed once: not again for a token that moved, LIGHT_DENSITY, GROUND GLOW or a theme, and again for a new building', () => {
    const places = vi.spyOn(place, 'placeLights'), makes = vi.spyOn(mesh, 'lightMeshes'), shown = (more: object = {}, theme: ThemeName = 'classic') => <ThemeContext.Provider value={THEMES[theme]}><StreetLights {...props} {...more} /></ThemeContext.Provider>;
    const { container, rerender } = render(shown());
    expect(container.querySelectorAll('primitive')).toHaveLength(2);
    rerender(shown({ locations: [shop, { ...token, x: 9 }] }));
    expect([places.mock.calls.length, makes.mock.calls.length]).toEqual([1, 1]);
    const lamps = () => makes.mock.calls.at(-1)![0].lamps.length, all = lamps();
    rerender(shown({ density: .5 }));
    expect(lamps()).toBeLessThan(all * .7);
    expect(lamps()).toBeGreaterThan(all * .3);
    rerender(shown({ glow: false }, 'solar'));
    expect(makes.mock.calls.at(-1)!.slice(1)).toEqual([THEMES.solar, false]);
    expect(places).toHaveBeenCalledTimes(1);
    rerender(shown({ locations: [{ ...shop, x: 80 }, token] }));
    expect(places).toHaveBeenCalledTimes(2);
  });

  it('uses the outlines the map has, and finds them itself once for a map with older streets', () => {
    const find = vi.spyOn(joined, 'joinStreets'), streets = joined.mapStreets(JOINED);
    find.mockClear();
    const { rerender } = render(<StreetLights {...props} roads={JOINED} streets={streets} />);
    expect(find).not.toHaveBeenCalled();
    rerender(<StreetLights {...props} />);
    rerender(<StreetLights {...props} locations={[{ ...shop, x: 80 }]} />);
    expect(find).toHaveBeenCalledTimes(1);
    // One street drawn the older way among newer ones: the outlines the map has leave it out.
    const mixed = [JOINED[0], roads[1]];
    find.mockClear();
    const places = vi.spyOn(place, 'placeLights');
    rerender(<StreetLights {...props} roads={mixed} streets={joined.mapStreets(mixed)} />);
    expect(places.mock.results.at(-1)!.value.lamps.some((l: place.Lamp) => Math.abs(l.z) > 20)).toBe(true);
  });

  it('lights the lamps of a raised road too, all of them whatever LIGHT_DENSITY is', () => {
    const makes = vi.spyOn(mesh, 'lightMeshes'), look = { style: 'plain', sky: 0, banks: [0, 180], walk: false, lanes: 4 };
    const overpasses = [{ id: 1, points: JSON.stringify([{ x: -90, z: 60, eased: true, look }, { x: 90, z: 60 }]), height: 9, width: 9, ramp_length: 70, ramp_length_start: 70, ramp_length_end: 70, pillar_spacing: 16 }] as unknown as OverpassRow[];
    const { rerender } = render(<StreetLights {...props} overpasses={overpasses} />), lit = () => makes.mock.calls.at(-1)![0].raised, all = lit()!;
    expect(all.length).toBeGreaterThan(6);
    rerender(<StreetLights {...props} overpasses={overpasses} density={.1} />);
    expect(lit()).toBe(all);
    rerender(<StreetLights {...props} />);
    expect(lit()).toEqual([]);
  });

  it('gives back what it drew when it is turned off or drawn again', () => {
    const makes = vi.spyOn(mesh, 'lightMeshes'), { rerender, unmount } = render(<StreetLights {...props} />), gone = vi.fn();
    const watch = () => (makes.mock.results.at(-1)!.value as THREE.InstancedMesh[]).forEach(m => { m.geometry.addEventListener('dispose', gone); (m.material as THREE.Material).addEventListener('dispose', gone); });
    watch();
    rerender(<StreetLights {...props} density={.3} />);
    expect(gone).toHaveBeenCalledTimes(4);
    watch();
    unmount();
    expect(gone).toHaveBeenCalledTimes(8);
  });
});
