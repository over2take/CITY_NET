import { describe, expect, it } from 'vitest';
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

  it('assigns designs in plaza order and preserves the generated group names', () => {
    const city = generateCity({ min: { x: -350, z: -300 }, max: { x: 350, z: 300 } },
      { layout: 'METROPOLIS', sectionType: 'MIXED', excludeRoads: false, roundabouts: 'off' },
      { locations: [], roads: [] }, seededRng(42));
    expect(city.plazas).toHaveLength(4);
    const styles = ['linked', 'stepped', 'podium'] as const;
    city.plazas!.forEach((court, i) => {
      const root = city.buildings.find(p => p.z === court.z && p.name === 'CORPO' &&
        !p.parent_name && Math.abs(p.x - court.x) < 60)!;
      const parts = city.buildings.filter(p => p.temp_block_id === root.temp_block_id);
      const expected = corporateTower(styles[i % styles.length])({
        x: root.x, z: root.z, w: root.width, d: root.depth,
      }, root.height / .08);
      expect(parts).toHaveLength(expected.length);
      parts.forEach((part, j) => {
        const { y, height, ...shape } = expected[j];
        expect(part).toMatchObject({ ...shape, name: 'CORPO' });
        expect(part.y).toBeCloseTo(y);
        expect(part.height).toBeCloseTo(height);
      });
    });
  });
});
