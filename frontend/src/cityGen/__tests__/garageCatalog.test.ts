import { describe, expect, it } from 'vitest';
import { garageCatalog } from '../v2/parking/garageCatalog';

describe('West Deck', () => {
  const site = { left: -13, right: 47, back: 5, front: 63 };
  const parts = garageCatalog.westDeck(site);

  it('fits four levels to the supplied parcel as a single theme-colored group', () => {
    expect(parts).toHaveLength(53);
    expect(parts[0].parent_name).toBeUndefined();
    expect(parts.slice(1).every(p => p.parent_name === 'ROOT')).toBe(true);
    expect(parts.every(p => p.design === 'West Deck' && p.color === '')).toBe(true);
    const floors = parts.filter(p => p.width === 60 && p.depth === 42);
    expect(floors.map(p => [p.x, p.z, p.y])).toEqual([0, 3.5, 7, 10.5].map(y => [17, 42, y]));
    expect(parts.filter(p => p.width === 15 && p.depth === 16)).toHaveLength(8);
  });

  it('connects alternating landings even when the site stretches', () => {
    const ramps = parts.filter(p => p.rotation_z);
    expect(ramps.map(p => p.y)).toEqual([1.75, 5.25, 8.75]);
    ramps.forEach((p, i) => {
      expect(p.width * Math.cos(p.rotation_z!)).toBeCloseTo(30);
      expect(p.width * Math.sin(p.rotation_z!)).toBeCloseTo(i === 1 ? -3.5 : 3.5);
    });
  });

  it('keeps the roof stripes and parked cars on the top deck', () => {
    expect(parts.filter(p => p.y === 11.06 && p.z === 53)).toHaveLength(12);
    expect(parts.filter(p => p.y === 11.1 && p.z === 53).map(p => p.x))
      .toEqual([4.5, 10.5, 13.5, 28.5, 31.5].map(u => -13 + u * 1.5));
  });
});
