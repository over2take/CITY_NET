import { useEffect, useState } from 'react';

/** A value once it has stayed the same for a moment, for work too slow to do at every step of the mouse. */
export function useSettled<T>(value: T, ms = 120): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
