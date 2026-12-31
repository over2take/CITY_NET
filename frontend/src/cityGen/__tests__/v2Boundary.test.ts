// @vitest-environment node
import { posix } from 'node:path';
import { createRequire } from 'node:module';
import { expect, it } from 'vitest';

const { preProcessFile } = createRequire(import.meta.url)('typescript') as typeof import('typescript');

// Shrink this baseline as modules migrate. Add new production stages under v2.
const existing = new Set(`
architecture.ts architectureCatalog.ts bridges.ts bsp.ts buildingSelection.ts collision.ts
corporate.ts corporatePool.ts frontage.ts headquarters.ts index.ts landmarks.ts layouts.ts
lots.ts metropolis.ts monuments.ts parks.ts region.ts rng.ts roundabouts.ts shoreline.ts
streetBuilding.ts streetPlan.ts stylePool.ts types.ts uploadCityLocations.ts voronoi.ts
water.ts waterGen.ts zoning.ts
`.trim().split(/\s+/));

const files = import.meta.glob<string>(['../**/*.{ts,tsx,js,jsx}', '!../**/__tests__/**'], {
  query: '?raw', import: 'default', eager: true,
});

it('contains new city generation modules under v2', () => {
  const outside = Object.keys(files).filter(path => !path.startsWith('../v2/') && !existing.has(path.slice(3)));
  expect(outside).toEqual([]);
});

it('keeps shared stages independent of presets and limits outward imports to reviewed helpers', () => {
  const helpers = new Set([
    'architecture', 'architectureCatalog', 'bsp', 'buildingSelection', 'collision', 'corporatePool',
    'frontage', 'lots', 'monuments', 'rng', 'streetBuilding', 'stylePool', 'types', 'water', 'zoning',
    '../utils/overpassHelpers', '../utils/overpassLook', '../utils/drawnOverpass', '../utils/rampShapes',
  ]);
  const violations: string[] = [];
  for (const [path, source] of Object.entries(files)) {
    if (!path.startsWith('../v2/')) continue;
    const preset = path.startsWith('../v2/presets/');
    // These contracts are erased before execution. Never import the pipeline at runtime.
    const checked = source.replace(/^import type \{ (GenerateCityDeps|LayoutFn) \} from '\.\.\/\.\.\/(index|layouts)';$/gm, '');
    for (const { fileName } of preProcessFile(checked, true, true).importedFiles) {
      const target = posix.join(posix.dirname(path.slice(3)), fileName);
      if (fileName.startsWith('.') && (helpers.has(target)
        || (target.startsWith('v2/') && (preset || !target.startsWith('v2/presets/'))))) continue;
      violations.push(path + ' imports ' + fileName);
    }
  }
  expect(violations).toEqual([]);
});

it('keeps V2 imports out of shared helpers and legacy generators', () => {
  const violations: string[] = [];
  for (const [path, source] of Object.entries(files)) {
    if (path.startsWith('../v2/') || path === '../index.ts' || path === '../metropolis.ts') continue;
    for (const { fileName } of preProcessFile(source, true, true).importedFiles) {
      if (fileName.includes('/v2/') || (fileName === './metropolis' && path !== '../layouts.ts')) {
        violations.push(path + ' imports ' + fileName);
      }
    }
  }
  expect(violations).toEqual([]);
});
