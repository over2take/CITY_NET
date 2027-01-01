import { describe, it, expect, afterEach, vi } from 'vitest';
import { renderHook, cleanup, act } from '@testing-library/react';

/** Another map (2026-12-27): it is loaded as a whole, behind its sign, and an ordinary change is not. */

const listeners: Record<string, ((data?: unknown) => void)[]> = {};
const fakeSocket = {
  on: (event: string, fn: (data?: unknown) => void) => { (listeners[event] ??= []).push(fn); return fakeSocket; },
  off: vi.fn(), emit: vi.fn(), disconnect: vi.fn(), connected: true, id: 'fake',
};
vi.mock('socket.io-client', () => ({ io: () => fakeSocket }));

const { useSocket } = await import('../useSocket');

afterEach(() => { cleanup(); for (const k of Object.keys(listeners)) delete listeners[k]; });
const say = (event: string, data?: unknown) => act(() => listeners[event].forEach(f => f(data)));

describe('a new map from the server', () => {
  it('is told apart from a change to this one', () => {
    const nothing = vi.fn(), changing = vi.fn(), replaced = vi.fn(), lists = vi.fn(), battleMaps = vi.fn(), emptied = vi.fn(), connection = vi.fn(), path = vi.fn();
    renderHook(() => useSocket({
      userName: 'e2e_p', token: '', isLoggedIn: true, notificationsEnabled: false, isChatOpen: false,
      onFetchAll: nothing, onFetchLocations: lists, onFetchRoads: lists, onFetchDistricts: lists, onFetchWaterBodies: lists,
      onMapChanging: changing, onMapReplaced: replaced, onMapEmptied: emptied, onConnection: connection, onTokenPath: path, onFetchBattleMaps: battleMaps,
      onBankUpdate: nothing, onNotification: nothing, onHasUnreadChat: nothing, onTokenUpdate: nothing, onIsAdminUpdate: nothing,
    }));
    const unsaved = () => (window as { hasUnsavedChanges?: boolean }).hasUnsavedChanges;
    say('dataUpdated', {});
    expect(unsaved()).toBe(true);
    expect(lists).toHaveBeenCalledTimes(4);
    expect(battleMaps).toHaveBeenCalledTimes(1);
    say('mapChanging');
    expect(changing).toHaveBeenCalledOnce();
    expect(replaced).not.toHaveBeenCalled();
    say('dataUpdated', { newMap: true });
    expect(replaced).toHaveBeenCalledOnce();
    expect(unsaved()).toBe(false);
    expect(battleMaps).toHaveBeenCalledTimes(2);
    expect(lists).toHaveBeenCalledTimes(4);
    expect(emptied).not.toHaveBeenCalled();
    // Emptied: read again like any change, with nothing unsaved in it.
    say('dataUpdated', {});
    say('dataUpdated', { emptied: true });
    expect(emptied).toHaveBeenCalledOnce();
    expect(replaced).toHaveBeenCalledOnce();
    expect(lists).toHaveBeenCalledTimes(12);
    expect(unsaved()).toBe(false);
    // A token moved: heard, and nothing asked for again.
    say('rhombusPath', { id: 1, waypoints: [{ x: 2, z: 3 }] });
    expect(path.mock.calls).toEqual([[{ id: 1, waypoints: [{ x: 2, z: 3 }] }]]);
    expect(lists).toHaveBeenCalledTimes(12);
    say('connect');
    say('disconnect');
    expect(connection.mock.calls).toEqual([[true], [false]]);
  });
});
