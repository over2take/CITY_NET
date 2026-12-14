import { expect, it } from 'vitest';
import { architectureParts } from '../architecture';
import { architectureCatalog } from '../architectureCatalog';

it('keeps the approved design counts and excludes passed models', () => {
  const families = new Set(architectureCatalog.map(p => p.family));
  expect(families.size).toBe(8);
  expect([...families].map(f => architectureCatalog.filter(p => p.family === f).length))
    .toEqual([6, 6, 6, 5, 6, 6, 4, 3]);
  for (const name of ['Switchback', 'Boxyard', 'Tin Court', 'West Campus', 'Bio Research', 'District 12']) {
    expect(architectureCatalog.some(plan => plan.name === name)).toBe(false);
  }
  expect(new Set(architectureCatalog.map(p => p.name)).size).toBe(42);
});

it.each(architectureCatalog)('fits and groups $name in every orientation', plan => {
  const site = { x: -85, z: 61, w: 31, d: 23 };
  for (const face of ['north', 'east', 'south', 'west'] as const) {
    for (const variant of [undefined, 42, 731, 2026]) {
      const parts = architectureParts(plan, site, face, variant);
      expect(parts.length).toBeGreaterThan(1);
      expect(parts).toEqual(architectureParts(plan, site, face, variant));
      for (const [i, p] of parts.entries()) {
        const turned = Math.abs(p.rotation ?? 0) === Math.PI / 2;
        const w = turned ? p.depth : p.width;
        const d = turned ? p.width : p.depth;
        expect(Math.abs(p.x - site.x) + w / 2).toBeLessThanOrEqual(site.w / 2 + 1e-6);
        expect(Math.abs(p.z - site.z) + d / 2).toBeLessThanOrEqual(site.d / 2 + 1e-6);
        expect(Math.min(w, d, p.height)).toBeGreaterThan(0);
        expect(p.color).toBe('');
        expect(p.parent_name).toBe(i ? 'ROOT' : undefined);
        if (p.y > 0) {
          expect(parts.some(q => q.y < p.y && q.y + q.height >= p.y &&
            Math.abs(q.x - p.x) < (q.width + p.width) / 2 &&
            Math.abs(q.z - p.z) < (q.depth + p.depth) / 2)).toBe(true);
        }
      }
    }
  }
});

it('varies rooftop equipment without modifying the base plan', () => {
  const plan = architectureCatalog.find(p => p.name === 'Data Vault')!;
  const site = { x: 0, z: 0, w: 80, d: 60 };
  const original = architectureParts(plan, site, 'south');
  const variants = [1, 2, 3, 4, 5].map(seed => architectureParts(plan, site, 'south', seed));
  expect(variants.every(parts => parts.length > original.length)).toBe(true);
  expect(new Set(variants.map(parts => parts.at(-1)?.width)).size).toBeGreaterThan(1);
  expect(architectureParts(plan, site, 'south')).toEqual(original);
});
