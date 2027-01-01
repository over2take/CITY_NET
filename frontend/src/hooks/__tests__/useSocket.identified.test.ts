import { describe, it, expect, afterEach, vi } from 'vitest';
import { renderHook, cleanup } from '@testing-library/react';

/** The server says it knows who this is, on signing in and on every reconnect: the GM's stream settings wait for it (2026-12-24). */

const listeners: Record<string, ((data?: unknown) => void)[]> = {};
const fakeSocket = {
  on: (event: string, fn: (data?: unknown) => void) => { (listeners[event] ??= []).push(fn); return fakeSocket; },
  off: vi.fn(), emit: vi.fn(), disconnect: vi.fn(), connected: true, id: 'fake',
};
vi.mock('socket.io-client', () => ({ io: () => fakeSocket }));

const { useSocket } = await import('../useSocket');

afterEach(() => { cleanup(); for (const k of Object.keys(listeners)) delete listeners[k]; });

describe('being known to the server', () => {
  it('is passed on each time', () => {
    const onIdentified = vi.fn();
    renderHook(() => useSocket({
      userName: 'e2e_gm', token: 'gm', isLoggedIn: true, notificationsEnabled: false, isChatOpen: false, onIdentified,
      onFetchAll: vi.fn(), onFetchLocations: vi.fn(), onFetchRoads: vi.fn(), onFetchDistricts: vi.fn(), onFetchWaterBodies: vi.fn(),
      onBankUpdate: vi.fn(), onNotification: vi.fn(), onHasUnreadChat: vi.fn(), onTokenUpdate: vi.fn(), onIsAdminUpdate: vi.fn(),
    }));
    expect(onIdentified).not.toHaveBeenCalled();
    for (let i = 0; i < 2; i++) listeners.identified.forEach((f) => f());
    expect(onIdentified).toHaveBeenCalledTimes(2);
  });
});
