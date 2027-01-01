import { describe, it, expect } from 'vitest';
import { amountOf, healthBody, takesAnAmount, hasHealth, defenseOf, armorShown, armorTyped, marksFor, filledPercent, MOST_BAR_SEGMENTS, MOST_WOUND_DOTS } from '../vitals';
import { getTemplate, type SheetTemplate } from '..';
import { registerCustomTemplate, clearCustomTemplates } from '../customTemplates';

// The vitals strip's rules (8s3b).

describe('the amount typed', () => {
  it('a whole number from 0 to 9999; anything else 0', () => {
    expect(amountOf('5')).toBe(5);
    expect(amountOf('5.9')).toBe(5);
    expect(amountOf('-3')).toBe(0);
    expect(amountOf('')).toBe(0);
    expect(amountOf('abc')).toBe(0);
    expect(amountOf('9999')).toBe(9999);
    expect(amountOf('100000')).toBe(9999);
  });
});

describe('what is sent', () => {
  it('as HEALTH sends it: TEMP carries the amount as the new temp', () => {
    expect(healthBody('damage', 4)).toEqual({ action: 'damage', amount: 4 });
    expect(healthBody('heal', 2)).toEqual({ action: 'heal', amount: 2 });
    expect(healthBody('set_temp', 3)).toEqual({ action: 'set_temp', amount: 3, hp_temp: 3 });
  });
});

describe('which models the strip changes', () => {
  it('an amount for one pool (every built-in game, a custom pool); the rest in HEALTH ▾; no strip with no health', () => {
    expect(takesAnAmount(null)).toBe(true);
    expect(takesAnAmount(undefined)).toBe(true);
    expect(takesAnAmount('pool')).toBe(true);
    // Two tracks too, with a picker (8s3d1).
    expect(takesAnAmount('tracks')).toBe(true);
    for (const m of ['typed', 'harm', 'wounds', 'locations', 'none']) expect(takesAnAmount(m), m).toBe(false);
    expect(hasHealth('none')).toBe(false);
    for (const m of [null, undefined, 'pool', 'wounds']) expect(hasHealth(m), String(m)).toBe(true);
  });
});

describe('the armor class the box shows, as each game has it (8s3c)', () => {
  it('the built-in games: generic\'s on the token; CWN MELEE and RANGED AC; Shadowrun ARMOR; Cyberpunk none (SP on the sheet)', () => {
    expect(defenseOf(getTemplate('generic'))).toEqual({ label: 'AC', ranged: 'RANGED AC', rangedWhenSet: true });
    expect(defenseOf(getTemplate('cities_without_number'))).toEqual({ label: 'MELEE AC', ranged: 'RANGED AC' });
    expect(defenseOf(getTemplate('shadowrun_6e'))).toEqual({ label: 'ARMOR' });
    expect(defenseOf(getTemplate('cyberpunk_red'))).toBeNull();
  });

  it('a built system: its field\'s own name; without one, the token\'s as its menu has it; none with combat off', () => {
    const ID = 'sys_0a1b2c3d4e5f6a7b';
    const sheet = (fields: object[]) => ({ id: ID, name: 'X', sections: [{ id: 's', label: 'S', layout: 'list', fields }] }) as unknown as SheetTemplate;
    expect(defenseOf(sheet([{ id: 'guard', label: 'Guard', type: 'number', source: 'token_ac' }]))).toEqual({ label: 'GUARD', ranged: 'RANGED GUARD', rangedWhenSet: true });
    // The GM's alone to set, where its field says so (2026-12-22).
    expect(defenseOf(sheet([{ id: 'guard', label: 'Guard', type: 'number', source: 'token_ac', gmOnly: true }]))?.gmOnly).toBe(true);
    expect(defenseOf(sheet([]))).toEqual({ label: 'AC', ranged: 'RANGED AC', rangedWhenSet: true });
    registerCustomTemplate({ id: ID, name: 'X', parts: { combat: { on: false } }, derived: [], sheet: { sections: [] }, words: {} } as never);
    try {
      expect(defenseOf(sheet([]))).toBeNull();
    } finally { clearCustomTemplates(); }
  });

  it('the numbers shown: none set is 10 where the token\'s own stands; the ranged one said where apart, or always (CWN)', () => {
    const own = { label: 'AC', ranged: 'RANGED AC', rangedWhenSet: true };
    const both = { label: 'MELEE AC', ranged: 'RANGED AC' };
    expect(armorShown(own, {})).toEqual({ melee: 10, ranged: 10, apart: false });
    expect(armorShown(own, { melee_ac: 14, ranged_ac: 14 })?.apart).toBe(false);
    expect(armorShown(own, { melee_ac: 14, ranged_ac: 0 })).toEqual({ melee: 14, ranged: 0, apart: true });
    expect(armorShown(both, { melee_ac: 14 })).toEqual({ melee: 14, ranged: 14, apart: true });
    expect(armorShown({ label: 'ARMOR' }, { melee_ac: 4, ranged_ac: 9 })?.apart).toBe(false);
    expect(armorShown(both, { melee_ac: null })).toBeNull();
  });

  it('what typing comes to (2026-12-22): blank melee keeps it, blank or equal ranged is the melee one, 99 the most, no change nothing', () => {
    const was = { melee: 12, ranged: 14 };
    expect(armorTyped(was, '15', '16')).toEqual({ melee: 15, ranged: 16 });
    expect(armorTyped(was, '', '9')).toEqual({ melee: 12, ranged: 9 });
    expect(armorTyped(was, '12', '')).toEqual({ melee: 12, ranged: null });
    expect(armorTyped(was, '14', '14')).toEqual({ melee: 14, ranged: null });
    expect(armorTyped(was, '500', '-3')).toEqual({ melee: 99, ranged: 0 });
    expect(armorTyped(was, '12', '14')).toBeNull();
    expect(armorTyped({ melee: 12, ranged: 12 }, ' ', '')).toBeNull();
  });
});

describe('bars that grow with their points (8t3c; the user, 2026-12-03: "limit the max size of growing bars")', () => {
  it('a mark a point up to the most, one bar past it, none for nothing', () => {
    expect(MOST_BAR_SEGMENTS).toBe(40);
    expect(MOST_WOUND_DOTS).toBe(20);
    expect(marksFor(10, MOST_BAR_SEGMENTS)).toBe(10);
    expect(marksFor(40, MOST_BAR_SEGMENTS)).toBe(40);
    expect(marksFor(41, MOST_BAR_SEGMENTS)).toBeNull();
    expect(marksFor(600, MOST_BAR_SEGMENTS)).toBeNull();
    expect(marksFor(0, MOST_BAR_SEGMENTS)).toBeNull();
  });

  it('how full, from none to all, never past either', () => {
    expect(filledPercent(10, 600)).toBeCloseTo(1.667, 2);
    expect(filledPercent(600, 600)).toBe(100);
    expect(filledPercent(700, 600)).toBe(100);
    expect(filledPercent(-5, 600)).toBe(0);
    expect(filledPercent(5, 0)).toBe(0);
  });
});
