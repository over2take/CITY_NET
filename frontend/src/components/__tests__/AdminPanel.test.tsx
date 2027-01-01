import { standaloneGarage } from '../../cityGen/v2/parking/garageCatalog';
import type { GarageDesign } from '../../cityGen/v2/parking/garageSites';
import type { RawBuilding } from '../../cityGen/types';
import { boundsOf } from '../../cityGen/v2/sites/partSizes';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { fireEvent, render, screen, waitFor, cleanup, within } from '@testing-library/react';
import * as THREE from 'three';
import userEvent from '@testing-library/user-event';

vi.mock('../../utils/locationHelpers', () => ({
  isUserDefinedName: (name: string) => !!name && name.trim() !== '',
  getStructLabel: (loc: any) => `STRUCT_${loc.id}`,
}));

import { AdminPanel } from '../AdminPanel';
import { registerCustomTemplate, clearCustomTemplates } from '../../sheets/customTemplates';
import { pointInPolygon } from '../../cityGen';
import { drawnOverpass, drawnOverpasses } from '../../utils/drawnOverpass';
import { mapBridges, type BridgeRow } from '../../utils/bridges';
import { battlePlaceOf } from '../../utils/battlePlaces';
import { gameTab, openGameTab, picked, settingRow } from './helpers/gameTab';

const makeSocketRef = () => ({ current: { emit: vi.fn(), on: vi.fn(), off: vi.fn() } });

const baseProps = (): any => ({
  socketRef: makeSocketRef(),
  token: 'admintoken',
  onLogout: vi.fn(),
  refreshLocations: vi.fn(),
  refreshRoads: vi.fn(),
  locations: [],
  roads: [],
  editData: {},
  setEditData: vi.fn(),
  editId: null,
  setEditId: vi.fn(),
  transformMode: 'translate',
  setTransformMode: vi.fn(),
  targetObject: null,
  blockBuildings: false,
  setBlockBuildings: vi.fn(),
  selectedLocation: null,
  setSelectedLocation: vi.fn(),
  setTargetObject: vi.fn(),
  isChatOpen: false,
  setIsChatOpen: vi.fn(),
  controlsRef: { current: null },
  view: 'list',
  setView: vi.fn(),
  pendingRequests: [],
  setPendingRequests: vi.fn(),
  isBatchSelecting: false,
  setIsBatchSelecting: vi.fn(),
  selectedIds: [],
  setSelectedIds: vi.fn(),
  toggleSelection: vi.fn(),
  batchDelete: vi.fn(),
  districtSelection: null,
  setDistrictSelection: vi.fn(),
  districtConfig: {},
  setDistrictConfig: vi.fn(),
  districts: [],
  fetchDistricts: vi.fn(),
  editingDistrict: null,
  setEditingDistrict: vi.fn(),
  joinSelection: null,
  setJoinSelection: vi.fn(),
  selectedClassification: '',
  setSelectedClassification: vi.fn(),
  roadSelectionBounds: null,
  setRoadSelectionBounds: vi.fn(),
  roadTrail: [],
  setRoadTrail: vi.fn(),
  waterTrail: [],
  setWaterTrail: vi.fn(),
  fetchWaterBodies: vi.fn(),
  roadDrawMode: 'freehand',
  setRoadDrawMode: vi.fn(),
  snapToGrid: false,
  setSnapToGrid: vi.fn(),
  snapRotation: false,
  setSnapRotation: vi.fn(),
  drawingRoadWidth: 2,
  setDrawingRoadWidth: vi.fn(),
  isGeneratingMap: false,
  setIsGeneratingMap: vi.fn(),
  citySectionType: 'SLUMS',
  setCitySectionType: vi.fn(),
  genExcludeRoads: false,
  setGenExcludeRoads: vi.fn(),
  setRhombusState: vi.fn(),
  setActiveSidebarMenu: vi.fn(),
  editorGenParts: 1,
  setEditorGenParts: vi.fn(),
  editorGenType: 'box',
  setEditorGenType: vi.fn(),
  editorStyleIndex: 0,
  setEditorStyleIndex: vi.fn(),
  isCopyingSize: false,
  setIsCopyingSize: vi.fn(),
  isAdmin: true,
  isPrimaryAdmin: false,
  openBattleMaps: vi.fn(),
  isPlantingTrees: false,
  setIsPlantingTrees: vi.fn(),
  treeBatchSize: 5,
  setTreeBatchSize: vi.fn(),
  userName: 'ADMIN',
  isDeployingEnemy: false,
  setIsDeployingEnemy: vi.fn(),
  isDeployingFriendly: false,
  setIsDeployingFriendly: vi.fn(),
  handleSaveDefault: vi.fn(),
  handleLoadDefault: vi.fn(),
  globalSettings: {},
  fetchGlobalSettings: vi.fn(),
  tempBattleMapScale: null,
  setTempBattleMapScale: vi.fn(),
  activeBattleMapData: null,
  setIsAdminPayOpen: vi.fn(),
});

beforeEach(() => vi.clearAllMocks());

/** CLEAN_UP starts shut. */
const openCleanUp = () => userEvent.click(screen.getByRole('button', { name: 'CLEAN_UP' }));
afterEach(() => window.localStorage.removeItem('citynet:gameFolder:clean_up'));

// ─── list view ────────────────────────────────────────────────────────────────

describe('AdminPanel list view', () => {
  it('defaults mesh lines to off and allows switching both ways', async () => {
    const props = { ...baseProps(), setRenderMeshLines: vi.fn() };
    const { rerender } = render(<AdminPanel {...props} />);
    const control = screen.getByRole('checkbox', { name: 'MESH LINES' });
    expect(control).not.toBeChecked();
    await userEvent.click(control);
    expect(props.setRenderMeshLines).toHaveBeenCalledWith(true);
    rerender(<AdminPanel {...props} renderMeshLines={true} />);
    expect(control).toBeChecked();
    await userEvent.click(control);
    expect(props.setRenderMeshLines).toHaveBeenLastCalledWith(false);
  });

  it('offers the 42 approved Architecture 2.0 models without replacing custom styles', async () => {
    const props = { ...baseProps(), view: 'editor', editId: null, editData: { name: 'HQ', shape: 'box' },
      editorGenType: '', editorGenParts: [], targetObject: new THREE.Group() };
    render(<AdminPanel {...props} />);
    const select = screen.getByRole('combobox', { name: 'Architecture 2.0' }) as HTMLSelectElement;
    expect(select.options[0].text).toBe('ARCHITECTURE 2.0 · SELECT DESIGN');
    expect(select.options).toHaveLength(58);
    expect(screen.queryByRole('option', { name: 'Switchback' })).toBeNull();
    await userEvent.selectOptions(select, 'Flatiron');
    expect(props.setEditorGenType).toHaveBeenCalledWith('ARCHITECTURE');
    expect(props.setEditorGenParts.mock.calls[0][0][0]).toMatchObject({ shape: 'cylinder', polyCount: 3 });
    expect(props.setEditData).toHaveBeenCalledWith(expect.objectContaining({ name: 'HQ', width: 32, depth: 38 }));
    expect(screen.getByText('CUSTOM')).toBeInTheDocument();
  });

  it('offers what the generator puts on whole blocks in the same list, at its own size', async () => {
    const props = { ...baseProps(), view: 'editor', editId: null, editData: { name: 'PIER', shape: 'box' },
      editorGenType: '', editorGenParts: [], targetObject: new THREE.Group() };
    render(<AdminPanel {...props} />);
    const select = screen.getByRole('combobox', { name: 'Architecture 2.0' }) as HTMLSelectElement;
    expect([...select.querySelectorAll('optgroup')].map(g => g.label).slice(-2)).toEqual(['Waterside', 'Open spots']);
    expect([...select.querySelectorAll('optgroup')].at(-1)!.querySelectorAll('option')).toHaveLength(12);
    await userEvent.selectOptions(select, 'Shipping Dock');
    expect(props.setEditorGenType).toHaveBeenCalledWith('ARCHITECTURE');
    const parts = props.setEditorGenParts.mock.calls[0][0] as RawBuilding[], room = boundsOf(parts);
    expect(parts.some(p => p.polyCount === 3)).toBe(true);
    const { width, height, baseWidth } = props.setEditData.mock.calls[0][0];
    expect(width).toBeCloseTo(room.x.max * 2);
    expect(baseWidth).toBe(width);
    expect(height).toBe(room.y.max);
    // As high as its tanks, not as its longest pipe set upright.
    await userEvent.selectOptions(select, 'Tanks and Pipes');
    expect(props.setEditData.mock.calls[1][0].height).toBeLessThan(13);
  });

  it('a premade structure stretched before it is placed takes its pipes along', async () => {
    const pipe = { shape: 'cylinder', polyCount: 8, width: 1, depth: 1, height: 20, x: 0, y: -6, z: 0, rotation_z: Math.PI / 2, parent_name: 'ROOT' }, target = new THREE.Group();
    target.scale.set(2, 1, 1);
    const saved: { y: number; width: number; height: number; rotation_z: number }[][] = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      if (url === '/api/locations') saved.push(JSON.parse(init.body));
      return { ok: true, json: async () => ({ data: [{ id: 71 }] }) };
    }));
    try {
      render(<AdminPanel {...baseProps()} view="editor" editId={null} editData={{ name: 'WORKS', shape: 'box' }}
        editorGenType="ARCHITECTURE" editorGenParts={[{ shape: 'box', width: 20, depth: 9, height: 6, x: 0, y: 0, z: 0 }, pipe]} targetObject={target} />);
      await userEvent.click(screen.getByText('UPLOAD_NEW'));
      await waitFor(() => expect(saved).toHaveLength(2));
      expect(saved[0][0]).toMatchObject({ y: 0, width: 40, height: 6 });
      const [long] = saved[1];
      expect([long.height, long.width, long.y + long.height / 2, long.rotation_z]).toEqual([40, 1, 4, Math.PI / 2].map(v => expect.closeTo(v, 5)));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('uploads Architecture 2.0 polygon counts and connects each wing to the saved root', async () => {
    const parts = [
      { shape: 'cylinder', polyCount: 3, width: 32, depth: 38, height: 6, x: 0, y: 0, z: 0 },
      { shape: 'sphere', polyCount: 12, width: 9, depth: 8, height: 3, x: 0, y: 6, z: 0, parent_name: 'ROOT' },
    ];
    const saved: { parent_id?: number; polyCount: number; height: number }[][] = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      if (url === '/api/locations') saved.push(JSON.parse(init.body));
      return { ok: true, json: async () => ({ data: [{ id: 71 }] }) };
    }));
    try {
      render(<AdminPanel {...baseProps()} view="editor" editId={null} editData={{ name: 'HQ', shape: 'box' }}
        editorGenType="ARCHITECTURE" editorGenParts={parts} targetObject={new THREE.Group()} />);
      await userEvent.click(screen.getByText('UPLOAD_NEW'));
      await waitFor(() => expect(saved).toHaveLength(2));
      expect(saved[0][0].polyCount).toBe(3);
      expect(saved[1][0]).toMatchObject({ polyCount: 12, height: 3, parent_id: 71 });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('renders without crashing', () => {
    expect(() => render(<AdminPanel {...baseProps()} />)).not.toThrow();
  });

  it('shows EXIT_ADMIN_MODE button', () => {
    render(<AdminPanel {...baseProps()} />);
    expect(screen.getByText('EXIT_ADMIN_MODE')).toBeInTheDocument();
  });

  it('calls onLogout when EXIT_ADMIN_MODE is clicked', async () => {
    const props = baseProps();
    render(<AdminPanel {...props} />);
    await userEvent.click(screen.getByText('EXIT_ADMIN_MODE'));
    expect(props.onLogout).toHaveBeenCalled();
  });

  it('shows PAY_PLAYERS button on game tab', async () => {
    render(<AdminPanel {...baseProps()} />);
    await userEvent.click(screen.getByText('GAME'));
    expect(screen.getByText('PAY_PLAYERS')).toBeInTheDocument();
  });

  it('has TOKEN_HEALTH_BARS and TOKEN_CONDITIONS on the GAME tab, the city\'s and a battle map\'s, and not on the others (2026-12-22)', async () => {
    for (const view of ['list', 'battle_map']) {
      const { unmount } = render(<AdminPanel {...baseProps()} view={view} />);
      expect(screen.queryByText('TOKEN_HEALTH_BARS'), view).toBeNull();
      await openGameTab('TABLE');
      expect(picked(settingRow('TOKEN_HEALTH_BARS')), view).toBe('ON');
      expect(picked(settingRow('TOKEN_CONDITIONS')), view).toBe('ON');
      unmount();
    }
  });

  it('names the catalogues button in a custom system\'s own word for shops, and as today otherwise', async () => {
    const catalogues = async (gameSystem?: string) => {
      // The shop settings show only where shops are on, which today means a built-in system;
      // a custom system's shops arrive with its parts (3b3). Shown as a built-in game shows
      // them, with the running system's words, this pins the button's name for then.
      const { unmount } = render(<AdminPanel {...baseProps()} globalSettings={{ game_system: 'cyberpunk_red' }} gameSystem={gameSystem} />);
      await openGameTab('MONEY');
      const label = screen.getByText(/^[A-Z_]+_CATALOGUES$/).textContent;
      unmount();
      return label;
    };
    clearCustomTemplates();
    registerCustomTemplate({ id: 'sys_aaaaaaaaaaaaaaaa', name: 'Hearth', parts: {}, derived: [], sheet: { sections: [] },
      words: { shop: { singular: 'MERCHANT', plural: 'MERCHANTS', short: 'MERCHANT' } } });
    registerCustomTemplate({ id: 'sys_bbbbbbbbbbbbbbbb', name: 'Plain', parts: {}, derived: [], sheet: { sections: [] }, words: {} });
    for (const system of [undefined, 'cities_without_number', 'cyberpunk_red', 'shadowrun_6e', 'generic', 'sys_bbbbbbbbbbbbbbbb']) {
      expect(await catalogues(system), String(system)).toBe('SHOP_CATALOGUES');
    }
    expect(await catalogues('sys_aaaaaaaaaaaaaaaa')).toBe('MERCHANT_CATALOGUES');
    clearCustomTemplates();
  });

  it('calls setIsAdminPayOpen when PAY_PLAYERS is clicked', async () => {
    const props = baseProps();
    render(<AdminPanel {...props} />);
    await userEvent.click(screen.getByText('GAME'));
    await userEvent.click(screen.getByText('PAY_PLAYERS'));
    expect(props.setIsAdminPayOpen).toHaveBeenCalledWith(true);
  });

  it('says what the buy-back rate is a percentage of, in this game', async () => {
    // A book price only exists on CWN; elsewhere it is whatever the GM put on the shelf.
    const { unmount } = render(<AdminPanel {...baseProps()} globalSettings={{ game_system: 'cities_without_number' }} />);
    await openGameTab('MONEY');
    expect(screen.getByText(/% OF BOOK PRICE/)).toBeInTheDocument();
    unmount();

    render(<AdminPanel {...baseProps()} globalSettings={{ game_system: 'cyberpunk_red' }} />);
    await openGameTab('MONEY');
    expect(screen.getByText(/% OF SHELF PRICE/)).toBeInTheDocument();
    expect(screen.queryByText(/BOOK PRICE/)).toBeNull();
  });

  it('shows SAVE_DEFAULT and LOAD_DEFAULT buttons in battle_map view', () => {
    render(<AdminPanel {...baseProps()} view="battle_map" />);
    expect(screen.getByText('SAVE_DEFAULT')).toBeInTheDocument();
    expect(screen.getByText('LOAD_DEFAULT')).toBeInTheDocument();
  });
});

// ─── battle_map view ──────────────────────────────────────────────────────────

