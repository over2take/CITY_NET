import { useEffect } from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { advance, createRoot, extend, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RENDER_DISTANCE_KEY, useRenderDistance } from '../../hooks/useRenderDistance';
import { CLOSE, nearFrom, reachOf, RENDER_DISTANCES, roomOf, type MapRoom } from '../../utils/renderDistance';
import { RenderDistanceLimit, SteadyDepth } from '../RenderDistance';
import { SystemInfoMenu } from '../Sidebar';

// RENDER DISTANCE (the user, 2026-12-26): NEAR, FAR or NO LIMIT, each person's own.

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });

describe('the RENDER DISTANCE row', () => {
  it('over MAP SLOW?: three distances, a pick sent', () => {
    const picked = vi.fn();
    render(<SystemInfoMenu userName="kes" token="" renderDistance="none" onRenderDistanceChange={picked} />);
    const text = document.body.textContent!;
    expect(text.indexOf('RENDER DISTANCE:')).toBeGreaterThan(-1);
    expect(text.indexOf('RENDER DISTANCE:')).toBeLessThan(text.indexOf('MAP SLOW?'));
    const pick = screen.getByRole('combobox', { name: 'Render distance' }) as HTMLSelectElement;
    expect([[...pick.options].map((o) => o.textContent), pick.selectedOptions[0].textContent]).toEqual([['NEAR', 'FAR', 'NO LIMIT'], 'NO LIMIT']);
    fireEvent.change(pick, { target: { value: 'near' } });
    expect(picked).toHaveBeenCalledWith('near');
  });

  it('not there without a way to change it', () => {
    render(<SystemInfoMenu userName="kes" token="" />);
    expect(screen.queryByRole('combobox', { name: 'Render distance' })).toBeNull();
  });
});

describe('kept', () => {
  it('starts with no limit; one picked is kept in this browser and never sent to the account', () => {
    const asked = vi.fn();
    vi.stubGlobal('fetch', asked);
    const { result, unmount } = renderHook(() => useRenderDistance());
    expect(result.current[0]).toBe('none');
    act(() => result.current[1]('near'));
    expect([result.current[0], localStorage.getItem(RENDER_DISTANCE_KEY)]).toEqual(['near', 'near']);
    unmount();
    expect(renderHook(() => useRenderDistance()).result.current[0]).toBe('near');
    expect(asked).not.toHaveBeenCalled();
  });
});

describe('the distances', () => {
  it('each sees and zooms farther than the last, never zooming out to where the map is gone', () => {
    const all = RENDER_DISTANCES.map((d) => reachOf(d.id));
    for (const [i, r] of all.entries()) {
      expect(r.zoomOut).toBeLessThan(r.fade ?? r.see);
      expect(r.fade ?? 0).toBeLessThan(r.see);
      if (i) for (const k of ['see', 'zoomOut', 'grid'] as const) expect(r[k]).toBeGreaterThan(all[i - 1][k]);
    }
  });
  it('with no limit the far corner of a city 2000 across shows from as far out as the zoom goes, and nothing fades', () => {
    const { see, zoomOut, fade } = reachOf('none');
    expect(see).toBeGreaterThan(zoomOut + Math.hypot(2000, 2000));
    expect(fade).toBeUndefined();
  });
});

