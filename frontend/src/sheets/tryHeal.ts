// HEAL ▾ on TRY IT (approved mockup docs/mockups/try-it-magic.html, 2026-12-16, all A): a HEALING rolled on TRY IT's sheet sent from its
// tray, by the table's own picker (components/HealTo.tsx), to the character, two made-up allies and, AS THE GM, the NPC to fight. The
// table's rules (backend tokens/healing.js), which keeps them on tokens: here they are on the page alone, and nothing is saved.

import type { Definition, DownKept, TryRoll } from './systemsApi';
import { onlyPutsOn, type HealPerson, type RollHeal } from './healTo';
import type { PretendToken } from './tryIt';
import type { TryTarget } from './tryTarget';
import { itemTypes } from './itemTypes';
import { itemList } from './items';
import { choiceLists, featureList, type Feature } from './choices';

/** An ally to heal, made up: their health as typed. */
export interface Ally { id: number; name: string; current: number; max: number; /** Temporary health given (2026-12-28). */ temp?: number }
/** Who there is to heal besides the character (Q1 A): one hurt, one down. */
export const ALLIES: Ally[] = [{ id: 2, name: 'ALLY 1', current: 6, max: 20 }, { id: 3, name: 'ALLY 2', current: 0, max: 18 }];
/** The most health an ally has. */
export const MOST_HEALTH = 9999;
/** The character's place in the picker, and the first NPC's: each NPC made after has the next, a new one to heal. */
export const CHARACTER = 1;
export const FIRST_NPC = 10;

/** An ally's health typed: whole, their most at least 1, never more than their most. */
export const withAlly = (allies: Ally[], id: number, patch: { current?: number; max?: number }): Ally[] => allies.map((a) => {
  if (a.id !== id) return a;
  const held = (n: number | undefined, was: number, least: number) => (n === undefined || !Number.isFinite(n) ? was : Math.min(MOST_HEALTH, Math.max(least, Math.round(n))));
  const max = held(patch.max, a.max, 1);
  return { ...a, max, current: Math.min(max, held(patch.current, a.current, 0)) };
});

/** The health models an amount heals (backend featureHealing.js healsByAmount). */
const BY_AMOUNT = ['pool', 'tracks', 'typed', 'wounds', 'locations'];
/** Whether the draft has anything to send an ally (Q4 A): a HEALING column, a feature that HEALS on an option or an item, or one that PUTS a condition ON who they pick. */
export const draftHeals = (def: Definition, model: string | null): boolean => {
  const byAmount = !!model && BY_AMOUNT.includes(model);
  const heals = (fs: Feature[] | undefined) => (Array.isArray(fs) ? fs : []).some((f) => (byAmount && !!f.healing) || f.puts_on?.who === 'picked');
  return byAmount && itemTypes(def).some((t) => t.columns.some((c) => c.kind === 'heal')) || itemList(def).some((i) => heals(i.features))
    || choiceLists(def).some((l) => l.options.some((o) => heals(featureList(o))));
};

/** Everyone there to heal, as the picker lists them: an enemy only AS THE GM (Q2 A), as at the table. */
export const healPeople = (at: { name: string; token: PretendToken; down: DownKept | null; allies: Ally[]; npc: { id: number; target: TryTarget } | null }, gm: boolean): HealPerson[] => [
  { locationId: CHARACTER, name: at.name.toUpperCase(), current: at.token.current, max: at.token.max, temp: at.token.temp, state: at.down ? (at.down.state === 'dead' ? 'dead' : 'down') : null, healed: false },
  ...at.allies.map((a): HealPerson => ({ locationId: a.id, name: a.name, current: a.current, max: a.max, temp: a.temp ?? 0, state: a.current <= 0 ? 'down' : null, healed: false })),
  ...(gm && at.npc ? [{ locationId: at.npc.id, name: at.npc.target.name.toUpperCase(), current: at.npc.target.current, max: at.npc.target.max, state: null, healed: false }] : []),
];

