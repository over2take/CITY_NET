// A weapon's HIT that is one of the game's own rolls (approved mockup docs/mockups/weapon-rolls.html, all A, 2026-12-29): TYPED DICE as ever, or
// A SKILL'S ROLL, kept as "roll handgun as aimed with dexterity + 1" (backend systemBuilder/skillHit.js, whose reading of it this keeps to). What
// its card offers and writes, and what it comes to in words. And HOW MUCH IT HIT BY, @hit_by, that a DAMAGE may read. Pure.

import type { Definition } from './systemsApi';
import type { FormulaRead } from './formulaBox';
import { allStats, formulaList } from './statsRules';
import { fieldsRolledBy, rollList, type Roll } from './rolls';

export const HIT_BY_TOKEN = '@hit_by';
/** The most a PLUS adds or takes away. */
export const MOST_PLUS = 100;

/** What a HIT says it rolls: a stat or formula, by id; which of its rolls, where not its first; another stat than the one it is tied to; and PLUS. */
export interface SkillHit { field: string; roll?: string; with?: string; plus: number }

/** Whether a HIT says a skill's roll rather than dice. */
export const isSkillHit = (text: unknown): text is string => typeof text === 'string' && /^\s*roll\s+\S/i.test(text);

/** One stat or formula that has a roll, with its rolls, and the stat it is tied to. */
export interface Rolled { id: string; label: string; tie?: string; rolls: Roll[] }

/** Every stat and formula of the game's with a roll, in the game's order. */
export const rolledOnes = (def: Definition): Rolled[] => {
  const by = new Map<string, Roll[]>();
  for (const r of rollList(def)) for (const id of fieldsRolledBy(def, r)) by.set(id, [...(by.get(id) ?? []), r]);
  return [...allStats(def), ...formulaList(def)].filter((f) => by.has(f.id))
    .map((f) => ({ id: f.id, label: (f.label || f.id).toUpperCase(), ...('tie' in f && typeof f.tie === 'string' ? { tie: f.tie } : {}), rolls: by.get(f.id)! }));
};

/** Whether a roll reads the stat its skill is tied to, so another in its place changes it. */
export const readsTie = (roll: Roll): boolean => /@tie(?:_mod)?\b/.test(JSON.stringify(roll));

const plain = (s: string) => s.trim().replace(/^@/, '').replace(/\s+/g, ' ').toLowerCase();
const called = <T extends { id: string; label?: string }>(all: T[], said: string): T | undefined =>
  all.find((x) => x.id === plain(said)) ?? all.find((x) => plain(x.label || x.id) === plain(said));

/** A HIT read as what it rolls; null for dice, or for one that names nothing the game rolls. */
export const skillHitOf = (def: Definition, text: unknown): SkillHit | null => {
  if (!isSkillHit(text)) return null;
  const m = /^\s*roll\s+(.+?)(?:\s+as\s+(.+?))?(?:\s+with\s+(.+?))?(?:\s*([+-])\s*(\d{1,3}))?\s*$/i.exec(text);
  const one = m && called(rolledOnes(def), m[1]);
  if (!one) return null;
  const roll = m[2] ? called(one.rolls, m[2]) : undefined;
  const other = m[3] ? called(allStats(def), m[3]) : undefined;
  return { field: one.id, ...(roll ? { roll: roll.id } : {}), ...(other ? { with: other.id } : {}), plus: m[5] ? Number(`${m[4]}${m[5]}`) : 0 };
};

/** The roll one makes: the one it says, else its skill's first. */
export const rollOf = (def: Definition, hit: SkillHit): Roll | undefined => {
  const rolls = rolledOnes(def).find((r) => r.id === hit.field)?.rolls ?? [];
  return rolls.find((r) => r.id === hit.roll) ?? rolls[0];
};

/** One written as it is kept: nothing said that is as the skill always is, and no WITH where its roll reads none. */
export const skillHitText = (def: Definition, hit: SkillHit): string => {
  const one = rolledOnes(def).find((r) => r.id === hit.field);
  const roll = rollOf(def, hit);
  const plus = Math.max(-MOST_PLUS, Math.min(MOST_PLUS, Math.trunc(hit.plus) || 0));
  return [
    `roll ${hit.field}`,
    ...(roll && one && roll.id !== one.rolls[0].id ? [`as ${roll.id}`] : []),
    ...(hit.with && hit.with !== one?.tie && roll && readsTie(roll) ? [`with ${hit.with}`] : []),
    ...(plus ? [`${plus > 0 ? '+' : '-'} ${Math.abs(plus)}`] : []),
  ].join(' ');
};