describe('how near the camera draws', () => {
  const room: MapRoom = { x0: -700, x1: 700, z0: -700, z1: 700, top: 200 };
  // The steps a graphics card tells near from far in, at a distance, with 24 bits.
  const step = (near: number, far: number) => far ** 2 / (near * 2 ** 24);

  it('grows as the camera goes out, so a sign and the box behind it, .04 apart, are told apart from as far as the zoom goes', () => {
    for (const y of [400, 800, 1200, 1800]) expect(step(nearFrom({ x: 0, y, z: 0 }, y, room), y)).toBeLessThan(.02);
    // From the side too, low and outside the city.
    expect(step(nearFrom({ x: 1700, y: 300, z: 0 }, 1700, room), 1700)).toBeLessThan(.02);
    // It was over ten times too coarse.
    expect(step(CLOSE, 1000)).toBeGreaterThan(.5);
  });

  it('never cuts off what is near: half of what is clear at most, little among the towers, and nothing close up', () => {
    expect(nearFrom({ x: 0, y: 1000, z: 0 }, 1000, room)).toBe(400);
    // Toward a corner it is the straight line there, and the ground counts everywhere.
    expect(nearFrom({ x: 1000, y: 180, z: 1100 }, 900, room)).toBe(90);
    expect(nearFrom({ x: 730, y: 150, z: 740 }, 900, room)).toBe(25);
    expect([nearFrom({ x: 0, y: 150, z: 0 }, 900, room), nearFrom({ x: 0, y: 150, z: 0 }, 100, room), nearFrom({ x: 0, y: 5, z: 0 }, 4, room)]).toEqual([2, 1, CLOSE]);
  });

  it('knows the room everything takes: buildings, turned or not, bridges with their towers, and what is over the roofs', () => {
    const made = roomOf([{ x: 10, y: 5, z: -20, width: 8, height: 60, depth: 4 }, { x: NaN, z: 0 }], [{ points: [{ x: 300, z: 0 }, { x: 400, z: 30 }], height: 9 }]);
    expect(made).toEqual({ x0: -42, x1: 560, z0: -160, z1: 190, top: 169 });
    // One that stands on another counts from the ground.
    expect(roomOf([{ x: 0, y: 100, z: 0, height: 200 }], [])).toEqual({ x0: -40, x1: 40, z0: -40, z1: 40, top: 340 });
    // With nothing on the map, only the ground counts.
    expect(nearFrom({ x: 0, y: 200, z: 250 }, 320, roomOf([], []))).toBe(100);
  });
});

describe('on the map', () => {
  const setup = async () => {
    extend(THREE);
    const canvas = document.createElement('canvas'), root = createRoot(canvas), scene = new THREE.Scene();
    await root.configure({ scene, frameloop: 'never', gl: { render: vi.fn(), setSize: vi.fn(), setPixelRatio: vi.fn(), domElement: canvas } as unknown as THREE.WebGLRenderer });
    let raycaster = new THREE.Raycaster();
    const Rays = () => { const r = useThree((s) => s.raycaster); useEffect(() => { raycaster = r; }, [r]); return null; };
    const show = async (id: 'near' | 'none' | null) => { await act(async () => { root.render(<><Rays />{id && <RenderDistanceLimit reach={reachOf(id)} background="#0c0516" />}</>); }); };
    return { root, scene, show, clicks: () => raycaster.far };
  };

  it('NEAR fades into the theme\'s own background, and what is beyond it can\'t be clicked; NO LIMIT does neither', async () => {
    const { root, scene, show, clicks } = await setup();
    await show('near');
    const fog = scene.fog as THREE.Fog, { fade, see } = reachOf('near');
    expect([fog.color.getHexString(), fog.near, fog.far, clicks()]).toEqual(['0c0516', fade, see, see]);
    await show('none');
    expect([scene.fog, clicks()]).toEqual([null, reachOf('none').see]);
    await show('near');
    await show(null);
    expect([scene.fog, clicks()]).toEqual([null, Infinity]);
    await act(async () => { root.unmount(); });
  });

  it('sets the camera as it moves, right away when something comes near, and back for a walk', async () => {
    extend(THREE);
    const canvas = document.createElement('canvas'), camera = new THREE.PerspectiveCamera(50, 1, CLOSE, 20000), root = createRoot(canvas);
    await root.configure({ camera, frameloop: 'never', gl: { render: vi.fn(), setSize: vi.fn(), setPixelRatio: vi.fn(), domElement: canvas } as unknown as THREE.WebGLRenderer });
    const show = async (on: boolean) => { await act(async () => { root.render(on ? <SteadyDepth room={roomOf([{ x: 0, z: 0, height: 60 }], [])} /> : null); }); };
    let time = 0;
    const at = (y: number) => { camera.position.set(0, y, 0); act(() => { advance(time += 16); }); return camera.near; };
    await show(true);
    expect(at(900)).toBe(400);
    expect(camera.projectionMatrix.elements[14]).toBeCloseTo(-2 * 400 * 20000 / 19600);
    // Small steps out are left, any step in is not.
    expect([at(920), at(1000), at(990)]).toEqual([400, 450, 445]);
    expect(at(40)).toBe(CLOSE);
    at(900);
    await show(false);
    expect(camera.near).toBe(CLOSE);
    expect(camera.projectionMatrix.elements[14]).toBeCloseTo(-2 * CLOSE, 3);
    await act(async () => { root.unmount(); });
  });
});
