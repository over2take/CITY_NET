import { useCallback, useState } from 'react';

/**
 * How tall an element is drawn, borders and all, followed as it changes (2026-12-17), as useElementWidth has its width: for what is kept
 * in view under it, CASTING under ACTIONS' SHOW row, which takes two lines in a narrow window. 0 until measured, and once it is gone.
 */
export function useElementHeight(): [(el: HTMLElement | null) => void, number] {
  const [height, setHeight] = useState(0);
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const seen = new ResizeObserver(() => setHeight(el.offsetHeight));
    seen.observe(el);
    return () => { seen.disconnect(); setHeight(0); };
  }, []);
  return [ref, height];
}