describe('AdminPanel battle_map view', () => {
  it('renders BATTLE ADMIN heading', () => {
    render(<AdminPanel {...baseProps()} view="battle_map" />);
    expect(screen.getByText('BATTLE ADMIN')).toBeInTheDocument();
  });

  it('shows ADD_ENEMY and ADD_FRIENDLY buttons', () => {
    render(<AdminPanel {...baseProps()} view="battle_map" />);
    expect(screen.getByText('ADD_ENEMY')).toBeInTheDocument();
    expect(screen.getByText('ADD_FRIENDLY')).toBeInTheDocument();
  });

  it('toggles ADD_ENEMY to CANCEL_DEPLOY on click', async () => {
    const props = baseProps();
    render(<AdminPanel {...props} view="battle_map" />);
    await userEvent.click(screen.getByText('ADD_ENEMY'));
    expect(props.setIsDeployingEnemy).toHaveBeenCalledWith(true);
  });

  it('shows MAP SCALE label', () => {
    render(<AdminPanel {...baseProps()} view="battle_map" />);
    expect(screen.getByText(/MAP SCALE/)).toBeInTheDocument();
  });

  it.each([
    ['a building', 4, '/api/locations/4', { id: 4, name: 'Bank', map_scale_multiplier: '[8,3]' }],
    ['a bridge', battlePlaceOf(4), '/api/overpasses/4', {}],
  ])('shows and changes the scale of the floor of %s, whichever has the same number (2026-12-24)', async (_, locationId, url, whole) => {
    const fetched = vi.fn(async () => ({ ok: true, json: async () => ({}) }));
    vi.stubGlobal('fetch', fetched);
    const refreshOverpasses = vi.fn();
    const props = {
      ...baseProps(), view: 'battle_map', refreshOverpasses,
      locations: [{ id: 4, name: 'Bank', map_scale_multiplier: '[8]' }],
      bridges: mapBridges([{ id: 4, points: [{ x: 0, z: 0 }, { x: 60, z: 0 }], height: 4, width: 6, ramp_length: 9, pillar_spacing: 12, name: 'Span', map_scale_multiplier: '[2,null]' }], []),
    };
    const { rerender } = render(<AdminPanel {...props} activeBattleMapData={{ locationId, currentFloorIndex: 1, maps: [] }} />);
    // Nobody set this floor's, so it is measured by the first one's.
    expect(screen.getByText(`MAP SCALE (FT/UNIT): ${locationId === 4 ? 8 : 2}`)).toBeInTheDocument();
    rerender(<AdminPanel {...props} activeBattleMapData={{ locationId, currentFloorIndex: 1, maps: [] }} tempBattleMapScale="3" />);
    await userEvent.click(screen.getByRole('button', { name: 'APPLY' }));
    const [[to, init]] = fetched.mock.calls.filter(([, i]: any) => i?.method === 'PUT') as any;
    expect([to, JSON.parse(init.body)]).toEqual([url, { ...whole, map_scale_multiplier: locationId === 4 ? '[8,3]' : '[2,3]' }]);
    await waitFor(() => expect(refreshOverpasses).toHaveBeenCalled());
    expect(props.refreshLocations).toHaveBeenCalled();
    expect(props.setTempBattleMapScale).toHaveBeenCalledWith(null);
    // Once it has its own, by that.
    const scales = { map_scale_multiplier: '[8,3]' };
    rerender(<AdminPanel {...props} activeBattleMapData={{ locationId, currentFloorIndex: 1, maps: [] }} locations={[{ id: 4, name: 'Bank', ...scales }]} bridges={props.bridges.map((b) => ({ ...b, row: { ...b.row, ...scales } }))} />);
    expect(screen.getByText('MAP SCALE (FT/UNIT): 3')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

// ─── draw_roads view ──────────────────────────────────────────────────────────

describe('AdminPanel draw_roads view', () => {
  describe('an OVERPASS', () => {
    const line = [[0, 0], [60, 0], [60, 90]].map(([x, z]) => new THREE.Vector3(x, 0, z));
    const drawing = (more: object = {}) => ({ ...baseProps(), view: 'draw_roads', roadLayerMode: 'overpass', roadTrail: [line], drawingRoadWidth: 9, overpassHeight: 8, overpassRampLength: 50, overpasses: [], ...more });
    const settings = { height: 8, width: 9, ramp: 50 }, map = { roads: [], overpasses: [] };
    const sent = async () => {
      const post = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
      vi.stubGlobal('fetch', post);
      fireEvent.click(screen.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS' }));
      await waitFor(() => expect(post).toHaveBeenCalled());
      return post.mock.calls.filter(([url]) => url === '/api/overpasses').map(([, { body }]) => JSON.parse(body));
    };
    afterEach(() => vi.unstubAllGlobals());

    it('has a LOOK of its own, 2.0 or LEGACY, that a ROAD doesn\'t', () => {
      const setOverpassLook = vi.fn(), { rerender } = render(<AdminPanel {...drawing({ overpassLook: '2.0', setOverpassLook })} />);
      const look = within(screen.getByRole('group', { name: 'LOOK' }));
      expect(look.getByRole('button', { name: '2.0' })).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(look.getByRole('button', { name: 'LEGACY' }));
      expect(setOverpassLook).toHaveBeenCalledWith('LEGACY');
      rerender(<AdminPanel {...drawing({ roadLayerMode: 'road' })} />);
      expect(screen.queryByRole('group', { name: 'LOOK' })).toBeNull();
    });

    it('in 2.0 is saved smooth, with its lanes and its slopes', async () => {
      const setRoadTrail = vi.fn();
      render(<AdminPanel {...drawing({ overpassLook: '2.0', drawnRoads: drawnOverpasses([line], { ...settings, split: [30, 60] }, map), setRoadTrail })} />);
      const [made] = await sent();
      expect(made).toMatchObject({ height: 8, width: 9, ramp_length: 50, ramp_length_start: 30, ramp_length_end: 60 });
      expect(made.points[0]).toMatchObject({ x: 0, z: 0, eased: true, look: { style: 'plain', lanes: 4 } });
      expect(made.points.length).toBeGreaterThan(20);
      expect(made).not.toHaveProperty('id');
      await waitFor(() => expect(setRoadTrail).toHaveBeenCalledWith([]));
      expect(screen.getByText('OVERPASS GENERATED: 1 SPAN')).toBeTruthy();
    });

    it('says right away what is wrong where it crosses another, and builds nothing until that is put right', async () => {
      const post = vi.fn();
      vi.stubGlobal('fetch', post);
      const drawnRoads = drawnOverpasses([line], settings, map), setRoadTrail = vi.fn(), { rerender } = render(<AdminPanel {...drawing({ overpassLook: '2.0', drawnRoads, setRoadTrail })} />);
      expect(screen.getByRole('status')).toHaveTextContent('');
      rerender(<AdminPanel {...drawing({ overpassLook: '2.0', drawnRoads: { ...drawnRoads, problem: 'TOO CLOSE' }, setRoadTrail })} />);
      expect(screen.getByRole('status')).toHaveTextContent('TOO CLOSE');
      fireEvent.click(screen.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS' }));
      await waitFor(() => expect(screen.getAllByText('TOO CLOSE')).toHaveLength(2));
      expect(post).not.toHaveBeenCalled();
      expect(setRoadTrail).not.toHaveBeenCalled();
    });

    it('makes a highway on the map longer by changing that one, takes away a second that is part of it now, and stops where that fails', async () => {
      const on = (id: number, from: number, to: number) => ({ ...drawnOverpasses([[from, to].map(x => new THREE.Vector3(x, 0, 0))], { ...settings, kind: 'HIGHWAY' }, map).rows[0], id });
      const two = [on(5, -200, 0), on(6, 160, 360)], drawnRoads = drawnOverpasses([[0, 160].map(x => new THREE.Vector3(x, 0, 0))], { ...settings, kind: 'HIGHWAY' }, { roads: [], overpasses: two }), setRoadTrail = vi.fn();
      expect(drawnRoads).toMatchObject({ problem: null, gone: [5, 6] });
      for (const ok of [false, true]) {
        const post = vi.fn().mockResolvedValue({ ok, json: async () => ({}) });
        vi.stubGlobal('fetch', post);
        const { unmount } = render(<AdminPanel {...drawing({ overpassLook: '2.0', overpassKind: 'HIGHWAY', drawnRoads, overpasses: two, setRoadTrail })} />);
        fireEvent.click(screen.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS' }));
        expect(await screen.findByText(ok ? 'OVERPASS GENERATED: 1 SPAN' : /^THE HIGHWAY WAS NOT MADE LONGER/)).toBeInTheDocument();
        const calls = post.mock.calls.filter(([url]) => String(url).startsWith('/api/overpasses/'));
        expect(calls.map(([url, { method }]) => `${method} ${url}`)).toEqual(['PUT /api/overpasses/5/path', ...(ok ? ['DELETE /api/overpasses/6'] : [])]);
        expect(JSON.parse(calls[0][1].body)).toMatchObject({ height: 8, ramp_length_start: 50, points: expect.any(Array) });
        // A city goes around it from now on, whoever made it first.
        expect(JSON.parse(calls[0][1].body).points[0]).toMatchObject({ highway: true, hand: true });
        expect(new Set(calls.map(([, { headers }]) => headers['X-Change'])).size).toBe(1);
        expect(calls[0][1].headers['X-Change']).toBeTruthy();
        expect(setRoadTrail).toHaveBeenCalledTimes(ok ? 1 : 0);
        unmount();
      }
    });

    it('is a STREET or a HIGHWAY, says what each does, and LEGACY has no such choice', () => {
      const setOverpassKind = vi.fn(), { rerender } = render(<AdminPanel {...drawing({ overpassLook: '2.0', overpassKind: 'STREET', setOverpassKind })} />);
      const kind = () => within(screen.getByRole('group', { name: 'THIS ROAD IS A' }));
      expect(kind().getByRole('button', { name: 'STREET' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByText(/^IT JOINS OTHER STREETS FLAT/)).toBeInTheDocument();
      fireEvent.click(kind().getByRole('button', { name: 'HIGHWAY' }));
      expect(setOverpassKind).toHaveBeenCalledWith('HIGHWAY');
      rerender(<AdminPanel {...drawing({ overpassLook: '2.0', overpassKind: 'HIGHWAY' })} />);
      expect(kind().getByRole('button', { name: 'HIGHWAY' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByText(/^NOTHING JOINS IT FLAT/)).toBeInTheDocument();
      rerender(<AdminPanel {...drawing({ overpassLook: 'LEGACY' })} />);
      expect(screen.queryByRole('group', { name: 'THIS ROAD IS A' })).toBeNull();
    });

    it('has ITS RAMPS where there is a highway or it is one, says what each is, and otherwise not', () => {
      const setRampWays = vi.fn(), highway = drawnOverpasses([[[-160, 0], [160, 0]].map(([x, z]) => new THREE.Vector3(x, 0, z))], { ...settings, kind: 'HIGHWAY' }, map).rows.map(r => ({ ...r, id: 5 }));
      const { rerender } = render(<AdminPanel {...drawing({ overpassLook: '2.0', overpassKind: 'HIGHWAY', setRampWays })} />), group = () => screen.queryByRole('group', { name: 'ITS RAMPS' });
      expect(within(group()!).getAllByRole('button').map(b => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([['AUTO', 'false'], ['NEAR SIDE', 'true'], ['ALL WAYS', 'false']]);
      expect(screen.getByText(/^TWO RAMPS, ON AND OFF/)).toBeInTheDocument();
      fireEvent.click(within(group()!).getByRole('button', { name: 'ALL WAYS' }));
      expect(setRampWays).toHaveBeenCalledWith('ALL WAYS');
      rerender(<AdminPanel {...drawing({ overpassLook: '2.0', overpassKind: 'STREET', rampWays: 'AUTO', overpasses: highway })} />);
      expect(within(group()!).getByRole('button', { name: 'AUTO' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByText(/^ALL WAYS WHERE IT FITS, OR ELSE NEAR SIDE/)).toBeInTheDocument();
      rerender(<AdminPanel {...drawing({ overpassLook: '2.0', overpassKind: 'STREET', overpasses: highway.map(r => ({ ...r, points: r.points.map(p => ({ ...p, highway: undefined })) })) })} />);
      expect(group()).toBeNull();
      rerender(<AdminPanel {...drawing({ overpassLook: 'LEGACY', overpassKind: 'HIGHWAY', overpasses: highway })} />);
      expect(group()).toBeNull();
    });

    describe('with a shape of ramps', () => {
      const row = { id: -1000, height: 8, width: 4, points: [{ x: 0, z: 0, y: 0 }, { x: 9, z: 0, y: 8 }] };
      const shaped = { rows: [row, { ...row, id: -1001 }], roads: [{ x1: 0, z1: 0, x2: 5, z2: 5 }], goneRamps: [], goneRoads: [], hits: [], named: 0, cut: 0, meets: [5], at: {}, problem: null };
      const shapes = (more: object = {}, now: object = {}) => ({ rings: [], shaped: { ...shaped, ...more }, picked: null, held: null, changed: true, choose: vi.fn(), press: vi.fn(), hover: vi.fn(), move: vi.fn(), letGo: vi.fn(), clear: vi.fn(), ...now });
      const press = (more: object, ok = true) => {
        const post = vi.fn().mockResolvedValue({ ok, json: async () => ({}) }), ask = vi.fn(() => true);
        vi.stubGlobal('fetch', post);
        vi.stubGlobal('confirm', ask);
        const props = drawing({ overpassLook: '2.0', overpassKind: 'HIGHWAY', roadTrail: [], ...more });
        render(<AdminPanel {...props} />);
        const go = () => fireEvent.click(screen.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS' }));
        return { post, ask, go, props, calls: () => post.mock.calls.map(([url, { method }]) => `${method} ${url}`) };
      };

      it('saves it with nothing drawn, all as one change', async () => {
        const rampShapes = shapes(), { post, ask, go, calls, props } = press({ rampShapes });
        go();
        expect(await screen.findByText('RAMPS GENERATED: 2')).toBeInTheDocument();
        expect([ask.mock.calls.length, calls()]).toEqual([0, ['POST /api/roads', 'POST /api/overpasses']]);
        expect(new Set(post.mock.calls.map(([, { headers }]) => headers['X-Change'])).size).toBe(1);
        expect(post.mock.calls[0][1].headers['X-Change']).toBeTruthy();
        expect(rampShapes.clear).toHaveBeenCalled();
        expect(props.refreshLocations).toHaveBeenCalled();
        expect(props.setView).not.toHaveBeenCalled();
      });

      it('saves the highway drawn with it first', async () => {
        const drawnRoads = drawnOverpasses([line], { ...settings, kind: 'HIGHWAY' }, map), { go, calls } = press({ rampShapes: shapes(), roadTrail: [line], drawnRoads });
        go();
        expect(await screen.findByText('OVERPASS GENERATED: 1 SPAN / 2 RAMPS')).toBeInTheDocument();
        expect(calls()).toEqual(['POST /api/overpasses', 'POST /api/roads', 'POST /api/overpasses']);
      });

      it('asks before a building or a street goes, and a no changes nothing', async () => {
        const { post, ask, go, calls } = press({ rampShapes: shapes({ hits: [4], cut: 1, goneRoads: [{ id: 3 }] }), locations: [{ id: 4, name: 'Bar' }, { id: 6, name: '', parent_id: 4 }] });
        ask.mockReturnValue(false);
        go();
        expect(ask).toHaveBeenCalledWith('The new ramps need room. This removes 1 building and cuts back 1 street. One UNDO brings it all back.');
        expect(post).not.toHaveBeenCalled();
        ask.mockReturnValue(true);
        await waitFor(() => expect(screen.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS' })).toBeEnabled());
        go();
        await screen.findByText('RAMPS GENERATED: 2');
        expect(calls().slice(0, 2)).toEqual(['DELETE /api/roads/3', 'POST /api/locations/batch-delete']);
        expect(JSON.parse(post.mock.calls[1][1].body)).toEqual({ ids: [4, 6] });
      });

      it('says so when they were only taken away, when one does not fit, when not all was saved, and when nothing was asked', async () => {
        const removed = press({ rampShapes: shapes({ rows: [], roads: [], goneRamps: [8] }) });
        removed.go();
        expect(await screen.findByText('RAMPS REMOVED')).toBeInTheDocument();
        cleanup();
        const wrong = press({ rampShapes: shapes({ problem: 'NO ROOM.' }) });
        wrong.go();
        await waitFor(() => expect(screen.getAllByText('NO ROOM.')).toHaveLength(2));
        expect(wrong.post).not.toHaveBeenCalled();
        cleanup();
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {}), rampShapes = shapes(), failed = press({ rampShapes }, false);
        failed.go();
        expect(await screen.findByText(/^NOT ALL OF THE RAMPS WERE SAVED\. PRESS UNDO/)).toBeInTheDocument();
        expect([failed.post.mock.calls.length, rampShapes.clear.mock.calls.length]).toEqual([1, 0]);
        logged.mockRestore();
        cleanup();
        press({ rampShapes: shapes({}, { changed: false }) }).go();
        expect(await screen.findByText('DRAW A PATH FIRST')).toBeInTheDocument();
      });

      it('PURGE_ALL_OVERPASSES takes the short streets of its ramps with them, and no other street', async () => {
        const marked = { ...row, id: 21, points: JSON.stringify([{ x: 5, z: 5, y: -.2, eased: true, shape: { name: 'DIAMOND', x: 0, z: 0 }, look: { style: 'plain', sky: 0, banks: [0, 35], walk: false, lanes: 1 } }, { x: 40, z: 5, y: 8 }]) }, roads = [{ id: 31, x1: 0, z1: 0, x2: 5, z2: 5 }, { id: 32, x1: 0, z1: -90, x2: 0, z2: 90 }];
        const post = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
        vi.stubGlobal('fetch', post);
        render(<AdminPanel {...drawing({ view: 'purge_roads', roads, overpasses: [marked] })} />);
        fireEvent.click(screen.getByText('PURGE_ALL_OVERPASSES'));
        fireEvent.click(screen.getByText('CONFIRM'));
        expect(await screen.findByText('ALL OVERPASSES PURGED')).toBeInTheDocument();
        expect(post.mock.calls.map(([url]) => url)).toEqual(['/api/overpasses/21', '/api/roads/31']);
      });

      it('has the panel for either kind of road, not in LEGACY, and CLEAR_ALL_DRAWINGS and closing the page clear it', () => {
        const rampShapes = shapes(), { rerender } = render(<AdminPanel {...drawing({ overpassLook: '2.0', overpassKind: 'HIGHWAY', rampShapes })} />), panel = () => screen.queryByRole('region', { name: 'RAMPS TO THE STREET' });
        expect(panel()).toBeInTheDocument();
        fireEvent.click(screen.getByText('CLEAR_ALL_DRAWINGS'));
        expect(rampShapes.clear).toHaveBeenCalled();
        rerender(<AdminPanel {...drawing({ overpassLook: 'LEGACY', overpassKind: 'HIGHWAY', rampShapes })} />);
        expect(panel()).toBeNull();
        rerender(<AdminPanel {...drawing({ overpassLook: '2.0', overpassKind: 'STREET', rampShapes })} />);
        expect(panel()).toBeInTheDocument();
        rampShapes.clear.mockClear();
        fireEvent.click(within(screen.getByRole('heading', { name: 'DRAW_ROADS' }).parentElement!).getByRole('button', { name: 'X' }));
        expect(rampShapes.clear).toHaveBeenCalled();
      });

      it('takes back the last one with roads of its own before anything that is saved', () => {
        const takeBack = vi.fn(), rampShapes = shapes({}, { put: 2, takeBack }), { post, props } = press({ rampShapes });
        expect(screen.queryByRole('button', { name: '⟲ UNDO' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: '⟲ TAKE BACK LAST SHAPE' }));
        expect([takeBack.mock.calls.length, post.mock.calls.length]).toEqual([1, 0]);
        cleanup();
        // A line goes before it, and on ROAD there is none.
        render(<AdminPanel {...props} roadTrail={[line]} />);
        expect(screen.getByRole('button', { name: '⟲ TAKE BACK LAST LINE' })).toBeInTheDocument();
        cleanup();
        render(<AdminPanel {...props} roadLayerMode="road" />);
        expect(screen.getByRole('button', { name: '⟲ UNDO' })).toBeInTheDocument();
      });

      it('a street drawn close to the dot of one with ramps starts there', async () => {
        const lane = { id: 32, x1: 0, z1: -90, x2: 0, z2: 90, width: 6 }, link = { id: 31, x1: 0, z1: 60, x2: 5, z2: 55, width: 4 };
        const marked = { ...row, id: 21, points: JSON.stringify([{ x: 5, z: 55, y: -.2, eased: true, shape: { name: 'DIAMOND', x: 0, z: 0 }, look: { style: 'plain', sky: 0, banks: [0, 35], walk: false, lanes: 1 } }, { x: 40, z: 5, y: 8 }]) };
        const { post, go } = press({ roadLayerMode: 'road', roads: [lane, link], overpasses: [marked], roadTrail: [[new THREE.Vector3(7, 0, 98), new THREE.Vector3(60, 0, 200)]] });
        go();
        await screen.findByText(/^DRAWN NETWORK GENERATED/);
        const sent = JSON.parse(post.mock.calls.find(([url]) => url === '/api/roads')![1].body);
        expect([sent[0].x1, sent[0].z1]).toEqual([0, 90]);
      });
    });

    it('that ends at a highway says it gets ramps, and is saved with them', async () => {
      const spots = (list: number[][]) => list.map(([x, z]) => new THREE.Vector3(x, 0, z));
      const highway = drawnOverpasses([spots([[-160, 0], [160, 0]])], { ...settings, kind: 'HIGHWAY' }, map).rows.map(r => ({ ...r, id: 5 }));
      const drawnRoads = drawnOverpasses([spots([[0, 160], [0, 2]])], settings, { roads: [], overpasses: highway });
      render(<AdminPanel {...drawing({ overpassLook: '2.0', overpasses: highway, drawnRoads })} />);
      expect(screen.getByRole('status')).toHaveTextContent('TWO ONE-WAY RAMPS, ON AND OFF');
      const made = await sent();
      expect(made.map(o => [o.width, o.points[0].look.lanes, o.points[0].y === undefined])).toEqual([[9, 4, true], [4.5, 1, false], [4.5, 1, false]]);
      expect(await screen.findByText('OVERPASS GENERATED: 1 SPAN / 2 RAMPS')).toBeInTheDocument();
    });

    it('in LEGACY is saved as it always was, and says it was drawn', async () => {
      render(<AdminPanel {...drawing({ overpassLook: 'LEGACY' })} />);
      expect(await sent()).toEqual([{ points: [{ x: 0, z: 0 }, { x: 52.5, z: 19.6875 }, { x: 60, z: 90 }].map(p => ({ x: expect.any(Number), z: expect.any(Number), ...(p.x === 52.5 ? {} : p), ...(p.x === 0 ? { hand: true } : {}) })),
        height: 8, width: 9, ramp_length: 50, ramp_length_start: null, ramp_length_end: null, pillar_spacing: 12 }]);
    });

    it('says so where there was only a click', async () => {
      const post = vi.fn();
      vi.stubGlobal('fetch', post);
      render(<AdminPanel {...drawing({ overpassLook: '2.0', roadTrail: [[line[0], line[0].clone()]], drawnRoads: drawnOverpasses([[line[0], line[0].clone()]], settings, map) })} />);
      fireEvent.click(screen.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS' }));
      expect(await screen.findByText('NO VALID PATHS DRAWN')).toBeTruthy();
      expect(post).not.toHaveBeenCalled();
    });
  });

  it('renders without crashing', () => {
    expect(() => render(<AdminPanel {...baseProps()} view="draw_roads" />)).not.toThrow();
  });

  it.each([[1, [1]], [undefined, [undefined]]])('saves a drawn road with the look of the street it meets (joined: %s)', async (joined, marks) => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({ ok: true, json: async () => ({}) }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      const roadTrail = [[new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 40)]];
      const roads = [{ id: 1, x1: -50, z1: 0, x2: 50, z2: 0, width: 8, joined }];
      render(<AdminPanel {...baseProps()} view="draw_roads" roads={roads} roadTrail={roadTrail} />);
      fireEvent.click(screen.getByText('GENERATE_FROM_DRAWINGS'));
      const sent = await waitFor(() => {
        const call = fetchMock.mock.calls.find(([url]) => url === '/api/roads');
        expect(call).toBeDefined();
        return call!;
      });
      expect(JSON.parse(String(sent[1]!.body)).map((r: { joined?: number }) => r.joined)).toEqual(marks);
    } finally { vi.unstubAllGlobals(); }
  });
});

describe('AdminPanel draw_roads stays open until the GM is done', () => {
  const trail = [0, 60].map(z => [new THREE.Vector3(0, 0, z), new THREE.Vector3(40, 0, z)]);
  afterEach(() => vi.unstubAllGlobals());

  it.each([['road', {}, '/api/roads'], ['overpass', { overpassLook: 'LEGACY' }, '/api/overpasses'],
    ['overpass', { overpassLook: '2.0', drawnRoads: drawnOverpasses(trail.slice(0, 1), { height: 8, width: 6, ramp: 10 }, { roads: [], overpasses: [] }) }, '/api/overpasses']])('after GENERATE_FROM_DRAWINGS of a %s %o, which a second press meanwhile does not save again', async (roadLayerMode, more, url) => {
    let done: (answer: object) => void = () => {};
    const post = vi.fn<(url: string) => Promise<object>>(() => new Promise(resolve => { done = resolve; })), props = { ...baseProps(), view: 'draw_roads', roadLayerMode, roadTrail: trail.slice(0, 1), setRoadTrail: vi.fn(), setView: vi.fn(), ...more };
    vi.stubGlobal('fetch', post);
    render(<AdminPanel {...props} />);
    const go = screen.getByRole('button', { name: 'GENERATE_FROM_DRAWINGS' }), saves = () => post.mock.calls.filter(([to]) => to === url).length;
    fireEvent.click(go);
    await waitFor(() => expect(saves()).toBe(1));
    expect(go).toBeDisabled();
    fireEvent.click(go);
    done({ ok: true, json: async () => ({}) });
    await waitFor(() => expect(props.setRoadTrail).toHaveBeenCalledWith([]));
    await waitFor(() => expect(go).toBeEnabled());
    expect([saves(), props.setView.mock.calls]).toEqual([1, []]);
    // The X is the way out.
    fireEvent.click(within(screen.getByRole('heading', { name: 'DRAW_ROADS' }).parentElement!).getByRole('button', { name: 'X' }));
    expect(props.setView).toHaveBeenCalledWith('list');
  });

  it('takes back the last line drawn, and with none of them what was saved last', async () => {
    const post = vi.fn<(url: string) => Promise<object>>(async () => ({ ok: true, json: async () => ({}) })), props = { ...baseProps(), view: 'draw_roads', roadTrail: trail, setRoadTrail: vi.fn() };
    vi.stubGlobal('fetch', post);
    const { rerender } = render(<AdminPanel {...props} />), undone = () => post.mock.calls.filter(([to]) => to === '/api/undo').length;
    expect(screen.queryByRole('button', { name: '⟲ UNDO' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '⟲ TAKE BACK LAST LINE' }));
    expect(props.setRoadTrail).toHaveBeenCalledWith([trail[0]]);
    rerender(<AdminPanel {...props} roadTrail={trail.slice(0, 1)} />);
    fireEvent.click(screen.getByRole('button', { name: '⟲ TAKE BACK LAST LINE' }));
    expect(props.setRoadTrail).toHaveBeenLastCalledWith([]);
    expect(undone()).toBe(0);
    rerender(<AdminPanel {...props} roadTrail={[]} />);
    expect(screen.queryByRole('button', { name: '⟲ TAKE BACK LAST LINE' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '⟲ UNDO' }));
    await waitFor(() => expect(undone()).toBe(1));
  });
});

describe('AdminPanel list view road tools', () => {
  it('PURGE_ROADS is in CLEAN_UP and opens its page', async () => {
    const props = baseProps();
    render(<AdminPanel {...props} view="list" />);
    await openCleanUp();
    await userEvent.click(screen.getByText('PURGE_ROADS'));
    expect(props.setView).toHaveBeenCalledWith('purge_roads');
  });
});

describe('AdminPanel CITY tab (2026-12-27)', () => {
  type Send = (url: string, init?: RequestInit) => Promise<{ ok: boolean; json: () => Promise<object> }>;
  const tabProps = () => ({ ...baseProps(), view: 'list', setSelectedLocation: vi.fn(), setSelectedIds: vi.fn(), setIsBatchSelecting: vi.fn(), setRoadTrail: vi.fn(), setWaterTrail: vi.fn(),
    setDistrictSelection: vi.fn(), setJoinSelection: vi.fn(), setTargetObject: vi.fn(), setBlockBuildings: vi.fn(), setRoadSelectionBounds: vi.fn(), setLookingAround: vi.fn(),
    fetchWaterBodies: vi.fn(), fetchGlobalSettings: vi.fn(), setEditingDistrict: vi.fn(), setAssigningDistrict: vi.fn() });

  it('the generator is first, then the hand tools, tokens in sight, settings and cleaning up', () => {
    render(<AdminPanel {...tabProps()} />);
    const names = screen.getAllByRole('button').map(b => b.getAttribute('aria-label') ?? b.textContent!);
    const order = ['+ CITY_GEN', 'BUILD_CITY', '+ ADD_NEW_STRUCTURE', '+ CUSTOM_SIGNS (0)', '+ ADD_ENEMY', '+ ADD_FRIENDLY', 'MAP_SETTINGS', 'CLEAN_UP'].map(n => names.indexOf(n));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order[0]).toBeGreaterThan(-1);
  });

  it('every tool opens its own page with nothing left in it from last time', async () => {
    for (const [button, view, emptied, to] of [
      ['+ CITY_GEN', 'city_gen', 'setRoadSelectionBounds', null], ['+ COMBINE_STRUCTURES', 'join', 'setJoinSelection', []], ['+ BLOCK_GEN', 'generator', 'setBlockBuildings', undefined],
      ['+ DRAW_ROADS', 'draw_roads', 'setRoadTrail', []], ['+ DRAW_WATER', 'draw_water', 'setWaterTrail', []], ['+ MNG_DISTRICT', 'district', 'setDistrictSelection', []],
      ['+ CUSTOM_SIGNS (0)', 'signs', null, null], ['+ ADD_NEW_STRUCTURE', 'editor', 'setSelectedLocation', null],
    ] as const) {
      const props = tabProps(), { unmount } = render(<AdminPanel {...props} />);
      await userEvent.click(screen.getByRole('button', { name: button }));
      expect(props.setView.mock.calls, button).toEqual([[view]]);
      if (emptied && to !== undefined) expect((props[emptied] as Mock).mock.calls[0], button).toEqual([to]);
      expect(props.setSelectedLocation.mock.calls, button).toEqual(view === 'signs' ? [] : [[null]]);
      if (view === 'generator') expect([props.setTargetObject, props.setBlockBuildings].map(f => f.mock.calls.length)).toEqual([1, 1]);
      unmount();
    }
  });

  it('the scale of the map is saved for everyone at APPLY', async () => {
    const fetched = vi.fn<Send>(async () => ({ ok: true, json: async () => ({}) }));
    vi.stubGlobal('fetch', fetched);
    try {
      const props = tabProps();
      render(<AdminPanel {...props} globalSettings={{ map_scale_multiplier: 3 }} />);
      expect(screen.getByRole('spinbutton')).toHaveValue(3);
      fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '12' } });
      await userEvent.click(screen.getByRole('button', { name: 'APPLY' }));
      const [, init] = fetched.mock.calls.find(([url]) => url === '/api/settings')!;
      expect(JSON.parse(String(init!.body))).toEqual({ key: 'map_scale_multiplier', value: 12 });
      expect(props.fetchGlobalSettings).toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });

  it('PURGE_ALL_WATER asks first, and leaving BATCH_SELECT_DELETE lets the picked ones go', async () => {
    const fetched = vi.fn<Send>(async () => ({ ok: true, json: async () => ({}) }));
    vi.stubGlobal('fetch', fetched);
    try {
      const props = tabProps(), gone = () => fetched.mock.calls.filter(([url, init]) => url === '/api/water' && init?.method === 'DELETE').length;
      const { rerender } = render(<AdminPanel {...props} />);
      await openCleanUp();
      await userEvent.click(screen.getByRole('button', { name: 'PURGE_ALL_WATER' }));
      expect([screen.getByText('DELETE ALL WATER?').tagName, gone()]).toEqual(['P', 0]);
      await userEvent.click(screen.getByRole('button', { name: 'CONFIRM' }));
      await waitFor(() => expect(props.fetchWaterBodies).toHaveBeenCalled());
      expect(gone()).toBe(1);
      expect(screen.queryByText('DELETE ALL WATER?')).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'BATCH_SELECT_DELETE' }));
      expect(props.setSelectedIds).not.toHaveBeenCalled();
      rerender(<AdminPanel {...props} isBatchSelecting selectedIds={[1, 2]} />);
      await userEvent.click(screen.getByRole('button', { name: 'CANCEL_SELECTION' }));
      expect([props.setSelectedIds.mock.calls, props.setIsBatchSelecting.mock.calls]).toEqual([[[[]]], [[true], [false]]]);
    } finally { vi.unstubAllGlobals(); }
  });

  it('CLEAR_MAP asks as NEW_MAP does, both questions when something is not saved, says it failed, and waits for a map that is loading', async () => {
    let answer: () => ReturnType<Send> = async () => ({ ok: true, json: async () => ({}) });
    const fetched = vi.fn<Send>(() => answer()), sent = () => fetched.mock.calls.filter(([url]) => url === '/api/maps/clear').length;
    vi.stubGlobal('fetch', fetched);
    (window as { hasUnsavedChanges?: boolean }).hasUnsavedChanges = true;
    try {
      const props = tabProps(), { rerender } = render(<AdminPanel {...props} />), press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
      await openCleanUp();
      await press('CLEAR_MAP');
      await press('CANCEL');
      expect(screen.queryByText(/UNSAVED_CHANGES_DETECTED/)).toBeNull();
      await press('CLEAR_MAP');
      expect(screen.getByText(/UNSAVED_CHANGES_DETECTED/)).toBeInTheDocument();
      await press('PROCEED');
      expect(screen.getByText('CLEAR_ACTIVE_MAP?').parentElement).toHaveTextContent(/Players' tokens and saved maps stay/);
      expect(sent()).toBe(0);
      let done: (res: Awaited<ReturnType<Send>>) => void = () => {};
      answer = () => new Promise(r => { done = r; });
      await press('PURGE_MAP');
      expect(sent()).toBe(1);
      expect(screen.getByRole('button', { name: 'CLEAR_MAP' })).toBeDisabled();
      done({ ok: false, json: async () => ({}) });
      expect(await screen.findByText('CLEAR_FAILED')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'CLEAR_MAP' })).toBeEnabled();
      rerender(<AdminPanel {...props} mapBusy />);
      expect(screen.getByRole('button', { name: 'CLEAR_MAP' })).toBeDisabled();
    } finally { vi.unstubAllGlobals(); delete (window as { hasUnsavedChanges?: boolean }).hasUnsavedChanges; }
  });
});

// ─── pending requests ─────────────────────────────────────────────────────────

const makePendingRequest = () => ({ userId: 'user-99', userName: 'GHOST', locationId: 42, locationName: '' });

describe('AdminPanel SIDEWALKS and SIGNAGE', () => {
  it('with nothing said yet: sidewalks on, signs off and no density; as the server says after', () => {
    const { rerender } = render(<AdminPanel {...baseProps()} view="list" />);
    expect(screen.getByRole('checkbox', { name: 'SIDEWALKS' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'SIGNAGE' })).not.toBeChecked();
    expect(screen.queryByText(/^SIGN_DENSITY/)).toBeNull();
    rerender(<AdminPanel {...baseProps()} view="list" renderSidewalks={false} renderSignage signageDensity={2} />);
    expect(screen.getByRole('checkbox', { name: 'SIDEWALKS' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'SIGNAGE' })).toBeChecked();
    expect(screen.getByText('SIGN_DENSITY: 2.0')).toBeInTheDocument();
  });

  it('STREET LIGHTS starts ON with LIGHT_DENSITY at 50%, and GROUND GLOW is there for them or for the signs (2026-12-26)', async () => {
    const set = { setStreetLights: vi.fn(), setLightDensity: vi.fn(), setGroundGlow: vi.fn() }, { rerender } = render(<AdminPanel {...baseProps()} {...set} />);
    const lights = () => screen.getByRole('checkbox', { name: 'STREET LIGHTS' }), slider = () => screen.queryByRole('slider', { name: /LIGHT_DENSITY/ }), glow = () => screen.queryByRole('group', { name: 'GROUND GLOW' });
    expect(lights()).toBeChecked();
    expect(slider()).toHaveValue('50');
    expect(screen.queryByRole('group', { name: 'BIG BANNERS' })).toBeNull();
    await userEvent.click(within(glow()!).getByRole('button', { name: 'OFF' }));
    fireEvent.change(slider()!, { target: { value: '80' } });
    await userEvent.click(lights());
    expect([set.setGroundGlow, set.setLightDensity, set.setStreetLights].map(f => f.mock.calls)).toEqual([[[false]], [[.8]], [[false]]]);
    rerender(<AdminPanel {...baseProps()} {...set} lightDensity={.3} />);
    expect(screen.getByText('LIGHT_DENSITY: 30%')).toBeInTheDocument();
    rerender(<AdminPanel {...baseProps()} {...set} streetLights={false} />);
    expect([lights().matches(':checked'), slider(), glow()]).toEqual([false, null, null]);
    rerender(<AdminPanel {...baseProps()} {...set} streetLights={false} renderSignage />);
    expect(glow()).not.toBeNull();
  });

  it('SIGN_ART is under the sign switches and opens its window (2026-12-26)', async () => {
    const onOpenSignArt = vi.fn();
    render(<AdminPanel {...baseProps()} renderSignage onOpenSignArt={onOpenSignArt} />);
    await userEvent.click(screen.getByRole('button', { name: 'SIGN_ART' }));
    expect(onOpenSignArt).toHaveBeenCalledTimes(1);
  });

  it('BIG BANNERS, MOVING SIGNS, LIGHT LINES and GROUND GLOW show with SIGNAGE on, start at SOME and ON, and say what was picked (2026-12-26)', async () => {
    const set = { setBigBanners: vi.fn(), setMovingSigns: vi.fn(), setGroundGlow: vi.fn(), setLightLines: vi.fn() };
    const { rerender } = render(<AdminPanel {...baseProps()} {...set} view="list" />);
    const pick = (group: string, name: string) => within(screen.getByRole('group', { name: group })).getByRole('button', { name });
    expect(screen.queryByRole('group', { name: 'BIG BANNERS' })).toBeNull();
    rerender(<AdminPanel {...baseProps()} {...set} view="list" renderSignage />);
    for (const [group, name] of [['BIG BANNERS', 'SOME'], ['MOVING SIGNS', 'ON'], ['LIGHT LINES', 'ON'], ['GROUND GLOW', 'ON']]) expect(pick(group, name)).toHaveAttribute('aria-pressed', 'true');
    for (const [group, name] of [['BIG BANNERS', 'EVERY TOWER'], ['MOVING SIGNS', 'OFF'], ['LIGHT LINES', 'OFF'], ['GROUND GLOW', 'OFF']]) expect(pick(group, name)).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(pick('BIG BANNERS', 'EVERY TOWER'));
    await userEvent.click(pick('MOVING SIGNS', 'OFF'));
    await userEvent.click(pick('LIGHT LINES', 'OFF'));
    await userEvent.click(pick('GROUND GLOW', 'OFF'));
    expect([set.setBigBanners, set.setMovingSigns, set.setLightLines, set.setGroundGlow].map(f => f.mock.calls)).toEqual([[['ALL']], [[false]], [[false]], [[false]]]);
    rerender(<AdminPanel {...baseProps()} {...set} view="list" renderSignage bigBanners="ALL" movingSigns={false} groundGlow={false} lightLines={false} />);
    for (const [group, name] of [['BIG BANNERS', 'EVERY TOWER'], ['MOVING SIGNS', 'OFF'], ['LIGHT LINES', 'OFF'], ['GROUND GLOW', 'OFF']]) expect(pick(group, name)).toHaveAttribute('aria-pressed', 'true');
    rerender(<AdminPanel {...baseProps()} {...set} view="list" renderSignage lightLines={false} />);
    expect([pick('LIGHT LINES', 'OFF'), pick('GROUND GLOW', 'ON')].map(b => b.getAttribute('aria-pressed'))).toEqual(['true', 'true']);
    rerender(<AdminPanel {...baseProps()} {...set} view="list" renderSignage bigBanners="ALL" movingSigns={false} />);
    await userEvent.click(pick('BIG BANNERS', 'SOME'));
    await userEvent.click(pick('MOVING SIGNS', 'ON'));
    expect([set.setBigBanners.mock.lastCall, set.setMovingSigns.mock.lastCall]).toEqual([['SOME'], [true]]);
  });

  it('SIGN SETTINGS shuts and stays shut, and SIGNAGE itself stays in reach (2026-12-26)', async () => {
    const shown = render(<AdminPanel {...baseProps()} view="list" renderSignage />), folder = () => screen.getByRole('button', { name: /SIGN SETTINGS/ });
    expect(folder()).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(folder());
    expect([screen.queryByText(/^SIGN_DENSITY/), screen.queryByRole('group', { name: 'BIG BANNERS' })]).toEqual([null, null]);
    expect(screen.getByRole('checkbox', { name: 'SIGNAGE' })).toBeChecked();
    shown.unmount();
    render(<AdminPanel {...baseProps()} view="list" renderSignage />);
    expect(folder()).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(folder());
    expect(screen.getByRole('group', { name: 'BIG BANNERS' })).toBeInTheDocument();
  });
});

describe('AdminPanel pending requests', () => {
  it('shows APPROVE and DENY for pending requests on players tab', async () => {
    const props = baseProps();
    props.pendingRequests = [makePendingRequest()];
    render(<AdminPanel {...props} />);
    await userEvent.click(screen.getByText('PLAYERS'));
    expect(screen.getByText('APPROVE')).toBeInTheDocument();
    expect(screen.getByText('DENY')).toBeInTheDocument();
  });

  it('opens on PLAYERS with one waiting, else on CITY; open on another tab, PLAYERS flashes with how many', async () => {
    const { unmount } = render(<AdminPanel {...baseProps()} pendingRequests={[makePendingRequest()]} />);
    expect(screen.getByText('EDIT_REQUEST: GHOST')).toBeInTheDocument();
    expect(screen.getByText('PLAYERS')).not.toHaveClass('unread-flash');
    unmount();
    const { rerender: again } = render(<AdminPanel {...baseProps()} />);
    expect(screen.getByRole('button', { name: 'CLEAN_UP' })).toBeInTheDocument();
    expect(screen.getByText('PLAYERS')).toHaveTextContent(/^PLAYERS$/);
    expect(screen.getByText('PLAYERS')).not.toHaveClass('unread-flash');
    again(<AdminPanel {...baseProps()} pendingRequests={[makePendingRequest(), { ...makePendingRequest(), userId: 'b', userName: 'VIPER' }]} />);
    expect(screen.getByRole('button', { name: 'CLEAN_UP' })).toBeInTheDocument();
    expect(screen.getByText('PLAYERS')).toHaveClass('unread-flash');
    expect(screen.getByText('PLAYERS')).toHaveTextContent('PLAYERS [2]');
  });

  it('emits approveEditing on APPROVE click, with the building asked for', async () => {
    const props = baseProps();
    const location = { id: 42, name: 'Bank', shape: 'box' };
    props.pendingRequests = [makePendingRequest()];
    render(<AdminPanel {...props} locations={[location]} />);
    await userEvent.click(screen.getByText('PLAYERS'));
    expect(screen.getByText('TARGET: STRUCT_42')).toBeInTheDocument();
    await userEvent.click(screen.getByText('APPROVE'));
    expect(props.socketRef.current.emit).toHaveBeenCalledWith('approveEditing', { userId: 'user-99', location });
  });

  it('a bridge asked for goes by its name, and is what APPROVE opens', async () => {
    const props = baseProps();
    const bridges = mapBridges([{ id: 42, points: JSON.stringify([{ x: 0, z: 0 }, { x: 40, z: 0 }]), height: 4, width: 6, ramp_length: 9, pillar_spacing: 12, name: 'Old Span' }], []);
    props.pendingRequests = [{ userId: 'user-99', userName: 'GHOST', bridgeId: 42, locationName: 'OLD NAME' }];
    render(<AdminPanel {...props} bridges={bridges} locations={[{ id: 42, name: 'Bank', shape: 'box' }]} />);
    expect(screen.getByText(`TARGET: ${bridges[0].label}`)).toBeInTheDocument();
    await userEvent.click(screen.getByText('APPROVE'));
    expect(props.socketRef.current.emit).toHaveBeenCalledWith('approveEditing', { userId: 'user-99', bridge: bridges[0] });
  });

  it('for something no longer on the map there is only DENY: approved, nothing would open and nobody else could ask', async () => {
    const props = baseProps();
    props.pendingRequests = [{ userId: 'user-99', userName: 'GHOST', bridgeId: 42, locationName: 'Old Span' }];
    render(<AdminPanel {...props} />);
    expect(screen.getByText('TARGET: Old Span · NO LONGER ON THE MAP')).toBeInTheDocument();
    expect(screen.getByText('APPROVE')).toBeDisabled();
    await userEvent.click(screen.getByText('DENY'));
    expect(props.socketRef.current.emit).toHaveBeenCalledWith('denyEditing', { userId: 'user-99' });
  });

  it('closing the dashboard stops only its own listening: the page still hears who is let in', () => {
    const { socketRef, ...props } = baseProps();
    const { unmount } = render(<AdminPanel {...props} socketRef={socketRef} />);
    unmount();
    const [on, off] = (['on', 'off'] as const).map((way) => vi.mocked(socketRef.current[way]).mock.calls.filter(([event]: unknown[]) => /^editingSt/.test(String(event))));
    expect(off.length).toBeGreaterThan(0);
    for (const [event, fn] of off) expect(on).toContainEqual([event, fn]);
  });

  it('emits denyEditing on DENY click', async () => {
    const props = baseProps();
    props.pendingRequests = [makePendingRequest()];
    render(<AdminPanel {...props} />);
    await userEvent.click(screen.getByText('PLAYERS'));
    await userEvent.click(screen.getByText('DENY'));
    expect(props.socketRef.current.emit).toHaveBeenCalledWith('denyEditing', expect.objectContaining({ userId: 'user-99' }));
  });
});

// ─── map export ───────────────────────────────────────────────────────────────

const exportProps = (over: any = {}) => ({
  ...baseProps(),
  view: 'list',
  onExportPng: vi.fn(),
  onStartRecording: vi.fn(),
  onStopRecording: vi.fn(),
  isRecording: false,
  isExporting: false,
  ...over,
});

/** Export lives on its own admin tab now; select it before touching its controls. */
const openExport = async () => {
  await userEvent.click(screen.getByText('EXPORT'));
};

describe('AdminPanel map export', () => {
  it('offers an EXPORT tab', () => {
    render(<AdminPanel {...exportProps()} />);
    expect(screen.getByText('EXPORT')).toBeInTheDocument();
  });

  it('keeps the controls off the city tab', () => {
    // They used to sit at the bottom of CITY; the tab exists so they no longer do.
    render(<AdminPanel {...exportProps()} />);
    expect(screen.queryByText('EXPORT_PNG')).not.toBeInTheDocument();
  });

  it('shows the controls on the export tab', async () => {
    render(<AdminPanel {...exportProps()} />);
    await openExport();
    expect(screen.getByText('EXPORT_PNG')).toBeInTheDocument();
    expect(screen.getByText('RECORD_MAP')).toBeInTheDocument();
  });

  it('shows nothing on the export tab when no handler is wired', async () => {
    const props = baseProps();
    props.view = 'list';
    render(<AdminPanel {...props} />);
    await userEvent.click(screen.getByText('EXPORT'));
    expect(screen.queryByText('EXPORT_PNG')).not.toBeInTheDocument();
  });

  it('defaults both toggles off so exports never leak hidden geometry', async () => {
    render(<AdminPanel {...exportProps()} />);
    await openExport();
    expect(screen.getByLabelText('INCLUDE_HIDDEN')).not.toBeChecked();
    expect(screen.getByLabelText('INCLUDE_TOKENS')).not.toBeChecked();
  });

  it('exports with both toggles off by default', async () => {
    const props = exportProps();
    render(<AdminPanel {...props} />);
    await openExport();
    await userEvent.click(screen.getByText('EXPORT_PNG'));
    expect(props.onExportPng).toHaveBeenCalledWith(
      expect.objectContaining({ includeHidden: false, includeTokens: false }),
    );
  });

  it('defaults the PNG width to 2048', async () => {
    const props = exportProps();
    render(<AdminPanel {...props} />);
    await openExport();
    await userEvent.click(screen.getByText('EXPORT_PNG'));
    expect(props.onExportPng).toHaveBeenCalledWith(expect.objectContaining({ width: 2048 }));
  });

  it('offers every selectable width', async () => {
    render(<AdminPanel {...exportProps()} />);
    await openExport();
    const select = screen.getByLabelText(/RESOLUTION/) as HTMLSelectElement;
    expect([...select.options].map(o => Number(o.value))).toEqual([1920, 2048, 4096, 8192]);
    // Labelled by the familiar tier, with the pixel width spelled out beside it.
    expect(select.options[0].textContent).toContain('1080P');
    expect(select.options[2].textContent).toContain('4K');
  });

  it('passes the chosen width through to the export', async () => {
    const props = exportProps();
    render(<AdminPanel {...props} />);
    await openExport();
    await userEvent.selectOptions(screen.getByLabelText(/RESOLUTION/), '4096');
    await userEvent.click(screen.getByText('EXPORT_PNG'));
    expect(props.onExportPng).toHaveBeenCalledWith(expect.objectContaining({ width: 4096 }));
  });

  it('passes INCLUDE_HIDDEN through once enabled', async () => {
    const props = exportProps();
    render(<AdminPanel {...props} />);
    await openExport();
    await userEvent.click(screen.getByLabelText('INCLUDE_HIDDEN'));
    await userEvent.click(screen.getByText('EXPORT_PNG'));
    expect(props.onExportPng).toHaveBeenCalledWith(
      expect.objectContaining({ includeHidden: true, includeTokens: false }),
    );
  });

  it('passes INCLUDE_TOKENS through once enabled', async () => {
    const props = exportProps();
    render(<AdminPanel {...props} />);
    await openExport();
    await userEvent.click(screen.getByLabelText('INCLUDE_TOKENS'));
    await userEvent.click(screen.getByText('EXPORT_PNG'));
    expect(props.onExportPng).toHaveBeenCalledWith(
      expect.objectContaining({ includeHidden: false, includeTokens: true }),
    );
  });

  it('passes the toggles to recording as well', async () => {
    const props = exportProps();
    render(<AdminPanel {...props} />);
    await openExport();
    await userEvent.click(screen.getByLabelText('INCLUDE_TOKENS'));
    await userEvent.click(screen.getByText('RECORD_MAP'));
    expect(props.onStartRecording).toHaveBeenCalledWith(
      expect.objectContaining({ includeHidden: false, includeTokens: true }),
    );
  });

  it('swaps RECORD_MAP for STOP_RECORDING while recording', async () => {
    render(<AdminPanel {...exportProps({ isRecording: true })} />);
    await openExport();
    expect(screen.getByText('STOP_RECORDING')).toBeInTheDocument();
    expect(screen.queryByText('RECORD_MAP')).not.toBeInTheDocument();
  });

  it('stops recording on STOP_RECORDING click', async () => {
    const props = exportProps({ isRecording: true });
    render(<AdminPanel {...props} />);
    await openExport();
    await userEvent.click(screen.getByText('STOP_RECORDING'));
    expect(props.onStopRecording).toHaveBeenCalled();
  });

  it('disables PNG export while recording, since both mutate scene visibility', async () => {
    render(<AdminPanel {...exportProps({ isRecording: true })} />);
    await openExport();
    expect(screen.getByText('EXPORT_PNG')).toBeDisabled();
  });

  it('shows a busy label and blocks both actions while exporting', async () => {
    render(<AdminPanel {...exportProps({ isExporting: true })} />);
    await openExport();
    expect(screen.getByText('EXPORTING…')).toBeDisabled();
    expect(screen.getByText('RECORD_MAP')).toBeDisabled();
  });
});

describe('AdminPanel map export grid toggle', () => {
  const openIt = async () => userEvent.click(screen.getByText('EXPORT'));

  it('includes the grid by default', async () => {
    const props = exportProps();
    render(<AdminPanel {...props} />);
    await openIt();
    expect(screen.getByLabelText('INCLUDE_GRID')).toBeChecked();
    await userEvent.click(screen.getByText('EXPORT_PNG'));
    expect(props.onExportPng).toHaveBeenCalledWith(expect.objectContaining({ includeGrid: true }));
  });

  it('drops the grid when unchecked', async () => {
    const props = exportProps();
    render(<AdminPanel {...props} />);
    await openIt();
    await userEvent.click(screen.getByLabelText('INCLUDE_GRID'));
    await userEvent.click(screen.getByText('EXPORT_PNG'));
    expect(props.onExportPng).toHaveBeenCalledWith(expect.objectContaining({ includeGrid: false }));
  });

  it('carries the grid choice into recording too', async () => {
    const props = exportProps();
    render(<AdminPanel {...props} />);
    await openIt();
    await userEvent.click(screen.getByLabelText('INCLUDE_GRID'));
    await userEvent.click(screen.getByText('RECORD_MAP'));
    expect(props.onStartRecording).toHaveBeenCalledWith(expect.objectContaining({ includeGrid: false }));
  });
});

describe('AdminPanel recording countdown', () => {
  const openIt = async () => userEvent.click(screen.getByText('EXPORT'));

  it('shows nothing while idle', async () => {
    render(<AdminPanel {...exportProps({ isRecording: false })} />);
    await openIt();
    expect(screen.queryByText('● REC')).not.toBeInTheDocument();
  });

  it('shows a REC indicator and the seconds left while recording', async () => {
    // Recording no longer moves the camera, so this is the only sign it is running.
    render(<AdminPanel {...exportProps({ isRecording: true, recordSecondsLeft: 7 })} />);
    await openIt();
    expect(screen.getByText('● REC')).toBeInTheDocument();
    expect(screen.getByText('7s REMAINING')).toBeInTheDocument();
  });

  it('counts down as the capture runs', async () => {
    const { rerender } = render(<AdminPanel {...exportProps({ isRecording: true, recordSecondsLeft: 9 })} />);
    await openIt();
    expect(screen.getByText('9s REMAINING')).toBeInTheDocument();
    rerender(<AdminPanel {...exportProps({ isRecording: true, recordSecondsLeft: 3 })} />);
    expect(screen.getByText('3s REMAINING')).toBeInTheDocument();
  });

  it('reaches zero without going negative', async () => {
    render(<AdminPanel {...exportProps({ isRecording: true, recordSecondsLeft: 0 })} />);
    await openIt();
    expect(screen.getByText('0s REMAINING')).toBeInTheDocument();
  });
});

// ─── draw_water undo ──────────────────────────────────────────────────────────

describe('AdminPanel draw_water DRAWING_MODE', () => {
  const props = (more = {}) => ({ ...baseProps(), view: 'draw_water', waterTrail: [], setWaterTrail: vi.fn(), waterSmooth: false, setWaterSmooth: vi.fn(), fetchWaterBodies: vi.fn(), ...more });
  const pressed = () => ['SMOOTH', 'AS_DRAWN'].map(name => screen.getByRole('button', { name }).getAttribute('aria-pressed'));

  it('shows which one is picked, SMOOTH first, and changes it', async () => {
    const p = props();
    const { rerender } = render(<AdminPanel {...p} />);
    expect(within(screen.getByRole('group', { name: 'DRAWING_MODE' })).getAllByRole('button').map(b => b.textContent)).toEqual(['SMOOTH', 'AS_DRAWN']);
    expect(pressed()).toEqual(['false', 'true']);
    await userEvent.click(screen.getByRole('button', { name: 'SMOOTH' }));
    expect(p.setWaterSmooth).toHaveBeenLastCalledWith(true);
    rerender(<AdminPanel {...p} waterSmooth />);
    expect(pressed()).toEqual(['true', 'false']);
    await userEvent.click(screen.getByRole('button', { name: 'AS_DRAWN' }));
    expect(p.setWaterSmooth).toHaveBeenLastCalledWith(false);
  });
});

describe('AdminPanel draw_water undo', () => {
  const waterProps = (): any => ({
    ...baseProps(),
    view: 'draw_water',
    waterTrail: [],
    setWaterTrail: vi.fn(),
    fetchWaterBodies: vi.fn(),
  });

  it('offers UNDO alongside the drawing controls', () => {
    render(<AdminPanel {...waterProps()} />);
    expect(screen.getByText('⟲ UNDO')).toBeInTheDocument();
  });

  it('says it is saved when the button is let go, and has no buttons for what is already done (2026-12-27)', () => {
    render(<AdminPanel {...waterProps()} />);
    expect(screen.getByText('SAVED WHEN YOU LET GO')).toBeInTheDocument();
    for (const gone of ['SAVE_WATER_BODY', 'CLEAR_DRAWING']) expect(screen.queryByText(gone)).toBeNull();
  });

  it('posts to the same undo endpoint as the main admin header', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ type: 'water_create' }) } as Response),
    );
    vi.stubGlobal('fetch', fetchMock);

    const props = waterProps();
    render(<AdminPanel {...props} />);
    await userEvent.click(screen.getByText('⟲ UNDO'));

    expect(fetchMock).toHaveBeenCalledWith('/api/undo', expect.objectContaining({ method: 'POST' }));
    vi.unstubAllGlobals();
  });

  it('refreshes water when the undone action created one', async () => {
    vi.stubGlobal('fetch', vi.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ type: 'water_create' }) } as Response),
    ));

    const props = waterProps();
    render(<AdminPanel {...props} />);
    await userEvent.click(screen.getByText('⟲ UNDO'));

    expect(props.fetchWaterBodies).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe('AdminPanel export options', () => {
  const openIt = async () => userEvent.click(screen.getByText('EXPORT'));

  it('offers the record-length choices', async () => {
    render(<AdminPanel {...exportProps()} />);
    await openIt();
    const select = screen.getByLabelText(/RECORD_LENGTH/) as HTMLSelectElement;
    expect([...select.options].map(o => Number(o.value))).toEqual([5, 10, 30]);
  });

  it('defaults the record length to 10s', async () => {
    const props = exportProps();
    render(<AdminPanel {...props} />);
    await openIt();
    await userEvent.click(screen.getByText('RECORD_MAP'));
    expect(props.onStartRecording).toHaveBeenCalledWith(
      expect.objectContaining({ durationSeconds: 10 }),
    );
  });

  it('passes the chosen record length through', async () => {
    const props = exportProps();
    render(<AdminPanel {...props} />);
    await openIt();
    await userEvent.selectOptions(screen.getByLabelText(/RECORD_LENGTH/), '30');
    await userEvent.click(screen.getByText('RECORD_MAP'));
    expect(props.onStartRecording).toHaveBeenCalledWith(
      expect.objectContaining({ durationSeconds: 30 }),
    );
  });

  it('locks the record length while a capture runs', async () => {
    render(<AdminPanel {...exportProps({ isRecording: true })} />);
    await openIt();
    expect(screen.getByLabelText(/RECORD_LENGTH/)).toBeDisabled();
  });

  it('defaults transparency off, so exports keep the themed background', async () => {
    const props = exportProps();
    render(<AdminPanel {...props} />);
    await openIt();
    expect(screen.getByLabelText('TRANSPARENT_BG')).not.toBeChecked();
    await userEvent.click(screen.getByText('EXPORT_PNG'));
    expect(props.onExportPng).toHaveBeenCalledWith(
      expect.objectContaining({ transparent: false }),
    );
  });

  it('passes transparency through when enabled', async () => {
    const props = exportProps();
    render(<AdminPanel {...props} />);
    await openIt();
    await userEvent.click(screen.getByLabelText('TRANSPARENT_BG'));
    await userEvent.click(screen.getByText('EXPORT_PNG'));
    expect(props.onExportPng).toHaveBeenCalledWith(
      expect.objectContaining({ transparent: true }),
    );
  });

  it('does not offer transparency to the video path, which has no usable alpha', async () => {
    const props = exportProps();
    render(<AdminPanel {...props} />);
    await openIt();
    await userEvent.click(screen.getByLabelText('TRANSPARENT_BG'));
    await userEvent.click(screen.getByText('RECORD_MAP'));
    expect(props.onStartRecording.mock.calls[0][0]).not.toHaveProperty('transparent');
  });

  it('passes the live map name so the file is named after it', async () => {
    const props = exportProps();
    props.globalSettings = { active_map_name: 'NIGHT_CITY' };
    render(<AdminPanel {...props} />);
    await openIt();
    await userEvent.click(screen.getByText('EXPORT_PNG'));
    expect(props.onExportPng).toHaveBeenCalledWith(
      expect.objectContaining({ mapName: 'NIGHT_CITY' }),
    );
  });

  it('refreshes settings on entry, since a map may have been loaded mid-session', async () => {
    const props = exportProps();
    render(<AdminPanel {...props} />);
    await openIt();
    expect(props.fetchGlobalSettings).toHaveBeenCalled();
  });
});

describe('AdminPanel export tab help text', () => {
  const openIt = async () => userEvent.click(screen.getByText('EXPORT'));

  it('explains what the tab does', async () => {
    render(<AdminPanel {...exportProps()} />);
    await openIt();
    expect(screen.getByText(/Renders the city as a top-down image or video/)).toBeInTheDocument();
  });

  it('disambiguates from CITY_DATA_BASE, which is what "export" most reads as', async () => {
    render(<AdminPanel {...exportProps()} />);
    await openIt();
    expect(screen.getByText(/does not save or back up your map/)).toBeInTheDocument();
    expect(screen.getByText(/CITY_DATA_BASE/)).toBeInTheDocument();
  });

  it('shows the guidance even when no export handler is wired', async () => {
    // The tab should never look empty and unexplained.
    const props = baseProps();
    props.view = 'list';
    render(<AdminPanel {...props} />);
    await userEvent.click(screen.getByText('EXPORT'));
    expect(screen.getByText(/Renders the city as a top-down image or video/)).toBeInTheDocument();
  });
});

// ─── city generator bounds mode ───────────────────────────────────────────────

/** CITY_GENERATOR's pages, the choices of one setting, and what its cog opens. */
const page = (name: string) => userEvent.click(screen.getByRole('tab', { name }));
const setting = (name: string) => within(screen.getByRole('group', { name }));
const set = (name: string, to: string) => userEvent.click(setting(name).getByRole('button', { name: to }));
const isSet = (name: string) => setting(name).getAllByRole('button', { pressed: true }).map(b => b.textContent).join();
const cog = (name: string) => screen.getByRole('button', { name: 'Details of ' + name });
const details = (name: string) => userEvent.click(cog(name));

describe('AdminPanel city generator bounds mode', () => {
  const genProps = (over: any = {}): any => ({
    ...baseProps(),
    view: 'city_gen',
    citySectionType: 'MIXED',
    setCitySectionType: vi.fn(),
    overpassDensity: 'normal',
    setOverpassDensity: vi.fn(),
    cityGenDrawMode: 'rect',
    setCityGenDrawMode: vi.fn(),
    genBoundaryTrail: [],
    setGenBoundaryTrail: vi.fn(),
    waterBodies: [],
    ...over,
  });

  it('offers both bounds modes', () => {
    render(<AdminPanel {...genProps()} />);
    expect(screen.getByText('DRAG_RECT')).toBeInTheDocument();
    expect(screen.getByText('DRAW_AREA')).toBeInTheDocument();
  });

  it('prompts to drag while in rectangle mode', () => {
    render(<AdminPanel {...genProps()} />);
    expect(screen.getByText(/drag on the map/)).toBeInTheDocument();
  });

  it('prompts to trace while in draw mode', () => {
    render(<AdminPanel {...genProps({ cityGenDrawMode: 'draw' })} />);
    expect(screen.getByText(/draw the area on the map/)).toBeInTheDocument();
  });

  it('reports the traced point count once a boundary exists', () => {
    const trail = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }, { x: 0, z: 10 }];
    render(<AdminPanel {...genProps({ cityGenDrawMode: 'draw', genBoundaryTrail: trail })} />);
    expect(screen.getByText('4 POINTS DRAWN')).toBeInTheDocument();
  });

  it('retains the rectangle when switching to draw', async () => {
    const props = genProps();
    render(<AdminPanel {...props} />);
    await userEvent.click(screen.getByText('DRAW_AREA'));
    expect(props.setCityGenDrawMode).toHaveBeenCalledWith('draw');
    expect(props.setRoadSelectionBounds).not.toHaveBeenCalled();
  });

  it('retains the traced boundary when switching back to rectangle', async () => {
    const props = genProps({ cityGenDrawMode: 'draw' });
    render(<AdminPanel {...props} />);
    await userEvent.click(screen.getByText('DRAG_RECT'));
    expect(props.setCityGenDrawMode).toHaveBeenCalledWith('rect');
    expect(props.setGenBoundaryTrail).not.toHaveBeenCalled();
  });

  it('offers to clear a traced boundary', async () => {
    const trail = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }];
    const props = genProps({ cityGenDrawMode: 'draw', genBoundaryTrail: trail });
    render(<AdminPanel {...props} />);
    await userEvent.click(screen.getByText('CLEAR_BOUNDARY'));
    expect(props.setGenBoundaryTrail).toHaveBeenCalledWith([]);
  });
});

