import { describe, it, expect } from 'vitest';
import { rollIdOf, rollIdsOf, linesByRoll, doneWords, tokenIdsOf, saveLabels } from '../waitingLines';

/** The tray's waiting lines (8w1; mockup waiting-hits-quicker, approved 2026-12-01): which roll a line says, and the server's answer. */

describe('a waiting hit\'s line in the tray', () => {
  it('the roll a line says, only a whole number above 0', () => {
    expect(rollIdOf({ historyString: 'x', rollId: 12 })).toBe(12);
    expect(rollIdOf({ rollId: 0 })).toBeNull();
    expect(rollIdOf({ rollId: '12' })).toBeNull();
    expect(rollIdOf({ rollId: 1.5 })).toBeNull();
    expect(rollIdOf({})).toBeNull();
    expect(rollIdOf(null)).toBeNull();
  });

  it('the rolls to ask about: each once, in the lines\' order, lines without one left out', () => {
    expect(rollIdsOf([{ rollId: 4 }, { historyString: 'plain' }, { rollId: 2 }, { rollId: 4 }])).toEqual([4, 2]);
    expect(rollIdsOf([])).toEqual([]);
  });

  it('the server\'s answer by roll, anything not a whole line left out', () => {
    const got = linesByRoll({ ok: true, lines: [{ rollId: 4, hitId: 9, locationId: 3 }, { rollId: 5, hitId: 'x', locationId: 3 }, null, { rollId: 6, locationId: 1 }] });
    expect([...got.entries()]).toEqual([[4, { rollId: 4, hitId: 9, locationId: 3 }]]);
    expect(linesByRoll({ ok: false }).size).toBe(0);
    expect(linesByRoll(null).size).toBe(0);
  });

  it('the tokens the map\'s ! goes on (8w2): whole numbers only, from the answer', () => {
    expect([...tokenIdsOf({ ok: true, ids: [3, '4', 5.5, 7] })]).toEqual([3, 7]);
    expect(tokenIdsOf({ ok: false }).size).toBe(0);
    expect(tokenIdsOf(null).size).toBe(0);
  });

  it('what is said once done', () => {
    expect(doneWords('apply')).toBe('APPLIED');
    expect(doneWords('dismiss')).toBe('DISMISSED');
  });
});

describe('a hit with a SAVE (9d6c3b; approved mockup save-spell-target)', () => {
  it('ALL and HALF with what they would take where known; NONE', () => {
    expect(saveLabels(6, 3)).toEqual({ all: 'ALL · 6', half: 'HALF · 3', none: 'NONE' });
    expect(saveLabels(null, null)).toEqual({ all: 'ALL', half: 'HALF', none: 'NONE' });
    expect(saveLabels(undefined, 0)).toEqual({ all: 'ALL', half: 'HALF · 0', none: 'NONE' });
  });

  it('what a line says once done: a SAVE\'s in its own words', () => {
    expect(doneWords('apply', true)).toBe('ALL · APPLIED');
    expect(doneWords('half', true)).toBe('SAVED: HALF · APPLIED');
    expect(doneWords('dismiss', true)).toBe('SAVED: NONE');
    expect(doneWords('apply')).toBe('APPLIED');
    expect(doneWords('dismiss')).toBe('DISMISSED');
  });

  it('a line keeps its SAVE and amounts as the server says them', () => {
    const lines = linesByRoll({ ok: true, lines: [{ rollId: 4, hitId: 9, locationId: 2, save: 'MIGHT · DC 8 · HALF', taken: 6, halfTaken: 3 }] });
    expect(lines.get(4)).toEqual({ rollId: 4, hitId: 9, locationId: 2, save: 'MIGHT · DC 8 · HALF', taken: 6, halfTaken: 3 });
  });
});
