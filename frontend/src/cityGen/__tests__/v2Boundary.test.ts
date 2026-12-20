// @vitest-environment node
import { posix } from 'node:path';
import { createRequire } from 'node:module';
import { expect, it } from 'vitest';

const { preProcessFile } = createRequire(import.meta.url)('typescript') as typeof import('typescript');

// Shrink this baseline as modules migrate. Add new production stages under v2.
const existing = new Set(`
alleyDetails.ts alleys.ts architecture.ts architectureCatalog.ts architecturePlacement.ts
bridges.ts bsp.ts buildingSelection.ts campusInfill.ts campusLayouts.ts civic.ts
collision.ts commercial.ts corporate.ts corporatePool.ts courts.ts detailSettings.ts
districts.ts frontage.ts garageCatalog.ts garageModels.ts garageNeighbors.ts
garageReservations.ts garageSites.ts headquarters.ts index.ts industrial.ts landmarks.ts
layouts.ts lots.ts metropolis.ts monuments.ts openCourts.ts parking.ts parkingPlanner.ts
parks.ts placementReport.ts plazas.ts region.ts residential.ts rng.ts roundabouts.ts
shoreline.ts streetBuilding.ts streetPlan.ts streetRows.ts stylePool.ts surfaceParking.ts
types.ts uploadCityLocations.ts voronoi.ts water.ts waterGen.ts
zoning.ts
`.trim().split(/\s+/));

const files = import.meta.glob<string>(['../**/*.{ts,tsx,js,jsx}', '!../**/__tests__/**'], {
  query: '?raw', import: 'default', eager: true,
});

it('contains new city generation modules under v2', () => {
  const outside = Object.keys(files).filter(path => !path.startsWith('../v2/') && !existing.has(path.slice(3)));
  expect(outside).toEqual([]);
});

it('keeps shared stages independent of presets and limits outward imports to reviewed helpers', () => {
  const helpers = new Set(['collision', 'water', 'types', 'layouts', 'lots', 'plazas', 'bsp', '../utils/overpassHelpers']);
  const violations: string[] = [];
  for (const [path, source] of Object.entries(files)) {
    if (!path.startsWith('../v2/')) continue;
    const preset = path.startsWith('../v2/presets/');
    for (const { fileName } of preProcessFile(source, true, true).importedFiles) {
      const target = posix.join(posix.dirname(path.slice(3)), fileName);
      if (fileName.startsWith('.') && (helpers.has(target)
        || (target.startsWith('v2/') && (preset || !target.startsWith('v2/presets/'))))) continue;
      violations.push(path + ' imports ' + fileName);
    }
  }
  expect(violations).toEqual([]);
});
