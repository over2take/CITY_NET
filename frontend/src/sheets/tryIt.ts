// The builder's TRY IT page as logic (4c2; approved mockup docs/mockups/builder-try-it.html,
// 2026-10-08): a made-up character on the draft as it stands, unsaved changes included. What is
// typed is thrown away unless SAVE AS THE SAMPLE CHARACTER writes the stats back to STATS & RULES;
// RESET goes back to them. Formulas are worked out by the server from what is typed
// (POST /api/systems/preview-values, the typed numbers as the sample); health is tried on a pretend
// token by the game's own rules (POST /api/systems/try-health).

import type { Definition, TriedRest } from './systemsApi';
import type { CustomRenderField } from './customTemplates';
import { allStats, sampleOf, withSample, formulaList, type Stat } from './statsRules';
import { stepFieldOf } from './ranks';

/** A made-up character: field id to what is in it. */
export type Character = Record<string, string | number>;

/** The name a made-up character starts with. */
export const SAMPLE_NAME = 'Sample character';

/** The character TRY IT starts from, and RESET goes back to: the sample, with a name. A ranked stat's sample is its step. */
export const sampleCharacter = (def: Definition): Character => {
  const out: Character = { name: SAMPLE_NAME };
  for (const s of allStats(def)) {
    const v = sampleOf(def, s.id);
    if (v !== null) out[stepFieldOf(def, s) ?? s.id] = v;
  }
  return out;
};

/** What a character holds of a stat, as a sample keeps it: its number, or the step of a ranked one (a list picks it as text). None: null. */
const heldOf = (def: Definition, character: Character, s: Stat): number | null => {
  const v = character[stepFieldOf(def, s) ?? s.id];
  return v !== undefined && Number.isFinite(Number(v)) ? Number(v) : null;
};

/** What was typed into a field: a number field's number (blank as nothing), text as written. */
export const withTyped = (character: Character, field: Pick<CustomRenderField, 'id' | 'type'>, value: unknown): Character => {
  const next = { ...character };
  if (field.type === 'number') {
    const n = typeof value === 'number' ? value : Number(String(value ?? '').trim());
    if (value === '' || value === null || value === undefined || !Number.isFinite(n)) delete next[field.id];
    else next[field.id] = n;
  } else if (value === '' || value === null || value === undefined) delete next[field.id];
  else next[field.id] = String(value);
  return next;
};

/** The draft with the character's numbers as its sample, for the server to work formulas out from; a ranked stat's is its step. */
export const withCharacterAsData = (def: Definition, character: Character): Definition => {
  const samples = Object.fromEntries(Object.entries(character).filter(([, v]) => typeof v === 'number' && Number.isFinite(v)));
  for (const s of allStats(def)) {
    if (stepFieldOf(def, s)) samples[s.id] = heldOf(def, character, s) ?? 0;
  }
  return { ...def, samples };
};

/** Whether the character's stats differ from the sample's (none reads as 0): SAVE AS THE SAMPLE CHARACTER is offered then. */
export const differsFromSample = (def: Definition, character: Character): boolean =>
  allStats(def).some((s) => (heldOf(def, character, s) ?? 0) !== (sampleOf(def, s.id) ?? 0));

/** The draft with the character's stats saved as its sample: SAVE AS THE SAMPLE CHARACTER. */
export const withCharacterAsSample = (def: Definition, character: Character): Definition =>
  allStats(def).reduce((d, s) => withSample(d, s.id, heldOf(def, character, s)), def);

/** A pretend token's health. */
export interface PretendToken { current: number; max: number; temp: number }

/**
 * The pretend token TRY IT starts with: full, at 10, or at the model's own count of wounds,
 * where the token's current is the wounds left.
 */
export const startingToken = (def: Definition): PretendToken => {
  const health = (def.core as { health?: { model?: string; count?: number } } | undefined)?.health;
  const max = health?.model === 'wounds' && Number.isInteger(health.count) && (health.count as number) > 0 ? health.count as number : 10;
  return { current: max, max, temp: 0 };
};

/**
 * The pretend token a rest is shown on (the RESTS page's ON THE SAMPLE, 4f6c): the starting one hurt
 * to half, so "to full" has something to show.
 */
export const hurtToken = (def: Definition): PretendToken => {
  const t = startingToken(def);
  return { ...t, current: Math.floor(t.max / 2) };
};

/** Where a sheet keeps how far its stress, sanity and the like have moved (backend gauges.js GAUGES_KEY). */
const GAUGES_KEY = '_gauges';

/**
 * TRY IT after a rest (4f6c): what a refill changed goes back into the typed character, the health
 * model's own fields into the health sheet, and the token is the rest's. Formulas are left out:
 * the server works them out again from what is typed. Stress, sanity and the like (2026-12-23) are kept as the sheet keeps them.
 */
export const afterRest = (
  def: Definition,
  character: Character,
  healthSheet: Record<string, unknown>,
  tried: Pick<TriedRest, 'sheet' | 'token' | 'changes'>,
): { character: Character; healthSheet: Record<string, unknown>; token: PretendToken | null } => {
  const formulas = new Set(formulaList(def).map((f) => f.id));
  const refilled = new Set(tried.changes.filter((c) => !c.what.startsWith('health')).map((c) => c.what));
  const next: Character = { ...character };
  for (const id of refilled) {
    const v = tried.sheet[id];
    if (typeof v === 'number') next[id] = v;
  }
  if (tried.sheet[GAUGES_KEY] === undefined) delete next[GAUGES_KEY]; else next[GAUGES_KEY] = tried.sheet[GAUGES_KEY] as Character[string];
  // What is left is the health model's own: refills change only refillable numbers, and the rest
  // was sent the character and the health sheet alone.
  const health: Record<string, unknown> = { ...healthSheet };
  for (const [id, v] of Object.entries(tried.sheet)) {
    if (id !== GAUGES_KEY && !refilled.has(id) && !(id in character) && !formulas.has(id)) health[id] = v;
  }
  return { character: next, healthSheet: health, token: tried.token ? { current: tried.token.current, max: tried.token.max, temp: tried.token.temp } : null };
};

/** The pretend token as the HEALTH folder's panels read a token. */
export const asLocation = (token: PretendToken) => ({ id: -1, hp_current: token.current, hp_max: token.max, hp_temp: token.temp });

/**
 * A pretend token's maximum set as the game's set_max does it (routes/locations.js): a token at 0
 * fills to the new maximum, and current never stays above it.
 */
/** The pretend token's temporary health set (8t3c), as the health route sets a token's: a whole number, none below 0. */
export const withTemp = (token: PretendToken, temp: number): PretendToken => ({ ...token, temp: Math.max(0, Math.floor(Number(temp) || 0)) });

export const withMax = (token: PretendToken, max: number): PretendToken => {
  const m = Math.max(0, Math.round(Number.isFinite(max) ? max : 0));
  return { ...token, max: m, current: token.current === 0 ? m : Math.min(token.current, m) };
};
