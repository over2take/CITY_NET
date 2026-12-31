import { useCallback, useEffect, useRef, type RefObject } from 'react';

/** The least time between two looks at what is drawn so far, in ms. */
const REST = 60;

export interface Stroke<P> {
  /** The line under the hand, up to its very last point. Null with none. */
  line: RefObject<P[] | null>;
  start: (at: P) => void;
  /** The line as it is now. */
  move: (change: (line: P[]) => P[]) => void;
  end: () => void;
}

/** A line while it is drawn by hand. The page gets it as often as it can keep up with, resting as long as it took to draw the last one:
 * so the line itself follows the hand however much there is to work out about it. All of it is there once the hand lets go. */
export function useStroke<P>(lines: P[][], setLines: ((change: (lines: P[][]) => P[][]) => void) | undefined): Stroke<P> {
  const line = useRef<P[] | null>(null), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** What the page was given last and when, until it has drawn that. */
  const sent = useRef<{ line: P[]; at: number } | null>(null), next = useRef(0);
  const send = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const now = line.current;
    if (!now) return;
    sent.current = { line: now, at: performance.now() };
    setLines?.(had => [...had.slice(0, -1), now]);
  }, [setLines]);
  const later = useCallback(() => { if (!timer.current && !sent.current) timer.current = setTimeout(send, Math.max(0, next.current - performance.now())); }, [send]);
  useEffect(() => {
    if (!sent.current) return;
    const now = performance.now(), { line: drawn, at } = sent.current;
    sent.current = null;
    next.current = now + Math.max(REST, now - at);
    if (line.current && line.current !== drawn) later();
  }, [lines, later]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return {
    line,
    start: useCallback(at => {
      const first = line.current = [at, at];
      sent.current = { line: first, at: performance.now() };
      setLines?.(had => [...had, first]);
    }, [setLines]),
    move: useCallback(change => {
      if (!line.current) return;
      const now = change(line.current);
      if (now === line.current) return;
      line.current = now;
      later();
    }, [later]),
    end: useCallback(() => { send(); line.current = null; }, [send]),
  };
}
