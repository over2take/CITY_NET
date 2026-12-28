// The vitals strip's rules (8s3b; mockup docs/mockups/vitals-strip.html, approved 2026-11-17). The strip changes the
// player's token through the HEALTH window's own route (PUT /api/locations/:id/health), so the token, the map and every
// open sheet move together; the component (components/VitalsStrip.tsx) only draws this.

import type { ReactNode } from 'react';
import type { SheetToken, SheetTemplate } from './types';
import type { GameCondition, OnToken } from './tokenConditions';
import type { HealthView } from '../hooks/useHealthView';
import { partOn } from './parts';
import { isCustomSystem } from './customTemplates';

/** The armor class the box shows: its name; a ranged one's, shown always or (`rangedWhenSet`) only when it differs. */
export interface Defense { label: string; ranged?: string; rangedWhenSet?: boolean; /** Only the GM sets it: its field says so. */ gmOnly?: true }

/**
 * The token's armor class as this game has it, for the vitals box (8s3c; the user, 2026-11-17: "dynamic to the system",
 * one AC, two, or none), as the token menu has it:
 * - a sheet field linked to it names it, in the game's own words (Shadowrun's ARMOR, a built system's field), and a
 *   second linked to the ranged one (CWN's MELEE AC and RANGED AC) shows both, always;
 * - else none where the game keeps its defense on the sheet (Cyberpunk's SP) or a built system has combat off;
 * - else the token's own, as its menu shows it (MELEE_AC, RANGED_AC): the game's word for it, AC unless it says, and the
 *   ranged one only where the GM set it apart from the melee one.
 */
export const defenseOf = (template: SheetTemplate): Defense | null => {
  const fields = template.sections.flatMap((s) => s.fields ?? []);
  const melee = fields.find((f) => f.source === 'token_ac');
  const ranged = fields.find((f) => f.source === 'token_ac_ranged');
  if (melee) {
    const label = melee.label.toUpperCase();
    return {
      label,
      // A built system's one field is its token's melee AC: a ranged one set apart is what a ranged attack meets, so it shows (2026-12-22).
      ...(ranged ? { ranged: ranged.label.toUpperCase() } : isCustomSystem(template.id) ? { ranged: `RANGED ${label}`, rangedWhenSet: true } : {}),
      ...(melee.gmOnly || ranged?.gmOnly ? { gmOnly: true as const } : {}),
    };
  }
  if (template.tokenDefense?.editOnToken === false || !partOn(template.id, 'combat')) return null;
  const label = (template.tokenDefense?.label ?? 'AC').toUpperCase();
  return { label, ranged: `RANGED ${label}`, rangedWhenSet: true };
};

/** An armor class set: the melee one, and a ranged one apart from it or null. */
export interface Armor { melee: number; ranged: number | null }

/**
 * The token's armor class as the box shows it: none set is 10 where the token's own stands (its attacks' own default), and nothing where a
 * sheet field names it. `ranged` is what a ranged attack meets; `apart`, whether the box says it.
 */
export const armorShown = (defense: Defense, token: Pick<SheetToken, 'melee_ac' | 'ranged_ac'>): { melee: number; ranged: number; apart: boolean } | null => {
  const melee = token.melee_ac ?? (defense.rangedWhenSet ? 10 : null);
  if (melee === null) return null;
  const ranged = token.ranged_ac ?? melee;
  return { melee, ranged, apart: !!defense.ranged && (!defense.rangedWhenSet || ranged !== melee) };
};

/**
 * What typing in the box comes to (2026-12-22), or null for nothing to send: a blank melee keeps the one it had; a blank ranged, or the
 * same number, is the melee one. From 0 to 99, whole.
 */
export const armorTyped = (was: { melee: number; ranged: number }, melee: string, ranged: string): Armor | null => {
  const n = (text: string) => Math.min(99, amountOf(text));
  const next = melee.trim() ? n(melee) : was.melee;
  const apart = ranged.trim() ? n(ranged) : next;
  return next === was.melee && apart === was.ranged ? null : { melee: next, ranged: apart === next ? null : apart };
};

