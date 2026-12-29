import type { PoolWorked } from './casting';
import { choiceLists, featureList, type Feature } from './choices';
import type { FeatureShown, Worked } from './choicesShown';
import { costOn, type FeatureCost, type SlotPaid } from './featureCost';
import { itemList } from './items';
import type { Definition } from './systemsApi';
import type { CustomFieldRoll, RollPick } from './types';

// A feature's own rolls (2026-12-28; approved mockup docs/mockups/hits-and-defense.html, part 3; backend givenRoll.js): each roll it gives has a
// button on ACTIONS and beside the feature, rolling as any other does. It pays what using the feature costs, or nothing where the GM said
// so (ROLLING IT SPENDS NOTHING). The server checks, pays and rolls; this says which there are, and what is in the way.

/** The feature a roll is given by, as the server takes it: the slot picked to pay with, where it takes one. */
export type GivenAsk = { feature: string } & SlotPaid;
/** One of the system's rolls with what it is ROLLED BY (backend runtime.js renderOf rolls). */
export type RollShown = CustomFieldRoll & { fields: string[]; /** Its changes are offered beside every HIT (2026-12-29). */ hits?: true };
/** Asks for a feature's roll: `then` once it is really rolled, not where the chooser was closed. */
export type RollGiven = (f: FeatureShown, rollId: string, paid: SlotPaid, then?: () => void) => void;

/** The rolls a feature gives: id and name. */
export const rollsGiven = (f: FeatureShown): { id: string; label: string }[] => (f.rollIds ?? []).map((id, i) => ({ id, label: f.rolls?.[i] ?? id }));

/** What pressing one costs on this character, and why it can't be pressed (null where it can). */
export const rollCost = (f: FeatureShown, worked: Worked, pools: PoolWorked[]): { cost: FeatureCost | null; short: string | null; says: string } => {
  if (f.rollFree) return { cost: null, short: null, says: 'Spends nothing' };
  const cost = costOn(f, worked, pools);
  const use = worked.uses[f.id];
  if (cost) return { cost, short: cost.short, says: `Spends ${cost.words}` };
  return { cost, short: use && use.spent >= use.max ? 'None left' : null, says: use ? 'Spends one use' : 'Rolls in the dice tray' };
};

/** What a roll given is rolled for: nothing to ask where it is by one thing or none, else each by its name on the sheet. */
export const rolledFor = (roll: RollShown, named: (id: string) => string | undefined): { id: string; label: string }[] =>
  (roll.fields.length > 1 ? roll.fields.map((id) => ({ id, label: named(id) ?? id })) : []);

/** Every feature that gives a roll and pays for it. */
const giving = (def: Definition, rollId: string): Feature[] => [...choiceLists(def).flatMap((c) => c.options.flatMap((o) => featureList(o))), ...itemList(def).flatMap((i) => (i.features ?? []) as Feature[])]
  .filter((f) => f.rolls?.includes(rollId) && !f.roll_free);
/** The fewest one that spends as many as they pick may (2026-12-29; backend givenRoll.js spentForRoll), for its boxes to offer @spent. */
export const spentOfRoll = (def: Definition, rollId: string): number | undefined => {
  const fewest = giving(def, rollId).flatMap((f) => (f.spends && 'feature' in f.spends && f.spends.upto !== undefined ? [f.spends.count ?? 1] : []));
  return fewest.length ? Math.min(...fewest) : undefined;
};
/** The least level of slot a feature giving this roll spends (backend givenRoll.js slotForRoll), for its boxes to offer @slot; nothing where none does. */
export const slotOfRoll = (def: Definition, rollId: string): number | undefined => {
  const slots = giving(def, rollId).flatMap((f) => (f.spends && 'slot' in f.spends ? [f.spends.slot] : []));
  return slots.length ? Math.min(...slots) : undefined;
};

/** The roll and changes picked, as requestSheetRoll and TRY IT take them; nothing where nothing was picked. */
export const pickSent = (pick?: RollPick) => (pick ? { rollId: pick.rollId, changes: pick.changes, ...(pick.given ? { given: pick.given } : {}) } : {});
