import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import type { Polygon } from '../cityGen/water';
import type { OverpassRow } from '../utils/overpassHelpers';
import { placedShapes, shapeAt, shapeCrossings, shapeUp, shortBy, type Building, type Crossing, type Shape, type Shaped, type ShapeRoad, type Wanted } from '../utils/rampShapes';

const NOTHING: Record<string, Wanted> = {};
const NO_ROWS: OverpassRow[] = [], NONE_GONE: number[] = [];

/** A ring on the map: where a highway passes over something, or a shape stands whose highway or street is gone. */
export interface Ring {
  key: string;
  at: { x: number; y: number; z: number };
  kind: Crossing['kind'] | 'gone';
  /** What can be placed there. */
  shapes: readonly Shape[];
  /** What stands there on the map, and what is asked for now. */
  stands: Shape | 'NONE';
  wants: Wanted;
}

export interface RampShapes {
  rings: Ring[];
  /** The map as it will be with what was asked for; null if that is nothing. */
  shaped: Shaped | null;
  picked: Ring | null;
  /** The shape that goes wherever is clicked next. */
  held: Wanted | null;
  /** How much longer the highway being drawn, or the one of the ring that is picked, has to be for any ramps. */
  short: string | null;
  /** The highway being drawn crosses a street only where it is still too low on its slope for a ring. */
  climbing: boolean;
  /** Something was asked for that isn't built yet. */
  changed: boolean;
  /** A shape for the ring that is picked, or to hold. */
  choose: (shape: Wanted) => void;
  /** Click a ring: put down what is held, or pick it. */
  press: (key: string) => void;
  hover: (key: string | null) => void;
  move: () => void;
  letGo: () => void;
  clear: () => void;
}

/** The ramp shapes in DRAW_ROADS, up to GENERATE. `drawn` are the raised roads drawn so far, and `gone` those that are part of a longer one now. */
export function useRampShapes(on: boolean, { roads, overpasses, buildings, water, drawn = NO_ROWS, gone = NONE_GONE }: {
  roads: ShapeRoad[]; overpasses: OverpassRow[]; buildings: Building[]; water: Polygon[]; drawn?: OverpassRow[]; gone?: number[];
}): RampShapes {
  const [wanted, setWanted] = useState(NOTHING), [picked, setPicked] = useState<string | null>(null), [held, setHeld] = useState<{ shape: Wanted; from?: string } | null>(null), [over, setOver] = useState<string | null>(null);
  // A line being drawn comes first.
  const rows = useDeferredValue(drawn), part = useDeferredValue(gone), all = useMemo(() => (rows.length ? [...overpasses.filter(o => !part.includes(o.id)), ...rows] : overpasses), [overpasses, rows, part]);
  const isDrawn = (c: Crossing) => rows.some(row => row.id === c.high.row.id);
  const crossings = useMemo(() => (on ? shapeCrossings({ roads, overpasses: all }) : []), [on, roads, all]), placed = useMemo(() => (on ? placedShapes(all) : []), [on, all]);
  const asked = useMemo(() => (held && over ? { ...wanted, ...(held.from ? { [held.from]: 'NONE' as const } : {}), [over]: held.shape } : wanted), [wanted, held, over]);
  const shaped = useMemo(() => {
    if (!on || !Object.keys(asked).length) return null;
    const made = shapeUp({ roads, overpasses: all, buildings, water }, asked, crossings);
    return Object.keys(made.at).length ? made : null;
  }, [on, roads, all, buildings, water, asked, crossings]);
  const rings = useMemo((): Ring[] => {
    const used = new Set(crossings.map(c => shapeAt(placed, c.at))), ring = (key: string, stands: Shape | 'NONE') => ({ key, stands, wants: wanted[key] ?? stands });
    return [...crossings.map(c => ({ ...ring(c.key, shapeAt(placed, c.at)?.shape ?? 'NONE'), at: { ...c.at, y: c.top }, kind: c.kind, shapes: c.shapes })),
      ...placed.filter(p => !used.has(p)).map(p => ({ ...ring(p.key, p.shape), at: { ...p.at, y: 1 }, kind: 'gone' as const, shapes: [] }))];
  }, [crossings, placed, wanted]);
  const ring = rings.find(r => r.key === picked) ?? null;

  const about = crossings.find(c => (picked ? c.key === picked : isDrawn(c))), short = useMemo(() => (about ? shortBy(about, { roads, overpasses: all }) : null), [about, roads, all]);
  const climbing = useMemo(() => on && rows.length > 0 && !crossings.some(c => rows.some(row => row.id === c.high.row.id))
    && shapeCrossings({ roads, overpasses: rows.map(r => ({ ...r, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0 })) }).length > 0, [on, roads, rows, crossings]);

  const letGo = useCallback(() => { setHeld(null); setOver(null); setPicked(null); }, []);
  const clear = useCallback(() => { setWanted(NOTHING); letGo(); }, [letGo]);
  const ask = (key: string, shape: Wanted) => setWanted(had => ({ ...had, [key]: shape }));
  return {
    rings, shaped, short, climbing, picked: ring, held: held?.shape ?? null, hover: setOver, letGo, clear, changed: rings.some(r => r.wants !== r.stands),
    choose: shape => {
      if (ring) return ask(ring.key, shape);
      // The only place there is needs no pointing at.
      const [one, ...more] = rings;
      if (one && !more.length && (shape === 'AUTO' || one.shapes.includes(shape as Shape))) { ask(one.key, shape); setHeld(null); return setPicked(one.key); }
      setOver(null);
      setHeld(held?.shape === shape || shape === 'NONE' ? null : { shape });
    },
    press: key => {
      const at = rings.find(r => r.key === key);
      if (!held || !at) return setPicked(picked === key ? null : key);
      // What can't stand there is still held, and the panel says why.
      if (held.shape !== 'AUTO' && !at.shapes.includes(held.shape as Shape)) return setOver(key);
      if (held.from) ask(held.from, 'NONE');
      ask(key, held.shape);
      setHeld(null);
      setOver(null);
      setPicked(key);
    },
    move: () => {
      if (!ring) return;
      const now = shaped?.at[ring.key]?.shape ?? ring.stands;
      if (now === 'NONE') return;
      setHeld({ shape: now, from: ring.key });
      setPicked(null);
    },
  };
}
