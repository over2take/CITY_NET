import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import type { Polygon } from '../cityGen/water';
import { gap, type Spot } from '../utils/drawnRamps';
import { rowIdOf, type Entry, type Low, type Whole } from '../utils/freeShapes';
import type { OverpassRow } from '../utils/overpassHelpers';
import { namedIn, placedShapes, shapeAt, shapeCrossings, shapeUp, shortBy, unshaped, type Building, type Crossing, type Shape, type Shaped, type ShapeRoad, type Wanted } from '../utils/rampShapes';
import type { Held, Stamps } from './useStamps';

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
  /** One that came with roads of its own: on the map with nothing done to it, or put down, moved or changed and not built yet. */
  whole?: Whole;
  entry?: Entry;
}

export interface RampShapes {
  rings: Ring[];
  /** The map as it will be with what was asked for; null if that is nothing. */
  shaped: Shaped | null;
  picked: Ring | null;
  /** The shape that goes wherever is clicked next. */
  held: Held | null;
  /** What is held drawn around the middle of the map, for the pointer to carry. Null for what only goes on a ring. */
  ghost: Stamps['ghost'];
  /** How much longer the highway being drawn, or the one of the ring that is picked, has to be for any ramps. */
  short: string | null;
  /** The highway being drawn crosses a street only where it is still too low on its slope for a ring. */
  climbing: boolean;
  /** Something was asked for that isn't built yet. */
  changed: boolean;
  /** How many shapes with roads of their own were put down, moved or removed and not built yet. */
  put: number;
  /** A shape for the ring that is picked, or to hold. */
  choose: (shape: Wanted) => void;
  /** Click a ring: put down what is held, or pick it. */
  press: (key: string) => void;
  hover: (key: string | null) => void;
  /** Where on the ground what is held would go, and put it there. */
  aim: (at: Spot | null) => void;
  place: (at: Spot) => void;
  /** What is held or picked turned so far, in degrees, and what passes under it. */
  turn: (degrees: number) => void;
  cross: (low: Low) => void;
  move: () => void;
  /** Take away what is picked: its ramps, or all of one that came with roads of its own. */
  remove: () => void;
  /** Take back the last one that came with roads of its own. */
  takeBack: () => void;
  letGo: () => void;
  clear: () => void;
}

const idOf = (entry: number) => `#${entry}`;
const NEW: Omit<Held, 'shape'> = { turn: 0, low: 'street' };

/** The ramp shapes in DRAW_ROADS, up to GENERATE. `drawn` are the raised roads drawn so far, and `gone` those that are part of a longer one now.
 * `stamps` are the shapes that come with roads of their own: the drawn ones are drawn on the map with those. */
