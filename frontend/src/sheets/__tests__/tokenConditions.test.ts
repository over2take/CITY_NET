import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import {
  parseOnToken, shownConditions, withPutOn, withTakenOff, withValue, notOnYet, modifierText, roundsText, mapIcons, MAP_ICONS, chipsThatFit, type GameCondition,
  withNumber, stepWords,
} from '../tokenConditions';

/**
 * A token's conditions in the windows, as logic (4e2b1). Approved mockup builder-conditions
 * (2026-10-09): any number on a token, drawn from the running game's list; the rounds left and
 * modifiers only where the server sent them; a change never resetting another condition's rounds.
 */

const { conditionsOf } = createRequire(import.meta.url)('../../../../backend/systemBuilder/conditions.js');
const { parseTokenConditions } = createRequire(import.meta.url)('../../../../backend/tokens/conditions.js');

const GAME: GameCondition[] = conditionsOf({
  conditions: {
    poisoned: { ends: 'rounds', rounds: 3, modifiers: [{ target: 'all_rolls', amount: -1 }] },
    glitching: { name: 'Glitching', icon: 'signal', modifiers: [{ target: 'dex_mod', amount: -2 }] },
    blinded: { on: false },
  },
});

describe('reading a token\'s conditions', () => {
  it('reads the column as the server does, whatever it holds', () => {
    for (const raw of ['[{"id":"prone"},{"id":"poisoned","left":2}]', '[{"id":"prone","left":0},{"id":"x","left":1.5}]', 'broken', '', null, '{}', '[1,{"left":2}]']) {
      expect(parseOnToken(raw), String(raw)).toEqual(parseTokenConditions(raw));
    }
  });
});

describe('what is drawn', () => {
  it('is each condition on the token the game has, in the token\'s order, with its rounds where known', () => {
    const shown = shownConditions([{ id: 'prone' }, { id: 'poisoned', left: 2 }], GAME);
    expect(shown.map((s) => [s.condition.id, s.left, s.modifiers])).toEqual([['prone', undefined, []], ['poisoned', 2, []]]);
  });

  it('takes rounds left and modifiers from the server\'s answer where this viewer was sent them', () => {
    const shown = shownConditions([{ id: 'poisoned' }, { id: 'glitching' }], GAME, [
      { id: 'poisoned', left: 1, modifiers: [{ target: 'all_rolls', amount: -1 }] },
      { id: 'glitching', modifiers: [{ target: 'dex_mod', amount: -2 }] },
    ]);
    expect(shown.map((s) => [s.condition.id, s.left, s.modifiers])).toEqual([
      ['poisoned', 1, [{ target: 'all_rolls', amount: -1 }]],
      ['glitching', undefined, [{ target: 'dex_mod', amount: -2 }]],
    ]);
  });

  it('leaves out one the game no longer has', () => {
    expect(shownConditions([{ id: 'blinded' }, { id: 'hungry' }, { id: 'prone' }], GAME).map((s) => s.condition.id)).toEqual(['prone']);
  });
});

describe('changing them', () => {
  const on = [{ id: 'prone' }, { id: 'poisoned' }];
  const detail = [{ id: 'prone' }, { id: 'poisoned', left: 2 }];

  it('puts one on at the end, every other keeping the rounds it has left', () => {
    expect(withPutOn(on, detail, 'glitching')).toEqual([{ id: 'prone' }, { id: 'poisoned', left: 2 }, { id: 'glitching' }]);
    // The GM's token list already carries the rounds: no answer needed.
    expect(withPutOn([{ id: 'poisoned', left: 2 }], null, 'prone')).toEqual([{ id: 'poisoned', left: 2 }, { id: 'prone' }]);
    // Putting on one already there starts it afresh.
    expect(withPutOn(on, detail, 'poisoned')).toEqual([{ id: 'prone' }, { id: 'poisoned' }]);
  });

  it('takes one off, the rest keeping theirs', () => {
    expect(withTakenOff(on, detail, 'prone')).toEqual([{ id: 'poisoned', left: 2 }]);
    expect(withTakenOff(on, detail, 'stunned')).toEqual(detail);
  });

  it('offers the game\'s conditions not on the token yet', () => {
    expect(notOnYet(on, GAME).map((c) => c.id)).toEqual(GAME.map((c) => c.id).filter((id) => id !== 'prone' && id !== 'poisoned'));
  });
});

describe('on the map', () => {
  const shown = (ids: string[]) => shownConditions(ids.map((id) => ({ id })), conditionsOf(null));

  it('draws the first four icons, and counts and names the rest', () => {
    expect(MAP_ICONS).toBe(4);
    const six = mapIcons(shown(['blinded', 'bleeding', 'poisoned', 'prone', 'stunned', 'grappled']));
    expect(six.icons.map((c) => c.id)).toEqual(['blinded', 'bleeding', 'poisoned', 'prone']);
    expect([six.more, six.moreNames]).toEqual([2, ['Stunned', 'Grappled']]);
  });

  it('has no +N up to four, and nothing at all for none', () => {
    expect(mapIcons(shown(['prone', 'stunned', 'grappled', 'bleeding']))).toMatchObject({ more: 0, moreNames: [] });
    expect(mapIcons([])).toEqual({ icons: [], more: 0, moreNames: [] });
  });
});