describe('AdminPanel layout selector', () => {
  const genProps = (over: any = {}): any => ({
    ...baseProps(),
    view: 'city_gen',
    citySectionType: 'MIXED',
    setCitySectionType: vi.fn(),
    overpassDensity: 'normal',
    setOverpassDensity: vi.fn(),
    cityGenDrawMode: 'rect',
    setCityGenDrawMode: vi.fn(),
    genBoundaryTrail: [],
    setGenBoundaryTrail: vi.fn(),
    cityLayout: 'BSP',
    setCityLayout: vi.fn(),
    waterBodies: [],
    ...over,
  });

  it('offers every layout', () => {
    render(<AdminPanel {...genProps()} />);
    const select = screen.getByLabelText('LAYOUT') as HTMLSelectElement;
    expect([...select.options].map(o => o.value)).toEqual(['METROPOLIS', 'BSP', 'GRID', 'SUPERBLOCK', 'RING', 'VORONOI', 'PERIMETER']);
  });

  it('has the new generator first, under 2.0, and the original street plans under Legacy', async () => {
    const props = genProps();
    render(<AdminPanel {...props} />);
    const select = screen.getByLabelText('LAYOUT') as HTMLSelectElement;
    const groups = [...select.querySelectorAll('optgroup')];
    expect(groups.map(g => g.label)).toEqual(['2.0', 'Legacy']);
    expect([...groups[1].querySelectorAll('option')].map(o => o.value))
      .toEqual(['BSP', 'GRID', 'SUPERBLOCK', 'RING', 'VORONOI', 'PERIMETER']);
    expect([...groups[0].querySelectorAll('option')].map(o => o.value)).toEqual(['METROPOLIS']);
    await userEvent.selectOptions(select, 'METROPOLIS');
    expect(props.setCityLayout).toHaveBeenCalledWith('METROPOLIS');
  });

  it('starts on METROPOLIS, the only one marked as the default', () => {
    render(<AdminPanel {...genProps({ cityLayout: undefined })} />);
    const select = screen.getByLabelText('LAYOUT') as HTMLSelectElement;
    expect(select.value).toBe('METROPOLIS');
    expect([...select.options].filter(o => /DEFAULT/.test(o.textContent!)).map(o => o.value)).toEqual(['METROPOLIS']);
  });

  it('describes what each layout produces rather than naming the algorithm', () => {
    render(<AdminPanel {...genProps()} />);
    const select = screen.getByLabelText('LAYOUT') as HTMLSelectElement;
    expect(select.options[2].textContent).toMatch(/SQUARE BLOCKS/);
    expect(select.options[3].textContent).toMatch(/TOWER IN PARK/);
    expect(select.options[4].textContent).toMatch(/BELTWAYS AND SPOKES/);
  });

  it('reports a layout change', async () => {
    const props = genProps();
    render(<AdminPanel {...props} />);
    await userEvent.selectOptions(screen.getByLabelText('LAYOUT'), 'GRID');
    expect(props.setCityLayout).toHaveBeenCalledWith('GRID');
  });
});

