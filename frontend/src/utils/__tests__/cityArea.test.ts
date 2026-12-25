import { describe, it, expect } from 'vitest';
import { areaPoints } from '../cityArea';

const bounds = { min: { x: -20, z: 5 }, max: { x: 40, z: 65 } };
const line = [{ x: 0, z: 0 }, { x: 30, z: 0 }, { x: 30, z: 30 }];

describe('areaPoints', () => {
  it('goes around the corners of a rectangle, one after the other', () => {
    expect(areaPoints('rect', bounds, line)).toEqual([{ x: -20, z: 5 }, { x: 40, z: 5 }, { x: 40, z: 65 }, { x: -20, z: 65 }]);
  });
  it('is the line itself where one was drawn', () => {
    expect(areaPoints('draw', bounds, line)).toEqual(line);
  });
  it('is nothing until there is an area of the kind being picked', () => {
    expect(areaPoints('rect', null, line)).toBeNull();
    expect(areaPoints('draw', bounds, line.slice(1))).toBeNull();
    expect(areaPoints('draw', bounds, undefined)).toBeNull();
  });
});
