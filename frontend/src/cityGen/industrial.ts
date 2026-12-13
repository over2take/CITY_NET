import { seededRng } from './rng';
import { localLot, streetBuilding, streetFront, type Face } from './streetBuilding';
import { stylePool } from './stylePool';
import type { Block, RawBuilding, RoadSegment } from './types';
import type { WaterPolygon } from './water';

export const industrialStyles = ['freight', 'mill', 'foundry', 'substation', 'gantry', 'silos'] as const;
type Yard = typeof industrialStyles[number];
export type IndustrialSelector = (site: Block, roll: number, padHeight: number) => RawBuilding[] | undefined;

// Exclude small ponds even when they came from a previously saved map.
function shoreline(water: WaterPolygon[]): RoadSegment[] {
  return water.flatMap(({ points }) => {
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const { x, z } of points) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, z);
      bottom = Math.max(bottom, z);
    }
    if (Math.max(right - left, bottom - top) < 60) return [];
    return points.map(({ x, z }, i) => {
      const next = points[(i + 1) % points.length];
      return { x1: x, z1: z, x2: next.x, z2: next.z, width: 0 };
    });
  });
}

function weight(style: Yard | number, lot: Block, quay: Block | undefined) {
  if (quay) {
    if (style === 'gantry') return quay.w >= 15 && quay.d >= 12 ? 1.5 : 0;
    return style === 'silos' ? 1 : 0;
  }
  switch (style) {
    case 'gantry':
    case 'silos': return 0;
    case 'freight': return lot.w >= 15 ? 1.6 : 0;
    case 'mill': return lot.w >= 14 ? 1.3 : 0;
    case 'foundry': return lot.d >= 12 ? 1 : 0;
    default: return 1;
  }
}

/** Reuse the street-facing frame for shoreline lots. The original plot roll
 * seeds a separate choice so no downstream plot consumes a different draw. */
export function industrialPool(roads: RoadSegment[], water: WaterPolygon[]): IndustrialSelector {
  const banks = shoreline(water);
  const pick = stylePool(industrialStyles, weight, 38);
  const terminals: Block[] = [];
  return (site, roll, padHeight) => {
    const shore = streetFront(site, banks);
    const frontage = localLot(site, shore.face);
    // Favor the first two eligible berths along each short stretch of bank.
    // Leave room for warehouses and original industrial styles between clusters.
    const port = shore.gap >= 0 && shore.gap <= 36 && frontage.w >= 12 &&
      terminals.filter(p => Math.hypot(site.x - p.x, site.z - p.z) < 80).length < 2;
    const rng = seededRng(Math.floor(roll * 4294967296) ^ 0x59415244);
    if (!port && rng() >= .5) return;
    if (port) terminals.push(site);
    const road = streetFront(site, roads);
    const lot = localLot(site, road.face);
    const quay = port ? frontage : undefined;
    const style = pick(quay)(lot, rng(), 0) as Yard;
    const face = style === 'gantry' || style === 'silos' ? shore.face : road.face;
    return industrialParts(style, site, face, padHeight);
  };
}

/** Parts attach to the existing concrete pad. Vertical offsets are in map
 * units before district scaling. Align loading bays with the front edge. */
export function industrialParts(style: Yard, site: Block, face: Face, padHeight: number) {
  const { box, parts } = streetBuilding(site, 1, face);
  switch (style) {
    case 'freight':
      box(0, -.14, .94, .64, 0, 7.5);
      box(0, .29, .88, .22, 2.8, 3.2);
      for (const u of [-.3, 0, .3]) {
        box(u, .205, .19, .05, 0, 2.8);
        box(u, .33, .21, .2, 0, .65);
      }
      box(-.26, -.18, .28, .38, 7.5, 9.5);
      break;
    case 'mill':
      box(0, -.07, .96, .78, 0, 6.5);
      for (const u of [-.36, -.12, .12, .36]) {
        box(u, -.07, .18, .72, 6.5, 8.5);
        box(u - .045, -.07, .09, .72, 8.5, 9.5);
      }
      box(.19, .4, .46, .16, 0, 3.5);
      break;
    case 'foundry':
      box(-.13, -.04, .66, .78, 0, 10.5);
      box(-.13, -.1, .46, .42, 10.5, 14);
      for (const v of [-.24, .13]) {
        box(.34, v, .22, .22, 0, 4);
        box(.34, v, .14, .14, 4, 21, 'cylinder');
        box(.34, v, .18, .18, 21, 22, 'cylinder');
      }
      box(-.13, .41, .48, .12, 0, 4);
      break;
    case 'substation':
      box(0, -.29, .9, .3, 0, 5.5);
      for (const u of [-.32, 0, .32]) {
        box(u, .14, .22, .34, 0, 3.5);
        box(u, .14, .08, .1, 3.5, 6, 'cylinder');
      }
      for (const u of [-.42, .42]) box(u, .4, .06, .08, 0, 9);
      box(0, .4, .9, .08, 9, 9.7);
      break;
    case 'gantry':
      for (const u of [-.37, .37]) {
        box(u, 0, .12, .9, 0, 1.5);
        for (const v of [-.25, .25]) box(u, v, .08, .12, 1.5, 15);
        box(u, 0, .12, .84, 15, 16.5);
      }
      box(0, .18, .96, .18, 16.5, 18);
      box(.16, .18, .2, .16, 13, 16.5);
      for (const u of [-.14, .14]) box(u, -.18, .24, .48, 0, u < 0 ? 4 : 2);
      break;
    case 'silos':
      for (const u of [-.31, 0, .31]) {
        box(u, -.13, .28, .42, 0, 15.5, 'cylinder');
        box(u, -.13, .28, .42, 15.5, 18.5, 'pyramid');
      }
      box(0, .24, .22, .25, 0, 22);
      box(0, -.13, .74, .09, 18.5, 19.5);
      box(0, .025, .1, .22, 18.5, 19.5);
      break;
  }
  for (const part of parts) {
    part.parent_name = 'ROOT';
    part.y += padHeight;
  }
  return parts;
}
