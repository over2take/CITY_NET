import { useEffect, useState } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { renderHook, cleanup, act } from '@testing-library/react';

/** What listens on the connection starts as soon as there is one, whatever else redraws the page (the map's ! never came, 2026-12-24). */

const listeners: Record<string, ((data?: unknown) => void)[]> = {};
const fakeSocket = {
  on: (event: string, fn: (data?: unknown) => void) => { (listeners[event] ??= []).push(fn); return fakeSocket; },
  off: vi.fn(), emit: vi.fn(), disconnect: vi.fn(), connected: true, id: 'fake',
};
vi.mock('socket.io-client', () => ({ io: () => fakeSocket }));

const { useSocket } = await import('../useSocket');

afterEach(() => { cleanup(); for (const k of Object.keys(listeners)) delete listeners[k]; });

describe('the connection', () => {
  it('reaches an effect keyed on it, though a redraw that changes nothing came first', () => {
    const heard = vi.fn();
    const nothing = vi.fn();
    const { result } = renderHook(() => {
      const [, set] = useState(0);
      const { socket } = useSocket({
        userName: 'e2e_gm', token: 'gm', isLoggedIn: true, notificationsEnabled: false, isChatOpen: false,
        onFetchAll: nothing, onFetchLocations: nothing, onFetchRoads: nothing, onFetchDistricts: nothing, onFetchWaterBodies: nothing,
        onBankUpdate: nothing, onNotification: nothing, onHasUnreadChat: nothing, onTokenUpdate: nothing, onIsAdminUpdate: nothing,
      });
      useEffect(() => { if (socket) heard(socket); }, [socket]);
      return { socket, set };
    });
    // Set, then set to what it already is: React runs the hook and drops that pass.
    act(() => result.current.set(1));
    act(() => result.current.set(1));
    expect(heard).not.toHaveBeenCalled();
    act(() => listeners.connect.forEach((f) => f()));
    expect(result.current.socket).toBe(fakeSocket);
    expect(heard).toHaveBeenCalledExactlyOnceWith(fakeSocket);
    // Connected again, it is the same one: nothing starts twice.
    act(() => listeners.connect.forEach((f) => f()));
    expect(heard).toHaveBeenCalledTimes(1);
  });
});
