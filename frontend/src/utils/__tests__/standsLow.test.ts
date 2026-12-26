import { describe, expect, it } from 'vitest';
import { standsLowIn } from '../standsLow';

const water = [{ points: [{ x: 0, z: 0 }, { x: 40, z: 0 }, { x: 40, z: 40 }, { x: 0, z: 40 }] }];
const at = (x: number, y: number, height: number, shape = 'box') => standsLowIn(water, [{ x: 90, y: 0, z: 90, height: 1 }, { x, y, z: 20, height, shape }]);

describe('standsLowIn', () => {
  it('finds a low part standing in the water', () => {
    expect(at(20, 0, 1)).toBe(true);
    expect(at(20, 0, 2)).toBe(true);
    expect(at(20, .5, 1)).toBe(true);
  });

  it('leaves out what is on land, tall, off the ground or below it, and tokens', () => {
    expect(at(60, 0, 1)).toBe(false);
    expect(at(20, 0, 2.5)).toBe(false);
    expect(at(20, 1.5, 1)).toBe(false);
    expect(at(20, -3, 1)).toBe(false);
    for (const shape of ['rhombus', 'enemy_rhombus', 'friendly_rhombus']) expect(at(20, 0, 1, shape)).toBe(false);
    expect(standsLowIn([], [{ x: 20, y: 0, z: 20, height: 1 }])).toBe(false);
  });
});
