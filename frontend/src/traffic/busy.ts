import { spot, type Network, type Street } from './network';

// What makes a street busy: the buildings beside it (2026-12-24, the owner: "base it on building types and density, so if a user makes their
// city by hand the traffic is still there"). It reads the map itself, so an older map and one made by hand work the same.

/** A row of the map's locations, as far as the traffic reads it. */
export interface Building {
  id: number;
  parent_id?: number | null;
  name?: string | null;
  shape?: string | null;
  x: number;
  z: number;
  width?: number | null;
  height?: number | null;
  depth?: number | null;
  building_type?: string | null;
  structure_type?: string | null;
  classification?: string | null;
}

/** How many cars each of the PREMADE STRUCTURES brings, for its size. A park brings none. */
export const VALUES: Record<string, number> = { MARKETS: 3, LANDMARK: 2, CORPO: 1.5, URBAN: 1, CUSTOM: 1, SLUMS: .6, INDUSTRIAL: .5, PARK: 0 };
/** Those of the BUILDING TYPES a GM sets that aren't a shop or a bar. Those bring people as MARKETS do. */
const SET_TYPES: Record<string, string> = { corp: 'CORPO', industrial: 'INDUSTRIAL', residence: 'URBAN', unknown: 'URBAN' };

/** What a building counts as: the type its GM set, else what it was placed as, else what a combined one is saved under, else what its name says. */
export function trafficType({ building_type, structure_type, classification, name }: Building): string {
  if (building_type) return SET_TYPES[building_type] ?? 'MARKETS';
  const said = [structure_type, classification, name?.startsWith('HOLOTREE') ? 'PARK' : name?.trim()];
  return said.find((type): type is string => !!type && Object.hasOwn(VALUES, type)) ?? 'URBAN';
}

export interface Pull { x: number; z: number; pull: number }

const NOT_BUILDINGS = /rhombus$|^alley|^court_walk$/;

/** What each building brings: its type's value times the square root of its floor space, all of its parts together. The root keeps one tower from
 * drowning out a street full of shops. It stands where its largest part does. */
export function pullsOf(rows: Building[]): Pull[] {
  const whole = new Map<number, { row: Building; value: number; floor: number; most: number }>(), roots = new Map(rows.filter(r => !r.parent_id).map(r => [r.id, r]));
  for (const row of rows) {
    if (NOT_BUILDINGS.test(row.shape ?? '')) continue;
    const root = roots.get(row.parent_id || row.id) ?? row, one = whole.get(root.id) ?? { row, value: VALUES[trafficType(root)], floor: 0, most: 0 };
    const floor = (row.width || 0) * (row.depth || 0) * Math.max(1, (row.height || 0) / 3);
    whole.set(root.id, floor > one.most ? { ...one, row, most: floor, floor: one.floor + floor } : { ...one, floor: one.floor + floor });
  }
  return [...whole.values()].filter(({ value, floor }) => value && floor).map(({ row: { x, z }, value, floor }) => ({ x, z, pull: value * Math.sqrt(floor) }));
}

/** How far a building reaches, and the size of the squares they are added up in. */
const REACH = 38, CELL = 10;

/** Say how busy each street is, 1 for an average one, by the buildings near it. All are the same where there are none. */
export function setBusy(net: Network, pulls: Pull[]) {
  const grid = new Map<number, number>(), key = (i: number, k: number) => i * 65536 + k, far = Math.ceil(2 * REACH / CELL);
  for (const { x, z, pull } of pulls) {
    const at = key(Math.round(x / CELL), Math.round(z / CELL));
    grid.set(at, (grid.get(at) ?? 0) + pull);
  }
  const at = (x: number, z: number) => {
    const cx = Math.round(x / CELL), cz = Math.round(z / CELL);
    let sum = 0;
    for (let i = cx - far; i <= cx + far; i++) for (let k = cz - far; k <= cz + far; k++) {
      const pull = grid.get(key(i, k));
      if (pull) sum += pull * Math.exp(-((i * CELL - x) ** 2 + (k * CELL - z) ** 2) / (REACH * REACH));
    }
    return sum;
  };
  let total = 0, length = 0;
  for (const street of net.streets) {
    const places: number[] = [];
    for (let s = Math.min(5, street.length / 2); s < street.length; s += 10) places.push(s);
    street.busy = places.reduce((sum, s) => { const { x, z } = spot(street.line, street.cum, s); return sum + at(x, z); }, 0) / places.length;
    total += street.busy * street.length;
    length += street.length;
  }
  for (const street of net.streets) street.busy = total ? Math.max(.12, Math.min(5, (street.busy * length / total) ** 1.5)) : 1;

  // A street passes some of its traffic on to the next ones. A bridge or a highway has nothing beside it, but it's the way across:
  // it's busier than an average street, and than the streets that lead to it.
  const beside = new Map<Street, Set<Street>>(net.streets.map(s => [s, new Set()]));
  for (const { arms } of net.hubs) for (const a of arms) for (const b of arms) if (a !== b) beside.get(a)!.add(b);
  const around = (street: Street, busy: (s: Street) => number) => {
    const list = [...beside.get(street)!];
    return list.length ? list.reduce((sum, s) => sum + busy(s), 0) / list.length : busy(street);
  };
  const passed = new Map(net.streets.map(s => [s, .7 * s.busy + .3 * around(s, o => o.busy)]));
  for (const street of net.streets) {
    const own = passed.get(street)!;
    street.busy = street.high ? Math.max(1.3, 1.2 * around(street, s => passed.get(s)!), own) : own;
    street.weight = street.busy * Math.sqrt(street.width / 6);
  }
}
