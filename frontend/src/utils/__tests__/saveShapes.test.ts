import { describe, expect, it } from 'vitest';
import type { Shaped } from '../rampShapes';
import { inTheWay, removalQuestion, saveShapes } from '../saveShapes';

const nothing: Shaped = { rows: [], roads: [], goneRamps: [], goneRoads: [], hits: [], named: 0, cut: 0, meets: [], tried: { ramps: [], reach: [] }, at: {}, problem: null };
const road = (id?: number) => ({ id, x1: 0, z1: 0, x2: 9, z2: 0 });

describe('saving the shapes', () => {
  it('sends what goes first, then the streets, then the ramps, with every part of a building', async () => {
    const sent: unknown[][] = [], rows = [{ id: -1000, height: 8 }, { id: -1001, height: 9 }] as never;
    await saveShapes({ ...nothing, rows, roads: [road()], goneRamps: [5, 6], goneRoads: [road(7), road()], hits: [1] }, [{ id: 1 }, { id: 2, parent_id: 1 }, { id: 3 }] as never, async (...call) => { sent.push(call); });
    expect(sent).toEqual([
      ['DELETE', '/api/overpasses/5'], ['DELETE', '/api/overpasses/6'], ['DELETE', '/api/roads/7'],
      ['POST', '/api/locations/batch-delete', { ids: [1, 2] }], ['POST', '/api/roads', [road()]], ['POST', '/api/overpasses', [{ height: 8 }, { height: 9 }]]]);
  });

  it('says of each road above the street that it was put there by hand, so a new city goes around it', async () => {
    const sent: unknown[] = [], points = JSON.stringify([{ x: 0, z: 0, shape: { name: 'DIAMOND', x: 5, z: 5 } }, { x: 9, z: 0 }]);
    await saveShapes({ ...nothing, rows: [{ id: -1, points, height: 8 }] as never }, [], async (_method, _url, body) => { sent.push(body); });
    expect(sent).toEqual([[{ height: 8, points: [{ x: 0, z: 0, shape: { name: 'DIAMOND', x: 5, z: 5 }, hand: true }, { x: 9, z: 0 }] }]]);
  });

  it('sends nothing it has nothing of, and stops at the first that fails', async () => {
    const sent: string[] = [];
    await saveShapes(nothing, [], async (_, url) => { sent.push(url); });
    expect(sent).toEqual([]);
    await expect(saveShapes({ ...nothing, goneRamps: [5, 6] }, [], async (_, url) => { sent.push(url); throw new Error('no'); })).rejects.toThrow('no');
    expect(sent).toEqual(['/api/overpasses/5']);
  });
});

it('says what is in the way, and asks before it goes', () => {
  const say = (more: Partial<Shaped>) => [inTheWay({ ...nothing, ...more }), removalQuestion({ ...nothing, ...more })];
  expect(inTheWay(nothing)).toBe('');
  expect(say({ hits: [1] })).toEqual(['1 BUILDING', 'The new ramps need room. This removes 1 building. One UNDO brings it all back.']);
  expect(say({ cut: 2 })).toEqual(['2 STREETS', 'The new ramps need room. This cuts back 2 streets. One UNDO brings it all back.']);
  expect(say({ hits: [1, 2], named: 1, cut: 1 })).toEqual(['2 BUILDINGS (1 WITH A NAME) AND 1 STREET', 'The new ramps need room. This removes 2 buildings (1 with a name) and cuts back 1 street. One UNDO brings it all back.']);
});
