// The changes picked for a roll by what is on somebody (approved mockup docs/mockups/spells-attacks-rerolls.html, parts 9 and 10,
// 2026-12-29): a condition TURNS ON some for its bearer's rolls (POISONED, DISADVANTAGE), or for attacks against them (RESTRAINED,
// ADVANTAGE). Started picked, with why, and the player's to turn off: the roll is asked for with what is picked. The server says which
// conditions do what (backend systemBuilder/conditionChanges.js, whose reading of them this keeps to). Pure.

import type { CustomFieldRoll } from './types';
import type { OnToken } from './tokenConditions';
import type { Way } from './attackWays';

/** A change on its bearer's rolls, on attacks against them; `from`, the step one with a number starts at. */
export interface TurnsOn { change: string; rolls: string[]; from?: number }
export interface OnThem { change: string; way?: Way; from?: number }
/** A condition that picks anything, as the server shows it: `start` what one with a number is put on at. */
export interface PickingCondition { id: string; name: string; start?: number; turns_on?: TurnsOn[]; on_them?: OnThem[] }
/** A change something picks, and what does, in capitals. */
export interface Reason { change: string; because: string[] }
/** Who the next HIT is aimed at: their name, how the attack is made unless its weapon says, and what their conditions pick on it. */
export interface AimedAt { target: string | null; way?: Way; changes: (Reason & { way?: Way })[] }
/** An attack of theirs waiting, as the server tells it: `as` the NPC's token it is made as, `sheet` that NPC's sheet; themselves with neither. */
export type Aim = AimedAt & { as: number | null; sheet: number | null };

/** A weapon's HIT that is a skill's own roll, about to be made (2026-12-29): the roll, what it is called, what picks changes for it besides what is on them, and what is done with the answer. */
export interface AskHit { roll: CustomFieldRoll; label: string; reasons: Reason[]; onRoll: (changes: string[], luck?: number) => void; onCancel: () => void }

type Change = CustomFieldRoll['changes'][number];
/** What is picked for a roll: the one change keeping dice ('' for a straight roll), and the others. */
export interface Picked { how: string; others: string[] }

const gathered = (rows: Reason[]): Reason[] => {
  const by = new Map<string, string[]>();
  for (const { change, because } of rows) by.set(change, [...new Set([...(by.get(change) ?? []), ...because])]);
  return [...by].map(([change, because]) => ({ change, because }));
};
const reached = (c: PickingCondition, value: number | undefined, from: number | undefined) => from === undefined || (value ?? c.start ?? 0) >= from;
const theirs = (game: PickingCondition[], on: OnToken[]) => on.flatMap((o) => { const c = game.find((g) => g.id === o.id); return c ? [{ c, value: o.value }] : []; });

/** What the conditions on somebody pick for their roll. */
export const turnedOn = (game: PickingCondition[], on: OnToken[], rollId: string): Reason[] => gathered(theirs(game, on)
  .flatMap(({ c, value }) => (c.turns_on ?? []).filter((t) => t.rolls.includes(rollId) && reached(c, value, t.from)).map((t) => ({ change: t.change, because: [c.name.toUpperCase()] }))));
/** What they pick on attacks against them, each with the way it is only for. */
export const onThem = (game: PickingCondition[], on: OnToken[]): AimedAt['changes'] => theirs(game, on)
  .flatMap(({ c, value }) => (c.on_them ?? []).filter((t) => reached(c, value, t.from)).map((t) => ({ change: t.change, because: [c.name.toUpperCase()], ...(t.way ? { way: t.way } : {}) })));
/** What an attack waiting picks for a HIT made `way`, as its weapon says, else as the attack was started. */
export const aimedReasons = (aim: AimedAt | null | undefined, way: Way | undefined): Reason[] => {
  const made = way ?? aim?.way;
  return (aim?.changes ?? []).filter((c) => !c.way || c.way === made).map(({ change, because }) => ({ change, because }));
};
export const joined = (...lists: Reason[][]): Reason[] => gathered(lists.flat());