async function runCityAction(label: 'GENERATE_CITY_GRID' | 'REGENERATE') {
  const button = screen.getByText(label);
  await userEvent.click(button);
  await waitFor(() => expect(button).toBeEnabled());
}

describe('AdminPanel stays on the generator after generating', () => {
  const genProps = (over: any = {}): any => ({
    ...baseProps(),
    view: 'city_gen',
    citySectionType: 'MIXED',
    setCitySectionType: vi.fn(),
    overpassDensity: 'normal',
    setOverpassDensity: vi.fn(),
    cityGenDrawMode: 'rect',
    setCityGenDrawMode: vi.fn(),
    genBoundaryTrail: [],
    setGenBoundaryTrail: vi.fn(),
    cityLayout: 'BSP',
    setCityLayout: vi.fn(),
    roadSelectionBounds: { min: { x: -50, z: -50 }, max: { x: 50, z: 50 } },
    waterBodies: [],
    locations: [],
    roads: [],
    refreshOverpasses: vi.fn(),
    ...over,
  });

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as Response),
    ));
  });

  it('resizes around the selected center and keeps each mode independent', async () => {
    const props = genProps();
    const trail = [{ x: 1, z: 1 }, { x: 50, z: 1 }, { x: 1, z: 50 }];
    function Editor() {
      const [bounds, setBounds] = React.useState({ min: { x: -20, z: 100 }, max: { x: 100, z: 300 } });
      const [mode, setMode] = React.useState('rect');
      return <AdminPanel {...props} roadSelectionBounds={bounds} setRoadSelectionBounds={setBounds}
        genBoundaryTrail={trail} cityGenDrawMode={mode} setCityGenDrawMode={setMode} />;
    }
    render(<Editor />);
    const width = screen.getByLabelText('WIDTH');
    expect(width).toHaveValue(120);
    fireEvent.change(width, { target: { value: '10001' } });
    expect(width).toBeInvalid();
    fireEvent.blur(width);
    expect(width).toHaveValue(120);
    fireEvent.change(width, { target: { value: '260' } });
    fireEvent.change(screen.getByLabelText('DEPTH'), { target: { value: '150' } });
    await userEvent.click(screen.getByText('DRAW_AREA'));
    expect(screen.queryByLabelText('WIDTH')).toBeNull();
    expect(screen.getByText('3 POINTS DRAWN')).toBeInTheDocument();
    await runCityAction('REGENERATE');
    const purges = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith('purge-region'))
      .map(([, init]) => JSON.parse(String(init?.body)));
    expect(purges()).toEqual([{ polygon: trail }]);
    await userEvent.click(screen.getByText('DRAG_RECT'));
    expect(screen.getByLabelText('WIDTH')).toHaveValue(260);
    expect(screen.getByLabelText('DEPTH')).toHaveValue(150);
    await runCityAction('REGENERATE');
    expect(purges()[1]).toEqual({ bounds: { min: { x: -90, y: 0, z: 125 }, max: { x: 170, y: 0, z: 275 } } });
    vi.unstubAllGlobals();
  });

  it.each([['METROPOLIS', true], ['GRID', false]] as const)('clears all that a crossed line goes around for %s: %s', async (cityLayout, whole) => {
    // On past the start, and in over the line.
    const trail = [[0, 0], [60, 0], [60, 60], [0, 60], [0, -10], [30, -10], [30, 25], [-10, 25]].map(([x, z]) => ({ x, z }));
    render(<AdminPanel {...genProps({ cityLayout, cityGenDrawMode: 'draw', genBoundaryTrail: trail })} />);
    await runCityAction('REGENERATE');
    const [{ polygon }] = vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith('purge-region')).map(([, init]) => JSON.parse(String(init?.body)));
    // The corner that was gone around twice. The older layouts take the line as it was drawn.
    expect(pointInPolygon({ points: polygon }, 15, 15)).toBe(whole);
    expect(pointInPolygon({ points: polygon }, 50, 50)).toBe(true);
    if (!whole) expect(polygon).toEqual(trail);
  });

  it.each([['rect', 'made'], ['draw', 'made'], ['rect', 'failed']])('lets the map go once a city is started, area kept (%s, %s)', async (cityGenDrawMode, how) => {
    if (how === 'failed') vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => [] })));
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const genBoundaryTrail = [{ x: 0, z: 0 }, { x: 80, z: 0 }, { x: 80, z: 80 }];
    const props = genProps({ cityGenDrawMode, genBoundaryTrail, setLookingAround: vi.fn() });
    render(<AdminPanel {...props} />);
    expect(props.setLookingAround).not.toHaveBeenCalled();
    await runCityAction('GENERATE_CITY_GRID');
    if (how === 'failed') expect(screen.getByRole('alert', { name: 'City generation' })).toBeInTheDocument();
    expect(new Set(vi.mocked(props.setLookingAround).mock.calls.map(([on]: boolean[]) => on))).toEqual(new Set([true]));
    expect(props.setRoadSelectionBounds).not.toHaveBeenCalled();
    expect(props.setGenBoundaryTrail).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('keeps picking when nothing was made: no area yet, or REGENERATE called off', async () => {
    const setLookingAround = vi.fn();
    const { unmount } = render(<AdminPanel {...genProps({ roadSelectionBounds: null, setLookingAround })} />);
    await runCityAction('GENERATE_CITY_GRID');
    unmount();
    vi.stubGlobal('confirm', vi.fn(() => false));
    const standing = { id: 1, name: '', x: 0, z: 0, width: 5, depth: 5, height: 5, shape: 'box', temp_block_id: 'gen_1', generated: 1 };
    render(<AdminPanel {...genProps({ locations: [standing], setLookingAround })} />);
    await runCityAction('REGENERATE');
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(setLookingAround).not.toHaveBeenCalled();
  });

  it('goes between looking around and picking another area with one button, off until there is an area', async () => {
    const setLookingAround = vi.fn();
    const { rerender } = render(<AdminPanel {...genProps({ roadSelectionBounds: null, setLookingAround })} />);
    expect(screen.getByRole('button', { name: 'LOOK_AROUND' })).toBeDisabled();
    rerender(<AdminPanel {...genProps({ setLookingAround })} />);
    await userEvent.click(screen.getByRole('button', { name: 'LOOK_AROUND' }));
    expect(setLookingAround).toHaveBeenLastCalledWith(true);
    rerender(<AdminPanel {...genProps({ lookingAround: true, setLookingAround })} />);
    expect(screen.queryByRole('button', { name: 'LOOK_AROUND' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'NEW_AREA' }));
    expect(setLookingAround).toHaveBeenLastCalledWith(false);
  });

  it.each(['DRAG_RECT', 'DRAW_AREA', 'CLEAR_BOUNDARY'])('%s goes back to picking', async (name) => {
    const setLookingAround = vi.fn();
    const genBoundaryTrail = [{ x: 0, z: 0 }, { x: 80, z: 0 }, { x: 80, z: 80 }];
    render(<AdminPanel {...genProps({ cityGenDrawMode: 'draw', genBoundaryTrail, lookingAround: true, setLookingAround })} />);
    await userEvent.click(screen.getByText(name));
    expect(setLookingAround).toHaveBeenCalledWith(false);
  });

  it('opens on picking an area, wherever it was left', async () => {
    const setLookingAround = vi.fn(), setView = vi.fn();
    render(<AdminPanel {...genProps({ view: 'list', setView, setLookingAround, lookingAround: true })} />);
    await userEvent.click(screen.getByText('+ CITY_GEN'));
    expect(setView).toHaveBeenCalledWith('city_gen');
    expect(setLookingAround).toHaveBeenCalledWith(false);
  });

  it('prevents overlapping generation and regeneration until the save finishes', async () => {
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    vi.stubGlobal('fetch', vi.fn(async () => {
      await pending;
      return { ok: true, json: async () => [] };
    }));
    render(<AdminPanel {...genProps()} />);
    const generate = screen.getByText('GENERATE_CITY_GRID');
    const replace = screen.getByText('REGENERATE');
    await userEvent.click(generate);
    expect(generate).toBeDisabled();
    expect(replace).toBeDisabled();
    expect(await screen.findByText('✓ Generate city')).toBeVisible();
    expect(screen.getByText(/^… Save/)).toBeVisible();
    expect(screen.queryByText(/Save water|Clear generated area/)).toBeNull();
    release();
    await waitFor(() => expect(generate).toBeEnabled());
    expect(replace).toBeEnabled();
    // What it did is told by the notice and RESULT.
    expect(screen.queryByText(/^[✓…] /)).toBeNull();
  });

  it('names all that one press saves as one change, and each press as another', async () => {
    // Every building with its number, as the server answers, so that the parts standing on them are saved too.
    let id = 0;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => ({
      ok: true, json: async () => (init?.method === 'POST' && url === '/api/locations'
        ? { data: JSON.parse(String(init.body)).map((row: object) => ({ ...row, id: ++id })) } : []),
    })));
    const saves = () => vi.mocked(fetch).mock.calls.filter(([, init]) => init?.method === 'POST')
      .map(([url, init]) => [String(url), (init!.headers as Record<string, string>)['X-Change']]);
    render(<AdminPanel {...genProps({ cityLayout: 'METROPOLIS', citySeed: '731', cityWater: 'RIVER', roadSelectionBounds: { min: { x: -150, z: -150 }, max: { x: 150, z: 150 } } })} />);
    await runCityAction('REGENERATE');
    const first = saves();
    expect(new Set(first.map(([url]) => url))).toEqual(new Set(['/api/locations/purge-region', '/api/water', '/api/roads', '/api/overpasses', '/api/locations']));
    expect(vi.mocked(fetch).mock.calls.some(([, init]) => String(init?.body).includes('"parent_id":'))).toBe(true);
    const names = new Set(first.map(([, name]) => name));
    expect([...names]).toEqual([expect.stringMatching(/^[\w-]{6,64}$/)]);
    await runCityAction('REGENERATE');
    const second = new Set(saves().slice(first.length).map(([, name]) => name));
    expect(second.size).toBe(1);
    expect([...second][0]).not.toBe([...names][0]);
  });

  it('UNDO waits while a city is being saved, and while one is being taken back', async () => {
    let release!: () => void;
    let pending = new Promise<void>(resolve => { release = resolve; });
    vi.stubGlobal('fetch', vi.fn(async () => { await pending; return { ok: true, json: async () => [] }; }));
    render(<AdminPanel {...genProps()} />);
    const undo = screen.getByText('⟲ UNDO');
    await userEvent.click(screen.getByText('GENERATE_CITY_GRID'));
    expect(undo).toBeDisabled();
    release();
    await waitFor(() => expect(undo).toBeEnabled());
    pending = new Promise<void>(resolve => { release = resolve; });
    await userEvent.click(undo);
    expect(undo).toBeDisabled();
    release();
    await waitFor(() => expect(undo).toBeEnabled());
  });

  it.each([
    ['says why the server would not', async () => ({ ok: false, status: 409, json: async () => ({ error: "The last change can't be undone" }) }), "The last change can't be undone"],
    ['says so when the server is not there', async () => { throw new Error('offline'); }, 'UNDO_FAILED'],
  ])('UNDO %s, and can be pressed again', async (_what, answer, says) => {
    vi.stubGlobal('fetch', vi.fn(answer));
    render(<AdminPanel {...genProps()} />);
    await userEvent.click(screen.getByText('⟲ UNDO'));
    expect(await screen.findByText(says)).toBeVisible();
    expect(screen.getByText('⟲ UNDO')).toBeEnabled();
  });

  it('keeps a failed purge visible until a new run', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({ ok: false, status: 503 } as Response);
    render(<AdminPanel {...genProps()} />);
    await runCityAction('REGENERATE');
    expect(screen.getByText('FAILED · Clear generated area — Purge failed: 503')).toBeVisible();
    expect(screen.queryByText(/✓ Generate city/)).toBeNull();
    await runCityAction('GENERATE_CITY_GRID');
    expect(screen.queryByText(/Clear generated area/)).toBeNull();
    expect(screen.queryByRole('alert', { name: 'City generation' })).toBeNull();
  });

  it('keeps parking choices that are paused, says when changes are pending, and gives the garage court back', async () => {
    render(<AdminPanel {...genProps({ cityLayout: 'METROPOLIS' })} />);
    await page('BLOCKS');
    await set('PARKING', 'ON');
    await set('OPEN_COURTS', 'ON');
    await runCityAction('GENERATE_CITY_GRID');
    expect(await screen.findByText(/CITY GENERATED:/)).toBeInTheDocument();
    expect(screen.queryByText(/CHANGES PENDING/)).toBeNull();
    await page('BLOCKS');
    await details('PARKING');
    const tick = (name: string) => screen.getByLabelText(name);
    await userEvent.click(tick('GARAGES'));
    expect(screen.getByText(/CHANGES PENDING/)).toBeInTheDocument();
    await details('OPEN_COURTS');
    expect(tick('GARAGE COURT')).toBeDisabled();
    expect(tick('GARAGE COURT')).not.toBeChecked();
    expect(screen.getByText('GARAGE COURT needs PARKING with GARAGES.')).toBeInTheDocument();
    await details('PARKING');
    await set('ALLEYS', 'OFF');
    expect(tick('ALLEY PARKING')).toBeDisabled();
    expect(tick('ALLEY PARKING')).not.toBeChecked();
    expect(screen.getByText('ALLEY PARKING needs ALLEYS.')).toBeInTheDocument();
    expect(tick('STREET LOTS')).toBeChecked();
    await set('ALLEYS', 'ON');
    expect(tick('ALLEY PARKING')).toBeChecked();
    expect(screen.queryByText('ALLEY PARKING needs ALLEYS.')).toBeNull();
    const density = () => screen.queryByRole('slider', { name: /STREET LOT/ });
    fireEvent.change(density()!, { target: { value: '45' } });
    await userEvent.click(tick('STREET LOTS'));
    expect(density()).toBeNull();
    await userEvent.click(tick('ALLEY PARKING'));
    expect(screen.getByText('NOTHING PICKED: NO PARKING IS MADE')).toBeInTheDocument();
    await userEvent.click(tick('GARAGES'));
    await userEvent.click(tick('STREET LOTS'));
    expect(density()).toHaveValue('45');
    await details('OPEN_COURTS');
    expect(tick('GARAGE COURT')).toBeEnabled();
    expect(tick('GARAGE COURT')).toBeChecked();
    vi.unstubAllGlobals();
  });

  it('keeps garage density independent of street lots and Garage Court', async () => {
    render(<AdminPanel {...genProps({ cityLayout: 'METROPOLIS' })} />);
    await page('BLOCKS');
    await set('PARKING', 'ON');
    await set('OPEN_COURTS', 'ON');
    await runCityAction('GENERATE_CITY_GRID');
    expect(await screen.findByText(/CITY GENERATED:/)).toBeInTheDocument();
    await page('BLOCKS');
    await details('PARKING');
    const slider = () => screen.getByRole('slider', { name: /GARAGE DENSITY/ });
    expect(slider()).toHaveValue('25');
    fireEvent.change(slider(), { target: { value: '0' } });
    expect(screen.getByText('GARAGE DENSITY · 0%')).toBeInTheDocument();
    expect(screen.getByText(/CHANGES PENDING/)).toBeInTheDocument();
    expect(screen.getByText('STREET 80% · ALLEYS · GARAGE COURT')).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: /STREET LOT/ })).toHaveValue('80');
    const toggle = screen.getByLabelText('GARAGES');
    await userEvent.click(toggle);
    expect(screen.queryByRole('slider', { name: /GARAGE DENSITY/ })).toBeNull();
    await userEvent.click(toggle);
    expect(slider()).toHaveValue('0');
    fireEvent.change(slider(), { target: { value: '100' } });
    await set('PARKING', 'OFF');
    expect(screen.queryByRole('button', { name: 'Details of PARKING' })).toBeNull();
    expect(screen.queryByRole('slider')).toBeNull();
    await set('PARKING', 'ON');
    expect(slider()).toHaveValue('100');
    expect(screen.getByText('STREET 80% · ALLEYS · GARAGES 100% · GARAGE COURT')).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('goes from the page a city was made on to RESULT by itself, and back there once it is undone', async () => {
    render(<AdminPanel {...genProps({ cityLayout: 'METROPOLIS', citySeed: '731', roadSelectionBounds: { min: { x: -150, z: -150 }, max: { x: 150, z: 150 } } })} />);
    const tab = (name: string) => screen.getByRole('tab', { name });
    expect(tab('PLAN')).toHaveAttribute('aria-selected', 'true');
    expect(tab('RESULT')).toBeDisabled();
    await page('STREETS');
    await runCityAction('GENERATE_CITY_GRID');
    expect(tab('RESULT')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/^Seed 731\. Click a line/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^\d+ Alleys( LOCATE)?$/ })).toBeInTheDocument();
    await page('PLAN');
    await page('RESULT');
    expect(screen.getByText(/^Seed 731/)).toBeInTheDocument();
    await userEvent.click(screen.getByText('⟲ UNDO'));
    await waitFor(() => expect(tab('PLAN')).toHaveAttribute('aria-selected', 'true'));
    expect(tab('RESULT')).toBeDisabled();
    vi.unstubAllGlobals();
  });

  it('stays on RESULT while the city is made again, and not when that fails', async () => {
    render(<AdminPanel {...genProps({ cityLayout: 'METROPOLIS', citySeed: '731' })} />);
    await runCityAction('GENERATE_CITY_GRID');
    const tab = (name: string) => screen.getByRole('tab', { name });
    let refuse!: () => void;
    const pending = new Promise<void>(resolve => { refuse = resolve; });
    vi.stubGlobal('fetch', vi.fn(async () => { await pending; return { ok: false, status: 503, json: async () => [] }; }));
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    await userEvent.click(screen.getByText('REGENERATE'));
    expect(tab('RESULT')).toHaveAttribute('aria-selected', 'true');
    expect(tab('RESULT')).toBeEnabled();
    expect(screen.getByText('Being made.')).toBeInTheDocument();
    refuse();
    expect(await screen.findByText(/^FAILED · /)).toBeVisible();
    expect(tab('PLAN')).toHaveAttribute('aria-selected', 'true');
    errors.mockRestore();
    vi.unstubAllGlobals();
  });

  it('starts with neighborhoods, sends a city whose streets lean, and a straight one with OFF', async () => {
    const sent: Record<string, any[]> = {};
    vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && init.body) (sent[url] ??= []).push(JSON.parse(String(init.body)));
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as Response);
    }));
    const setCityNeighborhoods = vi.fn();
    const props = genProps({ cityLayout: 'METROPOLIS', citySeed: '11', cityWater: 'NONE', setCityNeighborhoods, roadSelectionBounds: { min: { x: -160, z: -150 }, max: { x: 160, z: 150 } } });
    const { rerender } = render(<AdminPanel {...props} />);
    await page('STREETS');
    expect(isSet('NEIGHBORHOODS')).toBe('NORMAL');
    await set('NEIGHBORHOODS', 'FEW');
    expect(setCityNeighborhoods).toHaveBeenCalledWith('few');
    // Streets that run neither straight across nor straight up, as a share of them all.
    const highways: boolean[] = [];
    const leaning = async () => {
      for (const url of Object.keys(sent)) delete sent[url];
      await runCityAction('GENERATE_CITY_GRID');
      const said = (await screen.findByText(/CITY GENERATED:/)).textContent!;
      await userEvent.click(screen.getByText('ACKNOWLEDGE'));
      highways.push(/ 1 HIGHWAY/.test(said));
      const roads = sent['/api/roads'].flat();
      return roads.filter((r: any) => Math.abs(r.x1 - r.x2) > 1 && Math.abs(r.z1 - r.z2) > 1).length / roads.length;
    };
    expect(await leaning()).toBeGreaterThan(.4);
    expect(screen.queryByText(/CHANGES PENDING/)).toBeNull();
    rerender(<AdminPanel {...props} cityNeighborhoods="off" />);
    expect(screen.getByText(/CHANGES PENDING/)).toBeInTheDocument();
    await page('STREETS');
    await set('OVERPASSES', 'OFF');
    expect(await leaning()).toBeLessThan(.2);
    // The first had its highway, and the second was made without.
    expect(highways).toEqual([true, false]);
    vi.unstubAllGlobals();
  });

  it('gives the highway ramps in the shapes that are ticked, and RESULT says where they are', async () => {
    const saved: { points: string }[] = [], onLocateCity = vi.fn();
    vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'POST' && url === '/api/overpasses') saved.push(...[JSON.parse(String(init.body))].flat());
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as Response);
    }));
    const props = genProps({ cityLayout: 'METROPOLIS', citySeed: '34', cityWater: 'NONE', cityNeighborhoods: 'off', onLocateCity, roadSelectionBounds: { min: { x: -350, z: -280 }, max: { x: 350, z: 280 } } });
    render(<AdminPanel {...props} />);
    const shapes = () => [...new Set(saved.map(o => { const points = typeof o.points === 'string' ? JSON.parse(o.points) : o.points; return points[0].shape?.name; }))].filter(Boolean);
    const generate = async () => {
      saved.length = 0;
      await runCityAction('GENERATE_CITY_GRID');
      await screen.findByText(/CITY GENERATED:.* 1 HIGHWAY/);
      await userEvent.click(screen.getByText('ACKNOWLEDGE'));
    };
    await page('STREETS');
    expect(setting('OVERPASSES').getByText('RAMPS: ALL 5 SHAPES')).toBeInTheDocument();
    await generate();
    expect(shapes().length).toBeGreaterThan(0);
    await page('STREETS');
    await details('OVERPASSES');
    for (const box of screen.getAllByRole('checkbox')) if (!/^CLOVERLEAF/.test(box.closest('label')!.textContent!)) await userEvent.click(box);
    expect(setting('OVERPASSES').getByText('RAMPS: CLOVERLEAF')).toBeInTheDocument();
    expect(screen.getByText(/CHANGES PENDING/)).toBeInTheDocument();
    await generate();
    expect(shapes()).toEqual(['CLOVERLEAF']);
    await page('RESULT');
    await userEvent.click(screen.getByRole('button', { name: /Cloverleaf/ }));
    expect(onLocateCity).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Trumpet/)).toBeNull();
    vi.unstubAllGlobals();
  });

  it('has bridges and overpasses each on their own, and says which of them a city got', async () => {
    const props = genProps({ cityLayout: 'METROPOLIS', citySeed: '731', cityWater: 'NONE', cityNeighborhoods: 'off',
      roadSelectionBounds: { min: { x: -210, z: -180 }, max: { x: 210, z: 180 } } });
    const { rerender } = render(<AdminPanel {...props} />);
    await page('STREETS');
    expect(isSet('BRIDGES')).toBe('NORMAL');
    expect(isSet('OVERPASSES')).toBe('ON');
    const done = async () => (await screen.findByText(/CITY GENERATED:/)).textContent;
    // As many bridges as you like make no overpass, and the other way around.
    await set('BRIDGES', 'OFF');
    await runCityAction('GENERATE_CITY_GRID');
    expect(await done()).toMatch(/SECTORS \/ 1 HIGHWAY( \/|$)/);
    expect(await done()).not.toContain('BRIDGE');
    await userEvent.click(screen.getByText('ACKNOWLEDGE'));
    expect(screen.queryByText(/CHANGES PENDING/)).toBeNull();
    await page('STREETS');
    await set('OVERPASSES', 'OFF');
    expect(isSet('OVERPASSES')).toBe('OFF');
    expect(screen.getByText(/CHANGES PENDING/)).toBeInTheDocument();
    await runCityAction('GENERATE_CITY_GRID');
    expect(await done()).not.toMatch(/OVERPASS|HIGHWAY/);
    // Without roads there is nothing to raise, and the older layouts have none.
    rerender(<AdminPanel {...props} genExcludeRoads />);
    await page('STREETS');
    for (const name of ['BRIDGES', 'OVERPASSES', 'ROUNDABOUTS']) for (const b of setting(name).getAllByRole('button')) expect(b).toBeDisabled();
    for (const name of ['ROADS', 'WATER', 'PARK_PONDS']) for (const b of setting(name).getAllByRole('button')) expect(b).toBeEnabled();
    rerender(<AdminPanel {...props} cityLayout="GRID" />);
    expect(screen.getByRole('group', { name: 'BRIDGES' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'OVERPASSES' })).toBeNull();
    vi.unstubAllGlobals();
  });

  it('keeps what BLOCKS needs one press away when zoning or roads pause it', async () => {
    const props = genProps({ cityLayout: 'METROPOLIS', setGenExcludeRoads: vi.fn() });
    const { rerender } = render(<AdminPanel {...props} />);
    await set('ZONING', 'URBAN');
    expect(props.setCitySectionType).toHaveBeenCalledWith('URBAN');
    await page('BLOCKS');
    await set('PARKING', 'ON');
    rerender(<AdminPanel {...props} genExcludeRoads />);
    expect(screen.getByText(/need MIXED zoning and roads. Your choices are kept/)).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'PARKING' })).toBeNull();
    expect(screen.queryByText('SET ZONING TO MIXED')).toBeNull();
    await userEvent.click(screen.getByText('TURN ROADS ON'));
    expect(props.setGenExcludeRoads).toHaveBeenCalledWith(false);
    rerender(<AdminPanel {...props} citySectionType="CORPO" />);
    expect(screen.queryByText('TURN ROADS ON')).toBeNull();
    await userEvent.click(screen.getByText('SET ZONING TO MIXED'));
    expect(props.setCitySectionType).toHaveBeenLastCalledWith('MIXED');
    rerender(<AdminPanel {...props} />);
    expect(isSet('PARKING')).toBe('ON');
    vi.unstubAllGlobals();
  });

  it('fills three in four open spots until another share is picked, and says how many it filled', async () => {
    const props = genProps({ cityLayout: 'METROPOLIS', citySeed: '731', cityWater: 'NONE', cityNeighborhoods: 'off', roadSelectionBounds: { min: { x: -200, z: -200 }, max: { x: 200, z: 200 } } });
    const saved: { temp_block_id?: string; parent_name?: string }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      const rows = init?.body && url === '/api/locations' ? JSON.parse(init.body) : [];
      if (Array.isArray(rows)) saved.push(...rows);
      return { ok: true, json: async () => ({ data: (Array.isArray(rows) ? rows : []).map((row: object, i: number) => ({ ...row, id: saved.length + i })) }) };
    }));
    try {
      render(<AdminPanel {...props} />);
      await page('BLOCKS');
      expect(setting('OPEN_SPOTS').getAllByRole('button').map(b => b.textContent)).toEqual(['OFF', 'HALF', 'MOST', 'ALL']);
      expect(isSet('OPEN_SPOTS')).toBe('MOST');
      await runCityAction('GENERATE_CITY_GRID');
      await screen.findByText(/CITY GENERATED/);
      expect(saved.some(b => b.temp_block_id?.startsWith('gen_open_'))).toBe(true);
      saved.length = 0;
      await page('BLOCKS');
      await set('OPEN_SPOTS', 'OFF');
      expect(isSet('OPEN_SPOTS')).toBe('OFF');
      await runCityAction('REGENERATE');
      await waitFor(() => expect(saved.length).toBeGreaterThan(100));
      expect(saved.some(b => b.temp_block_id?.startsWith('gen_open_'))).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps parking and campus settings when the dashboard is hidden and reopened', async () => {
    const props = genProps({ cityLayout: 'METROPOLIS' });
    function Dashboard({ visible }: { visible: boolean }) {
      const cityDetailState = React.useState({});
      return visible ? <AdminPanel {...props} cityDetailState={cityDetailState} /> : null;
    }
    const { rerender } = render(<Dashboard visible />);
    await page('BLOCKS');
    await set('PARKING', 'ON');
    await details('PARKING');
    fireEvent.change(screen.getByRole('slider', { name: /STREET LOT/ }), { target: { value: '65' } });
    fireEvent.change(screen.getByRole('slider', { name: /GARAGE DENSITY/ }), { target: { value: '40' } });
    await details('TERRACES');
    await userEvent.click(screen.getByRole('radio', { name: 'LIGHTS + TREES' }));
    await set('INFILL', '1');
    rerender(<Dashboard visible={false} />);
    rerender(<Dashboard visible />);
    await page('BLOCKS');
    expect(screen.getByText('STREET 65% · ALLEYS · GARAGES 40%')).toBeInTheDocument();
    expect(screen.getByText('LIGHTS + TREES')).toBeInTheDocument();
    expect(isSet('INFILL')).toBe('1');
    await details('TERRACES');
    expect(screen.getByRole('radio', { name: 'LIGHTS + TREES' })).toBeChecked();
    vi.unstubAllGlobals();
  });

  it('keeps the result in the theme container when switching themes with the dialog open', async () => {
    const props = genProps({ cityLayout: 'METROPOLIS', citySeed: '42' });
    const view = (theme: string) => <div className={`crt-container theme-${theme}`}><AdminPanel {...props} /></div>;
    const { rerender } = render(view('vaporwave'));
    await runCityAction('GENERATE_CITY_GRID');
    const result = await screen.findByText(/CITY GENERATED:.*PARKING OFF/);
    expect(result.closest('.theme-vaporwave')).toBeTruthy();
    for (const theme of ['classic', 'cyberpunk', 'crimson', 'ocean', 'solar', 'monochrome']) {
      rerender(view(theme));
      expect(result.closest('.crt-container')).toHaveClass('theme-' + theme);
    }
    await userEvent.click(screen.getByText('ACKNOWLEDGE'));
    expect(result).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it.each(['office', 'residential', 'workshop', 'civic'])('registers and removes the %s role on save', async assignment => {
    const key = 'cityNet.campusRoles.join-test';
    const part = { x: 1, y: 0, z: 1, shape: 'box', width: 6, depth: 6, height: 10 };
    const props = { ...baseProps(), userName: 'join-test', view: 'join', joinSelection: [9, 11],
      locations: [{ ...part, id: 9 }, { ...part, id: 11 }] };
    const api = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ rootId: 9 }) });
    vi.stubGlobal('fetch', api);
    try {
      const { rerender } = render(<AdminPanel {...props} />);
      const role = () => screen.getByLabelText(/ARCHITECTURE 2.0 · GENERATION ROLE/);
      expect(role()).toHaveValue('');
      await userEvent.selectOptions(role(), assignment);
      expect(props.setSelectedClassification).toHaveBeenCalledWith('CUSTOM');
      rerender(<AdminPanel {...props} selectedClassification="CUSTOM" />);
      expect(role()).toHaveValue(assignment);
      if (assignment === 'civic') expect(screen.getByText(/Enable MARKET COURT/)).toBeInTheDocument();
      expect(localStorage.getItem(key)).toBeNull();
      await userEvent.click(screen.getByText('SAVE_CUSTOM_STRUCTURE'));
      expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({ ids: [9, 11], classification: 'CUSTOM' });
      expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ 9: assignment });
      rerender(<AdminPanel {...props} view="list" />);
      rerender(<AdminPanel {...props} selectedClassification="CUSTOM" />);
      expect(role()).toHaveValue(assignment);
      await userEvent.selectOptions(role(), '');
      await userEvent.click(screen.getByText('SAVE_CUSTOM_STRUCTURE'));
      expect(JSON.parse(api.mock.calls[1][1].body).classification).toBe('CUSTOM');
      expect(JSON.parse(localStorage.getItem(key)!)).toEqual({});
    } finally {
      localStorage.removeItem(key);
      vi.unstubAllGlobals();
    }
  });

  it('does not enroll a failed save or carry an unsaved role to another root', async () => {
    const props = { ...baseProps(), view: 'join', userName: 'failed-join', selectedClassification: 'CUSTOM',
      locations: [2, 3].map(id => ({ id, x: 0, z: 0, y: 0, shape: 'box', width: 4, depth: 4, height: 4 })) };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    try {
      const { rerender } = render(<AdminPanel {...props} joinSelection={[2]} />);
      await userEvent.selectOptions(screen.getByLabelText(/GENERATION ROLE/), 'service');
      await userEvent.click(screen.getByText('SAVE_CUSTOM_STRUCTURE'));
      expect(await screen.findByText('COULD NOT SAVE CUSTOM STRUCTURE')).toBeInTheDocument();
      expect(localStorage.getItem('cityNet.campusRoles.failed-join')).toBeNull();
      rerender(<AdminPanel {...props} joinSelection={[3]} />);
      expect(screen.getByLabelText(/GENERATION ROLE/)).toHaveValue('');
    } finally { vi.unstubAllGlobals(); }
  });

  it.each([
    ['residential', '42', /^gen_row_/],
    ['civic', '2052', /^gen_open_.*_anchor1$/],
  ] as const)('uses saved %s models with campuses off', async (role, citySeed, plot) => {
    const props = genProps({ cityLayout: 'METROPOLIS', cityNeighborhoods: 'off', userName: 'row-test', citySeed,
      roadSelectionBounds: { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } } });
    const key = 'cityNet.campusRoles.row-test';
    const library = [{ id: 19, name: 'Home', x: 0, z: 0, y: 0, width: 20, depth: 20, height: 25, shape: 'box', parts: [] }];
    const api = vi.fn(async (url, init) => {
      const rows = url === '/api/locations' ? JSON.parse(init.body) : [];
      return { ok: true, json: async () => url.endsWith('custom-library') ? library :
        { data: rows.map((row: object, id: number) => ({ ...row, id: id + 1 })) } };
    });
    vi.stubGlobal('fetch', api);
    try {
      const { rerender } = render(<AdminPanel {...props} view="join" joinSelection={[]} />);
      await userEvent.click(screen.getByText('SAVED MODELS'));
      const select = await screen.findByRole('combobox', { name: /Home/ });
      await userEvent.selectOptions(select, 'workshop');
      expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ 19: 'workshop' });
      await userEvent.selectOptions(select, role);
      if (role === 'civic') expect(screen.getByText(/Enable MARKET COURT/)).toBeInTheDocument();
      rerender(<AdminPanel {...props} />);
      if (role === 'civic') {
        await page('BLOCKS');
        await set('ALLEYS', 'OFF');
        await set('OPEN_COURTS', 'ON');
        await set('PARKING', 'ON');
      }
      await runCityAction('GENERATE_CITY_GRID');
      expect(await screen.findByText(/CITY GENERATED:/)).toBeInTheDocument();
      const saved = api.mock.calls.find(([url]) => url === '/api/locations')!;
      expect(JSON.parse(saved[1].body)).toContainEqual(expect.objectContaining({
        design: 'custom-19', temp_block_id: expect.stringMatching(plot),
      }));
    } finally {
      localStorage.removeItem(key);
      vi.unstubAllGlobals();
    }
  });

  it('retains campus selections and assigns a saved prefab to a role before generating', async () => {
    const props = genProps({ cityLayout: 'METROPOLIS', userName: 'campus-test', citySeed: '2026',
      roadSelectionBounds: { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } } });
    const library = [{ id: 19, name: 'Foundry', x: 0, z: 0, y: 0, width: 20, depth: 20, height: 30, shape: 'box', parts: [] }];
    const fetchMock = vi.fn(async (url, init) => {
      const rows = url === '/api/locations' ? JSON.parse(init.body) : [];
      return { ok: true, json: async () => url.endsWith('custom-library') ? library :
        { data: rows.map((row: object, id: number) => ({ ...row, id: id + 1 })) } };
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const { rerender } = render(<AdminPanel {...props} view="join" joinSelection={[]} />);
      await userEvent.click(screen.getByText('SAVED MODELS'));
      const select = await screen.findByRole('combobox', { name: /Foundry/ });
      for (const label of ['Residential', 'Workshop', 'Civic']) expect(select).toHaveTextContent(label);
      await userEvent.selectOptions(select, 'headquarters');
      expect(JSON.parse(localStorage.getItem('cityNet.campusRoles.campus-test')!)).toEqual({ 19: 'headquarters' });
      rerender(<AdminPanel {...props} />);
      await page('BLOCKS');
      await set('CAMPUSES', 'ON');
      await details('CAMPUSES');
      await userEvent.click(screen.getByLabelText('TWIN RIVERS'));
      expect(screen.getByText('UNION SQUARE · CASCADE WORKS')).toBeInTheDocument();
      expect(screen.queryByText('SAVED MODELS')).toBeNull();
      expect(screen.queryByText('CUSTOM MODELS')).toBeNull();
      await set('CAMPUSES', 'OFF');
      await set('CAMPUSES', 'ON');
      expect(screen.getByLabelText('TWIN RIVERS')).not.toBeChecked();
      await runCityAction('GENERATE_CITY_GRID');
      expect(await screen.findByText(/CITY GENERATED:.*CAMPUSES · [1-9]/)).toBeInTheDocument();
      expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('custom-library'))).toHaveLength(2);
    } finally {
      localStorage.removeItem('cityNet.campusRoles.campus-test');
      vi.unstubAllGlobals();
    }
  });

  it('opens what a cog holds right under its setting, one at a time, without losing a choice', async () => {
    render(<AdminPanel {...genProps({ cityLayout: 'METROPOLIS' })} />);
    await page('BLOCKS');
    await set('OPEN_COURTS', 'ON');
    expect(cog('OPEN_COURTS')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByLabelText('MARKET COURT')).toBeNull();
    await details('OPEN_COURTS');
    expect(cog('OPEN_COURTS')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('group', { name: 'OPEN_COURTS' }).nextElementSibling).toContainElement(screen.getByLabelText('MARKET COURT'));
    await userEvent.click(screen.getByLabelText('MARKET COURT'));
    expect(screen.getByText('GARDEN')).toBeInTheDocument();
    await details('TERRACES');
    expect(cog('OPEN_COURTS')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByLabelText('MARKET COURT')).toBeNull();
    expect(screen.getAllByRole('radio').map(r => (r as HTMLInputElement).checked)).toEqual([true, false, false, false]);
    await details('TERRACES');
    expect(screen.queryByRole('radio')).toBeNull();
    expect(isSet('OPEN_COURTS')).toBe('ON');
    await set('PARKING', 'ON');
    expect(screen.getByText('GARDEN · GARAGE')).toBeInTheDocument();
    await details('OPEN_COURTS');
    expect(screen.getByLabelText('MARKET COURT')).not.toBeChecked();
    expect(screen.getByLabelText('GARDEN COURT')).toBeChecked();
  });

  it('saves standalone garages with their own ramps and cycles Locate with Open Courts off', async () => {
    const onLocateCity = vi.fn();
    const props = genProps({ cityLayout: 'METROPOLIS', cityNeighborhoods: 'off', citySeed: '42', onLocateCity,
      roadSelectionBounds: { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } } });
    render(<AdminPanel {...props} />);
    await page('BLOCKS');
    await set('PARKING', 'ON');
    await details('PARKING');
    await userEvent.click(screen.getByLabelText('STREET LOTS'));
    await userEvent.click(screen.getByLabelText('ALLEY PARKING'));
    fireEvent.change(screen.getByRole('slider', { name: /GARAGE DENSITY/ }), { target: { value: '100' } });
    const saved: { design: GarageDesign; temp_block_id?: string; rotation_z?: number; parent_id?: number }[][] = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      const rows = url === '/api/locations' ? JSON.parse(init.body) : [];
      if (rows.length) saved.push(rows);
      return { ok: true, json: async () => ({ data: rows.map((row: object, id: number) => ({ ...row, id: id + 1 })) }) };
    }));
    try {
      await runCityAction('GENERATE_CITY_GRID');
      const alert = await screen.findByText(/CITY GENERATED:/);
      expect(alert).toHaveTextContent('STANDALONE GARAGES · 9');
      expect(alert).not.toHaveTextContent('NO ACTIVE PARKING TYPES');
      const children = saved.slice(1).flat().filter(p => p.temp_block_id?.startsWith('gen_garage_'));
      const roots = saved[0].filter(p => p.temp_block_id?.startsWith('gen_garage_'));
      expect(roots).toHaveLength(9);
      const site = { x: 0, z: 0, w: 100, d: 100 };
      for (const root of roots) {
        const expected = standaloneGarage({ design: root.design, site, footprint: site, reservation: site, yaw: 0 }, 0);
        const group = children.filter(p => p.temp_block_id === root.temp_block_id);
        expect(group.map(p => p.rotation_z)).toEqual(expected.slice(1).map(p => p.rotation_z));
      }
      for (const part of children) expect(saved[0][part.parent_id! - 1].temp_block_id).toBe(part.temp_block_id);
      fireEvent.click(screen.getByText('ACKNOWLEDGE'));
      const locate = screen.getByRole('button', { name: '9 Standalone garages LOCATE' });
      fireEvent.click(locate);
      fireEvent.click(locate);
      expect(onLocateCity.mock.calls[0][0].pos).not.toEqual(onLocateCity.mock.calls[1][0].pos);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps open court choices when hidden and saves walks and garage ramps with parking', async () => {
    const props = genProps({ cityLayout: 'METROPOLIS', cityNeighborhoods: 'off', citySeed: '2026',
      roadSelectionBounds: { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } } });
    render(<AdminPanel {...props} />);
    // The block of this city's garage court is beside its overpass.
    await page('STREETS');
    await set('OVERPASSES', 'OFF');
    await page('BLOCKS');
    expect(screen.queryByRole('button', { name: 'Details of OPEN_COURTS' })).toBeNull();
    await set('OPEN_COURTS', 'ON');
    await details('OPEN_COURTS');
    const garage = () => screen.getByLabelText('GARAGE COURT');
    expect(garage()).toBeDisabled();
    expect(screen.getByLabelText('GARDEN COURT')).toBeChecked();
    await set('PARKING', 'ON');
    expect(garage()).toBeChecked();
    await userEvent.click(garage());
    await set('PARKING', 'OFF');
    await set('PARKING', 'ON');
    expect(garage()).not.toBeChecked();
    await userEvent.click(garage());
    await userEvent.click(screen.getByLabelText('MARKET COURT'));
    await set('OPEN_COURTS', 'OFF');
    expect(screen.queryByLabelText('MARKET COURT')).toBeNull();
    await set('OPEN_COURTS', 'ON');
    expect(screen.getByLabelText('MARKET COURT')).not.toBeChecked();
    await userEvent.click(screen.getByLabelText('MARKET COURT'));
    await details('PARKING');
    await userEvent.click(screen.getByLabelText('STREET LOTS'));
    await userEvent.click(screen.getByLabelText('ALLEY PARKING'));
    const saved: { shape: string; rotation_z?: number; parent_id?: number; temp_block_id: string }[][] = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      const rows = url === '/api/locations' ? JSON.parse(init.body) : [];
      if (rows.length) saved.push(rows);
      return { ok: true, json: async () => ({ data: rows.map((row: object, id: number) => ({ ...row, id: id + 1 })) }) };
    }));
    try {
      await runCityAction('GENERATE_CITY_GRID');
      await screen.findByText(/CITY GENERATED:/);
      const walks = saved[0].filter(p => p.shape === 'court_walk');
      expect(walks.length).toBeGreaterThan(0);
      expect(screen.getByText(/CITY GENERATED:/).textContent).toContain('OPEN COURTS · ' + walks.length);
      expect(screen.getByText(/CITY GENERATED:/).textContent).toMatch(/GARAGE COURTS · [1-9]/);
      const ramps = saved.slice(1).flat().filter(p => p.temp_block_id?.endsWith('_deck') && p.rotation_z);
      expect(screen.getByText(/CITY GENERATED:/).textContent).not.toContain('NO PARKING FIT');
      expect(ramps.length).toBeGreaterThanOrEqual(3);
      for (const ramp of ramps) expect(saved[0][ramp.parent_id! - 1].temp_block_id).toBe(ramp.temp_block_id);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('retains alley details independently of parking and saves narrower campus walks', async () => {
    const props = genProps({ cityLayout: 'METROPOLIS', cityNeighborhoods: 'off', citySeed: '2026',
      roadSelectionBounds: { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } } });
    const saved: { shape: string; width: number; depth: number }[][] = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      const rows = url === '/api/locations' ? JSON.parse(init.body) : [];
      if (rows.length) saved.push(rows);
      return { ok: true, json: async () => ({ data: rows.map((row: object, id: number) => ({ ...row, id: id + 1 })) }) };
    }));
    try {
      render(<AdminPanel {...props} />);
      await page('BLOCKS');
      expect(screen.getByText('4 OF 5 DETAILS · 65%')).toBeInTheDocument();
      await details('ALLEYS');
      expect(screen.getByLabelText('DELIVERY VEHICLES')).not.toBeChecked();
      await userEvent.click(screen.getByLabelText('DELIVERY VEHICLES'));
      fireEvent.change(screen.getByLabelText(/DETAIL DENSITY/), { target: { value: '100' } });
      expect(screen.getByText('5 OF 5 DETAILS · 100%')).toBeInTheDocument();
      await set('ALLEYS', 'OFF');
      expect(screen.queryByText(/OF 5 DETAILS/)).toBeNull();
      expect(screen.queryByLabelText('DELIVERY VEHICLES')).toBeNull();
      await set('ALLEYS', 'ON');
      expect(screen.getByLabelText('DELIVERY VEHICLES')).toBeChecked();
      expect(screen.getByLabelText(/DETAIL DENSITY/)).toHaveValue('100');
      expect(isSet('PARKING')).toBe('OFF');
      await set('CAMPUSES', 'ON');
      await set('OPEN_COURTS', 'ON');
      await runCityAction('GENERATE_CITY_GRID');
      expect(await screen.findByText(/MARKED · [1-9].*SERVICE PROPS · [1-9]/)).toBeInTheDocument();
      const walks = saved[0].filter(p => p.shape === 'court_walk');
      const summary = screen.getByText(/CITY GENERATED:/).textContent!;
      expect(summary).toMatch(/CAMPUSES · [1-9].*OPEN COURTS · [1-9]/);
      expect(new Set(walks.map(p => Math.min(p.width, p.depth)))).toEqual(new Set([2.5]));
      expect(saved[0].some(p => p.shape === 'alley_marked')).toBe(true);
      expect(saved[0].some(p => p.shape === 'alley')).toBe(false);
    } finally { vi.unstubAllGlobals(); }
  });

  it('turns alleys off independently of street parking', async () => {
    const props = genProps({ cityLayout: 'METROPOLIS', citySeed: '43',
      roadSelectionBounds: { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } } });
    render(<AdminPanel {...props} />);
    await page('BLOCKS');
    expect(isSet('ALLEYS')).toBe('ON');
    await set('PARKING', 'ON');
    expect(isSet('ALLEYS')).toBe('ON');
    await set('ALLEYS', 'OFF');
    expect(isSet('ALLEYS')).toBe('OFF');
    expect(isSet('PARKING')).toBe('ON');
    await runCityAction('GENERATE_CITY_GRID');
    expect(await screen.findByText(/CITY GENERATED:.*ALLEYS OFF.*[1-9]\d* STREET \+ 0 ALLEY-SIDE/)).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it('offers adjustable courts and parking for mixed METROPOLIS and saves markings with their parents', async () => {
    const onLocateCity = vi.fn();
    const props = genProps({ onLocateCity, citySeed: '41', roadSelectionBounds: { min: { x: -350, z: -300 }, max: { x: 350, z: 300 } } });
    const { rerender } = render(<AdminPanel {...props} />);
    expect(screen.queryByRole('tab', { name: 'BLOCKS' })).toBeNull();
    rerender(<AdminPanel {...props} cityLayout="METROPOLIS" />);
    await page('BLOCKS');
    expect(isSet('INFILL')).toBe('OFF');
    await set('INFILL', '3');
    expect(isSet('INFILL')).toBe('3');
    await details('TERRACES');
    expect(screen.getByRole('radio', { name: 'OPEN' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'LIGHTS + TREES + GATEHOUSE' }));
    expect(screen.getByRole('radio', { name: 'LIGHTS + TREES + GATEHOUSE' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'OPEN' })).not.toBeChecked();
    await set('PARKING', 'ON');
    await details('PARKING');
    const slider = screen.getByRole('slider', { name: /STREET LOT DENSITY/ });
    expect(slider).toHaveValue('80');
    fireEvent.change(slider, { target: { value: '100' } });
    expect(slider).toHaveValue('100');
    const saved: { height: number; y: number; parent_id?: number; temp_block_id: string; shape: string }[][] = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      const rows = url === '/api/locations' ? JSON.parse(init.body) : [];
      if (rows.length) saved.push(rows);
      return { ok: true, json: async () => ({ data: rows.map((row: object, id: number) => ({ ...row, id: id + 1 })) }) };
    }));
    try {
      await runCityAction('GENERATE_CITY_GRID');
      await screen.findByText(/CITY GENERATED:/);
      expect(await screen.findByText(/PARKING AREAS · [1-9]\d* STREET \+ [1-9]\d* ALLEY/)).toBeInTheDocument();
      const lanes = saved[0].filter(p => p.shape === 'alley' || p.shape === 'alley_marked');
      expect(lanes.some(p => p.shape === 'alley_marked')).toBe(true);
      const propsSaved = saved.slice(1).flat().filter(p => p.temp_block_id?.startsWith('gen_service_'));
      expect(propsSaved.length).toBeGreaterThan(0);
      for (const p of propsSaved) expect(saved[0][p.parent_id! - 1].temp_block_id).toBe(p.temp_block_id);
      expect(lanes.length).toBeGreaterThan(0);
      expect(screen.getByText(/CITY GENERATED:/).textContent).toContain('PAVED ALLEYS · ' + lanes.length);
      fireEvent.click(screen.getByText('ACKNOWLEDGE'));
      const locate = screen.getByRole('button', { name: lanes.length + ' Alleys LOCATE' });
      fireEvent.click(locate);
      fireEvent.click(locate);
      expect(onLocateCity.mock.calls[0][0]).toMatchObject({ overhead: true, pos: expect.any(Array) });
      expect(onLocateCity.mock.calls[1][0].pos).not.toEqual(onLocateCity.mock.calls[0][0].pos);
      const annexes = saved.slice(1).flat().filter(p => p.temp_block_id?.startsWith('gen_annex_'));
      expect(annexes.length).toBeGreaterThan(0);
      for (const p of annexes) expect(saved[0][p.parent_id! - 1].temp_block_id).toBe(p.temp_block_id);
      const details = saved.slice(1).flat().filter(p => p.temp_block_id?.startsWith('gen_court_'));
      expect(details.length).toBeGreaterThan(0);
      for (const p of details) expect(saved[0][p.parent_id! - 1].temp_block_id).toBe(p.temp_block_id);
      const lines = saved.slice(1).flat().filter(p => p.height === .04 && p.y === .03);
      expect(lines.length).toBeGreaterThan(10);
      expect(lines.some(p => p.temp_block_id.startsWith('gen_parking_'))).toBe(true);
      for (const p of lines) expect(saved[0][p.parent_id! - 1].temp_block_id).toBe(p.temp_block_id);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('does not send the admin back to the main panel', async () => {
    // Iterating on layout and density means regenerating repeatedly; being kicked
    // back to the list every time made that tedious.
    const props = genProps();
    render(<AdminPanel {...props} />);
    await runCityAction('GENERATE_CITY_GRID');
    expect(props.setView).not.toHaveBeenCalledWith('list');
    vi.unstubAllGlobals();
  });

  it('keeps the selected area, so it can be regenerated without re-selecting', async () => {
    const props = genProps();
    render(<AdminPanel {...props} />);
    await runCityAction('GENERATE_CITY_GRID');
    expect(props.setRoadSelectionBounds).not.toHaveBeenCalledWith(null);
    vi.unstubAllGlobals();
  });
});

