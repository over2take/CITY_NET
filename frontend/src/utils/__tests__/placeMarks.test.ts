import { describe, expect, it } from 'vitest';
import { THEMES } from '../../theme/themes';
import { isDescribed, markColor } from '../placeMarks';

const theme = THEMES.ocean;

describe('the color that sets a place apart', () => {
  it('is danger before the star, and both before the purple of one with something about it', () => {
    expect(markColor({ isDanger: 1, isFavorite: 1 }, true, theme)).toBe(theme.danger);
    expect(markColor({ isFavorite: true }, true, theme)).toBe(theme.friendly);
    expect(markColor({ isDanger: 0, isFavorite: 0 }, true, theme)).toBe('#8800ff');
    expect(markColor({}, false, theme)).toBeUndefined();
  });

  it('counts a description or who is there, but not blanks', () => {
    expect([{ description: 'Old.' }, { npcs: 'Vic' }].map(isDescribed)).toEqual([true, true]);
    expect([{}, { description: null, npcs: '' }, { description: ' \n', npcs: '  ' }].map(isDescribed)).toEqual([false, false, false]);
  });
});
