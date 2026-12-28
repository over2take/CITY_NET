import { describe, it, expect, vi, afterEach } from 'vitest';
import { sayOver, saidOver, onSaid, SAID_MS } from '../tokenSays';

/** A word said over a token for a moment: its own, told when it comes and goes, its whole time again when said again. */
afterEach(() => { vi.useRealTimers(); });

describe('a word over a token', () => {
  it('stays its time over that token alone, whoever listens told both times', () => {
    vi.useFakeTimers();
    const tell = vi.fn();
    const stop = onSaid(tell);
    sayOver(7, 'CRITICAL');
    expect([saidOver(7), saidOver(8), tell.mock.calls.length]).toEqual(['CRITICAL', null, 1]);
    vi.advanceTimersByTime(SAID_MS - 1);
    // Said again: from now.
    sayOver(7, 'CRITICAL');
    vi.advanceTimersByTime(SAID_MS - 1);
    expect(saidOver(7)).toBe('CRITICAL');
    vi.advanceTimersByTime(1);
    expect([saidOver(7), tell.mock.calls.length]).toEqual([null, 3]);
    stop();
    sayOver(7, 'CRITICAL');
    expect(tell).toHaveBeenCalledTimes(3);
    vi.runAllTimers();
  });
});
