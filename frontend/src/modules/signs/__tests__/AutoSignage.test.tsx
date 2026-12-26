import { act, render } from '@testing-library/react';
import { useFrame, type RootState } from '@react-three/fiber';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SignRow } from '../generated/fromMap';
import * as mesh from '../generated/signMesh';

/** What reaches the map. Where the signs go is tested in generated/. */
vi.mock('@react-three/fiber', () => ({ useFrame: vi.fn() }));

const ROADS = [{ x1: -200, z1: 0, x2: 200, z2: 0, width: 6 }];
const BUILDINGS: SignRow[] = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, x: i * 34 - 150, y: 0, z: -15, width: 14, height: 12, depth: 14, shape: 'box', name: i ? 'MARKETS' : 'Mama Lo\'s', structure_type: 'MARKETS' }));
const TOKEN: SignRow = { id: 99, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, shape: 'rhombus', name: 'Wren' };
const props = { locations: [...BUILDINGS, TOKEN], roads: ROADS, density: 2, banners: 'SOME' as const, moving: true, glow: true, lines: true };

let AutoSignage: typeof import('../components/AutoSignage').AutoSignage, load: ReturnType<typeof vi.spyOn>, made: ReturnType<typeof vi.spyOn>;
beforeEach(async () => {
  vi.resetModules();
  vi.clearAllMocks();
  load = vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockImplementation(async () => new THREE.Texture());
  made = vi.spyOn(mesh, 'signMesh');
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.doMock('../generated/signMesh', () => mesh);
  ({ AutoSignage } = await import('../components/AutoSignage'));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const frame = (delta = .05) => act(() => { vi.mocked(useFrame).mock.lastCall![0]({} as RootState, delta); });
const last = () => ({ signs: made.mock.calls.at(-1)![0] as Parameters<typeof mesh.signMesh>[0], uniforms: made.mock.calls.at(-1)![2] as ReturnType<typeof mesh.signUniforms>, mesh: made.mock.results.at(-1)!.value as THREE.InstancedMesh });
const settle = () => act(async () => {});

describe('the city\'s own signs on the map', () => {
  it('three things to draw however many signs there are, once their picture is here', async () => {
    const { container } = render(<AutoSignage {...props} />);
    expect(container.querySelector('group')).toBeNull();
    await settle();
    expect(container.querySelectorAll('primitive')).toHaveLength(3);
    expect(last().signs.length).toBeGreaterThan(40);
    const sheet = last().uniforms.sheet.value!;
    expect([sheet.flipY, sheet.premultiplyAlpha]).toEqual([false, true]);
    expect(last().uniforms.names.value).toBeInstanceOf(THREE.CanvasTexture);
  });

  it('a token that moves changes nothing, a building that moves does', async () => {
    const { rerender } = render(<AutoSignage {...props} />);
    await settle();
    const before = made.mock.calls.length;
    rerender(<AutoSignage {...props} locations={[...BUILDINGS.map(b => ({ ...b })), { ...TOKEN, x: 20 }]} />);
    expect(made).toHaveBeenCalledTimes(before);
    rerender(<AutoSignage {...props} locations={[{ ...BUILDINGS[0], x: -170 }, ...BUILDINGS.slice(1)]} />);
    expect(made.mock.calls.length).toBeGreaterThan(before);
  });

  it('GROUND GLOW off takes the light off the ground and leaves everything else as it was', async () => {
    const { rerender } = render(<AutoSignage {...props} />);
    await settle();
    const all = last().signs;
    expect(all.some(s => s.down)).toBe(true);
    rerender(<AutoSignage {...props} glow={false} />);
    expect(last().signs).toEqual(all.filter(s => !s.down));
  });

  it('LIGHT LINES off takes only the lines of light off the towers', async () => {
    const towers = BUILDINGS.map(b => ({ ...b, height: 60, name: 'CORPO', structure_type: 'CORPO' }));
    const { rerender } = render(<AutoSignage {...props} locations={towers} />);
    await settle();
    const all = last().signs;
    expect(all.some(s => s.kind === 'line')).toBe(true);
    rerender(<AutoSignage {...props} locations={towers} lines={false} />);
    expect(last().signs).toEqual(all.filter(s => s.kind !== 'line'));
  });

  it('they move with MOVING SIGNS on, and stand still with it off or for someone who asked for less motion', async () => {
    const { rerender } = render(<AutoSignage {...props} />);
    await settle();
    const now = () => [last().uniforms.moving.value, +last().uniforms.time.value.toFixed(3)];
    frame();
    expect(now()).toEqual([1, .05]);
    // After a while in another tab they don't jump ahead.
    frame(60);
    expect(now()).toEqual([1, .15]);
    rerender(<AutoSignage {...props} moving={false} />);
    frame();
    expect(now()).toEqual([0, .15]);
    rerender(<AutoSignage {...props} />);
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion') }));
    frame();
    expect(now()).toEqual([0, .15]);
  });

  it('lets go of what it drew when it is turned off, and gets the picture only once', async () => {
    const first = render(<AutoSignage {...props} />);
    await settle();
    const gone = vi.fn();
    last().mesh.geometry.addEventListener('dispose', gone);
    (last().mesh.material as THREE.Material).addEventListener('dispose', gone);
    last().uniforms.names.value!.addEventListener('dispose', gone);
    first.unmount();
    expect(gone).toHaveBeenCalledTimes(3);
    const { container } = render(<AutoSignage {...props} />);
    await settle();
    expect(container.querySelectorAll('primitive')).toHaveLength(3);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('asks for the picture again the next time when it could not be had', async () => {
    load.mockRejectedValueOnce(new Error('offline'));
    const first = render(<AutoSignage {...props} />);
    await settle();
    expect(first.container.querySelector('group')).toBeNull();
    first.unmount();
    const { container } = render(<AutoSignage {...props} />);
    await settle();
    expect(container.querySelectorAll('primitive')).toHaveLength(3);
  });
});
