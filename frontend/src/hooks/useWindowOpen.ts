import { useCallback, useState } from 'react';
import { putBack, useIsMinimized } from '../components/windowFocus';

/**
 * Whether a window is open, for the buttons that open it (2026-12-27): `[open, setOpen, showing]`. Minimized it is open but not showing, and
 * opening it puts it back, wherever that is asked from. `name` is its program's name, or its whole title where one program has several.
 */
export function useWindowOpen(name: string): [boolean, (open: boolean) => void, boolean] {
  const [open, setOpen] = useState(false);
  const away = useIsMinimized(name);
  const show = useCallback((to: boolean) => {
    if (to) putBack(name);
    setOpen(to);
  }, [name]);
  return [open, show, open && !away];
}
