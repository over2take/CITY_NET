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

const mount = (userName = 'gm', onNotification = vi.fn(), over: Partial<Parameters<typeof useSocket>[0]> = {}) => renderHook(() => useSocket({
  userName, token: 'admintoken', isLoggedIn: true, notificationsEnabled: false, isChatOpen: false,
  onFetchAll: vi.fn(), onFetchLocations: vi.fn(), onFetchRoads: vi.fn(), onFetchDistricts: vi.fn(), onFetchWaterBodies: vi.fn(),
  onBankUpdate: vi.fn(), onNotification, onHasUnreadChat: vi.fn(), onTokenUpdate: vi.fn(), onIsAdminUpdate: vi.fn(), ...over,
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

describe('what the GM let a player edit', () => {
  const bridge = { id: 7, label: 'Old Span' }, location = { id: 7, name: 'Bank' };

  it('is the one kind or the other, for the one let in, until the GM takes it back', () => {
    const [onTokenUpdate, onIsAdminUpdate, onNotification] = [vi.fn(), vi.fn(), vi.fn()];
    const { result } = mount('GHOST', onNotification, { onTokenUpdate, onIsAdminUpdate });
    const open = () => [result.current.isEditModalOpen, result.current.activeEditBridge, result.current.activeEditLocation];
    says('accessGranted', { targetUser: 'GHOST', token: 'temp', forEditing: true });
    says('editingStarted', { userId: 'GHOST', bridge });
    expect(open()).toEqual([true, bridge, null]);
    says('editingStarted', { userId: 'GHOST', location });
    expect(open()).toEqual([true, null, location]);
    says('editingStarted', { userId: 'GHOST', bridge });
    onTokenUpdate.mockClear(); onIsAdminUpdate.mockClear();

    // KICK_EDITOR: their page is a player's again, so they can ask again.
    says('editingRevoked', { userId: 'GHOST' });
    expect(open()).toEqual([false, null, null]);
    expect(onTokenUpdate.mock.calls).toEqual([['']]);
    expect(onIsAdminUpdate.mock.calls).toEqual([[false]]);
    expect(result.current.wasGrantedForEditRef.current).toBe(false);
    expect(result.current.tokenRef.current).toBe('');
    expect(onNotification).toHaveBeenLastCalledWith('ACCESS_TO_DATA_POINT_REVOKED');
  });

  it('opens nothing for anyone else, and someone else losing it takes nothing from them', () => {
    const onTokenUpdate = vi.fn();
    const { result } = mount('gm', vi.fn(), { onTokenUpdate });
    says('editingStarted', { userId: 'GHOST', bridge });
    expect([result.current.isEditModalOpen, result.current.activeEditBridge, result.current.isSomeoneEditing]).toEqual([false, null, true]);
    says('editingRevoked', { userId: 'GHOST' });
    expect(result.current.isSomeoneEditing).toBe(false);
    expect(onTokenUpdate).not.toHaveBeenCalled();
  });
});
