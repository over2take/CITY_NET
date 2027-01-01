import { describe, it, expect } from 'vitest';
import { mayGiveUp, asksAtLevelUp, spellSteps, tickedOf, wantedOf, tickState, canToggle, withToggled, confirmWords, spellsToSend } from '../levelUpSpells';
import type { LearnWorked } from '../learning';

/**
 * LEVEL_UP.EXE's SPELLS step as logic (9d4b2b; approved mockup learning-spells, section 4; the user's calls of 2026-12-09): what
 * each feature may change, which are shown, what the ticks come to, and what FINISH sends.
 */

const L = (more: Partial<LearnWorked> = {}): LearnWorked => ({
  feature: 'book', count: 2, learned: ['bolt', 'ward'], left: 0, classes: ['mage'], least: 1, most: 2, offers: ['blink', 'veil'], past: ['fireball'], ...more,
});
const names = (id: string) => ({ bolt: 'Arc Bolt', ward: 'Glass Ward', blink: 'Blink Step', veil: 'Veil' } as Record<string, string>)[id] ?? id;

describe('what may change', () => {
  it('any unsaid or said, none, a number; the GM any', () => {
    expect([mayGiveUp(L(), false), mayGiveUp(L({ change: 'any' }), false), mayGiveUp(L({ change: 'none' }), false), mayGiveUp(L({ change: 1 }), false)]).toEqual([Infinity, Infinity, 0, 1]);
    expect(mayGiveUp(L({ change: 'none' }), true)).toBe(Infinity);
  });

  it('shown: something new to learn, or what it taught may change for one it offers; NONE with nothing new, skipped', () => {
    expect(asksAtLevelUp(L())).toBe(true);
    expect(asksAtLevelUp(L({ change: 'none' }))).toBe(false);
    expect(asksAtLevelUp(L({ change: 'none' }), true)).toBe(true);
    expect(asksAtLevelUp(L({ change: 'none', left: 1 }))).toBe(true);
    expect(asksAtLevelUp(L({ change: 'none', left: 1, offers: [] }))).toBe(false);
    expect(asksAtLevelUp(L({ offers: [] }))).toBe(false);
    expect(asksAtLevelUp(L({ learned: [], left: 0 }))).toBe(false);
    expect(asksAtLevelUp(L({ learned: [], left: 2, fresh: true }))).toBe(true);
    // THE WHOLE LIST (9d4b3): nothing to decide, the GM's neither, new with the level or not.
    const whole = L({ all: true, change: 'none', offers: [] });
    expect([asksAtLevelUp(whole), asksAtLevelUp(whole, true), asksAtLevelUp({ ...whole, fresh: true }, true)]).toEqual([false, false, false]);
    expect(spellSteps([L(), L({ feature: 'kept', change: 'none' })]).map((l) => l.feature)).toEqual(['book']);
  });
});

describe('the ticks', () => {
  it('as kept, or what it taught; how many it can know', () => {
    expect(tickedOf(L(), undefined)).toEqual(['bolt', 'ward']);
    expect(tickedOf(L(), { book: ['bolt'] })).toEqual(['bolt']);
    expect(wantedOf(L())).toBe(2);
    expect(wantedOf(L({ count: 6, learned: ['bolt'], offers: ['ward'] }))).toBe(2);
  });

  it('what they come to: out, in, full, the line', () => {
    expect(tickState(L(), ['bolt', 'ward'], names)).toEqual({ out: [], inn: [], full: true, changed: false, line: 'KNOWN 2 OF 2' });
    expect(tickState(L(), ['bolt', 'blink'], names)).toEqual({ out: ['ward'], inn: ['blink'], full: true, changed: true, line: 'KNOWN 2 OF 2 · OUT: GLASS WARD · IN: BLINK STEP' });
    expect(tickState(L(), ['bolt'], names).full).toBe(false);
    expect(confirmWords(tickState(L(), ['bolt', 'ward'], names))).toBe('✓ KEEP MY SPELLS');
    expect(confirmWords(tickState(L(), ['bolt', 'blink'], names))).toBe('✓ CONFIRM THESE CHANGES');
  });

  it('a box: untick within the change, a new one always back, tick to the count; and why not', () => {
    expect(canToggle(L(), ['bolt', 'ward'], 'ward', false)).toEqual({ ok: true });
    expect(canToggle(L({ change: 1 }), ['bolt'], 'bolt', false)).toEqual({ ok: false, why: '1 may change at a level up: put one back first' });
    expect(canToggle(L({ change: 1 }), ['bolt'], 'bolt', true)).toEqual({ ok: true });
    expect(canToggle(L({ change: 'none' }), ['bolt', 'ward'], 'bolt', false)).toEqual({ ok: false, why: 'This class keeps what it learned' });
    expect(canToggle(L({ change: 1 }), ['bolt', 'blink'], 'blink', false)).toEqual({ ok: true });
    expect(canToggle(L(), ['bolt', 'ward'], 'blink', false)).toEqual({ ok: false, why: '2 known: untick one first' });
    expect(canToggle(L(), ['bolt'], 'blink', false)).toEqual({ ok: true });
    expect(canToggle(L(), ['bolt'], 'fireball', false)).toEqual({ ok: false });
    expect(withToggled(['bolt'], 'blink')).toEqual(['bolt', 'blink']);
    expect(withToggled(['bolt', 'blink'], 'bolt')).toEqual(['blink']);
  });

  it('FINISH sends each shown feature\'s list', () => {
    expect(spellsToSend([L(), L({ feature: 'pages', learned: [] })], { book: ['bolt', 'blink'] })).toEqual({ book: ['bolt', 'blink'], pages: [] });
    expect(spellsToSend([], undefined)).toEqual({});
  });
});
