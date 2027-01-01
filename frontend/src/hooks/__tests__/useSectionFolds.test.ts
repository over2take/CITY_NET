import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSectionFolds } from '../useSectionFolds';

/** A sheet's closed sections, kept by game in this browser (2026-12-09), and read for the game once it is known (2026-12-16). */
beforeEach(() => localStorage.clear());
const folds = (game: string | null) => renderHook(({ g }) => useSectionFolds(g), { initialProps: { g: game } });

describe('useSectionFolds', () => {
  it('keeps what is closed, by game', () => {
    const { result } = folds('a');
    act(() => result.current.toggle('moves'));
    act(() => result.current.toggle('stats'));
    act(() => result.current.toggle('stats'));
    expect([...folds('a').result.current.shut]).toEqual(['moves']);
    expect([...folds('b').result.current.shut]).toEqual([]);
  });

  it('a sheet drawn before its game is known reads that game\'s once it is, and keeps them apart', () => {
    const { result: was } = folds('game');
    act(() => was.current.toggle('moves'));
    const { result, rerender } = folds('generic');
    expect(result.current.shut.size).toBe(0);
    rerender({ g: 'game' });
    expect([...result.current.shut]).toEqual(['moves']);
    act(() => result.current.toggle('stats'));
    expect([...folds('game').result.current.shut]).toEqual(['moves', 'stats']);
    expect(folds('generic').result.current.shut.size).toBe(0);
  });

  it('no game: folded for now, never kept', () => {
    const { result } = folds(null);
    act(() => result.current.toggle('one'));
    expect(result.current.shut.has('one')).toBe(true);
    expect(localStorage.length).toBe(0);
  });
});
