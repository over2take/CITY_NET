import * as THREE from 'three';

// The shapes of the map's tokens and how they turn (approved mockup docs/mockups/photo-tokens.html, 2026-12-24): each side its own shape, a
// flat color with clear edges and a core of the same shape inside. A player's is a large diamond, an enemy's a small diamond with a dark
// core, a friendly's a four-sided pyramid.

export type Side = 'player' | 'enemy' | 'friendly';

export const SIDE_COLOR = { enemy: '#ff0000', friendly: '#00ccff' } as const;
/** An NPC's color: the one the GM gave it, else its side's. */
export const sideColor = (side: 'enemy' | 'friendly', own?: string | null): string => own || SIDE_COLOR[side];
/** How much of an enemy's color its dark core has. */
const DARK = 0.0103;

/** How solid each part is once the token is all there. */
export const SOLID = { halo: 0.18, body: 0.8, core: 0.95, darkCore: 0.92, edge: 1 } as const;

const outside = (side: Side, by: number): THREE.BufferGeometry =>
  side === 'friendly' ? new THREE.ConeGeometry(0.5 * by, 0.8 * by, 4) : new THREE.OctahedronGeometry(0.5 * by);

/**
 * See-through things are drawn by how far away the middle of their bounding sphere is, then in the order they were made. Every part gets
 * the token's own middle, so they are drawn in the order TokenGem names them: from its true middle the core would be behind the body at some angles.
 */
const middled = <T extends THREE.BufferGeometry>(shape: T): T => {
  shape.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);
  return shape;
};

const shapesOf = (side: Side) => {
  const core = outside(side, 0.5);
  // The middle of the pyramid's room is nearer its foot than its tip.
  if (side === 'friendly') core.translate(0, -0.08, 0);
  const body = outside(side, 1);
  return {
    halo: middled(outside(side, 1.25)), body: middled(body), core: middled(core),
    bodyEdges: middled(new THREE.EdgesGeometry(body)), coreEdges: middled(new THREE.EdgesGeometry(core)),
  };
};

const made: Partial<Record<Side, ReturnType<typeof shapesOf>>> = {};
/** One set for every token of a side. */
export const gemShapes = (side: Side) => (made[side] ??= shapesOf(side));

const tint = (color: string, share: number) => new THREE.Color(color).lerp(new THREE.Color('#ffffff'), share);

/** What each part is painted. Selected, the edges are white. */
export const gemColors = (side: Side, color: string, selected: boolean) => {
  const edge = selected ? new THREE.Color('#ffffff') : tint(color, 0.45);
  const dark = side === 'enemy';
  return {
    body: new THREE.Color(color), edge,
    core: dark ? new THREE.Color(color).multiplyScalar(DARK) : tint(color, side === 'player' ? 0.34 : 0.5),
    coreEdge: dark ? edge : tint(color, 0.8),
  };
};

/** How fast each side turns, in a second: [round, over]. */
const TURN: Record<Side, [number, number]> = { player: [1.2, 0.6], enemy: [2.4, 1.2], friendly: [3, 1.2] };

export interface GemFrame {
  /** Since the last frame. */
  seconds: number;
  /** The map's clock, in seconds. */
  time: number;
  /** Faster than usual while it comes or goes (tokenMotion.ts). */
  speed: number;
  size: [number, number, number];
}

const against = new THREE.Euler();
const coreWay = new THREE.Quaternion();

/**
 * One frame of a token: by the time gone by, not by the frame, so a fast screen turns it no faster. The core of a player's turns against
 * its outside; those of the other two turn with theirs, and beat.
 */
export function turnGem(side: Side, turn: THREE.Object3D, core: THREE.Object3D, { seconds, time, speed, size }: GemFrame) {
  const [round, over] = TURN[side].map((a) => a * seconds * speed);
  turn.scale.set(...size);
  turn.rotation.y += round;
  turn.rotation.z += over;
  if (side === 'player') {
    // It is inside its outside, so that turn is taken off first.
    against.set(0, -turn.rotation.y, -turn.rotation.z);
    core.quaternion.setFromEuler(turn.rotation).invert().multiply(coreWay.setFromEuler(against));
  } else if (side === 'friendly') {
    // Its tip swings round and it bobs.
    turn.rotation.x = Math.sin(time * 1.5) * Math.PI * 0.2;
    turn.position.y = Math.sin(time * 3) * BOB;
    core.scale.setScalar(0.92 + Math.sin(time * 2) * 0.26);
  } else {
    core.scale.setScalar(0.9 + Math.sin(time * 4) * 0.16);
  }
}

/** How far down a token's halo can reach from its middle as it turns, for one 1 across. A friendly's corners hang lowest. */
const HANGS: Record<Side, number> = { player: 0.625, enemy: 0.625, friendly: Math.hypot(0.4, 0.5) * 1.25 };
/** How far a friendly bobs. */
const BOB = 0.2;

/**
 * How much higher a token `size` across is drawn, its middle `middle` over what it stands on: turning, or grown as the camera goes
 * further out, it never dips into the street (the user, 2026-12-27). Its place is not changed, only where it is drawn.
 */
export const liftOff = (side: Side, size: number, middle: number) =>
  Math.max(0, HANGS[side] * size + (side === 'friendly' ? BOB : 0) + 0.05 - middle);

/**
 * How clear the edges of a token `size` across are, `far` from the camera: a line is as wide on the screen however far out it is, so on a
 * small token they covered its color, and an enemy was pink.
 */
export const edgesFrom = (size: number, far: number) => Math.min(1, Math.max(0, (size / far - 0.012) / 0.045));

/** All of a token as solid as it should be, `share` of the way there, its edges `edges` of that. Each part keeps its own in userData. */
export function fadeGem(share: number, edges: number, ...parts: THREE.Object3D[]) {
  for (const part of parts) {
    for (const child of part.children as THREE.Mesh[]) {
      const { solid, edge } = child.userData ?? {};
      if (solid !== undefined) (child.material as THREE.Material).opacity = solid * share * (edge ? edges : 1);
    }
  }
}
