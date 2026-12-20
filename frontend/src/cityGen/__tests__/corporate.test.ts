import { describe, expect, it } from 'vitest';
import { corporatePool } from '../v2/buildings/towerSelection';
import { fitTower } from '../corporatePool';
import { headquarters, headquartersStyles } from '../headquarters';
import { corporateTower } from '../corporate';
import { generateCity, seededRng } from '../index';

describe('corporate architecture', () => {
  for (const style of ['linked', 'stepped', 'podium'] as const) {
    it('fits a single theme-neutral ' + style + ' assembly on either axis', () => {
      for (const [w, d] of [[44, 24], [24, 44]]) {
        const parts = corporateTower(style)({ x: -10, z: 7, w, d }, 100);
        const [root, ...children] = parts;
        expect(root).toMatchObject({ x: -10, z: 7, y: 0, width: w, depth: d, height: 8 });
        expect(root.parent_name).toBeUndefined();
        expect(children.every(p => p.parent_name === 'ROOT')).toBe(true);
        expect(Math.max(...parts.map(p => p.y + p.height))).toBeCloseTo(100);
        for (const p of parts) {
          expect(p).toMatchObject({ name: '', color: '', shape: 'box' });
          expect(Math.abs(p.x + 10) + p.width / 2).toBeLessThanOrEqual(w / 2);
          expect(Math.abs(p.z - 7) + p.depth / 2).toBeLessThanOrEqual(d / 2);
          expect(Math.min(p.height, p.width, p.depth)).toBeGreaterThan(0);
        }
        const [a, b, c, e] = children;
        const axis = w > d ? 'x' : 'z';
        const span = w > d ? 'width' : 'depth';
        if (style === 'linked') {
          expect(a[axis] + a[span] / 2).toBeCloseTo(c[axis] - c[span] / 2);
          expect(b[axis] - b[span] / 2).toBeCloseTo(c[axis] + c[span] / 2);
          expect(c.y).toBeGreaterThan(a.y);
          expect(c.y + c.height).toBeLessThan(b.y + b.height);
        } else if (style === 'stepped') {
          for (const [lower, upper] of [[a, b], [b, c], [c, e]]) {
            expect(lower.y + lower.height).toBeCloseTo(upper.y);
            expect(lower[span]).toBeGreaterThan(upper[span]);
            expect(lower[axis] - lower[span] / 2).toBeCloseTo(upper[axis] - upper[span] / 2);
          }
        } else {
          expect(a.y).toBe(b.y);
          expect(a.height).toBeLessThan(b.height);
          expect(e[span]).toBeGreaterThan(b[span]);
          expect(c.y + c.height).toBeCloseTo(e.y);
        }
      }
    });
  }

  const site = { x: 31, z: -15, w: 64, d: 48 };
  const compact = { ...site, w: 12, d: 30 };
  const office = { value: .75, campus: false };

  it('keeps all 23 styles available for large lots and campuses', () => {
    for (const campus of [true, false]) {
      const draws = Array.from({ length: 1000 }, (_, i) =>
        corporatePool()({ ...office, campus })(site, i / 1000, 11));
      expect(new Set(draws)).toEqual(new Set([
        ...Array.from({ length: 11 }, (_, i) => i), 'linked', 'podium', 'stepped', ...headquartersStyles,
      ]));
      expect(draws.filter(s => s === 'northGate').length)
        .toBeLessThan(draws.filter(s => s === 'congress').length);
      const originalShare = draws.filter(s => typeof s === 'number').length / draws.length;
      expect(originalShare).toBeGreaterThan(campus ? .2 : .4);
      expect(originalShare).toBeLessThan(campus ? .35 : .55);
    }
  });

  it('reserves wide designs for suitable lots and favors offices on expensive land', () => {
    const sample = (value: number) => Array.from({ length: 500 }, (_, i) =>
      corporatePool()({ ...office, value })(compact, i / 500, 11));
    const high = sample(1);
    for (const style of ['northGate', 'westAnnex', 'linked', 'capitol', 'exchange']) {
      expect(high).not.toContain(style);
    }
    expect(high.filter(s => s === 'congress').length)
      .toBeGreaterThan(1.5 * sample(0).filter(s => s === 'congress').length);
  });

  it('avoids repeats across nearby sites and across remote campuses', () => {
    const pool = corporatePool();
    const far = { ...site, x: 400 };
    expect(pool(office)(site, 0, 11)).toBe(0);
    expect(pool(office)({ ...site, x: 55 }, 0, 11)).toBe(1);
    expect(pool(office)(far, 0, 11)).toBe(0);
    const campus = corporatePool()({ ...office, campus: true });
    expect(campus(site, 0, 11)).toBe(0);
    expect(campus(far, 0, 11)).toBe(1);
  });

  it('fits nine distinct assemblies in either orientation with a single neutral root', () => {
    expect(new Set(headquartersStyles.map(style => JSON.stringify(headquarters(style)(site, 140)))).size).toBe(9);
    for (const lot of [site, compact]) {
      for (const style of headquartersStyles) {
        const parts = fitTower(style, lot, 140, .43);
        expect(parts).toEqual(fitTower(style, lot, 140, .43));
        expect(parts[0]).toMatchObject({ x: lot.x, z: lot.z, width: lot.w, depth: lot.d, y: 0 });
        expect(parts[0].parent_name).toBeUndefined();
        for (const p of parts.slice(1)) {
          expect(p).toMatchObject({ parent_name: 'ROOT', color: '', name: '' });
          expect(Math.abs(p.x - lot.x) + p.width / 2).toBeLessThanOrEqual(lot.w / 2);
          expect(Math.abs(p.z - lot.z) + p.depth / 2).toBeLessThanOrEqual(lot.d / 2);
          expect(Math.min(p.height, p.depth, p.width)).toBeGreaterThan(0);
        }
      }
    }
  });

  it('keeps the North Gate wall flush with both towers after reflection and setbacks', () => {
    for (const lot of [site, compact]) {
      const axis = lot.w >= lot.d ? 'x' : 'z';
      const span = lot.w >= lot.d ? 'width' : 'depth';
      const directions = new Set<number>();
      for (const roll of [.1, .2, .3, .4, .5, .6]) {
        const [, left, right, cap, , base, wall] = fitTower('northGate', lot, 140, roll);
        directions.add(Math.sign(left[axis] - right[axis]));
        for (const tower of [left, right]) {
          expect(Math.abs(wall[axis] - tower[axis])).toBeCloseTo((wall[span] + tower[span]) / 2);
        }
        expect(wall.y).toBeCloseTo(base.y + base.height);
        expect(wall.y + wall.height).toBeCloseTo(cap.y);
      }
      expect(directions.size).toBe(2);
    }
  });

  it('generates a mixed skyline with original and new structures under existing names', () => {
    const generate = () => generateCity({ min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
      { layout: 'METROPOLIS', sectionType: 'MIXED', excludeRoads: false, roundabouts: 'off' },
      { locations: [], roads: [] }, seededRng(42));
    const city = generate();
    expect(city).toEqual(generate());
    expect(city.plazas).toHaveLength(4);
    const offices = city.buildings.filter(p => p.name === 'CORPO');
    expect(offices.some(p => p.shape === 'pyramid' && p.polyCount === 8)).toBe(true);
    expect(offices.some(p => p.parent_name === 'CORP_ROOT')).toBe(true);
    expect(offices.every(p => p.temp_block_id)).toBe(true);
  });
});
