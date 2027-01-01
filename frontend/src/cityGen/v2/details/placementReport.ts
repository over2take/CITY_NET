import { alleyLabels, type AlleyKind } from '../blocks/alleyDetails';
import { campusLabels } from '../sites/campusLayouts';
import type { Shape } from '../../../utils/rampShapes';
import type { Interchanges, Missing } from '../crossings/interchanges';
import type { Ramp } from '../crossings/ramp';
import type { Yard, YardKind } from '../sites/loopYards';
import type { resolveDetails } from './detailSettings';
import type { GenerateCityResult, PlacementRow, RawBuilding } from '../../types';

type Point = { x: number; z: number };
export type { PlacementRow } from '../../types';

const shapeLabels: Record<Shape, string> = { DIAMOND: 'Diamond ramps', 'TWO LOOPS': 'Two loops', CLOVERLEAF: 'Cloverleaf', 'NEAR SIDE': 'Near side ramps', TRUMPET: 'Trumpet' };
const ending = (shape: Shape) => shape === 'NEAR SIDE' || shape === 'TRUMPET';
/** The straight ramps of a highway, those around one street together. They always make a diamond. */
function straightSets(ramps: Pick<Ramp, 'link'>[]) {
  const sets: { shape: Shape; at: Point; mouths: Point[] }[] = [];
  for (const { link: { x1: x, z1: z } } of ramps) {
    const near = sets.find(({ mouths }) => mouths.some(p => Math.hypot(p.x - x, p.z - z) < 60));
    const mouths = [...near?.mouths ?? [], { x, z }], at = { x: mouths.reduce((sum, p) => sum + p.x, 0) / mouths.length, z: mouths.reduce((sum, p) => sum + p.z, 0) / mouths.length };
    if (near) Object.assign(near, { mouths, at }); else sets.push({ shape: 'DIAMOND', at, mouths });
  }
  return sets;
}
const yardLabels: Record<YardKind, string> = { trees: 'Trees in a loop', works: 'Works yard in a loop', storage: 'Storage yard in a loop' };
/** Why a shape that is ticked is nowhere. */
const why: Record<Missing, (shape: Shape) => string> = {
  place: shape => ending(shape) ? 'It needs a street that ends at the highway, and this city has none.' : 'It needs a street that goes on under the highway, and this city has none.',
  room: shape => `Not enough room at any street that ${ending(shape) ? 'ends at the highway' : 'goes on under it'}. Try another seed or a larger area.`,
  taken: () => 'It would fit, but another shape got the place.',
};
const courtNames = { market: 'Market Court', garden: 'Garden Court', garage: 'Garage Court' };

