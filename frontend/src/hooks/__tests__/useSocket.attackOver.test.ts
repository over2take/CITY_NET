import { describe, it, expect, afterEach, vi } from 'vitest';
import { renderHook, cleanup, act } from '@testing-library/react';

/**
 * When the ATTACK ROLL box goes (2026-12-23): once the attack picked in this window is answered, wherever it was rolled, or its connection
 * is lost and the server's attack with it. Never for someone else's result, which everyone hears for the animation.
 */

const listeners: Record<string, ((data?: unknown) => void)[]> = {};
const fakeSocket = {
  on: (event: string, fn: (data?: unknown) => void) => { (listeners[event] ??= []).push(fn); return fakeSocket; },
  off: vi.fn(), emit: vi.fn(), disconnect: vi.fn(), connected: true, id: 'mine',
};
vi.mock('socket.io-client', () => ({ io: () => fakeSocket }));

const { useSocket } = await import('../useSocket');

afterEach(() => { cleanup(); for (const k of Object.keys(listeners)) delete listeners[k]; });

const mount = () => {
  const [onAttackOver, onAttackResult] = [vi.fn(), vi.fn()];
  renderHook(() => useSocket({
    userName: 'kes', token: null, isLoggedIn: true, notificationsEnabled: false, isChatOpen: false,
    onFetchAll: vi.fn(), onFetchLocations: vi.fn(), onFetchRoads: vi.fn(), onFetchDistricts: vi.fn(), onFetchWaterBodies: vi.fn(),
    onBankUpdate: vi.fn(), onNotification: vi.fn(), onHasUnreadChat: vi.fn(), onTokenUpdate: vi.fn(), onIsAdminUpdate: vi.fn(),
    onAttackOver, onAttackResult,
  }));
  return { onAttackOver, onAttackResult };
};
const says = (event: string, data?: unknown) => act(() => { for (const fn of listeners[event] ?? []) fn(data); });

describe('an attack waiting in this window', () => {
  it('is over with its own result; someone else\'s is only drawn', () => {
    const { onAttackOver, onAttackResult } = mount();
    says('attackResult', { attackerId: 'theirs', hit: true });
    expect(onAttackResult).toHaveBeenCalledTimes(1);
    expect(onAttackOver).not.toHaveBeenCalled();
    says('attackResult', { attackerId: 'mine', hit: false });
    expect(onAttackResult).toHaveBeenLastCalledWith({ attackerId: 'mine', hit: false });
    expect(onAttackOver).toHaveBeenCalledTimes(1);
  });

  it('is over when the connection drops', () => {
    const { onAttackOver } = mount();
    says('disconnect');
    expect(onAttackOver).toHaveBeenCalledTimes(1);
  });
});