describe('AdminPanel city seed', () => {
  const genProps = (over: any = {}): any => ({
    ...baseProps(),
    view: 'city_gen',
    citySectionType: 'MIXED',
    setCitySectionType: vi.fn(),
    overpassDensity: 'normal',
    setOverpassDensity: vi.fn(),
    cityGenDrawMode: 'rect',
    setCityGenDrawMode: vi.fn(),
    genBoundaryTrail: [],
    setGenBoundaryTrail: vi.fn(),
    cityLayout: 'BSP',
    setCityLayout: vi.fn(),
    citySeed: '',
    setCitySeed: vi.fn(),
    lastCitySeed: '',
    setLastCitySeed: vi.fn(),
    roadSelectionBounds: { min: { x: -50, z: -50 }, max: { x: 50, z: 50 } },
    waterBodies: [],
    locations: [],
    roads: [],
    refreshOverpasses: vi.fn(),
    ...over,
  });

  it('offers a seed field that defaults to random', () => {
    render(<AdminPanel {...genProps()} />);
    const field = screen.getByRole('textbox', { name: 'SEED' }) as HTMLInputElement;
    expect(field.value).toBe('');
    expect(field.placeholder).toBe('RANDOM');
  });

  it('says what a seed actually reproduces', () => {
    // A seed is not a city on its own; without saying so it reads as a bug when the
    // same seed over a different area builds something else.
    render(<AdminPanel {...genProps()} />);
    expect(screen.getByRole('note', { name: /Same seed, same area and same settings make the same city/ })).toBeInTheDocument();
  });

  it('reports a typed seed', async () => {
    const props = genProps();
    render(<AdminPanel {...props} />);
    await userEvent.type(screen.getByRole('textbox', { name: 'SEED' }), '7');
    expect(props.setCitySeed).toHaveBeenCalledWith('7');
  });

  it('clears the field, which is how a fresh seed is rolled', async () => {
    const props = genProps({ citySeed: '12345' });
    render(<AdminPanel {...props} />);
    await userEvent.click(screen.getByTitle('CLEAR SEED'));
    expect(props.setCitySeed).toHaveBeenCalledWith('');
  });

  it('reports the seed it rolled without filling the field', async () => {
    // Filling the input meant every later regenerate silently rebuilt the same city.
    vi.stubGlobal('fetch', vi.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as Response),
    ));
    const props = genProps({ citySeed: '' });
    render(<AdminPanel {...props} />);
    await runCityAction('GENERATE_CITY_GRID');

    const reported = props.setLastCitySeed.mock.calls.map((c: unknown[]) => c[0]);
    expect(reported.some((v: string) => v !== '' && Number.isFinite(Number(v)))).toBe(true);
    expect(props.setCitySeed).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('rolls a different seed each time the field is left blank', async () => {
    vi.stubGlobal('fetch', vi.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as Response),
    ));
    const props = genProps({ citySeed: '' });
    render(<AdminPanel {...props} />);
    await runCityAction('GENERATE_CITY_GRID');
    await runCityAction('GENERATE_CITY_GRID');

    const reported = props.setLastCitySeed.mock.calls.map((c: unknown[]) => c[0]);
    expect(new Set(reported).size).toBeGreaterThan(1);
    vi.unstubAllGlobals();
  });

  it('shows the last seed used, and reuses it when clicked', async () => {
    const props = genProps({ citySeed: '', lastCitySeed: '4821960374' });
    render(<AdminPanel {...props} />);
    await userEvent.click(screen.getByTitle('REUSE THIS SEED'));
    expect(props.setCitySeed).toHaveBeenCalledWith('4821960374');
  });

  it('shows no readout before anything has been generated', () => {
    render(<AdminPanel {...genProps({ citySeed: '', lastCitySeed: '' })} />);
    expect(screen.queryByTitle('REUSE THIS SEED')).not.toBeInTheDocument();
  });

  it('never rewrites a seed the admin typed', async () => {
    // Normalising it looked like the field being cleared and replaced.
    vi.stubGlobal('fetch', vi.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as Response),
    ));
    const props = genProps({ citySeed: '464654654' });
    render(<AdminPanel {...props} />);
    await runCityAction('GENERATE_CITY_GRID');
    expect(props.setCitySeed).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('leaves a worded seed alone too', async () => {
    vi.stubGlobal('fetch', vi.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as Response),
    ));
    const props = genProps({ citySeed: 'NIGHTCITY' });
    render(<AdminPanel {...props} />);
    await runCityAction('GENERATE_CITY_GRID');
    expect(props.setCitySeed).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('offers UNDO on the generator panel', () => {
    render(<AdminPanel {...genProps()} />);
    expect(screen.getByText('⟲ UNDO')).toBeInTheDocument();
  });

  it('posts to the undo endpoint from the generator', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ type: 'location_create' }) } as Response),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<AdminPanel {...genProps()} />);
    await userEvent.click(screen.getByText('⟲ UNDO'));
    expect(fetchMock).toHaveBeenCalledWith('/api/undo', expect.objectContaining({ method: 'POST' }));
    vi.unstubAllGlobals();
  });
});

