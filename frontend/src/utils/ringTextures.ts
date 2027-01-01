import * as THREE from 'three';
import { inkOf } from './photoToken';
import { PAD, ringMoves, ringOf, STILL } from './ringPatterns';

// The rings on the map: one picture for each pattern and color, however many tokens wear it, drawn again while it moves and is in sight.

/** Its picture's width and height, for one some 50 pixels across in the city and a few hundred on a battle map zoomed in. */
const SIZE = 320;
/** Seconds between two drawings of it: some twenty in a second. */
const EVERY = 0.048;

export interface Ring { map: THREE.CanvasTexture; draw: (t: number) => void; moves: boolean; users: number; drawnAt: number }

const rings = new Map<string, Ring>();
const keyOf = (id: string | null | undefined, color: string, background: string) => [ringOf(id).id, color, background].join();

/** For the map: kept as the canvas has it, its see-through edges and all (components/PhotoToken.tsx reads it so). */
export const mapOf = (canvas: HTMLCanvasElement) => {
  const map = new THREE.CanvasTexture(canvas);
  map.premultiplyAlpha = true;
  map.anisotropy = 4;
  return map;
};

/** The ring of a token, until it is given back (dropRing). */
export const takeRing = (id: string | null | undefined, color: string, background: string): Ring => {
  const key = keyOf(id, color, background);
  let ring = rings.get(key);
  if (!ring) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const g = canvas.getContext('2d'), ink = inkOf(color, background), pattern = ringOf(id), map = mapOf(canvas);
    const draw = (t: number) => {
      if (!g) return;
      g.setTransform(1, 0, 0, 1, SIZE / 2, SIZE / 2);
      g.clearRect(-SIZE / 2, -SIZE / 2, SIZE, SIZE);
      pattern.draw(g, SIZE / 2 / PAD, ink, t);
      map.needsUpdate = true;
    };
    ring = { map, draw, moves: ringMoves(id), users: 0, drawnAt: STILL };
    draw(STILL);
    rings.set(key, ring);
  }
  ring.users += 1;
  return ring;
};

export const dropRing = (ring: Ring) => {
  ring.users -= 1;
  if (ring.users > 0) return;
  ring.map.dispose();
  for (const [key, r] of rings) if (r === ring) rings.delete(key);
};

/** A ring in sight, at `t` seconds of the map's clock; still, as it holds still. Drawn once however many tokens ask in a frame. */
export const turnRing = (ring: Ring, t: number, moving: boolean) => {
  const at = moving && ring.moves ? t : STILL;
  if (at === ring.drawnAt || (at !== STILL && Math.abs(at - ring.drawnAt) < EVERY)) return;
  ring.drawnAt = at;
  ring.draw(at);
};
