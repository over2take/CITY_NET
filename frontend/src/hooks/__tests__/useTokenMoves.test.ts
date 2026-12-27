import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import { useState } from 'react';
import type { Location } from '../../types';
import { useTokenMoves } from '../useTokenMoves';
import { drawnAt, sendTokenPath, tokensMoved, type Moved } from '../../utils/tokenMoves';

/** Where a moved token is in this browser's own list (2026-12-27): ◎ went to where it was first put. */

const row = (id: number, over: object = {}) => ({ id, name: `n${id}`, shape: 'rhombus', x: 0, y: 0, z: 0, ...over }) as unknown as Location;
const socket = { emit: vi.fn() };

beforeEach(() => { vi.useFakeTimers(); socket.emit.mockClear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const listOf = (rows: Location[]) => renderHook(() => {
  const [list, setList] = useState(rows);
  return { list, setList, ...useTokenMoves(list, setList) };
});
const at = (list: Location[], id: number) => { const r = list.find((l) => l.id === id)!; return [r.x, r.z]; };

describe('a token moved', () => {
  it('from here is sent, and in the list at its last place once it stands still', () => {
    const { result } = listOf([row(1), row(2, { shape: 'box' })]);
    const [before, house] = [result.current.list, result.current.list[1]];
    act(() => sendTokenPath(socket, 1, [{ x: 1, z: 1 }, { x: 5, z: 6 }]));
    expect(socket.emit.mock.calls).toEqual([['moveRhombusPath', { id: 1, waypoints: [{ x: 1, z: 1 }, { x: 5, z: 6 }] }]]);
    act(() => { vi.advanceTimersByTime(700); });
    act(() => sendTokenPath(socket, 1, [{ x: 8, z: 9 }]));
    act(() => { vi.advanceTimersByTime(700); });
    // Still on its way: the list, which the whole map is drawn from, is left alone.
    expect(result.current.list).toBe(before);
    act(() => { vi.advanceTimersByTime(400); });
    expect(at(result.current.list, 1)).toEqual([8, 9]);
    expect(result.current.list[1]).toBe(house);
  });

  it('by someone else is too, and two at once', () => {
    const { result } = listOf([row(1), row(2, { shape: 'enemy_rhombus' }), row(3)]);
    act(() => { result.current.onPath({ id: 1, waypoints: [{ x: 1, z: 1 }, { x: 5, z: 6 }] }); result.current.onPath({ id: 2, waypoints: [{ x: 7, z: 8 }] }); });
    act(() => { vi.advanceTimersByTime(1100); });
    expect([1, 2, 3].map((id) => at(result.current.list, id))).toEqual([[5, 6], [7, 8], [0, 0]]);
  });

  it('is written down at once when asked, and not a second time over a newer place', () => {
    const { result } = listOf([row(1), row(2)]);
    act(() => sendTokenPath(null, 1, [{ x: 5, z: 6 }]));
    act(() => result.current.settle());
    expect(at(result.current.list, 1)).toEqual([5, 6]);
    act(() => result.current.setList([row(1, { x: 20, z: 20 }), row(2)]));
    act(() => { vi.advanceTimersByTime(3000); });
    expect(at(result.current.list, 1)).toEqual([20, 20]);
    // Nor when another one moves.
    act(() => result.current.onPath({ id: 2, waypoints: [{ x: 3, z: 3 }] }));
    act(() => result.current.settle());
    expect([at(result.current.list, 1), at(result.current.list, 2)]).toEqual([[20, 20], [3, 3]]);
  });

  it('and gone from the map since, or in a battle map now, is not put back', () => {
    const { result } = listOf([row(1), row(2)]);
    act(() => { result.current.onPath({ id: 1, waypoints: [{ x: 5, z: 6 }] }); result.current.onPath({ id: 2, waypoints: [{ x: 5, z: 6 }] }); });
    act(() => result.current.setList([row(2, { battle_map_id: 4, floor_index: 0, x: 1, z: 1 })]));
    act(() => { vi.advanceTimersByTime(1100); });
    expect(result.current.list).toEqual([row(2, { battle_map_id: 4, floor_index: 0, x: 1, z: 1 })]);
  });

  it('unknown here, or a path with nothing in it, changes nothing', () => {
    const { result } = listOf([row(1)]);
    const before = result.current.list;
    act(() => { result.current.onPath({ id: 9, waypoints: [{ x: 5, z: 6 }] }); result.current.onPath({ id: 1, waypoints: [] }); result.current.onPath({ id: 1 } as never); });
    act(() => { vi.advanceTimersByTime(1100); });
    expect(result.current.list).toBe(before);
  });

  it('is no longer listened for once the map is gone', () => {
    const { result, unmount } = listOf([row(1)]);
    const before = vi.getTimerCount();
    act(() => result.current.onPath({ id: 1, waypoints: [{ x: 5, z: 6 }] }));
    expect(vi.getTimerCount()).toBe(before + 1);
    unmount();
    expect(vi.getTimerCount()).toBe(before);
    sendTokenPath(socket, 1, [{ x: 5, z: 6 }]);
    expect(vi.getTimerCount()).toBe(before);
  });
});

describe('the list', () => {
  const to = (over: Partial<Moved> = {}) => new Map([[1, { x: 5, z: 6, map: null, floor: null, ...over }]]);
  it('is the same one when nothing in it moved', () => {
    const rows = [row(1, { x: 5, z: 6 }), row(2)];
    expect(tokensMoved(rows, to())).toBe(rows);
    const house = [row(1, { shape: 'box' })];
    expect(tokensMoved(house, to())).toBe(house);
  });
  it('goes by the battle map and its floor', () => {
    const rows = [row(1, { battle_map_id: 4, floor_index: 1 })];
    expect(tokensMoved(rows, to({ map: 4, floor: 0 }))).toBe(rows);
    expect(tokensMoved(rows, to({ map: 5, floor: 1 }))).toBe(rows);
    expect(tokensMoved(rows, to({ map: 4, floor: 1 }))[0]).toMatchObject({ x: 5, z: 6, floor_index: 1 });
  });
});

it('where a token is drawn is asked for by its id, and there is none for one not drawn', () => {
  const page = window as { activeRhombuses?: object };
  page.activeRhombuses = { 1: { x: 3, z: 4 } };
  expect([drawnAt(1), drawnAt(2), drawnAt(null)]).toEqual([{ x: 3, z: 4 }, undefined, undefined]);
  delete page.activeRhombuses;
  expect(drawnAt(1)).toBeUndefined();
});
