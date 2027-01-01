// Critical hits as logic (approved mockup docs/mockups/hits-and-defense.html, section 1, 2026-12-28): what the DAMAGE TYPES page reads and
// writes, and the sentence under it. Mirrors backend/systemBuilder/criticals.js, which judges every hit; the tests hold the two
// together. Off until a GM turns it on, storing only what is said. Pure.

import type { Definition } from './systemsApi';
import { withDamage } from './damageTypes';
import { attacksHeads, canAttack } from './attackWays';
import { conditionList } from './conditions';

export type CriticalIs = 'face' | 'beaten';
export type CriticalDoes = 'twice' | 'total' | 'highest' | 'say';
export const IS_WORDS: [CriticalIs | null, string][] = [[null, 'NONE'], ['face', 'A FACE'], ['beaten', 'BEATEN BY']];
export const DOES_WORDS: Record<CriticalDoes, string> = {
  twice: 'ROLL THE DICE TWICE', total: 'DOUBLE THE TOTAL', highest: 'ADD THE DICE\'S HIGHEST', say: 'JUST SAY SO',
};
/** What AT, BY and IT DOES are until said. */
export const START = { at: '20', by: '10', does: 'twice' } as const;
export const MOST_TEXT = 200;

/** Whose critical a condition makes a hit on whoever has it: a melee attack's, or any's. */
export type ByCondition = 'melee' | 'any';
export interface Critical {
  is: CriticalIs | null; at: string; by: string; does: CriticalDoes; highest: boolean; lowest: boolean;
  /** So many more of its first die (2026-12-28), a number or a formula, blank none; for a melee attack only. */
  more: string; moreMelee: boolean; /** Never for a spell (2026-12-29). */ moreNotSpells: boolean;
  /** The house rules it waits on (2026-12-29): criticals at all, the dice more, and by a condition; blank, always. */
  with: string; moreWith: string; conditionsWith: string;
}

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const storedOf = (def: Definition): Obj => (isObject(def.damage) && isObject(def.damage.critical) ? def.damage.critical : {});
const text = (v: unknown) => (typeof v === 'string' ? v : '');

/** The system's criticals as the page shows them: AT and BY as typed, blank where unsaid. */
export const criticalOf = (def: Definition): Critical => {
  const c = storedOf(def);
  return {
    is: c.is === 'face' || c.is === 'beaten' ? c.is : null, at: text(c.at), by: text(c.by),
    does: Object.keys(DOES_WORDS).includes(text(c.does)) ? c.does as CriticalDoes : START.does, highest: c.highest === 'hits', lowest: c.lowest === 'misses',
    more: text(c.more), moreMelee: c.more_for === 'melee', moreNotSpells: c.more_spells === false, with: text(c.only_with), moreWith: text(c.more_with), conditionsWith: text(c.conditions_with),
  };
};

/** The definition with part of its criticals changed: only what is said stored, a way's own box gone with it, none at all with nothing. */
export const withCritical = (def: Definition, patch: Partial<Critical>): Definition => {
  const c = { ...criticalOf(def), ...patch };
  const more = !!c.is && !!c.more.trim();
  const critical: Obj = {
    ...(c.is ? { is: c.is } : {}),
    ...(c.is === 'face' && c.at.trim() ? { at: c.at } : {}),
    ...(c.is === 'beaten' && c.by.trim() ? { by: c.by } : {}),
    ...(c.is && c.does !== START.does ? { does: c.does } : {}),
    ...(more ? { more: c.more } : {}), ...(more && c.moreMelee ? { more_for: 'melee' } : {}), ...(more && c.moreNotSpells ? { more_spells: false } : {}),
    ...(c.is && c.with ? { only_with: c.with } : {}), ...(more && c.moreWith ? { more_with: c.moreWith } : {}), ...(c.is && c.conditionsWith ? { conditions_with: c.conditionsWith } : {}),
    ...(c.highest ? { highest: 'hits' } : {}), ...(c.lowest ? { lowest: 'misses' } : {}),
  };
  const damage: Obj = { ...(isObject(def.damage) ? def.damage : {}) };
  if (Object.keys(critical).length) damage.critical = critical; else delete damage.critical;
  return withDamage(def, damage);
};

const DOES_SAID: Record<CriticalDoes, string> = {
  twice: 'its damage dice are rolled twice, what is added counting once',
  total: 'its damage is doubled, the dice and what is added',
  highest: 'its dice are rolled, and the most they could show is added on top',
  say: 'the log says CRITICAL, and the damage is as rolled',
};
/** The conditions that make a hit on whoever has one critical, by name, by which attacks, and ONLY FROM whom. */
export const criticalConditions = (def: Definition): { id: string; name: string; critical: ByCondition; from?: string[] }[] => conditionList(def)
  .flatMap((c) => (c.on && c.critical ? [{ id: c.id, name: c.name || c.id, critical: c.critical, ...(c.critical_from ? { from: c.critical_from } : {}) }] : []));

/** What the panel says it all comes to. */
export const criticalWords = (def: Definition): string => {
  const c = criticalOf(def);
  const typed = (c.is === 'beaten' ? c.by.trim() || START.by : c.at.trim() || START.at);
  const n = /^\d+$/.test(typed) ? typed : 'what the formula comes to on the attacker\'s sheet';
  const said = !c.is ? 'No criticals.' : `${c.is === 'face' ? `A hit whose die shows ${n} or higher` : `A hit that beats the defense by ${n} or more`} is critical: ${DOES_SAID[c.does]}.`;
  const by = c.is ? criticalConditions(def) : [];
  const on = (way: ByCondition) => by.filter((x) => x.critical === way).map((x) => `${x.name.toUpperCase()}${x.from ? ' (only from some)' : ''}`).join(' or ');
  return [said,
    ...(c.is && c.more.trim() ? [`${c.moreMelee ? 'A melee one' : 'It'} adds ${/^\d+$/.test(c.more.trim()) ? c.more.trim() : 'as many as the formula comes to'} more of its first die${c.moreNotSpells ? ', a spell never' : ''}.`] : []),
    ...(on('melee') ? [`A melee hit on somebody ${on('melee')} is critical too.`] : []), ...(on('any') ? [`Any hit on somebody ${on('any')} is critical too.`] : []),
    ...(c.highest ? ['The die\'s highest face always hits.'] : []), ...(c.lowest ? ['Its lowest always misses.'] : [])].join(' ');
};

/** Whether an item's own THIS OR HIGHER is read: only where the game's critical is a face. */
export const itemsSay = (def: Definition): boolean => criticalOf(def).is === 'face';

type HeadsOf = Parameters<typeof attacksHeads>[0];
/** The ITEMS file's column for an item's own, as the server reads it. */
export const criticalHeads = (def: Definition, type: HeadsOf): string[] => (itemsSay(def) && canAttack(type)
  && !type.columns.some((c) => (c.label?.trim() || c.id).toUpperCase() === 'CRITICAL') ? ['critical'] : []);
