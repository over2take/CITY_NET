import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStroke } from '../useStroke';

/** A page that takes `took` ms to draw each line it is given. */
const open = (took = 0) => {
  const given: number[][][] = [], { result } = renderHook(() => {
    const [lines, setLines] = useState<number[][]>([[7, 8]]);
    if (lines !== given[given.length - 1]) { given.push(lines); if (given.length > 1) vi.advanceTimersByTime(took); }
    return { lines, stroke: useStroke(lines, setLines) };
  });
  return { given, lines: () => result.current.lines, stroke: () => result.current.stroke, wait: (ms: number) => act(() => { vi.advanceTimersByTime(ms); }),
    to: (...at: number[]) => at.forEach(p => act(() => result.current.stroke.move(line => [...line, p]))) };
};

describe('useStroke', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('has every point at once, and gives the page all of them together a moment later', () => {
    const o = open();
    act(() => o.stroke().start(1));
    expect([o.lines(), o.stroke().line.current]).toEqual([[[7, 8], [1, 1]], [1, 1]]);
    o.to(2, 3, 4);
    expect([o.lines()[1], o.stroke().line.current, o.given.length]).toEqual([[1, 1], [1, 1, 2, 3, 4], 2]);
    o.wait(59);
    expect(o.given).toHaveLength(2);
    o.wait(1);
    expect([o.lines(), o.given.length]).toEqual([[[7, 8], [1, 1, 2, 3, 4]], 3]);
    // Nothing new, nothing to do.
    act(() => o.stroke().move(line => line));
    o.wait(500);
    expect(o.given).toHaveLength(3);
    // After a while at rest there is nothing to wait for.
    o.to(5);
    o.wait(0);
    expect(o.lines()[1]).toEqual([1, 1, 2, 3, 4, 5]);
  });

  it('lets a page that is slow rest for as long as it took', () => {
    const o = open(200);
    act(() => o.stroke().start(1));
    o.to(2);
    o.wait(199);
    expect(o.given).toHaveLength(2);
    o.wait(1);
    expect(o.given).toHaveLength(3);
  });

  it('gives the page the whole line when the hand lets go, once', () => {
    const o = open();
    act(() => o.stroke().start(1));
    o.to(2, 3);
    act(() => o.stroke().end());
    expect([o.lines(), o.stroke().line.current]).toEqual([[[7, 8], [1, 1, 2, 3]], null]);
    // Let go of again, or moved with nothing drawn: neither is a line.
    act(() => o.stroke().end());
    o.to(9);
    o.wait(500);
    expect([o.lines()[1], o.given.length]).toEqual([[1, 1, 2, 3], 3]);
    act(() => o.stroke().start(5));
    expect(o.lines()).toEqual([[7, 8], [1, 1, 2, 3], [5, 5]]);
  });

  it('waits for a page that has not drawn the last one yet, then gives it what came since', () => {
    const give = vi.fn(), { result, rerender, unmount } = renderHook(({ lines }) => useStroke<number>(lines, give), { initialProps: { lines: [] as number[][] } });
    const to = (...at: number[]) => at.forEach(p => result.current.move(line => [...line, p]));
    result.current.start(1);
    to(2, 3);
    vi.advanceTimersByTime(1000);
    expect(give).toHaveBeenCalledTimes(1);
    rerender({ lines: [[1, 1]] });
    // As long as the page took, and once for all that comes meanwhile.
    vi.advanceTimersByTime(900);
    to(4, 5, 6);
    expect(give).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(100);
    expect(give.mock.calls.slice(1).map(([change]) => change([[1, 1]]))).toEqual([[[1, 1, 2, 3, 4, 5, 6]]]);
    // The hand moved on while the page was at it, and is still now.
    to(7);
    rerender({ lines: [[1, 1, 2, 3, 4, 5, 6]] });
    vi.advanceTimersByTime(60);
    expect(give).toHaveBeenCalledTimes(3);
    rerender({ lines: [[1, 1, 2, 3, 4, 5, 6, 7]] });
    to(8);
    unmount();
    vi.advanceTimersByTime(5000);
    expect(give).toHaveBeenCalledTimes(3);
  });

  it('goes on without a page to give it to', () => {
    const { result } = renderHook(() => useStroke<number>([], undefined));
    act(() => { result.current.start(1); result.current.end(); });
    expect(result.current.line.current).toBeNull();
  });
});
