import type { SheetField, SheetTemplate } from './types';

// What a player can roll from their token's QUICK ACTIONS, read off the sheet's own template
// so it is the same list the sheet rolls from and follows each system without a table here:
// CWN's saves, CP:R's stats, SR6's initiative and composure as buttons, and every skill in a
// picker. Rolling goes through the sheet's roll path by field id, so the server applies the
// same wound penalties, skillplugs and the rest as the sheet's own roll buttons.

/** The stat a field rolls: a ranked one's field is its rank, and its rolls are its stat's (2026-12-29). */
export const rolledStat = (field: Pick<SheetField, 'id' | 'worthField'>): string => field.worthField ?? field.id;

/** Past this many, a built game's group goes in the picker rather than a button each. */
const BUTTONS = 6;

export interface QuickRoll {
  fieldId: string;
  label: string;
}

export interface QuickRollGroup {
  label: string;
  rolls: QuickRoll[];
}

export function quickRolls(template: SheetTemplate | null | undefined, hiddenTabs?: string[]): {
  /** Rolls that stand on their own - saves, stats - one button each. */
  checks: QuickRoll[];
  /** Skills, grouped as the sheet groups them. */
  skills: QuickRollGroup[];
} {
  const checks: QuickRoll[] = [];
  const skills: QuickRollGroup[] = [];
  const hidden = new Set(hiddenTabs ?? []);
  for (const section of template?.sections ?? []) {
    // A tab switched off by a house rule (CWN Deluxe's casting) is not on the sheet either.
    if (section.tab && hidden.has(section.tab)) continue;
    const rolls = (section.fields ?? [])
      .filter((f) => f.roll)
      // A built game's rolls are shared by many stats, so each is called by its stat (2026-12-29).
      .map((f) => ({ fieldId: rolledStat(f), label: (f.customRolls ? f.label : f.roll!.label).toUpperCase() }));
    if (rolls.length === 0) continue;
    const long = rolls.length > BUTTONS && section.fields.some((f) => f.customRolls);
    if (section.layout === 'skills' || long) skills.push({ label: section.label, rolls });
    else checks.push(...rolls);
  }
  return { checks, skills };
}
