// MELEE or RANGED as logic (approved mockup docs/mockups/weapon-animations.html, 2026-12-22): how a thing attacks, said by its item
// type and by one item over it, mirroring the server (backend systemBuilder/attackWays.js). It decides what the HIT plays on the map,
// which the server says, and the tag on a line of ACTIONS. Pure.

import type { LineColumns } from './gearTypes';
import { STARTS, type AnimationId } from './attackPlays';

export type Way = 'melee' | 'ranged';
export const WAYS: Way[] = ['melee', 'ranged'];
/** A type as the builder and the sheet both have it, as far as this asks. */
interface Attacking { columns: { id: string; label?: string; kind: string; button?: string; reload?: string[] }[]; cast?: string; attacks?: Way; animation?: AnimationId }

const word = (v: string | undefined) => (v ?? '').trim().toUpperCase();
const isHit = (c: Attacking['columns'][number]) => c.kind === 'dice' && (c.id === 'hit' || word(c.label) === 'HIT');
const isAmmo = (c: Attacking['columns'][number]) => c.kind === 'count' && ((c.reload?.length ?? 0) > 0 || c.id === 'ammo' || word(c.label) === 'AMMO' || word(c.button) === 'FIRE');

/** Whether a type's things can attack: it has a HIT or a DAMAGE. */
export const canAttack = (type: Attacking): boolean => type.columns.some((c) => isHit(c) || c.kind === 'damage');
/** How a type attacks: as it says; else RANGED for spells and what holds ammunition, MELEE for the rest. */
export const typeAttacks = (type: Attacking): Way => type.attacks ?? (type.cast === 'pools' || type.columns.some(isAmmo) ? 'ranged' : 'melee');

/** What a hit with a type's things plays: the one picked, else as its way starts. */
export const typeAnimation = (type: Attacking): AnimationId => type.animation ?? STARTS[typeAttacks(type)];
/** What an item starts with until its own is picked: its type's, or its way's start where it attacks the other way. */
export const startAnimation = (type: Attacking, attacks?: Way): AnimationId => (attacks && attacks !== typeAttacks(type) ? STARTS[attacks] : typeAnimation(type));

/** The columns an ITEMS file says them in: only for a type that can attack, and where no column of its own has the name. */
export const attacksHeads = (type: Attacking): string[] => (canAttack(type) ? ['attacks', 'animation'].filter((h) => !type.columns.some((c) => word(c.label?.trim() || c.id) === word(h))) : []);

/** How a line of gear attacks, for its tag: only one with a HIT or a DAMAGE to roll. Its own, as an NPC's may have; its item's own, while it is of that item's type; else the type's. */
export const wayOfLine = ({ type, item, cells, attacks }: LineColumns): Way | undefined => {
  if (!cells.some((c) => (isHit(c.column) || c.column.kind === 'damage') && c.value !== undefined && String(c.value).trim() !== '')) return undefined;
  return attacks ?? (item && (item.type ?? type.id) === type.id ? item.attacks : undefined) ?? type.attacks;
};
