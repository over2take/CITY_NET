import { expect, it } from 'vitest';
import { architectureCatalog } from '../architectureCatalog';
import { designType, siteCatalog } from '../v2/sites/siteCatalog';

const list = [...architectureCatalog, ...siteCatalog];
const at = (name: string) => designType(list.findIndex(d => d.name === name));

it('says which kind of structure each design placed by hand is (2026-12-26)', () => {
  expect(['Union Spire', 'Corner Building', 'Shipping Dock', 'Plaza', 'Container Homes', 'Tanks and Pipes', 'Landing Pad, On Legs'].map(at))
    .toEqual(['CORPO', 'URBAN', 'INDUSTRIAL', 'PARK', 'SLUMS', 'INDUSTRIAL', 'CORPO']);
  const of = (family: string) => new Set(list.flatMap((d, i) => d.family === family ? [designType(i)] : []));
  expect(of('Infrastructure')).toEqual(new Set(['INDUSTRIAL']));
  expect(of('Low-cost housing')).toEqual(new Set(['SLUMS']));
  expect(of('Entertainment')).toEqual(new Set(['MARKETS']));
  expect(of('Mixed use')).toEqual(new Set(['URBAN']));
  expect(designType(9999)).toBe('URBAN');
});

it('gives every design one the server keeps', () => {
  const kept = ['CORPO', 'URBAN', 'SLUMS', 'INDUSTRIAL', 'LANDMARK', 'MARKETS', 'PARK'];
  for (let i = 0; i < list.length; i++) expect(kept).toContain(designType(i));
});
