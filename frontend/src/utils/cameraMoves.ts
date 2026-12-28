import * as THREE from 'three';
import type { CameraControlsImpl } from '@react-three/drei';
import { pointInWater, type WaterPolygon } from '../cityGen/water';
import { deckAt, type Decks } from './decks';
import { DECK_THICKNESS } from './overpassHelpers';

// How the cameras of the city and the battle maps move, and how the stream's camera matches the GM's (the user, 2026-12-24). Pure: the
// components in Camera.tsx, Streamer.tsx and BattleMapScene.tsx only pass on what these work out.

/** The controls of the city and of a battle map, as the canvas has them: none until they are mounted, so what uses them asks first. */
export const mapControls = (controls: unknown) => ((controls as CameraControlsImpl | null)?.setOrbitPoint ? controls as CameraControlsImpl : null);

/** The camera never comes nearer the ground than this. */
export const LOWEST = 2;
/** Nor farther than this from what it turns around, and nearer still with a RENDER DISTANCE (renderDistance.ts zoomOut). */
export const FARTHEST = 1800;
/** Nor nearer than this. */
export const NEAREST = 3;

/** The city's own camera, told from the one the canvas starts with and a battle map's. */
export const CITY_CAMERA = 'city-camera';
/**
 * What the city's controls are set to. They turn it (the right button) and zoom it (the middle one and the wheel), in their own numbers; the
 * left drag is ours (Camera.tsx).
 */
export const CITY_CONTROLS = {
  dollyToCursor: true, minDistance: NEAREST, maxDistance: FARTHEST, mouseButtons: { left: 0, right: 1, middle: 16, wheel: 16 },
} as const;

export interface Size { width: number; height: number }

/**
 * The point a camera looks at, `distance` ahead of it. Never the controls' own target: after a click that is the place clicked, wherever
 * on the screen it is, and the camera stands off to the side of it (its focal offset).
 */
export const lookPoint = (camera: { position: THREE.Vector3; quaternion: THREE.Quaternion }, distance: number) =>
  new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).multiplyScalar(distance).add(camera.position);

/** How far under the horizon a ray counts as pointing at least. Nearer to it, a pixel would be a jump across the map. */
const FLATTEST = 0.08;

/** Where a ray lands on the level plane at `height`, the camera being above it. */
export const groundUnder = ({ origin, direction }: { origin: THREE.Vector3; direction: THREE.Vector3 }, height: number) => {
  const far = (origin.y - height) / Math.max(-direction.y, FLATTEST);
  return new THREE.Vector3(origin.x + direction.x * far, height, origin.z + direction.z * far);
};

/** The level the map is dragged at: that of what was grabbed, but well under the camera, or a roof beside it would throw the map about. */
export const grabHeight = (grabbed: number, camera: number) => Math.min(grabbed, camera / 2);

/** Straight over some places on the ground, high enough to see all of them with room around, and never nearer than the generator's own view. */
export const viewFromAbove = (places: { x: number; z: number }[], { fov, aspect }: { fov: number; aspect: number }, farthest = FARTHEST) => {
  const xs = places.map((p) => p.x), zs = places.map((p) => p.z);
  const [left, right, back, front] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const slope = Math.tan(THREE.MathUtils.degToRad(fov) / 2);
  const height = 1.3 * Math.max((front - back) / 2 / slope, (right - left) / 2 / (slope * aspect));
  return { x: (left + right) / 2, z: (back + front) / 2, height: THREE.MathUtils.clamp(height, 100, farthest) };
};

/** Every key that moves the camera, as [right, forward]. W and the up arrow do the same. */
export const MOVE_KEYS: Record<string, readonly [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1],
  KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

/** Which way the keys held down move, no faster on a diagonal; null for no way. */
export const keyMove = (held: Iterable<string>) => {
  let right = 0, forward = 0;
  for (const key of held) { const [r, f] = MOVE_KEYS[key] ?? [0, 0]; right += r; forward += f; }
  const long = Math.hypot(right, forward);
  return long ? { right: right / long, forward: forward / long } : null;
};

/** How fast the keys cross the city, in units a second: quicker the higher the camera, so it feels the same near and far. */
export const citySpeed = (height: number) => THREE.MathUtils.clamp(height * 0.55, 15, 900);

/** And a battle map: half of what is seen of it, a second. */
export const battleSpeed = (size: Size, zoom: number) => size.height / zoom / 2;

// ─── On foot ─────────────────────────────────────────────────────────────────

/** How high the eyes are above what is stood on, some two cars', how fast they go, and with Shift, how near a wall they come, and what is stepped onto or over. */
export const EYES = 1, WALK = 14, RUN = 35, BESIDE = 0.4, STEP = 0.8;

/** How far they turn for each pixel the mouse goes. */
export const LOOK = 0.002;