/** Snapshot only coordinates, so inspecting the last run never retains the city meshes. */
export function placementReport(
  city: GenerateCityResult, active: ReturnType<typeof resolveDetails>, bays: RawBuilding[],
  props: (Point & { kind: AlleyKind })[] = [], models = 0, assigned = false, raised?: { highway?: { center: Point }; curved?: { center: Point }; kept?: { centers: Point[]; highway?: { center: Point } }; flyover?: { center: Point }; sets?: Pick<Interchanges, 'placed' | 'missing'>; ramps?: Pick<Ramp, 'link'>[] }, markets: RawBuilding[][] = [], shapes?: readonly Shape[], yards: readonly Yard[] = [],
) {
  const rows: PlacementRow[] = [];
  const { alleys = [], openCourts = [], campusLayouts = [], buildings } = city;
  const roots = buildings.filter(p => !p.parent_name);
  const plots = (prefix: string) => roots.filter(p => p.temp_block_id?.startsWith(prefix));
  function add(label: string, points: Point[], reason: string) {
    const sites = points.map(({ x, z }) => ({ x, z }));
    rows.push({ label, sites, hint: sites.length ? undefined : reason });
  }

  const highway = raised?.highway ?? raised?.curved ?? raised?.kept?.highway;
  if (raised?.kept) add('Overpasses that were here', raised.kept.centers, '');
  if (raised && shapes) {
    if (!raised.kept) add('Highway', highway ? [highway.center] : [], 'No way for one from edge to edge along the wide streets, or no room where it comes down. Try another seed, a larger area or less water.');
    const { placed, missing } = raised.sets ?? { placed: straightSets(raised.ramps ?? []), missing: {} };
    if (highway) for (const shape of shapes) add(shapeLabels[shape], placed.filter(p => p.shape === shape).map(p => p.at), why[missing[shape] ?? 'room'](shape));
    else if (raised.flyover) add('Overpass', [raised.flyover.center], '');
    if (highway && !raised.sets) add('Ramp markets', markets.map(([stall]) => stall), 'They need clear ground between the highway and its ramps.');
    // Which one a loop has is not for the GM to pick, so none is missing.
    for (const kind of Object.keys(yardLabels) as YardKind[]) {
      const there = yards.filter(y => y.kind === kind).map(y => y.parts[0]);
      if (there.length) add(yardLabels[kind], there, '');
    }
  }
  else if (raised?.highway) {
    add('Highway', [raised.highway.center], '');
    add('Ramp markets', markets.map(([stall]) => stall), 'They need clear ground between the highway and its ramps.');
  }
  else if (raised && !raised.kept) add('Overpass', raised.flyover ? [raised.flyover.center] : [], 'The two widest streets must cross on dry land, with room on both sides for the ramps.');
  const noLane = 'No alley was placed. Try a larger area with eligible blocks.';
  if (active.alleys) {
    add('Alleys', alleys, 'No eligible lane fit. Try a larger area or another seed.');
    add('Street rows', alleys.filter(a => a.lots.some(l => l.plotId.startsWith('gen_row_'))),
      openCourts.length ? 'Open courts can replace rows. Try fewer court types.' : 'Rows need suitable street frontage and models that fit.');
  }
  const details = active.alleyDetails;
  if (details) for (const kind of Object.keys(alleyLabels) as AlleyKind[]) {
    if (!details[kind]) continue;
    const points = kind === 'markings' ? alleys.filter(a => a.marked) : props.filter(p => p.kind === kind);
    add(alleyLabels[kind], points, !details.density ? 'Alley detail density is 0%.' : !alleys.length ? noLane
      : kind === 'markings' ? 'No lane selected at this density.' : 'Check density and clearance behind buildings.');
  }
  if (active.street) add('Street lots', plots('gen_parking_'), active.streetDensity
    ? 'Try more clear street frontage or a higher density.' : 'Street lot density is 0%.');
  if (active.designs.length) add('Standalone garages', plots('gen_garage_'), active.garageDensity
    ? 'Try more clear street frontage or a higher garage density.' : 'Garage density is 0%.');
  if (active.bays) add('Alley parking', [...new Map(bays.map(p => [p.temp_block_id, p])).values()],
    alleys.length ? 'Bays need a clear strip behind a building.' : noLane);
  for (const kind of active.courts) add(courtNames[kind], openCourts.filter(c => c.kind === kind).map(c => c.site),
    'Try more frontage or fewer competing court types.');
  for (const kind of active.campuses) add(campusLabels[kind], campusLayouts.filter(c => c.kind === kind).map(c => c.site),
    city.plazas?.length || campusLayouts.length ? 'Check site size, clear approaches and competing layouts.' : 'No eligible corporate site.');
  if (active.courtDetail) add('Corporate terraces', plots('gen_court_'), 'Terraces need clear space beside a corporate entrance.');
  if (active.infill) add('Campus infill', plots('gen_annex_'), 'Infill needs free frontage on standard corporate sites.');
  if (active.openSpots) add('Open spots', plots('gen_open_'), 'Every block is built up.');
  if (assigned) add('Custom structures', roots.filter(p => typeof p.design === 'string' && p.design.startsWith('custom-')),
    models ? 'Check role, footprint and available sites.' : 'No compatible models loaded. Check + COMBINE_STRUCTURES.');
  return rows;
}
