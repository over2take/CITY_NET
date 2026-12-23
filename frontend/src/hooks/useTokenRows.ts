import { useEffect, useMemo, useRef, useState } from 'react';
import type { Location } from '../types';
import { isTokenShape } from '../components/tokenActions';
import { tokenDuration } from '../utils/tokenMotion';

type Row = Location & { departing?: boolean };

// Retain only the drawing of a deleted token. The live locations remain the
// authority for actions, saves and undo. Moving to another floor isn't deletion.
export function useTokenRows(locations: Location[]) {
  const live = useMemo(() => locations.filter(row => isTokenShape(row.shape)), [locations]);
  const [previous, setPrevious] = useState(live);
  const [exits, setExits] = useState<Row[]>([]);
  if (previous !== live) {
    const ids = new Set(live.map(row => row.id));
    const removed = previous.filter(row => !ids.has(row.id) && row.battle_map_id !== -1);
    const kept = exits.filter(row => !ids.has(row.id));
    if (removed.length || kept.length !== exits.length) {
      setExits([...kept, ...removed.map(row => ({ ...row, departing: true }))]);
    }
    setPrevious(live);
  }

  const timers = useRef(new Map<Row, number>());
  useEffect(() => {
    const active = timers.current;
    return () => { active.forEach(timer => window.clearTimeout(timer)); active.clear(); };
  }, []);
  useEffect(() => {
    const active = timers.current;
    const pending = new Set(exits);
    for (const [row, timer] of active) {
      if (!pending.has(row)) {
        window.clearTimeout(timer);
        active.delete(row);
      }
    }
    for (const row of exits) {
      if (active.has(row)) continue;
      active.set(row, window.setTimeout(() => {
        setExits(rows => rows.filter(item => item !== row));
      }, tokenDuration));
    }
  }, [exits]);
  return useMemo<Row[]>(() => [...live, ...exits], [live, exits]);
}
