import type { Station } from './deckParts';

// The way a raised road runs, straight or around a bend: places along it and to its sides, for all that is drawn, stands or shines on it.

interface Spot { x: number; z: number }

export interface Course {
  bent: boolean;
  length: number;
  /** How far along it each station is, and the way it runs there, one step long. */
  places: number[];
  ways: Spot[];
  way: (s: number) => Spot;
  /** A place this far along it and this far to its right. Past an end it goes straight on. */
  at: (s: number, side: number) => Spot;
  /** A place on its middle, at its own height, which stops at both ends. */
  on: (s: number) => Station;
  /** How far along it a place on the map is, and how far to its right. */
  seen: (x: number, z: number) => { s: number; side: number };
}

/** A path this near to the line between its ends is straight. */
const STRAIGHT = .01;

const mix = (p: Station, q: Station, t: number): Station => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t });
const unit = (x: number, z: number): Spot => { const long = Math.hypot(x, z) || 1; return { x: x / long, z: z / long }; };

function straightCourse(path: Station[]): Course {
  const a = path[0], b = path[path.length - 1], length = Math.hypot(b.x - a.x, b.z - a.z), last = path.length - 1;
  const way = { x: (b.x - a.x) / length, z: (b.z - a.z) / length };
  return {
    bent: false, length, places: path.map((_, i) => length * i / last), ways: path.map(() => way), way: () => way,
    at: (s, side) => ({ x: a.x + way.x * s - way.z * side, z: a.z + way.z * s + way.x * side }),
    on(s) {
      const f = Math.max(0, Math.min(1, s / length)) * last, i = Math.min(last - 1, Math.floor(f));
      return mix(path[i], path[i + 1], f - i);
    },
    seen: (x, z) => ({ s: (x - a.x) * way.x + (z - a.z) * way.z, side: (z - a.z) * way.x - (x - a.x) * way.z }),
  };
}

function bentCourse(path: Station[]): Course {
  const last = path.length - 1, places = [0];
  const runs = path.slice(1).map((q, i) => { places.push(places[i] + Math.hypot(q.x - path[i].x, q.z - path[i].z)); return unit(q.x - path[i].x, q.z - path[i].z); });
  // At a station halfway between the way in and the way out, so both sides turn evenly.
  const ways = path.map((_, i) => { const p = runs[Math.max(0, i - 1)], q = runs[Math.min(last - 1, i)]; return p.x === -q.x && p.z === -q.z ? q : unit(p.x + q.x, p.z + q.z); });
  const length = places[last];
  const find = (s: number): [number, number] => {
    let i = 0;
    while (i < last - 1 && places[i + 1] <= s) i++;
    return [i, Math.max(0, Math.min(1, (s - places[i]) / (places[i + 1] - places[i] || 1)))];
  };
  const on = (s: number) => { const [i, t] = find(s); return mix(path[i], path[i + 1], t); };
  const way = (s: number) => { const [i, t] = find(s); return unit(ways[i].x + (ways[i + 1].x - ways[i].x) * t, ways[i].z + (ways[i + 1].z - ways[i].z) * t); };
  return {
    bent: true, length, places, ways, way, on,
    at(s, side) {
      const p = on(s), w = way(s), past = s - Math.max(0, Math.min(length, s));
      return { x: p.x + w.x * past - w.z * side, z: p.z + w.z * past + w.x * side };
    },
    seen(x, z) {
      let best = { s: 0, side: 0 }, near = Infinity;
      runs.forEach((run, i) => {
        const px = x - path[i].x, pz = z - path[i].z, far = px * run.x + pz * run.z;
        const s = Math.max(i ? 0 : -Infinity, Math.min(i === last - 1 ? Infinity : places[i + 1] - places[i], far));
        const off = Math.hypot(px - run.x * s, pz - run.z * s);
        if (off < near) { near = off; best = { s: places[i] + s, side: Math.sign(pz * run.x - px * run.z) * off }; }
      });
      return best;
    },
  };
}

/** The way a road through these stations runs. They are evenly spaced. */
export function courseOf(path: Station[]): Course {
  const a = path[0], b = path[path.length - 1], length = Math.hypot(b.x - a.x, b.z - a.z);
  // One that ends where it began has no line between its ends, and no point of it is on one.
  const straight = path.every(p => {
    const along = ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / length;
    return along > -STRAIGHT && along < length + STRAIGHT && Math.abs((p.z - a.z) * (b.x - a.x) - (p.x - a.x) * (b.z - a.z)) / length < STRAIGHT;
  });
  return straight ? straightCourse(path) : bentCourse(path);
}
