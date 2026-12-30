import { afterEach, describe, expect, it, vi } from 'vitest';
import { gamePages, keepPage, keptPage } from '../gamePages';

/** The GAME tab's pages (2026-12-30): which a game has, and the one a browser was on last. */

afterEach(() => { vi.restoreAllMocks(); window.localStorage.clear(); });

describe('the GAME tab\'s pages', () => {
  it('are four, and three in a game with nothing to do with money', () => {
    expect(gamePages(true)).toEqual(['PLAY', 'RULES', 'MONEY', 'TABLE']);
    expect(gamePages(false)).toEqual(['PLAY', 'RULES', 'TABLE']);
  });

  it('open on PLAY, then on the one left open', () => {
    expect(keptPage()).toBe('PLAY');
    keepPage('MONEY');
    expect(keptPage()).toBe('MONEY');
    window.localStorage.setItem('citynet:gamePage', 'BANK');
    expect(keptPage()).toBe('PLAY');
  });

  it('open on PLAY where the browser keeps nothing', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(() => keepPage('TABLE')).not.toThrow();
    expect(keptPage()).toBe('PLAY');
  });
});
