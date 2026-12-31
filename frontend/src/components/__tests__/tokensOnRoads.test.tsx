import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import * as THREE from 'three';

/** Tokens on the raised roads of the city map (owner, 2026-12-24: "always on top"): where each kind is drawn, dragged and put. */

type Frame = (state: object, delta: number) => void;
const { frames, raycaster, canvas, view } = vi.hoisted(() => ({
  frames: [] as Frame[], raycaster: { ray: null as unknown }, canvas: { on: {} as Record<string, (e: object) => void> }, view: { camera: null as unknown },
}));
vi.mock('@react-three/fiber', () => ({
  useFrame: (run: Frame) => { frames.push(run); },
  useThree: () => ({
    controls: { enabled: true, setLookAt: () => {}, setFocalOffset: () => {}, update: () => {} }, raycaster, camera: view.camera,
    gl: { domElement: {
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
      addEventListener: (name: string, run: (e: object) => void) => { canvas.on[name] = run; }, removeEventListener: () => {},
    } },
  }),
}));
vi.mock('@react-three/drei', () => ({ Html: ({ children }: { children: unknown }) => <div>{children as string}</div>, Line: () => null }));
vi.mock('../../HealthBar', () => ({ HealthBar: () => null }));

import { EnemyRhombus, FriendlyRhombus, PlayerRhombus } from '../Rhombuses';
import { DistrictInteractions } from '../MapElements';
import { TokenPreview } from '../TokenPreview';
import { mapDecks } from '../../utils/decks';

/** 8 up and 6 wide along x, from 0 to 60, its ramps 20 long: its top at 8.25. */
const decks = mapDecks([{ id: 1, points: [{ x: 0, z: 0 }, { x: 60, z: 0 }], height: 8, width: 6, ramp_length: 20, pillar_spacing: 12 }]);
const places = () => (window as unknown as { activeRhombuses: Record<number, THREE.Vector3> }).activeRhombuses;
/** The pointer over a spot, from a camera high up at one side. */
const point = (x: number, y: number, z: number) => {
  const from = new THREE.Vector3(30, 60, 60);
  raycaster.ray = new THREE.Ray(from, new THREE.Vector3(x, y, z).sub(from).normalize());
};
/** What the canvas would give each part it draws. */
const dress = (container: HTMLElement) => container.querySelectorAll('*').forEach((el) => {
  Object.assign(el, { position: new THREE.Vector3(), rotation: new THREE.Euler(), quaternion: new THREE.Quaternion(), scale: new THREE.Vector3(), parent: el.parentElement });
  if (el.tagName === 'GROUP') Object.defineProperty(el, 'children', { value: [], configurable: true });
});
const run = (seconds: number) => act(() => {
  const state = { camera: { position: new THREE.Vector3(30, 60, 60) }, clock: { elapsedTime: 1 } };
  for (let i = 0; i < seconds * 60; i++) frames[frames.length - 1](state, 1 / 60);
});
const move = (el: Element, by: number) => {
  const e = new MouseEvent('pointermove', { bubbles: true, buttons: 1 });
  Object.defineProperties(e, { movementX: { value: by }, movementY: { value: 0 } });
  act(() => { el.dispatchEvent(e); });
};

const socket = { emit: vi.fn(), on: vi.fn(), off: vi.fn() };
const onClick = vi.fn();
const common = { onClick, isSelected: false, setTargetObject: vi.fn(), refreshLocations: vi.fn(), setIsDragging: vi.fn(), socket, roads: [], measureMode: false, isBattleMap: false, token: 'gm', userName: 'GHOST' };
const loc = (x: number, z: number, y = 0.1) => ({ id: 1, x, y, z, width: 2, height: 2, depth: 2, name: '', color: '#00ff00', owner: 'GHOST' });
type Row = ReturnType<typeof loc>;
type Made = (l: Row, more?: object) => ReactElement;
const kinds: [string, number, Made][] = [
  ['enemy', 0.5, (l, more) => <EnemyRhombus location={l} {...common} decks={decks} {...more} />],
  ['friendly', 0.5, (l, more) => <FriendlyRhombus location={l} {...common} decks={decks} {...more} />],
  ['player', 1, (l, more) => <PlayerRhombus location={l} {...common} activeUsers={[{ userName: 'GHOST' }]} battleMapPos={null} decks={decks} {...more} />],
];

