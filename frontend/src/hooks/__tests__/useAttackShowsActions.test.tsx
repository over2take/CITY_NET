import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAttackShowsActions } from '../useAttackShowsActions';

/** An attack the player starts turns their sheet to ACTIONS (2026-12-17): a new ask each time the server says one was aimed. */
describe('useAttackShowsActions', () => {
  const socketOf = () => {
    const on = new Map<string, () => void>();
    return { on: (e: string, fn: () => void) => { on.set(e, fn); }, off: (e: string) => { on.delete(e); }, fire: () => on.get('attackAimed')?.(), heard: on };
  };

  it('nothing until an attack; then ACTIONS, asked again each attack; let go when the sheet is', () => {
    const s = socketOf();
    const { result, unmount } = renderHook(() => useAttackShowsActions(s));
    expect(result.current).toBeUndefined();
    act(() => s.fire());
    expect(result.current).toEqual({ tab: 'ACTIONS', at: 1 });
    act(() => s.fire());
    expect(result.current).toEqual({ tab: 'ACTIONS', at: 2 });
    unmount();
    expect(s.heard.has('attackAimed')).toBe(false);
  });

  it('no socket yet: nothing', () => {
    expect(renderHook(() => useAttackShowsActions(null)).result.current).toBeUndefined();
  });
});