describe('what it says', () => {
  it('says a modifier and the rounds left as the HEALTH folder does', () => {
    expect(modifierText({ target: 'all_rolls', amount: -1 })).toBe('ALL ROLLS −1');
    expect(modifierText({ target: 'dex_mod', amount: 2 })).toBe('DEX MOD +2');
    // Its way, as the sheet says it (pre-existing bug, found 8d1b3: SLOWED's ×0.5 read "SPEED +0.5").
    expect(modifierText({ target: 'speed', amount: 0.5, way: 'times' })).toBe('SPEED ×0.5');
    expect(modifierText({ target: 'speed', amount: 0, way: 'set' })).toBe('SPEED to 0');
    expect(modifierText({ target: 'carry', amount: 40, way: 'most' })).toBe('CARRY at most 40');
    expect(modifierText({ target: 'speed', amount: 1 / 3, way: 'times' })).toBe('SPEED ×0.33');
    expect(modifierText({ target: 'speed', amount: 0 })).toBe('SPEED +0');
    // Formula text as written, after the way's word (it read "SPEED −NaN").
    expect(modifierText({ target: 'speed', amount: '-5*@value' })).toBe('SPEED ADD −5 × @value');
    expect(modifierText({ target: 'all_rolls', amount: ' 0 - @value ' })).toBe('ALL ROLLS ADD 0 - @value');
    expect(modifierText({ target: 'speed', amount: '0.25', way: 'times' })).toBe('SPEED TIMES 0.25');
    expect(modifierText({ target: 'speed', amount: '@base', way: 'set' })).toBe('SPEED SET TO @base');
    expect(modifierText({ target: 'carry', amount: '@might * 10', way: 'most' })).toBe('CARRY AT MOST @might × 10');
    expect(roundsText(1)).toBe('1 ROUND LEFT');
    expect(roundsText(3)).toBe('3 ROUNDS LEFT');
  });
});

describe('a condition\'s number changed (8d3b)', () => {
  const on = [{ id: 'tired', value: 2 }, { id: 'poisoned' }];
  it('every list sent keeps each one\'s number and rounds left; the socket\'s first, the token\'s where it has none', () => {
    const detail = [{ id: 'tired', value: 3 }, { id: 'poisoned', left: 2 }];
    expect(withPutOn(on, detail, 'prone')).toEqual([{ id: 'tired', value: 3 }, { id: 'poisoned', left: 2 }, { id: 'prone' }]);
    expect(withPutOn(on, null, 'prone')).toEqual([{ id: 'tired', value: 2 }, { id: 'poisoned' }, { id: 'prone' }]);
    expect(withTakenOff(on, detail, 'poisoned')).toEqual([{ id: 'tired', value: 3 }]);
    expect(withTakenOff([{ id: 'tired', value: 2, left: 4 }], [], 'x')).toEqual([{ id: 'tired', left: 4, value: 2 }]);
  });
  it('put on at how many asked; a number changed, the others as they were; 0 sent for the server to take it off', () => {
    expect(withPutOn(on, null, 'frightened', 3)).toEqual([{ id: 'tired', value: 2 }, { id: 'poisoned' }, { id: 'frightened', value: 3 }]);
    expect(withValue(on, [{ id: 'poisoned', left: 2 }], 'tired', 3)).toEqual([{ id: 'tired', value: 3 }, { id: 'poisoned', left: 2 }]);
    expect(withValue(on, null, 'tired', 0)).toEqual([{ id: 'tired', value: 0 }, { id: 'poisoned' }]);
  });
});

