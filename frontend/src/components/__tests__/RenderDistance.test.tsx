import { useEffect } from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { createRoot, extend, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RENDER_DISTANCE_KEY, useRenderDistance } from '../../hooks/useRenderDistance';
import { reachOf, RENDER_DISTANCES } from '../../utils/renderDistance';
import { RenderDistanceLimit } from '../RenderDistance';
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
});