export function useRampShapes(on: boolean, { roads: before, overpasses: standing, buildings, water, drawn = NO_ROWS, gone = NONE_GONE, stamps }: {
  roads: ShapeRoad[]; overpasses: OverpassRow[]; buildings: Building[]; water: Polygon[]; drawn?: OverpassRow[]; gone?: number[]; stamps: Stamps;
}): RampShapes {
  const [wanted, setWanted] = useState(NOTHING), [picked, setPicked] = useState<string | null>(null), [over, setOver] = useState<string | null>(null);
  const { held, made, entries, trying, whole, hold } = stamps, roads = made?.roadsNow ?? before, overpasses = made?.overpassesNow ?? standing;
  // A line being drawn comes first.
  const rows = useDeferredValue(drawn), part = useDeferredValue(gone), all = useMemo(() => (rows.length ? [...overpasses.filter(o => !part.includes(o.id)), ...rows] : overpasses), [overpasses, rows, part]);
  const isDrawn = (c: Crossing) => rows.some(row => row.id === c.high.row.id);
  const crossings = useMemo(() => (on ? shapeCrossings({ roads, overpasses: all }) : []), [on, roads, all]), placed = useMemo(() => (on ? placedShapes(all) : []), [on, all]);
  const there = useMemo(() => !on ? [] : [...entries.filter(e => e.id !== held?.entry?.id), ...(trying ? [trying] : [])].filter(e => e.put), [on, entries, held, trying]);
  const asked = useMemo(() => {
    const own = Object.fromEntries(crossings.flatMap(c => { const e = there.find(o => gap(o.put!.at, c.at) < 1.5); return e ? [[c.key, e.put!.shape]] : []; }));
    return { ...wanted, ...(held?.from ? { [held.from]: 'NONE' as const } : {}), ...(held && over ? { [over]: held.shape } : {}), ...own };
  }, [wanted, held, over, there, crossings]);
  const shaped = useMemo((): Shaped | null => {
    if (!on || (!Object.keys(asked).length && !made)) return null;
    // Only while something is held over the map does its old place show without it.
    const up = Object.keys(asked).length ? shapeUp({ roads, overpasses: all, buildings, water }, asked, crossings) : unshaped();
    if (!made) return Object.keys(up.at).length ? up : null;
    const hits = [...new Set([...made.hits, ...up.hits])], twice = made.roads.filter(r => up.goneRoads.includes(r)), at = { ...up.at };
    for (const c of crossings) { const e = there.find(o => gap(o.put!.at, c.at) < 1.5), says = e && made.says[e.id]; if (says && at[c.key]) at[c.key] = { ...at[c.key], says: `${at[c.key].says} ${says}` }; }
    return {
      ...up, at, hits, named: namedIn(buildings, hits), cut: made.cut + up.cut - twice.length, problem: made.problem ?? up.problem, goneRamps: [...made.goneRamps, ...up.goneRamps],
      roads: [...made.roads.filter(r => !twice.includes(r)), ...up.roads], goneRoads: [...made.goneRoads, ...up.goneRoads.filter(r => !twice.includes(r))],
    };
  }, [on, made, roads, all, buildings, water, asked, crossings, there]);
  const rings = useMemo((): Ring[] => {
    const used = new Set(crossings.map(c => shapeAt(placed, c.at))), ring = (key: string, stands: Shape | 'NONE') => ({ key, stands, wants: wanted[key] ?? stands }), mine = trying ? [0, 1].map(k => rowIdOf(trying.id, k)) : [];
    const shown = new Set<Entry>(), found = crossings.flatMap((c): Ring[] => {
      const entry = there.find(e => gap(e.put!.at, c.at) < 1.5), own = entry ? undefined : whole.find(w => gap(w.at, c.at) < 1.5);
      // None for what the pointer holds.
      if (entry === trying && trying || mine.includes(c.high.row.id)) return [];
      if (entry) shown.add(entry);
      const it = { ...ring(c.key, shapeAt(placed, c.at)?.shape ?? 'NONE'), at: { ...c.at, y: c.top }, kind: c.kind, shapes: c.shapes };
      return [entry ? { ...it, entry, wants: entry.put!.shape } : own ? { ...it, whole: own } : it];
    });
    return [...found, ...placed.filter(p => !used.has(p)).map(p => ({ ...ring(p.key, p.shape), at: { ...p.at, y: 1 }, kind: 'gone' as const, shapes: [] })),
      // One with no room for its street under it still can be picked and moved.
      ...there.filter(e => e !== trying && !shown.has(e)).map((entry): Ring => ({ key: idOf(entry.id), at: { ...entry.put!.at, y: 1 }, kind: entry.put!.low, shapes: [], stands: 'NONE', wants: entry.put!.shape, entry }))];
  }, [crossings, placed, wanted, there, trying, whole]);
  const ring = rings.find(r => r.key === picked || (r.entry && idOf(r.entry.id) === picked)) ?? null;

  const about = crossings.find(c => (ring ? c.key === ring.key : isDrawn(c))), short = useMemo(() => (about ? shortBy(about, { roads, overpasses: all }) : null), [about, roads, all]);
  const climbing = useMemo(() => on && rows.length > 0 && !crossings.some(c => rows.some(row => row.id === c.high.row.id))
    && shapeCrossings({ roads, overpasses: rows.map(r => ({ ...r, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0 })) }).length > 0, [on, roads, rows, crossings]);

  const clearStamps = stamps.clear, clear = useCallback(() => { setWanted(NOTHING); setOver(null); setPicked(null); clearStamps(); }, [clearStamps]);
  const letGo = () => { hold(null); setOver(null); setPicked(null); };
  const ask = (key: string, shape: Wanted) => setWanted(had => ({ ...had, [key]: shape }));
  /** One with roads of its own that is picked, as it is and with this about it changed. */
  const own = ring && (ring.entry ?? (ring.whole ? { id: 0, whole: ring.whole, put: { ...ring.whole, shape: ring.stands === 'NONE' ? 'DIAMOND' as const : ring.stands } } : null));
  const change = (more: Partial<NonNullable<Entry['put']>>) => {
    if (!own?.put) return;
    const { shape, at, turn, low, height, width } = { ...own.put, ...more };
    setPicked(idOf(stamps.change({ ...own, put: { shape, at, turn, low: shape === 'CLOVERLEAF' ? low : 'street', height, width } })));
  };
  return {
    rings, shaped, short, climbing, picked: ring, held, ghost: stamps.ghost, hover: setOver, aim: stamps.aim, letGo, clear, put: entries.length, changed: entries.length > 0 || rings.some(r => !r.entry && r.wants !== r.stands),
    choose: shape => {
      if (own && shape !== 'AUTO' && shape !== 'NONE') return change({ shape });
      if (ring) return ask(ring.key, shape);
      if (held?.shape === shape || shape === 'NONE') { hold(null); return setOver(null); }
      // The only crossing there is shows it until the pointer says where else.
      const [one, ...more] = rings.filter(r => !r.entry && !r.whole), fits = one && !more.length && (shape === 'AUTO' || (one.shapes.includes(shape) && one.wants === 'NONE'));
      // AUTO is only for a crossing.
      if (fits && shape === 'AUTO') { ask(one.key, shape); hold(null); return setPicked(one.key); }
      setOver(fits ? one.key : null);
      hold({ ...NEW, ...held, shape, low: shape === 'CLOVERLEAF' ? held?.low ?? 'street' : 'street' });
    },
    press: key => {
      const at = rings.find(r => r.key === key);
      if (!held || !at) return setPicked(ring && at === ring ? null : key);
      // Those that came with their own roads take no other.
      if (at.entry || at.whole) return;
      // What can't stand there is still held, and the panel says why.
      if (held.shape !== 'AUTO' && !at.shapes.includes(held.shape as Shape)) return setOver(key);
      if (held.from) ask(held.from, 'NONE');
      if (held.entry) stamps.drop(held.entry);
      ask(key, held.shape);
      hold(null);
      setOver(null);
      setPicked(key);
    },
    place: at => {
      if (!held || held.shape === 'AUTO') return;
      if (held.from) ask(held.from, 'NONE');
      setOver(null);
      setPicked(idOf(stamps.place(at)));
    },
    turn: degrees => { const by = (was: number) => ((was + degrees) % 360 + 360) % 360; if (held) hold({ ...held, turn: by(held.turn) }); else if (own?.put) change({ turn: by(own.put.turn) }); },
    cross: low => { if (held) hold({ ...held, low }); else change({ low }); },
    move: () => {
      if (own?.put) { const { shape, turn, low, height, width } = own.put; hold({ shape, turn, low, height, width, entry: own }); return setPicked(null); }
      if (!ring) return;
      const now = shaped?.at[ring.key]?.shape ?? ring.stands;
      if (now === 'NONE') return;
      hold({ ...NEW, shape: now, from: ring.key });
      setPicked(null);
    },
    remove: () => {
      if (!ring) return;
      if (!own) return ask(ring.key, 'NONE');
      stamps.drop(own);
      setPicked(null);
    },
    takeBack: () => { stamps.takeBack(); setPicked(null); },
  };
}
