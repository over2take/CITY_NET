import { describe, it, expect, afterEach, vi } from 'vitest';
import { renderHook, cleanup, act } from '@testing-library/react';

/**
 * The edit requests waiting on the GM: the server keeps the list and sends it whole, at sign-in and whenever it changes, so a reload or
 * a dropped connection loses none, and a newly granted editor never sees ones already answered.
 */

const listeners: Record<string, ((data?: unknown) => void)[]> = {};
const fakeSocket = {
  on: (event: string, fn: (data?: unknown) => void) => { (listeners[event] ??= []).push(fn); return fakeSocket; },
  off: vi.fn(), emit: vi.fn(), disconnect: vi.fn(), connected: true, id: 'fake',
};
vi.mock('socket.io-client', () => ({ io: () => fakeSocket }));

const { useSocket } = await import('../useSocket');

afterEach(() => { cleanup(); for (const k of Object.keys(listeners)) delete listeners[k]; });

const mount = (userName = 'gm', onNotification = vi.fn()) => renderHook(() => useSocket({
  userName, token: 'admintoken', isLoggedIn: true, notificationsEnabled: false, isChatOpen: false,
  onFetchAll: vi.fn(), onFetchLocations: vi.fn(), onFetchRoads: vi.fn(), onFetchDistricts: vi.fn(), onFetchWaterBodies: vi.fn(),
  onBankUpdate: vi.fn(), onNotification, onHasUnreadChat: vi.fn(), onTokenUpdate: vi.fn(), onIsAdminUpdate: vi.fn(),
}));
const says = (event: string, data: unknown) => act(() => { for (const fn of listeners[event] ?? []) fn(data); });
const request = (userId: string, locationId = 1) => ({ userId, userName: userId, locationId, locationName: 'Bank' });

describe('edit requests waiting on the GM', () => {
  it('are the server\'s list, whole: the same again adds none, a shorter one takes away', () => {
    const { result } = mount();
    expect(result.current.pendingRequests).toEqual([]);
    says('editingRequests', [request('GHOST'), request('VIPER', 2)]);
    says('editingRequests', [request('GHOST'), request('VIPER', 2)]);
    expect(result.current.pendingRequests.map((r) => r.userId)).toEqual(['GHOST', 'VIPER']);
    says('editingRequests', [request('VIPER', 2)]);
    expect(result.current.pendingRequests.map((r) => r.userId)).toEqual(['VIPER']);
  });

  it('a denial is told to the one who asked', () => {
    const [mine, other] = [vi.fn(), vi.fn()];
    mount('GHOST', mine);
    says('editingDenied', { userId: 'GHOST' });
    expect(mine).toHaveBeenCalledWith('EDITING_ACCESS_DENIED_BY_ADMIN');
    cleanup(); for (const k of Object.keys(listeners)) delete listeners[k];
    mount('VIPER', other);
    says('editingDenied', { userId: 'GHOST' });
    expect(other).not.toHaveBeenCalled();
  });
});
