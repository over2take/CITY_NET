// What a hit plays on the map (approved mockup docs/mockups/weapon-animations.html, 2026-12-22): twelve animations, picked on an item
// type or on one item in the builder, and what color each is drawn in. The sheet never names it (answer 3). The names and what each way
// starts with are the server's (backend systemBuilder/attackWays.js); utils/attackDraw.ts draws them. Pure.

import type { Way } from './attackWays';

export type AnimationId = 'slash' | 'stab' | 'smash' | 'shot' | 'arrow' | 'burst' | 'beam' | 'blast' | 'lightning' | 'fire' | 'ice' | 'water';
/** One: its name, how long it lasts in ms, whether it crosses from the attacker, so a long way takes longer, and a strike's own color. */
interface Animation { id: AnimationId; name: string; ms: number; crosses: boolean; own?: string }

export const ANIMATIONS: Animation[] = [
  { id: 'slash', name: 'SLASH', ms: 350, crosses: false },
  { id: 'stab', name: 'STAB', ms: 320, crosses: false },
  { id: 'smash', name: 'SMASH', ms: 480, crosses: true },
  { id: 'shot', name: 'SHOT', ms: 500, crosses: true },
  { id: 'arrow', name: 'ARROW', ms: 420, crosses: true },
  { id: 'burst', name: 'BURST', ms: 480, crosses: true },
  { id: 'beam', name: 'BEAM', ms: 520, crosses: false },
  { id: 'blast', name: 'BLAST', ms: 760, crosses: true },
  { id: 'lightning', name: 'LIGHTNING STRIKE', ms: 620, crosses: false, own: '#ffe95c' },
  { id: 'fire', name: 'FIRE STRIKE', ms: 900, crosses: true, own: '#ff7a1a' },
  { id: 'ice', name: 'ICE STRIKE', ms: 850, crosses: true, own: '#7fd8ff' },
  { id: 'water', name: 'WATER STRIKE', ms: 850, crosses: true, own: '#2f8cff' },
];
const byId = new Map(ANIMATIONS.map((a) => [a.id, a]));
/** What each way plays until one is picked. */
export const STARTS: Record<Way, AnimationId> = { melee: 'slash', ranged: 'shot' };

/** The one to play: the one said, where this app has it, else as its way starts. */
export const animationOf = (id: string | null | undefined, way: Way): Animation => byId.get(id as AnimationId) ?? byId.get(STARTS[way])!;
export const animationName = (id: AnimationId): string => byId.get(id)!.name;

/** A color for each of the starter damage types, by its id, so a renamed one keeps it. PHYSICAL, and a type of the GM's own, have none. */
const TINTS: Record<string, string> = {
  fire: '#ff7a1a', cold: '#7fd8ff', lightning: '#ffe95c', acid: '#b6ff3b', poison: '#5fd35f', necrotic: '#9a6bd1', radiant: '#fff2b0', psychic: '#ff6bd6',
  force: '#b48cff', thunder: '#8fb4ff', bludgeoning: '#e0a060', piercing: '#d8e4ea', slashing: '#ff4444', energy: '#3bf0ff', kinetic: '#ffd27a', emp: '#4da6ff',
};
/** What it is drawn in: a strike its own; else its weapon's first damage type's; else red for MELEE and amber for RANGED (answer 2 A). */
export const colorOf = (animation: Animation, way: Way, damageType?: string | null): string =>
  animation.own ?? (damageType ? TINTS[damageType] : undefined) ?? (way === 'melee' ? '#ff4444' : '#ffaa00');
