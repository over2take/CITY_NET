import type { BridgeLook, BridgeStyle } from '../../../utils/overpassHelpers';

/** From the edge of the deck to the cables. */
const RIM = .45;
/** Towers rise with the length they carry. */
const RISE = 1 / 5;
/** A longer cable bridge hangs from two towers. */
const TWO_TOWERS = 90;
/** No style stands lower than this above its road, whatever is asked: traffic passes under all of it. */
export const LEAST: Record<BridgeStyle, number> = { gates: 5, cable: 7, needle: 9, arches: 5, suspension: 6, plain: 0 };
/** And no tower is higher (HEIGHT in backend/bridges/details.js). */
export const HIGHEST = 120;

export interface BridgeFrame {
  /** From the middle of the road to the cables. */
  outer: number;
  /** Where the gates or towers stand along the deck. */
  feet: number[];
  /** Their height above the road. */
  tall: number;
  /** How far they reach to either side of the middle of the road, and along it. */
  reach: number;
  depth: number;
  /** How far its beams reach to either side, all the way from one gate to the other. */
  side: number;
  /** How far the cables run along the deck, each way from a tower. */
  stays: number;
}

/** The dimensions of a bridge's gates or towers. What is planned and what is drawn both go by these. */
export function bridgeFrame({ style, sky, banks: [from, to], walk, tall: asked }: BridgeLook, length: number, width: number, sidewalk: number): BridgeFrame {
  const outer = width / 2 + (walk ? sidewalk : 0) + RIM, span = to - from - 3, middle = (from + to) / 2;
  // What was asked for, or else half as tall as the tallest building around, within reason. Gates give less, or they'd stop looking like gates.
  const tallness = (base: number, give = 1) =>
    Math.min(HIGHEST, Math.max(LEAST[style], asked ?? base * Math.max(.7, Math.min(2, sky / 2 / base)) ** give));
  if (style === 'gates') {
    return { outer, feet: [from, to], tall: tallness(7, .6), reach: outer + 2.5, depth: 2.3, side: outer + 1.1, stays: 0 };
  }
  if (style === 'cable') {
    const two = length > TWO_TOWERS, stays = span * (two ? .25 : .5);
    return { outer, feet: two ? [middle - span * .25, middle + span * .25] : [middle],
      tall: tallness(Math.max(9, stays * 2.6 * RISE + 3)), reach: outer + 1.75, depth: 2.8, side: 0, stays };
  }
  if (style === 'needle') {
    const tall = tallness(Math.max(13, span * 1.55 * RISE + 2));
    // The legs meet at the tip and still pass the road with room to spare.
    return { outer, feet: [middle], tall, reach: (outer + .9) * tall / (tall - 2) + .75, depth: 1.2, side: 0, stays: span * .47 };
  }
  if (style === 'arches') {
    return { outer, feet: [from, to], tall: tallness((to - from) * RISE), reach: outer + .45, depth: .65, side: outer + .45, stays: 0 };
  }
  if (style === 'suspension') {
    // Its towers stand a fifth of the way in, and the cables come down at the banks.
    const inset = (to - from) * .2;
    return { outer, feet: [from + inset, to - inset], tall: tallness(Math.max(8, inset * 2.7 * RISE)), reach: outer + .95, depth: .7, side: outer + .2, stays: 0 };
  }
  return { outer, feet: [], tall: 0, reach: outer, depth: 0, side: 0, stays: 0 };
}
