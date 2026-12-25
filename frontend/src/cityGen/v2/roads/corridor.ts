import type { RoadSegment } from '../../types';

export interface ApproachProfile {
  run: number;
  extraWidth: number;
}

interface CorridorInput {
  start: number;
  end: number;
  crossing: number;
  setback: number;
  approach?: ApproachProfile;
}

/** Distances along the through route, measured from the same origin.
 * Keep both approaches at full length or fall back to surface frontage. */
export function planCorridor({ start, end, crossing, setback, approach }: CorridorInput) {
  if (!approach || approach.run <= 0 || Math.min(crossing - start, end - crossing) < approach.run) {
    return () => setback;
  }
  const { run, extraWidth } = approach;
  return (position: number) => {
    const taper = Math.max(0, 1 - Math.abs(position - crossing) / run);
    return setback + extraWidth * taper;
  };
}

/** For a linear centerline and eastbound rows, split southbound locals at the last junction on
 * each side. The through route and designated crossing stay intact. */
export function planLocalStreets(
  roads: readonly RoadSegment[], input: CorridorInput, center: (x: number) => number,
  isLocal: (road: RoadSegment) => boolean,
): RoadSegment[] {
  const setback = planCorridor(input);
  const run = input.approach?.run;
  if (!run || setback(input.crossing) <= input.setback) return [...roads];
  const rows = roads.filter(r => r.z1 === r.z2);
  return roads.flatMap(road => {
    const { x1: x, width } = road;
    if (!width || !isLocal(road) || Math.abs(x - input.crossing) > run + width / 2) return [road];

    // Both corridor edges are piecewise linear. Include the peak if a
    // street straddles it, and allow for the pavement at each end cap.
    const samples = [x - width / 2, x + width / 2];
    if (Math.abs(x - input.crossing) < width / 2) samples.push(input.crossing);
    const low = Math.min(...samples.map(p => center(p) - setback(p))) - width / 2;
    const high = Math.max(...samples.map(p => center(p) + setback(p))) + width / 2;
    // Beside water a street can end before it gets there.
    if (road.z2 <= low || road.z1 >= high) return [road];
    let north = road.z1, south = road.z2;
    for (const row of rows) {
      if (x < row.x1 || x > row.x2) continue;
      if (row.z1 <= low) north = Math.max(north, row.z1);
      if (row.z1 >= high) south = Math.min(south, row.z1);
    }
    return [
      ...(north > road.z1 ? [{ ...road, z2: north }] : []),
      ...(south < road.z2 ? [{ ...road, z1: south }] : []),
    ];
  });
}

const turned = (r: RoadSegment): RoadSegment => ({ ...r, x1: r.z1, z1: r.x1, x2: r.z2, z2: r.x2 });
/** The same for a through route that runs north to south, and the eastbound streets that reach it. */
export const planCrossStreets = (roads: readonly RoadSegment[], input: CorridorInput, center: number, isLocal: (road: RoadSegment) => boolean) =>
  planLocalStreets(roads.map(turned), input, () => center, r => isLocal(turned(r))).map(turned);
