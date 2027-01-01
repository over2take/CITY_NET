// HEAL ▾ in the dice tray (approved mockup docs/mockups/healing-spells.html, 2026-12-15, all A): a HEALING roll its roller, or the GM,
// sends to who it heals. The server keeps the roll and says which lines may be sent, to whom and what is left (backend
// tokens/healing.js); here is who the picker offers, what it says, and what a send asks.

import { sendTargets, type SendTarget } from './sendTo';
import type { Definition } from './systemsApi';

/** Who a healing heals: one person, each of several in full, or split between them. */
export type Heals = 'one' | 'each' | 'split';
export const HEALS: { id: Heals; label: string; said: string; why: string }[] = [
  { id: 'one', label: 'ONE', said: 'HEALS ONE', why: 'One person gets it all.' },
  { id: 'each', label: 'EACH, IN FULL', said: 'HEALS EACH, IN FULL', why: 'Everyone picked gets the whole roll: one roll, not one each.' },
  { id: 'split', label: 'SPLIT BETWEEN THEM', said: 'SPLIT BETWEEN THEM', why: 'The roll is shared out: an amount for each person, never more in all than was rolled.' },
];
/** And for a feature (2026-12-28): the one who used it, at once, with nothing to send. */
export const THEMSELVES = { id: 'self' as const, label: 'THEMSELVES', said: 'HEALS THEMSELVES', why: 'Whoever uses it, at once.' };
export const healsOf = (v: unknown): (typeof HEALS)[number] => HEALS.find((h) => h.id === v) ?? HEALS[0];
export const featureHeals = (v: unknown): { label: string; said: string } => (v === THEMSELVES.id ? THEMSELVES : healsOf(v));

/**
 * A kept healing as the server tells its roller's tray and the GM's: what was rolled, what is left of it, and who it healed. `temp` (2026-12-28), temporary
 * health; `putsOn`, the condition it puts on each it goes to, which may be all it does (a `total` of 0).
 */
export interface RollHeal { rollId: number; what: string; from: string; total: number; how: Heals; left: number; healed: { name: string; amount: number }[]; temp?: true; putsOn?: string }
/** One the picker offers, as the server says they are (sockets healPreview). */
export interface HealPerson { locationId: number; name: string; current: number; max: number; /** Temporary health they have, for a roll that gives it. */ temp?: number; state: 'down' | 'dead' | null; healed: boolean }
/** Whether the game's damage takes temporary health first (backend health.js takesTemp), so a feature may give it. */
export const takesTemp = (def: Definition): boolean =>
  ['pool', 'tracks', 'locations'].includes((def.core as { health?: { model?: string } } | undefined)?.health?.model ?? 'pool');
/** Who is picked, each with the amount typed for a split ('' otherwise). */
export type HealPicks = Record<number, string>;

/** A line's kept healing, where this person may send it. */
export const healOf = (line: unknown): RollHeal | null => {
  const heal = line && typeof line === 'object' ? (line as { heal?: unknown }).heal : null;
  return heal && typeof heal === 'object' && Number.isInteger((heal as RollHeal).rollId) ? heal as RollHeal : null;
};

/** The history's lines with a kept healing's news (rollHealed). */
export const withHealNews = <T>(lines: T[], news: RollHeal): T[] => lines.map((l) => (healOf(l)?.rollId === news.rollId ? { ...l, heal: news } : l));

/** The tokens asked about: SEND TO's, on the map and floor being looked at; a player's without the enemies. */
export const healTargets = (locations: Parameters<typeof sendTargets>[0], scene: Parameters<typeof sendTargets>[1], gm: boolean, online?: string[] | null): SendTarget[] =>
  sendTargets(gm ? locations : locations.filter((l) => l.shape !== 'enemy_rhombus'), scene, null, online);

/** Nothing more to send: ONE that healed someone (the GM may send it on), a SPLIT all shared out. */
export const spentUp = (heal: RollHeal, gm: boolean): boolean => (heal.how === 'split' ? heal.left <= 0 : heal.how === 'one' && !gm && heal.healed.length > 0);

const amountOf = (text: string | undefined) => { const n = Number(text); return Number.isInteger(n) && n > 0 ? n : 0; };
/** What is left of a split once the amounts typed go out; below 0, too many. */
export const spareOf = (heal: RollHeal, picks: HealPicks): number => heal.left - Object.values(picks).reduce((n, t) => n + amountOf(t), 0);

