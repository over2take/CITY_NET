import { useEffect, useState } from 'react';

/** A value once it has stayed the same for a moment, for work too slow to do at every step of the mouse. While `held` it stays what it was. */
export function useSettled<T>(value: T, ms = 120, held = false): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (held) return;
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms, held]);
  return settled;
}