/** A HEALING kept with its line in TRY IT's tray: as the table's, with who it went to by their place in the picker. */
export interface TryHealing extends RollHeal { to: number[]; /** The condition it puts on, by id, and one that goes to the character at once (2026-12-28). */ puts?: string; self?: true }
/** A roll heard, its HEALING kept as `rollId`; any other roll as it came. */
export const withHealing = (roll: TryRoll, rollId: number): TryRoll => {
  const heal = roll.heal as { what: string; total: number; how: RollHeal['how'] } | undefined;
  if (!heal) return roll;
  const kept: TryHealing = { rollId, ...heal, from: String(roll.userName ?? ''), left: heal.total, healed: [], to: [] };
  return { ...roll, heal: kept };
};

/** The picker's people among `ids`, those it healed already marked (a split may go to one again). */
export const peopleAsked = (heal: TryHealing, people: HealPerson[], ids: unknown): HealPerson[] => people
  .filter((p) => Array.isArray(ids) && ids.includes(p.locationId)).map((p) => ({ ...p, healed: heal.how !== 'split' && heal.to.includes(p.locationId) }));

/** A send checked whole before any of it is done, refused in the table's words. */
export const checkHeal = (heal: TryHealing | null, given: unknown, people: HealPerson[], gm: boolean): { error: string } | { picks: { person: HealPerson; amount: number }[] } => {
  if (!heal) return { error: 'That roll can\'t be sent' };
  const to = Array.isArray(given) ? given as { locationId: number; amount?: number }[] : [];
  if (!to.length) return { error: 'Pick who it heals' };
  const split = heal.how === 'split';
  if (heal.how === 'one' && !gm && (heal.to.length || to.length > 1)) return { error: heal.to.length ? `It healed ${heal.healed[0].name} already` : 'It heals one person' };
  const picks: { person: HealPerson; amount: number }[] = [];
  for (const t of to) {
    const person = people.find((p) => p.locationId === t.locationId);
    if (!person) return { error: 'They are gone' };
    if (person.state === 'dead') return { error: `${person.name} is dead: healing won't bring them back` };
    if (!split && heal.to.includes(person.locationId)) return { error: `It healed ${person.name} already` };
    if (split && !(Number.isInteger(t.amount) && (t.amount as number) > 0)) return { error: `How much for ${person.name}?` };
    picks.push({ person, amount: split ? t.amount as number : heal.total });
  }
  if (split && picks.reduce((n, p) => n + p.amount, 0) > heal.left) return { error: `Only ${heal.left} left to share out` };
  return { picks };
};

/** The healing after it went to them: what is left of a split, and who it healed, a person once with all they got. */
export const withHealed = (heal: TryHealing, went: { person: HealPerson; amount: number }[]): TryHealing => went.reduce((h, { person, amount }) => {
  const had = h.to.indexOf(person.locationId);
  return {
    ...h, left: h.how === 'split' ? Math.max(0, h.left - amount) : h.left,
    to: had < 0 ? [...h.to, person.locationId] : h.to,
    healed: had < 0 ? [...h.healed, { name: person.name, amount }] : h.healed.map((x, i) => (i === had ? { ...x, amount: x.amount + amount } : x)),
  };
}, heal);

/**
 * The log's line, as the table's: "MEND → ALLY 2 · HEALS 8 · BACK UP · 8 / 18", led by who healed. Temporary health (2026-12-28), `amount` of it, the
 * higher kept; a condition put on said last, `already` where it was on.
 */
export const healedLine = (heal: RollHeal, person: HealPerson, after: { current: number; max: number }, amount = heal.total, already = false): string => {
  const got = onlyPutsOn(heal) ? '' : heal.temp ? ((person.temp ?? 0) > amount ? ` · KEEPS THE ${person.temp} TEMPORARY HEALTH THEY HAVE` : ` · ${amount} TEMPORARY HEALTH`)
    : ` · HEALS ${Math.max(0, after.current - person.current)}${person.state === 'down' || (person.current <= 0 && after.current > 0) ? ' · BACK UP' : ''} · ${after.current} / ${after.max}`;
  return `${heal.from.toUpperCase()} · ${heal.what} → ${person.name}${got}${heal.putsOn ? ` · ${heal.putsOn.toUpperCase()} ON${already ? ' ALREADY' : ''}` : ''}`;
};