/** Only a condition to put on, nothing healed. */
export const onlyPutsOn = (heal: RollHeal): boolean => !!heal.putsOn && heal.total === 0;
/** What its button and its picker say it does. */
export const sendWords = (heal: RollHeal): { button: string; heading: string; pick: string; done: string; none: string } => (onlyPutsOn(heal)
  ? { button: 'PUT ON', heading: `PUT ${heal.putsOn!.toUpperCase()} ON`, pick: 'Pick who it goes on.', done: 'IT IS ON THEM', none: 'Nobody here to put it on.' }
  : { button: heal.temp ? 'GIVE' : 'HEAL', heading: `${heal.temp ? 'TEMPORARY HEALTH FROM' : 'HEAL WITH'} ${heal.what.toUpperCase()} (${heal.total})`, pick: heal.temp ? 'Pick who gets it.' : 'Pick who it heals.',
    done: heal.temp ? 'GIVEN' : 'HEALED', none: heal.temp ? 'Nobody here to give it to.' : 'Nobody here to heal.' });

/** Someone picked or let go: ONE takes the place of who was picked; a SPLIT starts at what they are missing, as far as it goes. */
export const withPick = (heal: RollHeal, picks: HealPicks, person: HealPerson, gm: boolean): HealPicks => {
  const { [person.locationId]: was, ...rest } = picks;
  if (was !== undefined) return rest;
  if (heal.how === 'one' && !gm) return { [person.locationId]: '' };
  if (heal.how !== 'split') return { ...picks, [person.locationId]: '' };
  const spare = Math.max(0, spareOf(heal, picks));
  const start = person.max > 0 && !heal.temp ? Math.min(spare, Math.max(0, person.max - person.current)) : spare;
  return { ...picks, [person.locationId]: start ? String(start) : '' };
};

/** What one picked would come to: "5 → 13", "BACK UP, 0 → 8", with what is over their maximum. */
export const wouldBe = (heal: RollHeal, person: HealPerson, typed: string | undefined): string => {
  const on = heal.putsOn ? `${heal.putsOn.toUpperCase()} ON` : '';
  if (onlyPutsOn(heal)) return on;
  const amount = heal.how === 'split' ? amountOf(typed) : heal.total;
  if (!amount) return 'How much?';
  const with_ = on && ` · ${on}`;
  // The higher of the two, never added.
  if (heal.temp) return `${(person.temp ?? 0) >= amount ? `KEEPS ${person.temp} TEMPORARY` : `${amount} TEMPORARY${person.temp ? `, FOR THEIR ${person.temp}` : ''}`}${with_}`;
  const after = person.max > 0 ? Math.min(person.max, person.current + amount) : person.current + amount;
  const over = person.current + amount - after;
  return `${person.current <= 0 ? 'BACK UP, ' : ''}${person.current} → ${after}${over > 0 ? ` · FULL, ${over} OVER` : ''}${with_}`;
};

/** Their health beside the name: "5 / 24", DOWN or DEAD. */
export const healthSaid = (p: HealPerson): string => (p.state ? p.state.toUpperCase() : `${p.current} / ${p.max}`);

/** The picker's foot, and whether it can go. */
export const healReady = (heal: RollHeal, picks: HealPicks): { said: string; over: boolean; ok: boolean } => {
  const ids = Object.keys(picks);
  if (heal.how === 'split') {
    const spare = spareOf(heal, picks);
    return { said: spare < 0 ? `${-spare} MORE THAN IS LEFT` : `${spare} OF ${heal.total} LEFT`, over: spare < 0,
      ok: spare >= 0 && ids.length > 0 && ids.every((id) => amountOf(picks[Number(id)]) > 0) };
  }
  return { said: ids.length ? `${ids.length} picked` : sendWords(heal).pick, over: false, ok: ids.length > 0 };
};

/** The send's targets, in the order the picker lists them. */
export const healSends = (heal: RollHeal, picks: HealPicks, people: HealPerson[]): { locationId: number; amount?: number }[] => people.filter((p) => picks[p.locationId] !== undefined)
  .map((p) => ({ locationId: p.locationId, ...(heal.how === 'split' ? { amount: amountOf(picks[p.locationId]) } : {}) }));

/** Under the line: "HEALED → KES 8, SAM 4" for a split, names alone otherwise. */
export const healedWords = (heal: RollHeal): string => (heal.healed.length ? `${onlyPutsOn(heal) ? `${heal.putsOn!.toUpperCase()} ON` : sendWords(heal).done} → ${heal.healed.map((h) => (heal.how === 'split' ? `${h.name} ${h.amount}` : h.name)).join(', ')}` : '');
