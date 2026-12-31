import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSettled } from '../useSettled';

describe('useSettled', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('is the first value at once, and a new one only when it has stayed for a moment', () => {
    const { result, rerender } = renderHook(({ v }) => useSettled(v, 100), { initialProps: { v: 'a' } });
    expect(result.current).toBe('a');
    for (const v of ['b', 'c', 'd']) { rerender({ v }); act(() => { vi.advanceTimersByTime(60); }); }
    expect(result.current).toBe('a');
    act(() => { vi.advanceTimersByTime(50); });
    expect(result.current).toBe('d');
  });

  it('stays what it was for as long as it is held', () => {
    const { result, rerender } = renderHook(({ v, held }) => useSettled(v, 100, held), { initialProps: { v: 'a', held: true } });
    rerender({ v: 'b', held: true });
    act(() => { vi.advanceTimersByTime(900); });
    expect(result.current).toBe('a');
    rerender({ v: 'b', held: false });
    act(() => { vi.advanceTimersByTime(100); });
    expect(result.current).toBe('b');
  });
});