/** What a sheet surface hands the strip, from usePlayerSheet's sheetProps: the same in SHEET.EXE and the tab. */
export interface SheetVitals {
  /** The player's own token, null with none on the map (sheets/types.ts SheetToken). */
  token: SheetToken | null;
  /** Whose sheet: with no token, CREATE HEALTH RECORD makes theirs. */
  owner: string;
  system: string;
  /** The sign-in the HEALTH window sends: the GM's or the player's, empty in Simple Mode. */
  authToken: string;
  /** The sheet's live connection, for a custom model's detail (useHealthView), as HEALTH has it. */
  socket: { emit: (event: string, ...args: unknown[]) => unknown; on: (event: string, fn: (...args: never[]) => void) => unknown; off: (event: string, fn: (...args: never[]) => void) => unknown } | null;
  /** Ask for the sheet again, the token with it. */
  reload: () => void;
  /** TRY IT's made-up character (8t3c): the same strip, nothing sent to the table. */
  pretend?: PretendVitals;
}

/**
 * The strip on TRY IT's made-up character (8t3c; the user, 2026-12-02: the sheet "still missing a bit from the player's
 * sheet"): every change goes to TRY IT's own pretend token and conditions instead of the table's routes. `view` is the
 * HEALTH folder's for a custom model, as the try route works it out; `send` a health change, answering what HEALTH's
 * route would; `conditions` the draft's own to put on, `setConditions` the character's after a change; `setArmor` its armor class; `details` what
 * HP DETAILS ▾ opens in place of the table's HEALTH panel; `dying` what the DYING box asks instead of the table's socket (8t4b),
 * answering as the socket would.
 */
export interface PretendVitals {
  view: HealthView | null;
  send: (action: VitalsAction, amount: number, track?: string) => Promise<{ error?: string; overflow?: number }>;
  conditions: GameCondition[];
  setConditions: (on: OnToken[]) => void;
  /** The armor class typed in the box (2026-12-22); null, BACK TO THE SHEET'S. */
  setArmor: (armor: Armor | null) => void;
  details?: ReactNode;
  dying?: { emit: (event: string, ...args: unknown[]) => unknown };
}

export type VitalsAction = 'damage' | 'heal' | 'set_temp' | 'set_max' | 'stim_heal';

/** The most segments the sheet's HP bar draws, one a point (the user, 2026-12-03: "limit the max size of growing bars"). */
export const MOST_BAR_SEGMENTS = 40;
/** The most dots HEALTH draws for wounds, one a wound. */
export const MOST_WOUND_DOTS = 20;

/**
 * How many marks a bar of `max` points draws, one a point, or null past `most`: drawn as one bar filled to its share
 * instead, so 600 hit points never push the bar and its numbers out of the sheet. None for nothing to draw.
 */
export const marksFor = (max: number, most: number): number | null => (max > 0 && max <= most ? max : null);

/** How full a bar is, 0 to 100: `cur` of `max`, none where there is no max. */
export const filledPercent = (cur: number, max: number): number => (max > 0 ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0);

/**
 * Whether the strip offers STIM: CWN's field healing (stims, medkits), which heals and adds +1 System Strain, refused
 * once strain is maxed. As the HEALTH window's STIM_HEAL; the strip has it since the panel under it leaves it out.
 */
export const hasStim = (system: string): boolean => system === 'cities_without_number';

/** The amount typed, as a whole number from 0 to 9999; anything else is 0. */
export const amountOf = (text: string): number => {
  const n = Math.floor(Number(text));
  return Number.isFinite(n) ? Math.min(9999, Math.max(0, n)) : 0;
};

/** The body the health route takes for each, as HitPointsPanel sends it. */
export const healthBody = (action: VitalsAction, amount: number) =>
  // MAX (8s4a) as HEALTH's SET sends it: the token's maximum, and the amount a second track's reads.
  (action === 'set_temp' ? { action, amount, hp_temp: amount } : action === 'set_max' ? { action, amount, hp_max: amount } : { action, amount });

/**
 * Whether the strip offers its own amount, DAMAGE, HEAL and TEMP: one pool of hit points, as every built-in game has and a
 * custom system's `pool` model, and two tracks with a picker for which (8s3d1). Another model (wounds, harm, locations,
 * typed) shows its summary and is changed in HEALTH ▾, its own editor; a system with no health shows no strip at all.
 */
export const takesAnAmount = (model: string | null | undefined): boolean => !model || model === 'pool' || model === 'tracks';
export const hasHealth = (model: string | null | undefined): boolean => model !== 'none';