beforeEach(() => {
  frames.length = 0;
  vi.clearAllMocks();
  // Long since put there: drawn whole.
  vi.useFakeTimers({ now: 1_800_000_000_000 });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const show = (el: ReactElement) => {
  const { container } = render(el);
  vi.advanceTimersByTime(5000);
  dress(container);
  return container;
};

describe.each(kinds)('the %s token', (_, rest, made) => {
  it('stands on the road above its spot, on the street beside it, and where it was put on a battle map', () => {
    show(made(loc(30, 0)));
    run(0.1);
    expect(places()[1].y).toBeCloseTo(8.25 + rest, 5);
    show(made(loc(30, 9)));
    run(3);
    expect(places()[1].y).toBeCloseTo(0.1 + rest, 2);
    show(made(loc(30, 0), { decks: null }));
    run(3);
    expect(places()[1].y).toBeCloseTo(0.1 + rest, 2);
  });

  it('dragged onto a road goes to the spot on it that is pointed at, and up there', () => {
    const container = show(made(loc(30, 20)));
    run(0.1);
    const grip = container.querySelector('mesh[name="token-body"]')!;
    point(30, 0.1 + rest, 20);
    fireEvent.pointerDown(grip);
    point(32, 8.25 + rest, 1);
    move(grip, 40);
    run(4);
    expect(places()[1].y).toBeCloseTo(8.25 + rest, 2);
    // Held by its middle, so its foot is a little off what is pointed at.
    expect(Math.hypot(places()[1].x - 32, places()[1].z - 1)).toBeLessThan(0.6);
    fireEvent.pointerUp(grip);
    const [name, sent] = socket.emit.mock.calls.find(([n]) => n === 'moveRhombusPath')!;
    expect([name, sent.id, sent.waypoints[0]]).toEqual(['moveRhombusPath', 1, { x: 30, z: 20 }]);
    const end = sent.waypoints[29];
    expect(Math.hypot(end.x - 32, end.z - 1)).toBeLessThan(0.6);
  });

  it('picked up again, stays in the hand when its place from the move before is written down', () => {
    const { container, rerender } = render(made(loc(30, 20)));
    vi.advanceTimersByTime(5000);
    dress(container);
    run(0.1);
    const grip = container.querySelector('mesh[name="token-body"]')!;
    point(30, 0.1 + rest, 20);
    fireEvent.pointerDown(grip);
    point(30, 0.1 + rest, 40);
    move(grip, 40);
    rerender(made(loc(30, 24)));
    dress(container);
    run(4);
    expect(places()[1].z).toBeCloseTo(40, 0);
    fireEvent.pointerUp(grip);
    // Let go, a new place counts again.
    rerender(made(loc(30, 30)));
    run(4);
    expect(places()[1].z).toBeCloseTo(30, 0);
  });

  it('pointed at, is still where it was drawn: a press right then is on it', () => {
    const container = show(made(loc(30, 20)));
    run(0.1);
    const group = container.querySelector('group') as unknown as THREE.Group;
    const drawn = group.position.clone();
    // Drawn higher than its place (liftOff), which is what a redraw put it back to until the next picture (2026-12-27).
    expect(drawn.y).toBeGreaterThan(places()[1].y + 0.01);
    fireEvent.pointerOver(container.querySelector('mesh[name="token-body"]')!);
    expect(group.position).toEqual(drawn);
  });

  it('the map dragged past it leaves it be, and lets go over it without a click', () => {
    const container = show(made(loc(30, 20)));
    run(0.1);
    const grip = container.querySelector('mesh[name="token-body"]')!;
    const still = () => {
      point(32, 0.1, 30);
      move(grip, 40);
      run(3);
      fireEvent.pointerUp(grip);
      expect([places()[1].x, places()[1].z]).toEqual([expect.closeTo(30, 5), expect.closeTo(20, 5)]);
      expect(onClick).not.toHaveBeenCalled();
      expect(socket.emit.mock.calls.filter(([n]) => n === 'moveRhombusPath')).toEqual([]);
    };
    still();
    // Nor after a press on it that was let go somewhere else.
    fireEvent.pointerDown(grip);
    fireEvent.pointerUp(window);
    still();
  });

  it('dragged along a road stays under the pointer, and stays put where the pointer is off the map', () => {
    const container = show(made(loc(25, 0)));
    run(0.1);
    const grip = container.querySelector('mesh[name="token-body"]')!;
    // Taken by its middle, which is above where it stands.
    point(25, 8.25 + rest, 0);
    fireEvent.pointerDown(grip);
    move(grip, 40);
    run(4);
    expect([places()[1].x, places()[1].z]).toEqual([expect.closeTo(25, 2), expect.closeTo(0, 2)]);
    point(30, 90, 0);
    move(grip, 40);
    run(4);
    expect([places()[1].x, places()[1].z]).toEqual([expect.closeTo(25, 2), expect.closeTo(0, 2)]);
  });

  it('a click opens it and does not move it, though a road is in front of it', () => {
    // On the street behind the road: the pointer is over the road too.
    const container = show(made(loc(30, -8)));
    run(0.1);
    const grip = container.querySelector('mesh[name="token-body"]')!;
    point(30, 0.1, -8);
    fireEvent.pointerDown(grip);
    move(grip, 6);
    move(grip, 6);
    run(3);
    fireEvent.pointerUp(grip);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(socket.emit.mock.calls.filter(([n]) => n === 'moveRhombusPath')).toEqual([]);
    expect([places()[1].x, places()[1].y, places()[1].z]).toEqual([expect.closeTo(30, 5), expect.closeTo(0.1 + rest, 5), expect.closeTo(-8, 5)]);
  });
});

describe('put on the map', () => {
  it('a new token\'s outline is on the road above the spot it is moved to, whatever height the group it is in is at', () => {
    for (const enemy of [true, false]) {
      const container = show(<group><TokenPreview enemy={enemy} width={2} height={2} depth={2} decks={decks} /></group>);
      const group = container.querySelector('group') as unknown as THREE.Group;
      const mesh = container.querySelector('mesh') as unknown as THREE.Mesh;
      for (const [x, y, up] of [[30, 0, 8.75], [90, 0, 0.5], [30, 3, 5.75], [30, 20, 0.5]]) {
        group.position.set(x, y, 0);
        run(0.02);
        expect(mesh.position.y).toBeCloseTo(up, 5);
      }
    }
  });

  it('a player\'s own token goes to the spot on the road they click; what a GM draws still goes to the ground', async () => {
    const camera = new THREE.PerspectiveCamera(50, 800 / 600, 0.1, 1000);
    camera.position.set(30, 60, 60);
    camera.lookAt(30, 8.25, 0);
    camera.updateMatrixWorld();
    view.camera = camera;
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal('fetch', fetch);
    const draw = vi.fn();
    const props = { locations: [], onSelectionChange: vi.fn(), setRoadTrail: draw, snapToGrid: false, setRhombusState: vi.fn(), userName: 'GHOST', refreshLocations: vi.fn(), token: '', decks };
    render(<DistrictInteractions view="list" rhombusState={{ active: true, color: '#00ff00' }} {...props} />);
    await act(async () => { canvas.on.pointerdown({ button: 0, clientX: 400, clientY: 300 }); });
    const sent = JSON.parse(fetch.mock.calls[0][1].body);
    expect([sent.x, sent.z, sent.y]).toEqual([expect.closeTo(30, 4), expect.closeTo(0, 4), 0.1]);

    render(<DistrictInteractions view="draw_roads" rhombusState={{ active: false }} {...props} />);
    act(() => canvas.on.pointerdown({ button: 0, clientX: 400, clientY: 300 }));
    const [[start]] = draw.mock.calls[0][0]([]);
    expect([start.x, start.y, start.z]).toEqual([expect.closeTo(30, 4), 0, expect.closeTo(60 - 60 * 60 / 51.75, 4)]);
  });

  it.each([['free', 4], ['straight', 2]])('a road drawn %s says so while the hand is on it, and has %i points at its end', (roadDrawMode, points) => {
    const camera = new THREE.PerspectiveCamera(50, 800 / 600, 0.1, 1000);
    camera.position.set(0, 100, .01);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    view.camera = camera;
    let lines: THREE.Vector3[][] = [];
    const setRoadTrail = (change: (had: THREE.Vector3[][]) => THREE.Vector3[][]) => { lines = change(lines); }, onRoadDrawing = vi.fn();
    render(<DistrictInteractions {...{ view: 'draw_roads', roadDrawMode, locations: [], roadTrail: [], setRoadTrail, onRoadDrawing, rhombusState: { active: false }, decks } as unknown as React.ComponentProps<typeof DistrictInteractions>} />);
    act(() => canvas.on.pointerdown({ button: 0, clientX: 400, clientY: 300 }));
    expect([lines[0].length, onRoadDrawing.mock.calls]).toEqual([2, [[true]]]);
    // The third is too near the second to be a point of its own.
    for (const clientX of [430, 460, 461]) act(() => { window.dispatchEvent(new MouseEvent('pointermove', { clientX, clientY: 300 })); });
    act(() => { window.dispatchEvent(new MouseEvent('pointerup')); });
    expect([lines.length, lines[0].length, onRoadDrawing.mock.calls]).toEqual([1, points, [[true], [false]]]);
    expect(lines[0][points - 1].x).toBeGreaterThan(5);
  });
});
