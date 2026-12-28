import { useRef } from 'react';
import type * as THREE from 'three';
import { useTokenFace } from './useTokenFace';
import { discReach } from '../utils/photoDisc';
import { sideColor, type Side } from '../utils/tokenGem';
import { shadowed } from '../utils/tokenLook';
import type { TokenParts } from '../utils/tokenBody';

/** Of a token's row, what says how it looks. */
export interface Looks {
  name?: string | null; owner?: string | null; color?: string | null; district_color?: string | null; token_color?: string | null; token_ring?: string | null;
  portrait_url?: string | null; portrait_crop?: string | null; portrait_shadow_filter?: number | null;
}

/**
 * How a token looks (components/TokenBody.tsx draws it, utils/tokenBody.ts moves it): its color, a player's own or the one the GM gave an NPC, else
 * its side's; who is on it, where tokens are photos; and how far that reaches from its middle, undefined for a shape.
 */
export function useTokenBody(side: Side, location: Looks, photo: boolean, isBattleMap: boolean) {
  const parts: TokenParts = { turn: useRef<THREE.Group>(null), core: useRef<THREE.Group>(null), disc: useRef<THREE.Group>(null), stem: useRef<THREE.Group>(null), there: useRef(0) };
  const color = side === 'player' ? location.district_color || location.color || '#0c2b0c' : sideColor(side, location.token_color);
  const face = useTokenFace(photo ? { name: location.name || location.owner || '', color, portrait_url: location.portrait_url, portrait_crop: location.portrait_crop, shadow: side !== 'player' && shadowed(location) } : null);
  return { parts, color, face: face?.canvas ?? null, reach: photo ? discReach(isBattleMap, !!face?.out) : undefined };
}
