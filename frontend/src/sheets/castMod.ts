// A caster's MODIFIER (approved mockup docs/mockups/features-and-dice.html, part 4, 2026-12-28), said on a casting pool or on a feature that casts
// with ITS OWN, and read in an item's dice as @cast_mod (backend castMod.js). The builder offers the name only in a game that says one. (The sheet
// puts each spell's own number in: gearTypes.ts diceRead.) Pure.

import type { Definition } from './systemsApi';
import { choiceLists, featureList, type Feature } from './choices';
import { itemList } from './items';
import { improvementsOf } from './improvements';

export const CAST_MOD_TOKEN = '@cast_mod';

/** Whether a class of the game's, or a feature, says its MODIFIER. */
export const hasCastMod = (def: Definition): boolean => [
  ...choiceLists(def).flatMap((c) => c.options.flatMap((o) => featureList(o))),
  ...itemList(def).flatMap((i) => (i.features ?? []) as Feature[]),
  ...improvementsOf(def),
].some((f) => !!((f as Feature).pool?.mod?.trim() || f.learns?.with?.mod?.trim()));