describe('AdminPanel regenerate', () => {
  const genProps = (over: any = {}): any => ({
    ...baseProps(),
    view: 'city_gen',
    citySectionType: 'MIXED',
    setCitySectionType: vi.fn(),
    overpassDensity: 'normal',
    setOverpassDensity: vi.fn(),
    cityGenDrawMode: 'rect',
    setCityGenDrawMode: vi.fn(),
    genBoundaryTrail: [],
    setGenBoundaryTrail: vi.fn(),
    cityLayout: 'BSP',
    setCityLayout: vi.fn(),
    citySeed: '42',
    setCitySeed: vi.fn(),
    lastCitySeed: '',
    setLastCitySeed: vi.fn(),
    roadSelectionBounds: { min: { x: -50, z: -50 }, max: { x: 50, z: 50 } },
    waterBodies: [],
    locations: [],
    roads: [],
    refreshOverpasses: vi.fn(),
    ...over,
  });

  // An unnamed structure reads as generated under both the real isUserDefinedName and
  // the mock this file installs, so the fixture is valid either way.
  const generated = (x: number, z: number) =>
    ({ id: Math.random(), name: '', x, z, y: 0, shape: 'box', battle_map_id: null });
  const named = (x: number, z: number) =>
    ({ id: Math.random(), name: 'AFTERLIFE', x, z, y: 0, shape: 'box', battle_map_id: null });

  const stubFetch = () => {
    const mock = vi.fn((url: string) =>
      Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as Response),
    );
    vi.stubGlobal('fetch', mock);
    return mock;
  };

  it('offers both generate and regenerate', () => {
    render(<AdminPanel {...genProps()} />);
    expect(screen.getByText('GENERATE_CITY_GRID')).toBeInTheDocument();
    expect(screen.getByText('REGENERATE')).toBeInTheDocument();
  });

  it('does not purge on a plain generate', async () => {
    // Infilling is a legitimate use; only REGENERATE clears.
    const mock = stubFetch();
    render(<AdminPanel {...genProps({ locations: [generated(0, 0)] })} />);
    await runCityAction('GENERATE_CITY_GRID');
    const purges = mock.mock.calls.filter(([u]) => String(u).includes('purge-region'));
    expect(purges).toHaveLength(0);
    vi.unstubAllGlobals();
  });

  it('purges the region before regenerating', async () => {
    const mock = stubFetch();
    vi.stubGlobal('confirm', vi.fn(() => true));
    render(<AdminPanel {...genProps({ locations: [generated(0, 0)] })} />);
    await runCityAction('REGENERATE');

    const purges = mock.mock.calls.filter(([u]) => String(u).includes('purge-region'));
    expect(purges).toHaveLength(1);
    expect(purges[0][1]).toMatchObject({ method: 'POST' });
    vi.unstubAllGlobals();
  });

  it('leads the confirm with how much goes and what survives', async () => {
    // "Regenerate?" invites a reflexive yes; a count does not.
    const mock = stubFetch();
    const confirmSpy = vi.fn(() => true);
    vi.stubGlobal('confirm', confirmSpy);
    render(<AdminPanel {...genProps({
      locations: [generated(0, 0), generated(5, 5), named(6, 6)],
    })} />);
    await runCityAction('REGENERATE');

    expect(confirmSpy).toHaveBeenCalled();
    const message = String(confirmSpy.mock.calls[0][0]);
    expect(message).toContain('removes 2');
    expect(message).toContain('1 named structure');
    void mock;
    vi.unstubAllGlobals();
  });

  it.each([
    [2, 0, 'This removes 1 generated structures and 2 bridges you named or described.'],
    [1, 0, 'This removes 1 generated structures and 1 bridge you named or described.'],
    [1, 9999, 'This removes 1 bridge you named or described.'],
    [0, 0, 'This removes 1 generated structures.'],
  ])('says when %i bridges someone named go too (2026-12-24)', async (count, at, words) => {
    const mock = stubFetch();
    const confirmSpy = vi.fn((message: string) => message === '');
    vi.stubGlobal('confirm', confirmSpy);
    const bridge = (id: number, x: number, more: object) => ({ id, points: [{ x: x - 20, z: 0 }, { x, z: 0 }], height: 4, width: 6, ramp_length: 9, pillar_spacing: 12, ...more });
    render(<AdminPanel {...genProps({
      locations: [generated(at, 0)],
      // One past the area, and one nobody named, are not in the count.
      bridges: mapBridges([...Array.from({ length: count }, (_, i) => bridge(i + 1, i * 10, { name: `Span ${i}` })), bridge(8, 900, { name: 'Far' }), bridge(9, 0, { photo_url: '/a.png' })], []),
    })} />);
    await runCityAction('REGENERATE');
    expect(confirmSpy.mock.calls).toEqual([[words]]);
    expect(mock.mock.calls.filter(([u]) => String(u).includes('purge-region'))).toHaveLength(0);
    vi.unstubAllGlobals();
  });

  it('does nothing when the confirm is declined', async () => {
    const mock = stubFetch();
    vi.stubGlobal('confirm', vi.fn(() => false));
    render(<AdminPanel {...genProps({ locations: [generated(0, 0)] })} />);
    await runCityAction('REGENERATE');
    expect(mock.mock.calls.filter(([u]) => String(u).includes('purge-region'))).toHaveLength(0);
    vi.unstubAllGlobals();
  });

  it('does not ask when the region is empty', async () => {
    // The common first-generation case; making it feel dangerous discourages use.
    stubFetch();
    const confirmSpy = vi.fn(() => true);
    vi.stubGlobal('confirm', confirmSpy);
    render(<AdminPanel {...genProps({ locations: [] })} />);
    await runCityAction('REGENERATE');
    expect(confirmSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('ignores structures outside the region when counting', async () => {
    stubFetch();
    const confirmSpy = vi.fn(() => true);
    vi.stubGlobal('confirm', confirmSpy);
    render(<AdminPanel {...genProps({ locations: [generated(9999, 9999)] })} />);
    await runCityAction('REGENERATE');
    expect(confirmSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('re-reads the world after purging, so it does not build around what is gone', async () => {
    // Placement tests against existing locations; stale ones would leave the new city
    // avoiding buildings that no longer exist.
    const mock = stubFetch();
    vi.stubGlobal('confirm', vi.fn(() => true));
    render(<AdminPanel {...genProps({ locations: [generated(0, 0)] })} />);
    await runCityAction('REGENERATE');

    const urls = mock.mock.calls.map(([u]) => String(u));
    const purgeAt = urls.findIndex((u) => u.includes('purge-region'));
    const refetchAt = urls.findIndex((u, i) => i > purgeAt && u === '/api/locations');
    expect(purgeAt).toBeGreaterThanOrEqual(0);
    expect(refetchAt).toBeGreaterThan(purgeAt);
    vi.unstubAllGlobals();
  });

  it('re-reads the water too, not just the locations and roads', async () => {
    // The purge deletes the last generated river. Generating against the stale water
    // list made the new city avoid a river that was no longer there, leaving a dead
    // band of empty ground tracing where the old one ran.
    const mock = stubFetch();
    vi.stubGlobal('confirm', vi.fn(() => true));
    render(<AdminPanel {...genProps({ locations: [generated(0, 0)] })} />);
    await runCityAction('REGENERATE');

    const urls = mock.mock.calls.map(([u]) => String(u));
    const purgeAt = urls.findIndex((u) => u.includes('purge-region'));
    const waterRefetchAt = urls.findIndex((u, i) => i > purgeAt && u === '/api/water');
    expect(waterRefetchAt).toBeGreaterThan(purgeAt);
    vi.unstubAllGlobals();
  });

  it.each([['METROPOLIS', true], ['GRID', false]] as const)('keeps a highway someone drew for %s: %s, and goes around what is there after the purge', async (cityLayout, keeps) => {
    const mock = stubFetch(), area = { min: { x: -150, y: 0, z: -130 }, max: { x: 150, y: 0, z: 130 } };
    const highway = drawnOverpass([{ x: -300, z: -20 }, { x: 0, z: 10 }, { x: 300, z: 0 }], { height: 9, width: 14, ramp: 60, kind: 'HIGHWAY' }, { roads: [], overpasses: [] })!;
    const old = mock.getMockImplementation()!;
    // One was there before the purge and is gone after it.
    mock.mockImplementation(async (url: any, init: any) => String(url) === '/api/overpasses' && !init ? { ok: true, json: async () => [{ ...highway, id: 7 }] } as any : old(url, init));
    vi.stubGlobal('confirm', vi.fn(() => true));
    render(<AdminPanel {...genProps({ cityLayout, roadSelectionBounds: area, raiseStreets: true, overpasses: [{ ...highway, id: 7 }, { ...highway, id: 8 }] })} />);
    await runCityAction('REGENERATE');
    const [purge] = mock.mock.calls.filter(([u]) => String(u).endsWith('purge-region')).map(([, init]: any) => JSON.parse(init.body));
    expect(purge).toEqual({ bounds: area, ...(keeps ? { keepDrawn: true } : {}) });
    const buildings = mock.mock.calls.filter(([u, init]: any) => String(u) === '/api/locations' && init?.method === 'POST').flatMap(([, init]: any) => JSON.parse(init.body)).filter((b: any) => b.height > 2);
    expect(buildings.length).toBeGreaterThan(20);
    const under = buildings.filter((b: any) => Math.abs(b.z - (b.x < 0 ? 10 + b.x / 10 : 10 - b.x / 30)) < 6);
    if (keeps) expect(under).toEqual([]);
    vi.unstubAllGlobals();
  });
});

describe('AdminPanel water selector', () => {
  const genProps = (over: any = {}): any => ({
    ...baseProps(),
    view: 'city_gen',
    citySectionType: 'MIXED',
    setCitySectionType: vi.fn(),
    overpassDensity: 'normal',
    setOverpassDensity: vi.fn(),
    cityGenDrawMode: 'rect',
    setCityGenDrawMode: vi.fn(),
    genBoundaryTrail: [],
    setGenBoundaryTrail: vi.fn(),
    cityLayout: 'BSP',
    setCityLayout: vi.fn(),
    citySeed: '42',
    setCitySeed: vi.fn(),
    lastCitySeed: '',
    setLastCitySeed: vi.fn(),
    cityWater: 'NONE',
    setCityWater: vi.fn(),
    roadSelectionBounds: { min: { x: -300, z: -300 }, max: { x: 300, z: 300 } },
    waterBodies: [],
    locations: [],
    roads: [],
    refreshOverpasses: vi.fn(),
    fetchWaterBodies: vi.fn(),
    ...over,
  });

  const stubFetch = () => {
    const mock = vi.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as Response),
    );
    vi.stubGlobal('fetch', mock);
    return mock;
  };

  it('offers every water type', async () => {
    render(<AdminPanel {...genProps()} />);
    await page('STREETS');
    expect(setting('WATER').getAllByRole('button').map(b => b.textContent)).toEqual(['NONE', 'RIVER', 'COAST', 'LAKE']);
  });

  it('defaults to none, so existing generation is unchanged', async () => {
    // NONE doubles as the off switch, rather than a checkbox that could disagree
    // with the selector.
    render(<AdminPanel {...genProps()} />);
    await page('STREETS');
    expect(isSet('WATER')).toBe('NONE');
  });

  it('reports a water choice', async () => {
    const props = genProps();
    render(<AdminPanel {...props} />);
    await page('STREETS');
    await set('WATER', 'RIVER');
    expect(props.setCityWater).toHaveBeenCalledWith('RIVER');
  });

  it('persists no water when set to none', async () => {
    const mock = stubFetch();
    render(<AdminPanel {...genProps({ cityWater: 'NONE' })} />);
    await runCityAction('GENERATE_CITY_GRID');
    expect(mock.mock.calls.filter(([u]) => String(u) === '/api/water')).toHaveLength(0);
    vi.unstubAllGlobals();
  });

  it('persists a generated river, marked so a regenerate can clear it', async () => {
    const mock = stubFetch();
    render(<AdminPanel {...genProps({ cityWater: 'RIVER' })} />);
    await runCityAction('GENERATE_CITY_GRID');

    const posts = mock.mock.calls.filter(([u]) => String(u) === '/api/water');
    expect(posts).toHaveLength(1);
    const body = JSON.parse(String((posts[0][1] as RequestInit).body));
    expect(body.generated).toBe(true);
    expect(body.points.length).toBeGreaterThan(2);
    vi.unstubAllGlobals();
  });

  it('saves the water before the roads it shaped', async () => {
    const mock = stubFetch();
    render(<AdminPanel {...genProps({ cityWater: 'RIVER' })} />);
    await runCityAction('GENERATE_CITY_GRID');

    const urls = mock.mock.calls.map(([u]) => String(u));
    const waterAt = urls.indexOf('/api/water');
    const roadsAt = urls.indexOf('/api/roads');
    expect(waterAt).toBeGreaterThanOrEqual(0);
    if (roadsAt >= 0) expect(waterAt).toBeLessThan(roadsAt);
    vi.unstubAllGlobals();
  });
});

describe('the building type control', () => {
  const editView = (over: any = {}) => {
    const props = baseProps();
    return render(
      <AdminPanel
        {...props}
        view="editor"
        editId={7}
        targetObject={{ scale: { set: vi.fn() }, rotation: { set: vi.fn() }, position: {}, quaternion: {} }}
        editData={{ shape: 'box', name: 'Clinic', ...(over.editData || {}) }}
        globalSettings={over.globalSettings ?? { game_system: 'cities_without_number' }}
        {...over.props}
      />,
    );
  };

  /** Each header of the BUILDING TYPE box with what is under it (8a7b3a). */
  const groups = () => [...screen.getByLabelText('Building type').querySelectorAll('optgroup')]
    .map((g) => [g.label, ...[...g.querySelectorAll('option')].map((o) => o.textContent)]);

  it('offers the types under Cities Without Number', () => {
    editView();
    expect(screen.getByLabelText('Building type')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Ripperdoc' })).toBeInTheDocument();
  });

  it('says which types trade under SHOPS, the rest under OTHER BUILDINGS, so the SHOP button is not a surprise', () => {
    editView();
    expect(groups()).toEqual([
      ['SHOPS', 'Ripperdoc', 'Gun Shop', 'Clinic', 'Garage', 'Armorer', 'General Store'],
      ['OTHER BUILDINGS', 'Bar', 'Corporate', 'Residence', 'Industrial'],
    ]);
  });

  describe('under a custom system that renamed or turned off types (3b3b2)', () => {
    const HEARTH = 'sys_aaaaaaaaaaaaaaaa';
    beforeEach(() => {
      clearCustomTemplates();
      registerCustomTemplate({ id: HEARTH, name: 'Hearth', parts: {}, derived: [], sheet: { sections: [] }, words: {},
        buildings: { types: { ripperdoc: { name: 'Temple' }, gun_shop: { on: false } } } });
    });
    afterEach(() => clearCustomTemplates());
    const options = () => [...screen.getByLabelText('Building type').querySelectorAll('option')]
      .map((o) => o.textContent).filter((o) => o !== '— NONE —');

    it('offers the types it kept, by its names', () => {
      editView({ globalSettings: { game_system: HEARTH } });
      expect(options()).toContain('Temple');
      expect(options().some((o) => o?.startsWith('Gun Shop'))).toBe(false);
      expect(options()).toHaveLength(10 - 1);
    });

    it('still shows a building\'s own type the game turned off, so saving keeps it', () => {
      editView({ globalSettings: { game_system: HEARTH }, editData: { building_type: 'gun_shop' } });
      expect(options()).toContain('Gun Shop (not in this game)');
      // Not a shop here, so no rate and no stocking steps.
      expect(screen.queryByLabelText(/buy-back/i)).toBeNull();
      expect(screen.queryByRole('note', { name: 'How to stock this shop' })).toBeNull();
    });

    it('offers every type, as before, under a built-in system', () => {
      editView({ globalSettings: { game_system: 'cyberpunk_red' } });
      expect(options()).toHaveLength(10);
      expect(options()).not.toContain('Gun Shop (not in this game)');
    });
  });

  describe('the game\'s own shops (8a7b3a)', () => {
    const HERBAL = 'sys_bbbbbbbbbbbbbbbb';
    beforeEach(() => {
      clearCustomTemplates();
      registerCustomTemplate({ id: HERBAL, name: 'Herbal', parts: {}, derived: [], sheet: { sections: [] }, words: {},
        buildings: { shops: [{ id: 'apothecary', name: 'Apothecary', on: true }, { id: 'fence', name: 'Fence', on: false }] } } as never);
    });
    afterEach(() => clearCustomTemplates());
    it('first, under THIS GAME\'S SHOPS, made to be put on the map; one turned off left out; a shop, with its rate', () => {
      editView({ globalSettings: { game_system: HERBAL }, editData: { building_type: 'apothecary' } });
      expect(groups().map((g) => g[0])).toEqual(['THIS GAME\'S SHOPS', 'SHOPS', 'OTHER BUILDINGS']);
      expect(groups()[0]).toEqual(['THIS GAME\'S SHOPS', 'Apothecary']);
      expect((screen.getByLabelText('Building type') as HTMLSelectElement).value).toBe('apothecary');
      expect(screen.getByLabelText('Buy-back rate for this shop')).toBeInTheDocument();
    });

    it('one turned off, or another game\'s, still shown on a building that has it, so saving keeps it; no shop', () => {
      editView({ globalSettings: { game_system: HERBAL }, editData: { building_type: 'fence' } });
      expect(groups()[0]).toEqual(['THIS GAME\'S SHOPS', 'Apothecary', 'Fence (not in this game)']);
      expect(screen.queryByLabelText('Buy-back rate for this shop')).toBeNull();
      cleanup();
      editView({ globalSettings: { game_system: HERBAL }, editData: { building_type: 'tavern' } });
      expect((screen.getByLabelText('Building type') as HTMLSelectElement).value).toBe('tavern');
      expect(screen.getByRole('option', { name: 'tavern (not in this game)' })).toBeInTheDocument();
    });

    it('none in a game that makes none', () => {
      editView({ globalSettings: { game_system: 'cyberpunk_red' } });
      expect(groups().map((g) => g[0])).toEqual(['SHOPS', 'OTHER BUILDINGS']);
      expect(screen.queryByRole('option', { name: /not in this game/ })).toBeNull();
    });
  });

  it('is there under every system, named the way that game names them', () => {
    editView({ globalSettings: { game_system: 'shadowrun_6e' } });
    expect(screen.getByLabelText('Building type')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Street Doc' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Ripperdoc' })).not.toBeInTheDocument();
  });

  it('tells the GM how to stock a shop that has nothing to sell', async () => {
    // Outside CWN a new shop is empty until the GM uploads something, and this is where
    // the shop is being set up - so this is where they are told how.
    const setIsCatalogueOpen = vi.fn();
    editView({
      globalSettings: { game_system: 'cyberpunk_red' },
      editData: { building_type: 'gun_shop' },
      props: { setIsCatalogueOpen },
    });
    expect(screen.getByRole('note', { name: 'How to stock this shop' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'OPEN IT' }));
    expect(setIsCatalogueOpen).toHaveBeenCalledWith(true);
  });

  it('says nothing about stocking a CWN shop, or a building that does not trade', () => {
    editView({ editData: { building_type: 'gun_shop' } });
    expect(screen.queryByRole('note', { name: 'How to stock this shop' })).toBeNull();
    editView({ globalSettings: { game_system: 'cyberpunk_red' }, editData: { building_type: 'bar' } });
    expect(screen.queryByRole('note', { name: 'How to stock this shop' })).toBeNull();
  });

  it('is absent under a system nothing knows', () => {
    // The server refuses it too; this only keeps the control off screens where using it
    // would return a refusal.
    editView({ globalSettings: { game_system: 'dnd_5e' } });
    expect(screen.queryByLabelText('Building type')).not.toBeInTheDocument();
  });

  describe('the building photo and GM notes', () => {
    // The controls fetch the building's notes; answer with none.
    beforeEach(() => {
      vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ notes: '' }) })));
    });
    afterEach(() => vi.unstubAllGlobals());

    it('are offered to the main admin, on a building, in any system', () => {
      // Nothing to do with shops, so not behind the shop gate.
      editView({ props: { isPrimaryAdmin: true }, globalSettings: { game_system: 'dnd_5e' } });
      expect(screen.getByText('BUILDING PHOTO')).toBeInTheDocument();
      expect(screen.getByLabelText('GM NOTES')).toBeInTheDocument();
    });

    it('are not offered to a player granted editing rights', () => {
      // They see this view too, and the server refuses them both.
      editView({ props: { isPrimaryAdmin: false } });
      expect(screen.queryByText('BUILDING PHOTO')).toBeNull();
      expect(screen.queryByLabelText('GM NOTES')).toBeNull();
    });

    it('are saved by UPDATE_DATA_POINT, after the building itself', async () => {
      // One form, one save: the notes have no button of their own.
      const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
        if (url.endsWith('/gm-notes') && !init?.method) return { ok: true, json: async () => ({ notes: 'Old' }) };
        if (url.endsWith('/gm-notes')) return { ok: true, json: async () => JSON.parse(String(init!.body)) };
        return { ok: true, json: async () => ({}) };
      });
      vi.stubGlobal('fetch', fetchMock);
      editView({ props: { isPrimaryAdmin: true, targetObject: new THREE.Group() } });

      await userEvent.type(await screen.findByDisplayValue('Old'), ' and new');
      await userEvent.click(screen.getByRole('button', { name: 'UPDATE_DATA_POINT' }));

      await waitFor(() => expect(screen.getByText('CHANGES_SAVED')).toBeInTheDocument());
      const writes = fetchMock.mock.calls.filter(([, i]) => i?.method).map(([u, i]) => `${i!.method} ${u}`);
      expect(writes[0]).toBe('PUT /api/locations/7');
      expect(writes).toContain('PUT /api/locations/7/gm-notes');
      expect(writes.indexOf('PUT /api/locations/7/gm-notes')).toBeGreaterThan(0);
    });

    it('says what did not save instead of CHANGES_SAVED', async () => {
      vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
        if (url.endsWith('/gm-notes') && !init?.method) return { ok: true, json: async () => ({ notes: 'Old' }) };
        if (url.endsWith('/gm-notes')) return { ok: false, json: async () => ({ error: 'Notes are limited to 20,000 characters.' }) };
        return { ok: true, json: async () => ({}) };
      }));
      editView({ props: { isPrimaryAdmin: true, targetObject: new THREE.Group() } });
      await userEvent.type(await screen.findByDisplayValue('Old'), '!');
      await userEvent.click(screen.getByRole('button', { name: 'UPDATE_DATA_POINT' }));
      expect(await screen.findByText('Notes are limited to 20,000 characters.')).toBeInTheDocument();
      expect(screen.queryByText('CHANGES_SAVED')).toBeNull();
    });

    it('are not offered on a token', () => {
      editView({ props: { isPrimaryAdmin: true }, editData: { shape: 'enemy_rhombus' } });
      expect(screen.queryByText('BUILDING PHOTO')).toBeNull();
    });
  });

  it('is absent on a token rather than a building', () => {
    // A rhombus is a person on the map, not somewhere you can walk into and buy something.
    editView({ editData: { shape: 'enemy_rhombus' } });
    expect(screen.queryByLabelText('Building type')).not.toBeInTheDocument();
  });

  it('shows what the building is already set to', () => {
    editView({ editData: { building_type: 'ripperdoc' } });
    expect((screen.getByLabelText('Building type') as HTMLSelectElement).value).toBe('ripperdoc');
  });

  it('can be cleared back to none', () => {
    editView({ editData: { building_type: '' } });
    expect((screen.getByLabelText('Building type') as HTMLSelectElement).value).toBe('');
  });
});

