import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useWaitingTokens } from '../useWaitingTokens';

/** The map's ! (8w2; mockup waiting-hits-quicker, approved 2026-12-01): which tokens, asked again as hits and the map change. */

const socketWith = (ids: number[]) => {
  const heard = new Map<string, () => void>();
  let answer = ids;
  const socket = {
    emit: vi.fn((_e: string, _p: unknown, ack?: (a: unknown) => void) => ack?.({ ok: true, ids: answer })),
    on: vi.fn((e: string, fn: () => void) => heard.set(e, fn)),
    off: vi.fn((e: string) => heard.delete(e)),
  };
  return { socket, heard, answerWith: (next: number[]) => { answer = next; } };
};

describe('the tokens a hit waits on', () => {
  it('asked once, and again when waiting hits or the map change', () => {
    const s = socketWith([4]);
    const { result } = renderHook(() => useWaitingTokens(s.socket, true));
    expect(s.socket.emit).toHaveBeenCalledWith('waitingTokens', {}, expect.any(Function));
    expect([...result.current]).toEqual([4]);
    s.answerWith([4, 9]);
    act(() => s.heard.get('waitingHitsChanged')!());
    expect([...result.current]).toEqual([4, 9]);
    s.answerWith([]);
    act(() => s.heard.get('dataUpdated')!());
    expect(result.current.size).toBe(0);
  });

  it('asked again once the server knows who this is: before that it says none, as after a reload', () => {
    const s = socketWith([]);
    const { result } = renderHook(() => useWaitingTokens(s.socket, true));
    expect(result.current.size).toBe(0);
    s.answerWith([4]);
    act(() => s.heard.get('identified')!());
    expect([...result.current]).toEqual([4]);
  });

  it('switched off after some were heard (the GM runs a built-in game): none at once', () => {
    const s = socketWith([4]);
    const { result, rerender } = renderHook(({ on }) => useWaitingTokens(s.socket, on), { initialProps: { on: true } });
    expect([...result.current]).toEqual([4]);
    rerender({ on: false });
    expect(result.current.size).toBe(0);
  });

  it('off (a built-in game, a spectator): none, nothing asked; unmounted, nothing heard', () => {
    const s = socketWith([4]);
    const { result } = renderHook(() => useWaitingTokens(s.socket, false));
    expect(result.current.size).toBe(0);
    expect(s.socket.emit).not.toHaveBeenCalled();
    const on = socketWith([4]);
    const { unmount } = renderHook(() => useWaitingTokens(on.socket, true));
    unmount();
    expect(on.heard.size).toBe(0);
  });
});