describe('a condition\'s number at the table (8d3a)', () => {
  const tired: GameCondition = { id: 'tired', name: 'Tired', short: 'TIRED', icon: 'battery', description: '', ends: 'number', number: { most: 6, steps: ['Slow.', '', 'Weak.'] }, modifiers: [], standard: false };
  const plain: GameCondition = { ...tired, id: 'prone', name: 'Prone', ends: 'removed', number: undefined };
  it('read from the token, a whole number above 0, beside its rounds left', () => {
    expect(parseOnToken('[{"id":"tired","value":3,"left":2},{"id":"prone","value":0},{"id":"x","value":1.5},{"id":"y","value":"2"}]'))
      .toEqual([{ id: 'tired', left: 2, value: 3 }, { id: 'prone' }, { id: 'x' }, { id: 'y' }]);
  });
  it('shown on one with a number, the socket\'s answer first; never on one without', () => {
    expect(shownConditions([{ id: 'tired', value: 2 }], [tired])[0].value).toBe(2);
    expect(shownConditions([{ id: 'tired', value: 2 }], [tired], [{ id: 'tired', value: 4 }])[0].value).toBe(4);
    expect(shownConditions([{ id: 'tired', value: 2 }], [tired], [{ id: 'tired' }])[0].value).toBe(2);
    expect(shownConditions([{ id: 'prone', value: 2 }], [plain])[0]).not.toHaveProperty('value');
    expect(shownConditions([{ id: 'tired' }], [tired])[0]).not.toHaveProperty('value');
  });
  it('its name with it, its words at that number, its modifiers with @value put in and named in the game\'s words', () => {
    expect(withNumber('EXHAUSTION', 2)).toBe('EXHAUSTION 2');
    expect(withNumber('EXHAUSTION')).toBe('EXHAUSTION');
    expect(stepWords({ condition: tired, value: 1, modifiers: [] })).toBe('At 1: Slow.');
    expect(stepWords({ condition: tired, value: 2, modifiers: [] })).toBeNull();
    expect(stepWords({ condition: tired, value: 5, modifiers: [] })).toBeNull();
    expect(stepWords({ condition: tired, modifiers: [] })).toBeNull();
    expect(stepWords({ condition: plain, value: 1, modifiers: [] })).toBeNull();
    expect(modifierText({ target: 'walk', label: 'Speed', amount: '-5 * @value' }, 2)).toBe('SPEED ADD −5 × 2');
    expect(modifierText({ target: 'all_rolls', amount: '-@value' }, 3)).toBe('ALL ROLLS ADD −3');
    expect(modifierText({ target: 'walk', label: 'Speed', amount: '@valued' }, 3)).toBe('SPEED ADD @valued');
    expect(modifierText({ target: 'walk', amount: '-@value' })).toBe('WALK ADD −@value');
    expect(modifierText({ target: 'str_mod', label: 'Strength mod', amount: 2 })).toBe('STRENGTH MOD +2');
  });
  it('on the map, each icon with its number', () => {
    const { icons } = mapIcons([{ condition: tired, value: 3, modifiers: [] }, { condition: plain, modifiers: [] }]);
    expect(icons.map((c) => [c.id, c.value])).toEqual([['tired', 3], ['prone', undefined]]);
    expect(icons[1]).toBe(plain);
  });
});

describe('chipsThatFit (8a6c): the sheet\'s chips in two lines at most, then "+N"', () => {
  const plus = () => 20;
  it('all where they take two lines or fewer', () => {
    expect(chipsThatFit([], 200, 5, plus)).toBe(0);
    expect(chipsThatFit([60, 60, 60], 200, 5, plus)).toBe(3);
    // Three to a line exactly (60 + 5 + 60 + 5 + 60 = 190), six in two.
    expect(chipsThatFit([60, 60, 60, 60, 60, 60], 200, 5, plus)).toBe(6);
    expect(chipsThatFit([60, 60, 60, 60, 60, 60], 190, 5, plus)).toBe(6);
  });
  it('past two lines: as many as fit with "+N" in the last place', () => {
    // Seven: five, and "+2" (20 wide) beside them on the second line.
    expect(chipsThatFit([60, 60, 60, 60, 60, 60, 60], 200, 5, plus)).toBe(5);
    // "+N" as wide as a chip: still five (60 + 5 + 60 + 5 + 60 on the second line).
    expect(chipsThatFit([60, 60, 60, 60, 60, 60, 60], 200, 5, () => 60)).toBe(5);
    // Too wide for the last place beside them: four.
    expect(chipsThatFit([60, 60, 60, 60, 60, 60, 60], 200, 5, () => 75)).toBe(4);
    // "+N" exactly filling the line: it fits (60 + 5 + 60 + 5 + 60 = 190).
    expect(chipsThatFit([60, 60, 60, 60, 60, 60, 60], 190, 5, () => 60)).toBe(5);
    // "+N" as wide as what it says: "+2" too wide beside five, "+3" beside four.
    expect(chipsThatFit([60, 60, 60, 60, 60, 60, 60], 200, 5, (n) => (n >= 2 ? 80 : 20))).toBe(4);
  });
  it('a new line when the next one won\'t fit, the gap counted', () => {
    // 100 + 5 + 100 = 205 doesn't fit 200: one to a line, so three take three lines; two, "+1" beside the second.
    expect(chipsThatFit([100, 100, 100], 200, 5, plus)).toBe(2);
    expect(chipsThatFit([100, 100, 100], 205, 5, plus)).toBe(3);
  });
  it('a chip wider than the row has a line to itself; none at all where even "+N" alone won\'t do', () => {
    expect(chipsThatFit([300, 300], 200, 5, plus)).toBe(2);
    expect(chipsThatFit([300, 300, 300], 200, 5, plus)).toBe(1);
    expect(chipsThatFit([300, 300, 300], 200, 5, plus, 1)).toBe(0);
  });
  it('as many lines as asked', () => {
    expect(chipsThatFit([60, 60, 60, 60], 200, 5, plus, 1)).toBe(2);
    expect(chipsThatFit([60, 60, 60, 60, 60, 60, 60], 200, 5, plus, 3)).toBe(7);
  });
});
