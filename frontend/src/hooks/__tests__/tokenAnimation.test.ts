import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Socket } from 'socket.io-client';
import type { Location } from '../../types';
import { tokenFrame } from '../../utils/tokenMotion';
import { useTokenAnimation } from '../useTokenAnimation';
import { useTokenRows } from '../useTokenRows';

afterEach(() => { vi.useRealTimers(); });

function setup() {
  vi.useFakeTimers();
  vi.setSystemTime(0);
  const listeners = new Map<string, (data: { id: number }) => void>();
  const socket = {
    on: (event: string, fn: (data: { id: number }) => void) => listeners.set(event, fn),
    off: (event: string) => listeners.delete(event),
  } as unknown as Socket;
  const hook = renderHook(({ online, departing }) => useTokenAnimation(1, socket, online, departing),
    { initialProps: { online: true, departing: false } });
  const emit = (event: string, id = 1) => act(() => { listeners.get(event)?.({ id }); });
  const frame = () => tokenFrame(hook.result.current, Date.now(), 0.8);
  return { ...hook, emit, frame };
}

it('grows from zero once and stays gone through delayed removal until explicitly placed again', () => {
  const { frame, emit } = setup();
  expect(frame()).toMatchObject({ scaleMult: 0, baseOpacity: 0 });
  vi.advanceTimersByTime(1500);
  emit('rhombusAppearing');
  expect(frame().scaleMult).toBe(0.5);
  vi.advanceTimersByTime(1500);
  expect(frame()).toMatchObject({ scaleMult: 1, baseOpacity: 0.8 });
  emit('rhombusFading', 2);
  vi.advanceTimersByTime(500);
  expect(frame().scaleMult).toBe(1);
  emit('rhombusFading');
  vi.advanceTimersByTime(1500);
  emit('rhombusFading');
  expect(frame().scaleMult).toBe(0.5);
  vi.advanceTimersByTime(1500);
  expect(frame().scaleMult).toBe(0);
  vi.advanceTimersByTime(5000);
  expect(frame()).toMatchObject({ scaleMult: 0, baseOpacity: 0 });
  emit('rhombusAppearing');
  vi.advanceTimersByTime(3000);
  expect(frame().scaleMult).toBe(1);
});

it('keeps offline players hidden and starts a new entrance once they reconnect', () => {
  const { frame, rerender } = setup();
  vi.advanceTimersByTime(3000);
  rerender({ online: false, departing: false });
  vi.advanceTimersByTime(4000);
  expect(frame().scaleMult).toBe(0);
  rerender({ online: true, departing: false });
  expect(frame().scaleMult).toBe(0);
  vi.advanceTimersByTime(3000);
  expect(frame().scaleMult).toBe(1);
});

it('removing mid-placement shrinks from the current size without a jump', () => {
  const { frame, rerender } = setup();
  vi.advanceTimersByTime(750);
  rerender({ online: true, departing: true });
  expect(frame().scaleMult).toBe(0.25);
  vi.advanceTimersByTime(1500);
  expect(frame().scaleMult).toBe(0.125);
  rerender({ online: true, departing: false });
  expect(frame().scaleMult).toBe(0.125);
  vi.advanceTimersByTime(3000);
  expect(frame().scaleMult).toBe(1);
});

it('retains only deleted models for three seconds, with independent deadlines and undo', () => {
  vi.useFakeTimers();
  const rows = ['enemy_rhombus', 'friendly_rhombus', 'rhombus', 'box']
    .map((shape, id) => ({ id, shape, battle_map_id: null } as Location));
  const { result, rerender } = renderHook((data: Location[]) => useTokenRows(data), { initialProps: rows });
  expect(result.current).toHaveLength(3);
  const moved = { ...rows[2], battle_map_id: -1 };
  rerender([rows[1], moved]);
  expect(result.current.filter(row => row.departing).map(row => row.id)).toEqual([0]);
  act(() => { vi.advanceTimersByTime(1000); });
  rerender([moved]);
  expect(result.current.filter(row => row.departing).map(row => row.id)).toEqual([0, 1]);
  act(() => { vi.advanceTimersByTime(2000); });
  expect(result.current.filter(row => row.departing).map(row => row.id)).toEqual([1]);
  rerender([rows[1], moved]);
  act(() => { vi.advanceTimersByTime(3000); });
  expect(result.current).toEqual([rows[1], moved]);
  rerender([]);
  expect(result.current.map(row => row.id)).toEqual([1]);
  act(() => { vi.advanceTimersByTime(3000); });
  expect(result.current).toEqual([]);
});