/** What a skill's roll starts as when it is first picked: the game's first. */
export const firstSkillHit = (def: Definition): string => {
  const [one] = rolledOnes(def);
  return one ? skillHitText(def, { field: one.id, plus: 0 }) : '';
};

/** One as a file says it, by the names people know: "ROLL MELEE WITH DEXTERITY + 1"; by ids where a name doesn't say which. */
export const skillHitSaid = (def: Definition, text: string): string => {
  const hit = skillHitOf(def, text);
  const one = hit && rolledOnes(def).find((r) => r.id === hit.field);
  if (!hit || !one) return text;
  const kept = skillHitText(def, hit);
  const roll = rollOf(def, hit)!;
  const other = allStats(def).find((s) => s.id === hit.with);
  const said = [`ROLL ${one.label}`, ...(/ as /.test(kept) ? [`AS ${roll.label || roll.id}`] : []), ...(/ with /.test(kept) && other ? [`WITH ${other.label || other.id}`] : []),
    ...(hit.plus ? [`${hit.plus > 0 ? '+' : '-'} ${Math.abs(hit.plus)}`] : [])].join(' ').toUpperCase();
  const again = skillHitOf(def, said);
  return again && skillHitText(def, again) === kept ? said : kept;
};

/** Whether a roll counts its dice rather than adding them up, so a PLUS is more dice. */
export const countsDice = (roll: Roll): boolean => roll.read === 'count' || roll.read === 'symbols' || (roll.read === 'highest' && roll.add === undefined);

/** What a PLUS does to this roll, beside its box. */
export const plusWords = (roll: Roll): string => (roll.under ? 'raises the number to stay under' : countsDice(roll) ? 'that many more dice' : 'added to the total');

const signed = (n: number) => (n ? ` ${n > 0 ? '+' : '−'} ${Math.abs(n)}` : '');

/**
 * What it comes to on the sample character, as the card says it under its boxes: "For example, a character with HANDGUN 6 and REFLEXES 8 rolls
 * 1d10 + 14 to hit. The rest is as HANDGUN's own ROLL does it: ..."; or what is wrong with it. Empty until the server has said.
 */
export const skillHitWords = (def: Definition, hit: SkillHit | null, read: FormulaRead | null | undefined): { words: string; bad: boolean } => {
  if (!hit) return { words: 'Pick what it rolls.', bad: true };
  if (!read) return { words: '', bad: false };
  if (!read.ok) return { words: `${read.problem}.`, bad: true };
  const made = read.skill;
  if (!made) return { words: '', bad: false };
  const label = rolledOnes(def).find((r) => r.id === hit.field)?.label ?? hit.field.toUpperCase();
  const has = read.reads.map((r) => `${r.label.toUpperCase()} ${r.value}`).join(' and ');
  const rolls = made.pool !== undefined
    ? `throws ${made.pool} ${made.pool === 1 ? 'die' : 'dice'}${typeof made.at === 'number' ? `, each ${made.at} or more counting` : ''}`
    : `rolls ${made.dice.map((d) => `${d.count}d${d.sides}`).join(' + ')}${signed(made.add)}`;
  const under = typeof made.under === 'number' ? `, ${made.under} or less to hit` : ' to hit';
  return { words: `For example, a character with ${has} ${rolls}${under}. Everything else is as ${label}'s own ROLL does it: ${same(rollOf(def, hit))}`, bad: false };
};

/** What else a skill's own roll does that a HIT then does too, by name, where it does any. */
const same = (roll: Roll | undefined): string => {
  const does = roll ? [
    ...(roll.explode ? ['dice that roll again'] : []), ...(roll.natural?.length ? ['its special numbers'] : []), ...(roll.matches?.length ? ['its matches'] : []),
    ...(roll.changes?.length ? ['its changes, picked as you roll'] : []),
  ] : [];
  return does.length ? `${does.length > 1 ? `${does.slice(0, -1).join(', ')} and ${does[does.length - 1]}` : does[0]}.` : 'the same dice, read the same way.';
};
