import { useCallback, useMemo, useState } from 'react';
import type { Polygon } from '../cityGen/water';
import type { Station } from '../utils/deckParts';
import type { Spot } from '../utils/drawnRamps';
import { outline, stampUp, wholes, type Entry, type Low, type Sizes, type Stamp, type Stamped, type Whole } from '../utils/freeShapes';
import type { OverpassRow } from '../utils/overpassHelpers';
import type { Building, ShapeRoad, Wanted } from '../utils/rampShapes';

/** The shape that goes wherever is clicked next. */
export interface Held {
  shape: Wanted;
  turn: number;
  low: Low;
  height?: number;
  width?: number;
  /** What is being moved: one with roads of its own, or the ramps at a crossing, by its key. */
  entry?: Entry;
  from?: string;
}

export interface Stamps {
  /** Every one put down, moved or taken away and not built yet, in that order. */
  entries: Entry[];
  held: Held | null;
  /** The roads of all of them, with the one that is held where the pointer rests. Null with none. */
  made: Stamped | null;
  /** Where the one that is held would stand, and its entry then. */
  trying: Entry | null;
  /** Those on the map as one thing, that nothing was done to. */
  whole: Whole[];
  /** What is held, with its roads, drawn around the middle of the map. */
  ghost: { path: Station[]; width: number }[] | null;
  hold: (held: Held | null) => void;
  aim: (at: Spot | null) => void;
  /** Put down what is held, and say which one it is now. */
  place: (at: Spot) => number;
  /** Change one that is put down, or do something to one that stands on the map. */
  change: (entry: Omit<Entry, 'id'> & { id?: number }) => number;
  /** Take one away. */
  drop: (entry: Entry) => void;
  takeBack: () => void;
  clear: () => void;
}

const NONE: Entry[] = [];

/** The shapes in DRAW_ROADS that come with roads of their own, up to GENERATE. */
export function useStamps(on: boolean, { roads, overpasses, buildings, water }: { roads: ShapeRoad[]; overpasses: OverpassRow[]; buildings: Building[]; water: Polygon[] }, { height, width, ramp }: Sizes): Stamps {
  const [entries, setEntries] = useState(NONE), [held, setHeld] = useState<Held | null>(null), [at, setAt] = useState<Spot | null>(null);
  const next = Math.max(0, ...entries.map(e => e.id)) + 1;
  const stamp = (h: Held, spot: Spot): Stamp | null => (h.shape === 'AUTO' || h.shape === 'NONE' ? null : { shape: h.shape, at: spot, turn: h.turn, low: h.low, height: h.height, width: h.width });
  const lifted = held?.entry?.id, trying = useMemo((): Entry | null => (held && at && stamp(held, at) ? { id: lifted || next, whole: held.entry?.whole, put: stamp(held, at) } : null), [held, at, lifted, next]);
  const all = useMemo(() => {
    const rest = entries.filter(e => e.id !== lifted);
    if (trying) return [...rest, trying];
    // Off the ground until the pointer is over the map again.
    return held?.entry?.whole ? [...rest, { id: lifted || next, whole: held.entry.whole, put: null }] : rest;
  }, [entries, trying, held, lifted, next]);
  const made = useMemo(() => (on && all.length ? stampUp(all, { roads, overpasses, buildings, water }, { height, width, ramp }) : null), [on, all, roads, overpasses, buildings, water, height, width, ramp]);
  const { shape, low, height: own, width: wide } = held ?? {}, ghost = useMemo(() => (shape && low && shape !== 'AUTO' && shape !== 'NONE' ? outline({ shape, low, height: own, width: wide }, { height, width, ramp }) : null), [shape, low, own, wide, height, width, ramp]);
  const whole = useMemo(() => (on ? wholes(overpasses, roads) : []), [on, overpasses, roads]);
  const clear = useCallback(() => { setEntries(NONE); setHeld(null); setAt(null); }, []);
  const put = (entry: Entry) => { setEntries(had => [...had.filter(e => e.id !== entry.id), entry]); return entry.id; };
  return {
    entries, held, made, trying, ghost, clear, whole: whole.filter(w => !all.some(e => e.whole?.key === w.key)), aim: setAt,
    hold: h => { setHeld(h); if (!h) setAt(null); },
    place: spot => {
      const put2 = held && stamp(held, spot);
      if (!put2) return 0;
      setHeld(null);
      setAt(null);
      return put({ id: lifted || next, whole: held.entry?.whole, put: put2 });
    },
    change: entry => put({ ...entry, id: entry.id || next }),
    drop: ({ id, whole: was }) => { if (was) put({ id: id || next, whole: was, put: null }); else setEntries(had => had.filter(e => e.id !== id)); },
    takeBack: () => setEntries(had => had.slice(0, -1)),
  };
}
