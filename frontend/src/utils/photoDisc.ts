import type * as THREE from 'three';

// Where a photo token is on the map (approved mockup docs/mockups/photo-tokens.html): a disc that always faces whoever looks, the same size for
// everyone: some 50 pixels on a screen 1000 high in the city, however far out. In the city it stands on a short stem over its spot.

/** How far its ring reaches from its middle, before it grows with the distance. */
export const DISC = { city: 2.4, battle: 7.6 } as const;
/** How far over the street its foot is: the stem. */
export const STEM = 1;
/** How far over a battle map it lies. */
const OVER_MAP = 0.35;

export const discOf = (isBattleMap: boolean) => (isBattleMap ? DISC.battle : DISC.city);

/** How far it reaches up from its middle, for what hangs above it: a head out over the ring too. */
export const discReach = (isBattleMap: boolean, out: boolean) => discOf(isBattleMap) * (out ? 1.38 : 1.1);

/** How much higher it is drawn than its middle on what it stands on, `middle` over that, once it has grown `grown` times. */
export const discLift = (isBattleMap: boolean, grown: number, middle: number) => (isBattleMap ? Math.max(0, OVER_MAP - middle) : (DISC.city + STEM) * grown - middle);

/** One frame of it: facing the camera, `share` of it there, `grown` times its size. */
export const poseDisc = (disc: THREE.Object3D, stem: THREE.Object3D | null, camera: THREE.Object3D, share: number, grown: number) => {
  disc.quaternion.copy(camera.quaternion);
  disc.scale.setScalar(share * grown);
  stem?.scale.setScalar(share * grown);
};
