import type { RefObject } from 'react';
import type * as THREE from 'three';
import { discLift, poseDisc } from './photoDisc';
import { edgesFrom, fadeGem, liftOff, turnGem, type Side } from './tokenGem';

// One frame of a token as it is drawn, the same for a player, an enemy and a friendly: their shape (tokenGem.ts), or their photo (photoDisc.ts).

/** What of a token its frame moves: a shape's outside and core, or a photo's disc, the stem it stands on and how much of it is there. */
export interface TokenParts {
  turn: RefObject<THREE.Group | null>; core: RefObject<THREE.Group | null>;
  disc: RefObject<THREE.Group | null>; stem: RefObject<THREE.Group | null>; there: RefObject<number>;
}

/** How far out a token starts to grow with the distance: a photo is the same size for everyone. */
export const growsFrom = (side: Side, photo: boolean) => (photo || side === 'player' ? 100 : 120);

export interface BodyFrame {
  side: Side; photo: boolean; moving: boolean; isBattleMap: boolean;
  camera: THREE.Object3D;
  /** The map's clock, 0 where nothing moves, and the time since the last frame, in seconds; faster than usual while it comes or goes. */
  time: number; seconds: number; speed: number;
  /** How much of it is there, and how many times its size it has grown with the distance, `far` from the camera. */
  share: number; grown: number; far: number;
  /** A shape's size, before both. */
  size: [number, number, number];
  /** Its middle over what it stands on. */
  middle: number;
}

/** It turned, faced and faded as it is now. How much higher it is drawn than its place, or null while there is nothing to draw. */
export function poseToken({ turn, core, disc, stem, there }: TokenParts, f: BodyFrame): number | null {
  if (f.photo) {
    if (!disc.current) return null;
    there.current = f.share;
    poseDisc(disc.current, stem.current, f.camera, f.share, f.grown);
    return discLift(f.isBattleMap, f.grown, f.middle);
  }
  if (!turn.current || !core.current) return null;
  const size = f.size.map((s) => s * f.share * f.grown) as [number, number, number];
  turnGem(f.side, turn.current, core.current, { seconds: f.moving ? f.seconds : 0, time: f.time, speed: f.speed, size });
  fadeGem(f.share, edgesFrom(size[0], f.far), turn.current, core.current);
  return liftOff(f.side, Math.max(...size), f.middle);
}