describe('a picked bridge (2026-12-24)', () => {
  const rows: BridgeRow[] = [1, 2].map((id) => ({
    id, points: JSON.stringify([{ x: 0, z: id * 20 }, { x: 60, z: id * 20 }]), height: 4, width: 6, ramp_length: 9, pillar_spacing: 12, photo_url: '/a.png',
  }));
  let answers = true;
  beforeEach(() => {
    answers = true;
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: answers, json: async () => ({ notes: '' }) })));
  });
  afterEach(() => vi.unstubAllGlobals());
  /** The panel as the app holds it: what is picked and which page is open are the app's. */
  function Held({ first = rows, ...more }: { first?: BridgeRow[]; [prop: string]: unknown }) {
    const [view, setView] = React.useState('list');
    const [left, setLeft] = React.useState(first);
    const [id, setId] = React.useState<number | undefined>(1);
    const bridges = mapBridges(left, []);
    return (<>
      <button onClick={() => setId(2)}>PICK_OTHER</button>
      <button onClick={() => setLeft([rows[1]])}>GONE</button>
      <AdminPanel {...baseProps()} view={view} setView={setView} bridges={bridges} selectedBridge={bridges.find((b) => b.id === id)} setSelectedBridge={() => setId(undefined)} {...more} />
    </>);
  }
  const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

  it('is named in CURRENT_SELECTION, and let go by its X', async () => {
    render(<Held currentLocBattleMaps={[]} />);
    const box = screen.getByText('CURRENT_SELECTION:').parentElement!;
    expect(within(box).getByText('BRIDGE 1')).toBeInTheDocument();
    // What a building has besides, a bridge doesn't.
    expect(within(box).getAllByRole('button').map((b) => b.textContent)).toEqual(['X', 'EDIT', 'DEL']);
    await userEvent.click(within(box).getByRole('button', { name: 'X' }));
    expect(screen.queryByText('CURRENT_SELECTION:')).toBeNull();
  });

  it('has the way onto its battle maps, and to change them for the main admin (2026-12-24)', async () => {
    const [enterBattleMap, openBattleMaps] = [vi.fn(), vi.fn()];
    const { unmount } = render(<Held enterBattleMap={enterBattleMap} openBattleMaps={openBattleMaps} currentLocBattleMaps={[{ id: 1 }, { id: 2 }]} isPrimaryAdmin />);
    await press('ENTER_BATTLE_MAP (2)');
    expect(enterBattleMap).toHaveBeenCalledExactlyOnceWith(battlePlaceOf(1));
    await press('EDIT');
    // The one in the form, also when another is picked meanwhile.
    await press('PICK_OTHER');
    await press('BATTLE MAPS');
    expect(openBattleMaps).toHaveBeenCalledExactlyOnceWith(battlePlaceOf(1));
    unmount();
    render(<Held openBattleMaps={openBattleMaps} isPrimaryAdmin={false} />);
    await press('EDIT');
    expect(screen.queryByRole('button', { name: 'BATTLE MAPS' })).toBeNull();
  });

  it('is not shown while structures are picked by the batch', () => {
    render(<Held isBatchSelecting />);
    expect(screen.queryByText('BRIDGE 1')).toBeNull();
  });

  it('opens in its form, keeps it when something else is picked, and is back at the list once saved', async () => {
    const refreshOverpasses = vi.fn();
    render(<Held refreshOverpasses={refreshOverpasses} />);
    await press('EDIT');
    await userEvent.type(screen.getByLabelText('NAME'), 'Toll Span');
    await press('PICK_OTHER');
    expect(screen.getByLabelText('NAME')).toHaveValue('Toll Span');
    await press('UPDATE_BRIDGE');
    expect(await screen.findByText('CHANGES_SAVED')).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Edit bridge' })).toBeNull();
    expect(refreshOverpasses).toHaveBeenCalled();
    expect(vi.mocked(fetch).mock.calls.filter(([, i]) => i?.method).map(([url, i]) => [i!.method, url, i!.body])).toEqual([['PUT', '/api/overpasses/1', '{"name":"Toll Span"}']]);
  });

  it.each([[true, 1], [false, 0]])('shows the photo and the notes when the main admin is %s', async (isPrimaryAdmin, count) => {
    render(<Held isPrimaryAdmin={isPrimaryAdmin} />);
    await press('EDIT');
    expect(screen.queryAllByText('BRIDGE PHOTO')).toHaveLength(count);
  });

  it('closes its form when the bridge is gone', async () => {
    render(<Held />);
    await press('EDIT');
    expect(screen.getByRole('form', { name: 'Edit bridge' })).toBeInTheDocument();
    await press('GONE');
    await waitFor(() => expect(screen.getByRole('button', { name: '+ ADD_NEW_STRUCTURE' })).toBeInTheDocument());
    expect(screen.queryByRole('form', { name: 'Edit bridge' })).toBeNull();
  });

  it('is taken down only after a yes, and says so when it was not', async () => {
    const refreshOverpasses = vi.fn();
    render(<Held refreshOverpasses={refreshOverpasses} />);
    const deletes = () => vi.mocked(fetch).mock.calls.filter(([, i]) => i?.method === 'DELETE').map(([url, i]) => [url, (i!.headers as Record<string, string>).Authorization]);
    await press('DEL');
    expect(screen.getByText('DELETE BRIDGE [BRIDGE 1]?')).toBeInTheDocument();
    await press('CANCEL');
    expect(deletes()).toEqual([]);
    await press('DEL');
    await press('CONFIRM');
    await waitFor(() => expect(refreshOverpasses).toHaveBeenCalledTimes(1));
    expect(deletes()).toEqual([['/api/overpasses/1', 'Bearer admintoken']]);
    answers = false;
    await press('DEL');
    await press('CONFIRM');
    expect(await screen.findByText('THE BRIDGE WAS NOT DELETED')).toBeInTheDocument();
    expect(refreshOverpasses).toHaveBeenCalledTimes(1);
  });
});