/** The attack of a sheet's own waiting: a player's, or an NPC's by the token its sheet was opened from, else by the sheet. */
export const aimOf = (aims: Aim[], who: { token?: number; sheet?: number } | null): AimedAt | null =>
  aims.find((a) => (who === null ? a.as === null : who.token !== undefined ? a.as === who.token : a.as !== null && a.sheet === (who.sheet ?? null))) ?? null;

/** What a change costs, in words, and whether the sheet can pay it: what it has, and for one that adds, its highest. */
export const costOf = (cost: NonNullable<Change['cost']>, data: Record<string, unknown>) => {
  const n = Number(data[cost.from]);
  const has = Number.isFinite(n) ? n : 0;
  const name = (cost.label || cost.from).toUpperCase();
  if (cost.adds) {
    const over = cost.max !== undefined && has + cost.amount > cost.max;
    return { words: `ADDS ${cost.amount} ${name} · ${has}${cost.max !== undefined ? ` OF ${cost.max}` : ''}`, can: !over };
  }
  return { words: `COSTS ${cost.amount} ${name} · YOU HAVE ${has}`, can: has >= cost.amount };
};

/** What a roll starts with: every change something picks that can be paid for; those keeping the highest and the lowest cancel, however many. */
export const startsWith = (changes: Change[], reasons: Reason[], data: Record<string, unknown>): Picked => {
  const on = changes.filter((c) => reasons.some((r) => r.change === c.id) && (!c.cost || costOf(c.cost, data).can));
  const keeps = on.filter((c) => c.keep);
  return { how: new Set(keeps.map((c) => c.keep)).size === 1 ? keeps[0].id : '', others: on.filter((c) => !c.keep).map((c) => c.id) };
};
/** One pressed: lit, or put out; of those keeping dice, one at a time. */
export const pressed = (changes: Change[], picked: Picked, id: string): Picked => (changes.find((c) => c.id === id)?.keep
  ? { ...picked, how: picked.how === id ? '' : id }
  : { ...picked, others: picked.others.includes(id) ? picked.others.filter((o) => o !== id) : [...picked.others, id] });
export const isPicked = (picked: Picked, id: string) => picked.how === id || picked.others.includes(id);
/** What the server is sent. */
export const sentOf = (picked: Picked): string[] => [...(picked.how ? [picked.how] : []), ...picked.others];

/** What is picked and why, in words: '' with nothing picked and nothing to say. `undo`, how one started is put out here. */
export const pickedWords = (changes: Change[], reasons: Reason[], picked: Picked, undo = 'Press it to turn it off.'): string => {
  const named = (id: string) => (changes.find((c) => c.id === id)?.label ?? id).toUpperCase();
  const known = reasons.filter((r) => changes.some((c) => c.id === r.change));
  const keeps = known.filter((r) => changes.find((c) => c.id === r.change)!.keep);
  const both = new Set(keeps.map((r) => changes.find((c) => c.id === r.change)!.keep)).size > 1;
  const why = (r: Reason) => `${named(r.change)}: ${r.because.join(', ')}`;
  const says = (r: Reason) => `${r.because.join(', ')} ${r.because.length > 1 ? 'say' : 'says'} ${named(r.change)}.`;
  const alone = (r: Reason) => (isPicked(picked, r.change) ? `${why(r)}. ${undo}`
    : `${says(r)} ${picked.how && keeps.includes(r) ? `You picked ${named(picked.how)}.` : 'You turned it off.'}`);
  const said = [
    ...(both ? [`${keeps.map(why).join(' · ')}. ${picked.how ? `You picked ${named(picked.how)}.` : 'They cancel to a straight roll.'}`] : keeps.map(alone)),
    ...known.filter((r) => !keeps.includes(r)).map(alone),
  ];
  return said.length ? said.join(' ') : sentOf(picked).length ? 'Your own pick, for this roll.' : '';
};