/** As much of a building's part as stands in the way. Its `y` is its foot; turned upright only. */
export interface Block { shape: string; x: number; y: number; z: number; width: number; height: number; depth: number; rotation?: number | null }
export interface Around { blocks: Block[]; decks: Decks; water: WaterPolygon[] }
/** Where someone is on foot, and how high what they stand on is. */
export interface Foot { x: number; z: number; floor: number }

const within = (b: Block, x: number, z: number) => {
  const [cos, sin] = [Math.cos(b.rotation || 0), Math.sin(b.rotation || 0)];
  const across = ((x - b.x) * cos - (z - b.z) * sin) / (b.width / 2 + BESIDE), deep = ((x - b.x) * sin + (z - b.z) * cos) / (b.depth / 2 + BESIDE);
  return b.shape === 'box' ? Math.max(Math.abs(across), Math.abs(deep)) < 1 : Math.hypot(across, deep) < 1;
};
const floorAt = (decks: Decks, x: number, z: number, from: number) => deckAt(decks, x, z, from + STEP) ?? 0;
/** Everything that keeps someone at this height out of a spot: walls, a road too low to go under, and water with no road over it. */
const inTheWay = ({ blocks, decks, water }: Around, { x, z, floor }: Foot): unknown[] => {
  const head = floor + EYES + BESIDE;
  const found: unknown[] = blocks.filter((b) => b.y < head && b.y + b.height > floor + STEP && within(b, x, z));
  if ((deckAt(decks, x, z, head + DECK_THICKNESS) ?? 0) > floor + STEP) found.push('road');
  if (floor === 0 && pointInWater(water, x, z)) found.push('water');
  return found;
};

/** One move on foot: up and down the ramps, along a wall rather than stuck to it, never off the side of a raised road. What someone is in the
 * middle of already, a token put inside a building, lets them out. */
export const onFoot = (from: Foot, dx: number, dz: number, around: Around): Foot => {
  // In short steps, or a slow computer walks through a thin wall.
  const steps = Math.ceil(Math.hypot(dx, dz) / BESIDE);
  let at = from;
  for (let i = 0; i < steps; i++) {
    const already = inTheWay(around, at);
    const next = [[dx, dz], [dx, 0], [0, dz]].map(([a, b]) => {
      const [x, z] = [at.x + a / steps, at.z + b / steps];
      return { x, z, floor: floorAt(around.decks, x, z, at.floor) };
    }).find((to) => at.floor - to.floor <= STEP && inTheWay(around, to).every((w) => already.includes(w)));
    if (!next) break;
    at = next;
  }
  return at;
};

/** A battle map's height, whatever its picture's size. */
export const MAP_HEIGHT = 200;
export const MAP_ZOOM = { min: 0.5, max: 20 };
/** What a battle map's controls are set to, in their own numbers: a drag moves it, held to the mouse; the wheel, the middle button or a pinch zooms; nothing turns it. */
export const BATTLE_CONTROLS = {
  dollyToCursor: true, minZoom: MAP_ZOOM.min, maxZoom: MAP_ZOOM.max, draggingSmoothTime: 0,
  // Their own 2 is right for a camera with a lens; a flat one's map ran ahead of the mouse, twice as far.
  truckSpeed: 1,
  mouseButtons: { left: 2, right: 0, middle: 32, wheel: 32 }, touches: { one: 128, two: 65536, three: 0 },
} as const;

/** The zoom that shows a whole battle map with a little room around it. `shape` is its width for a height of 1. */
export const wholeMapZoom = (size: Size, shape: number) =>
  THREE.MathUtils.clamp(Math.min(size.height, size.width / shape) / MAP_HEIGHT * 0.92, MAP_ZOOM.min, MAP_ZOOM.max);

// ─── The stream ──────────────────────────────────────────────────────────────
// The feed's window is seldom the size or the shape of the GM's. It shows everything the GM sees, as large as it fits, with the same thing in
// the middle; where its shape differs it shows a little more at two of its sides.

/** The bars LETTERBOX lays over the feed, top and bottom, leave this share of its height. */
const BETWEEN_BARS = 0.8;
const shownHeight = (feed: Size, letterbox: boolean) => feed.height * (letterbox ? BETWEEN_BARS : 1);

/** The feed's angle of view for the city, from the GM's. */
export const feedFov = (fov: number, gm: Size, feed: Size, letterbox: boolean) => {
  const wider = Math.max(feed.height / shownHeight(feed, letterbox), (gm.width / gm.height) / (feed.width / feed.height));
  return THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * wider));
};

/** The feed's zoom for a battle map, from the GM's: a zoom is pixels to a unit, so the same number shows less in a smaller window. */
export const feedZoom = (zoom: number, gm: Size, feed: Size, letterbox: boolean) =>
  zoom * Math.min(shownHeight(feed, letterbox) / gm.height, feed.width / gm.width);
