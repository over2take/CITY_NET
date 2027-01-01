import { act, render } from '@testing-library/react';
import { useFrame, type RootState } from '@react-three/fiber';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SignRow } from '../generated/fromMap';
import { cellOf, SHEET } from '../generated/sheet';
import type { SignArt } from '../generated/signArt';
import * as mesh from '../generated/signMesh';

/** What reaches the map. Where the signs go is tested in generated/. */
vi.mock('@react-three/fiber', () => ({ useFrame: vi.fn() }));

const ROADS = [{ x1: -200, z1: 0, x2: 200, z2: 0, width: 6 }];
const BUILDINGS: SignRow[] = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, x: i * 34 - 150, y: 0, z: -15, width: 14, height: 12, depth: 14, shape: 'box', name: i ? 'MARKETS' : 'Mama Lo\'s', structure_type: 'MARKETS' }));
const TOKEN: SignRow = { id: 99, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, shape: 'rhombus', name: 'Wren' };
const props = { locations: [...BUILDINGS, TOKEN], roads: ROADS, density: 2, banners: 'SOME' as const, moving: true, glow: true, lines: true, art: [] as SignArt[] };

const opened: string[] = [];
let AutoSignage: typeof import('../components/AutoSignage').AutoSignage, load: ReturnType<typeof vi.spyOn>, made: ReturnType<typeof vi.spyOn>;
beforeEach(async () => {
  vi.resetModules();
  vi.clearAllMocks();
  load = vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockImplementation(async () => new THREE.Texture());
  made = vi.spyOn(mesh, 'signMesh');
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.doMock('../generated/signMesh', () => mesh);
  vi.stubGlobal('Image', class { onload?: () => void; onerror?: () => void; set src(url: string) { opened.push(url); void Promise.resolve().then(() => (url.includes('gone') ? this.onerror!() : this.onload!())); } });
  opened.length = 0;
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

  describe('the GM\'s own pictures', () => {
    const own = (more: Partial<SignArt> = {}): SignArt => ({ kind: 'neon', cell: 3, url: '/a.webp', fit: 'zoom', across: 2, light: '#ff0000', ...more });
    /** What was put on the shared image: a picture's address, or the app's own again. */
    const paint = () => {
      const done: (string | number)[][] = [];
      const g = { clearRect: () => {}, drawImage: (...a: (number | object)[]) => { done.push(a.length === 3 ? ['ALL'] : a.length === 5 ? ['OWN', a[1] as number, a[2] as number] : ['APP', a[1] as number, a[2] as number]); } };
      // Only the big one: the names have an image of their own.
      vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(function (this: HTMLCanvasElement) { return (this.width === SHEET.width ? g : null) as never; });
      return done;
    };
    const at = (kind: 'neon' | 'poster', cell: number) => { const c = cellOf(kind, cell); return [c.x, c.y]; };

    it('no signs until the server has said which there are, and the app\'s image as it is when there are none', async () => {
      const done = paint(), { container, rerender } = render(<AutoSignage {...props} art={undefined} />);
      await settle();
      expect(container.querySelector('group')).toBeNull();
      rerender(<AutoSignage {...props} />);
      await settle();
      expect(container.querySelectorAll('primitive')).toHaveLength(3);
      expect(last().uniforms.sheet.value).toBe(await load.mock.results[0].value);
      expect(done).toEqual([]);
    });

    it('go in their places, only the changed ones are done again, and one put back is the app\'s', async () => {
      const done = paint(), two = [own(), own({ kind: 'poster', cell: 1, url: '/b.webp' })];
      const { rerender } = render(<AutoSignage {...props} art={two} />);
      await settle();
      const sheet = last().uniforms.sheet.value!;
      expect(sheet).toBeInstanceOf(THREE.CanvasTexture);
      expect([sheet.flipY, sheet.premultiplyAlpha]).toEqual([false, true]);
      expect(done).toEqual([['ALL'], ['OWN', ...at('neon', 3)], ['OWN', ...at('poster', 1)]]);
      expect(made.mock.calls.at(-1)![3]).toEqual(two);
      done.length = 0;
      rerender(<AutoSignage {...props} art={[own({ url: '/c.webp' }), two[1]]} />);
      await settle();
      expect(done).toEqual([['OWN', ...at('neon', 3)]]);
      done.length = 0;
      const version = sheet.version;
      rerender(<AutoSignage {...props} art={[two[1]]} />);
      await settle();
      expect(done).toEqual([['APP', ...at('neon', 3)]]);
      expect(sheet.version).toBeGreaterThan(version);
      expect(opened).toEqual(['/a.webp', '/b.webp', '/c.webp']);
    });

    it('one that can\'t be had leaves the app\'s there', async () => {
      const done = paint(), { container } = render(<AutoSignage {...props} art={[own({ url: '/gone.webp' }), own({ cell: 4 })]} />);
      await settle();
      expect(container.querySelectorAll('primitive')).toHaveLength(3);
      expect(done).toEqual([['ALL'], ['OWN', ...at('neon', 4)]]);
      expect((made.mock.calls.at(-1)![3] as SignArt[]).map(a => a.cell)).toEqual([4]);
    });

    it('the newest list counts, however late an older one\'s pictures come', async () => {
      const done = paint(), { rerender } = render(<AutoSignage {...props} />);
      await settle();
      rerender(<AutoSignage {...props} art={[own()]} />);
      rerender(<AutoSignage {...props} art={[own({ cell: 5, url: '/b.webp' })]} />);
      await settle();
      expect(done).toEqual([['ALL'], ['OWN', ...at('neon', 5)]]);
    });

    it('their big image is given back when the signs are turned off', async () => {
      paint();
      const { unmount } = render(<AutoSignage {...props} art={[own()]} />), gone = vi.fn();
      await settle();
      const sheet = last().uniforms.sheet.value as THREE.CanvasTexture;
      sheet.addEventListener('dispose', gone);
      unmount();
      expect(gone).toHaveBeenCalledTimes(1);
      expect((sheet.image as HTMLCanvasElement).width).toBe(0);
    });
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
