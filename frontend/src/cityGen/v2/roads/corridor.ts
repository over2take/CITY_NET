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
  return cutLocals(roads, road => {
    const { x1: x, width } = road;
    if (!width || !isLocal(road) || Math.abs(x - input.crossing) > run + width / 2) return;

    // Both corridor edges are piecewise linear. Include the peak if a
    // street straddles it, and allow for the pavement at each end cap.
    const samples = [x - width / 2, x + width / 2];
    if (Math.abs(x - input.crossing) < width / 2) samples.push(input.crossing);
    return [Math.min(...samples.map(p => center(p) - setback(p))) - width / 2, Math.max(...samples.map(p => center(p) + setback(p))) + width / 2];
  });
}

/** Keep southbound streets out of the ground they are given, from north to south. What is left on each side ends at its last junction. */
function cutLocals(roads: readonly RoadSegment[], keepOut: (road: RoadSegment) => [number, number] | undefined): RoadSegment[] {
  const rows = roads.filter(r => r.z1 === r.z2);
  return roads.flatMap(road => {
    const out = keepOut(road), x = road.x1;
    // Beside water a street can end before it gets there.
    if (!out || road.z2 <= out[0] || road.z1 >= out[1]) return [road];
    const [low, high] = out;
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

/** No street crosses the ground under the ends of a raised road, too low there to pass below. */
export const planLowStreets = (roads: readonly RoadSegment[], low: readonly RoadSegment[], sidewalk: number, isLocal: (road: RoadSegment) => boolean) =>
  cutLocals(roads, road => {
    const { x1: x, width = 4 } = road, under = isLocal(road) && low.find(r => x + width / 2 + sidewalk > Math.min(r.x1, r.x2) && x - width / 2 - sidewalk < Math.max(r.x1, r.x2));
    if (!under) return;
    const { x1, z1, x2, z2 } = under, grade = (z2 - z1) / (x2 - x1), z = z1 + grade * (x - x1);
    const reach = (under.width ?? 4) / 2 * Math.hypot(1, grade) + Math.abs(grade) * width / 2 + sidewalk;
    return [z - reach, z + reach];
  });

const turned = (r: RoadSegment): RoadSegment => ({ ...r, x1: r.z1, z1: r.x1, x2: r.z2, z2: r.x2 });
/** The same for a through route that runs north to south, and the eastbound streets that reach it. */
export const planCrossStreets = (roads: readonly RoadSegment[], input: CorridorInput, center: number, isLocal: (road: RoadSegment) => boolean) =>
  planLocalStreets(roads.map(turned), input, () => center, r => isLocal(turned(r))).map(turned);
