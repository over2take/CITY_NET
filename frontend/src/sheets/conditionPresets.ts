// A condition's NUMBER from a preset (8d2b; approved mockup docs/mockups/condition-number.html, 2026-11-27): EXHAUSTION as D&D 5E
// 2014 and 2024 have it, and FRIGHTENED, CLUMSY and DRAINED as PF2E does, each put into the condition open on the CONDITIONS page:
// its name and chip, its number whole, and its modifiers where it has some. Fitted to the system it goes into: a rest that lowers
// it is the system's LONG REST (or its first rest on), AT THE MOST's DEAD is the system's own Dead (else the words "Death."), and a
// modifier is made only where the system has what it changes (a SPEED, a DEXTERITY, a MAX HP and a LEVEL); what it can't place,
// it says. One that changes a stat or formula turns ITS MODIFIERS APPLIED (the user, 2026-12-01: the sheet's Speed follows it). Pure: components/ConditionNumber.tsx offers them.

import { conditionsOf, type ConditionPatch, type Modifier, type NumberRule, ALL_ROLLS } from './conditions';
import { restList } from './rests';
import { allStats, formulaList } from './statsRules';
import { levelTokens } from './formulaBox';
import type { Definition } from './systemsApi';

export type PresetId = 'exhaustion_2014' | 'exhaustion_2024' | 'frightened' | 'clumsy' | 'drained';
export const PRESETS: { id: PresetId; label: string }[] = [
  { id: 'exhaustion_2014', label: 'EXHAUSTION (D&D 5E 2014)' },
  { id: 'exhaustion_2024', label: 'EXHAUSTION (D&D 5E 2024)' },
  { id: 'frightened', label: 'FRIGHTENED (PF2E)' },
  { id: 'clumsy', label: 'CLUMSY (PF2E)' },
  { id: 'drained', label: 'DRAINED (PF2E)' },
];

/** D&D 2014's six steps, said at each number. */
const STEPS_2014 = ['Disadvantage on ability checks.', 'Speed halved.', 'Disadvantage on attack rolls and saving throws.', 'Hit point maximum halved.', 'Speed reduced to 0.', 'Death.'];

/** What a preset puts in: the condition's changes, and what it couldn't place in this system, in words. */
export interface Preset { patch: ConditionPatch; missing: string[] }

/** The system's stat or formula a preset's modifier changes, by its id or its name: SPEED, DEXTERITY, MAX HP. */
const targetLike = (def: Definition, ids: RegExp, labels: RegExp): string | null => {
  const all = [...allStats(def), ...formulaList(def)] as { id: string; label?: string }[];
  return (all.find((t) => ids.test(t.id)) ?? all.find((t) => labels.test(t.label ?? '')))?.id ?? null;
};
const hasLevel = (def: Definition) => levelTokens(def).some((t) => t.token === '@level')
  || [...allStats(def), ...formulaList(def)].some((t) => (t as { id: string }).id === 'level');

/** The rest that lowers it: the system's LONG REST where it is on, else its first rest on; none, null. */
const restOf = (def: Definition): string | null => {
  const on = restList(def).filter((r) => r.on);
  return (on.find((r) => r.id === 'long_rest') ?? on[0])?.id ?? null;
};

/** A preset's patch and what it couldn't place, before APPLIED. */
const presetOf = (def: Definition, id: string, preset: PresetId): Preset => {
  const missing: string[] = [];
  const mods: Modifier[] = [];
  const modifier = (target: string | null, amount: string, what: string) => {
    if (target) mods.push({ target, amount }); else missing.push(what);
  };
  const speed = () => targetLike(def, /^(speed|spd|move|movement)$/i, /speed|movement/i);
  const rest = restOf(def);
  const lowered = (by: number): Pick<NumberRule, 'rest'> => {
    if (rest) return { rest: { at: [rest], by } };
    missing.push('a rest to lower it: none is on');
    return {};
  };

  if (preset === 'exhaustion_2014' || preset === 'exhaustion_2024') {
    const dead = conditionsOf(def).find((c) => c.id !== id && (c.id === 'dead' || /^dead$/i.test(c.name)));
    // 2014 says each number in words; 2024 has its modifiers do it.
    const of2024 = preset === 'exhaustion_2024';
    const number: NumberRule = { most: 6, at_most: dead ? { condition: dead.id } : { words: 'Death.' }, ...lowered(1), ...(of2024 ? {} : { steps: STEPS_2014 }) };
    if (of2024) {
      modifier(ALL_ROLLS, '-2 * @value', '');
      modifier(speed(), '-5 * @value', 'SPEED −5 × @value: no Speed in this system');
    }
    return { patch: { name: 'Exhaustion', short: 'EXH', ends: 'number', number, ...(mods.length ? { modifiers: mods } : {}) }, missing };
  }
  if (preset === 'frightened') {
    modifier(ALL_ROLLS, '-@value', '');
    return { patch: { name: 'Frightened', short: 'FRI', ends: 'number', number: { most: 4, again: 'higher', turn: { by: 1 } }, modifiers: mods }, missing };
  }
  if (preset === 'clumsy') {
    modifier(targetLike(def, /^(dex|dexterity)$/i, /^dex(terity)?$/i), '-@value', 'DEXTERITY −@value: no Dexterity in this system');
    return { patch: { name: 'Clumsy', short: 'CLU', ends: 'number', number: { most: 4, again: 'higher' }, ...(mods.length ? { modifiers: mods } : {}) }, missing };
  }
  const maxHp = targetLike(def, /^(hp_max|max_hp|maxhp|hit_points_max|max_hit_points)$/i, /max(imum)?\s*(hp|hit points)|hit point max/i);
  modifier(maxHp && hasLevel(def) ? maxHp : null, '-@value * @level',
    maxHp ? 'MAX HP −@value × @level: no LEVEL in this system' : 'MAX HP −@value × @level: no Max HP stat or formula in this system');
  return { patch: { name: 'Drained', short: 'DRN', ends: 'number', number: { most: 4, again: 'higher', ...lowered(1) }, ...(mods.length ? { modifiers: mods } : {}) }, missing };
};

/**
 * A preset for the condition `id` of `def`: `{ patch, missing }`. The patch ends it WHEN ITS NUMBER REACHES 0 with the preset's
 * number; it names it and its chip; and where the preset has modifiers, they take the place of the condition's own (one with
 * none, EXHAUSTION 2014, says its steps instead and leaves them). A modifier on a stat or formula made turns ITS MODIFIERS APPLIED,
 * so the sheet's number follows it; ALL ROLLS alone reaches every roll either way, and leaves it as it was.
 */
export const presetFor = (def: Definition, id: string, preset: PresetId): Preset => {
  const made = presetOf(def, id, preset);
  const onStats = (made.patch.modifiers ?? []).some((m) => m.target !== ALL_ROLLS);
  return onStats ? { ...made, patch: { ...made.patch, applied: true } } : made;
};
