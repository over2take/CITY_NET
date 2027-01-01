import { useCallback, useEffect, useRef, type RefObject } from 'react';

/**
 * Keeps the keyboard in a window whose focused part goes away (2026-12-22, NPC_LIBRARY.EXE: a row dragged to another folder, a name
 * box once saved), or Ctrl+Z right after would go nowhere. The focus goes to the first `first` in it, else to the window itself;
 * only where it was in the window, and never taken from anything else. Answers with a way to say it is this window's again, for a
 * menu drawn outside it.
 */
export const useKeepFocus = (ref: RefObject<HTMLElement | null>, first: string): (() => void) => {
  const mine = useRef(false);
  useEffect(() => {
    const at = (e: Event) => { mine.current = !!ref.current?.contains(e.target as Node); };
    document.addEventListener('focusin', at);
    document.addEventListener('pointerdown', at);
    return () => { document.removeEventListener('focusin', at); document.removeEventListener('pointerdown', at); };
  }, [ref]);
  // After every render: any may have taken it away.
  useEffect(() => {
    if (!mine.current || (document.activeElement && document.activeElement !== document.body)) return;
    (ref.current?.querySelector<HTMLElement>(first) ?? ref.current)?.focus({ preventScroll: true });
  });
  return useCallback(() => { mine.current = true; }, []);
};
