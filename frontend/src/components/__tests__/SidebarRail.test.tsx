import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { Sidebar } from '../Sidebar';
import { useSidebarEdge } from '../windowFocus';

vi.mock('../../assets/Credits.png', () => ({ default: 'credits.png' }));

/** The rail's CHARACTER_SHEET button, where the heart was, and where windows may start (both 2026-12-27). */

const socket = { on: vi.fn(), off: vi.fn(), emit: vi.fn() };
const props = (over: object = {}) => ({
  activeMenu: 'none', setActiveMenu: vi.fn(), locations: [], decks: [], bridges: [], onSelect: vi.fn(), onZoom: vi.fn(), selectedLocation: null, userName: 'WREN', token: '',
  onLogout: vi.fn(), audioEnabled: false, setAudioEnabled: vi.fn(), masterVolume: 1, setMasterVolume: vi.fn(), musicVolume: 1, setMusicVolume: vi.fn(),
  rhombusState: { color: '#00ff00' }, setRhombusState: vi.fn(), refreshLocations: vi.fn(), socketRef: { current: socket }, isChatOpen: false, setIsChatOpen: vi.fn(),
  hasUnreadChat: false, syncRhombusToDB: vi.fn(), view: 'list', activeBattleMapData: null, activeUsers: [], setIsDiceTrayOpen: vi.fn(), setNotification: vi.fn(),
  measureMode: false, setMeasureMode: vi.fn(), isBankOpen: false, setIsBankOpen: vi.fn(), isSheetOpen: false, setIsSheetOpen: vi.fn(), gameSystem: 'generic', activeCombats: [], ...over,
}) as unknown as React.ComponentProps<typeof Sidebar>;
const sheet = () => screen.getByRole('button', { name: 'SHEET.EXE' });

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('CHARACTER_SHEET on the rail', () => {
  it('opens their sheet in one click and closes it, its icon filled while it is open', () => {
    const p = props();
    const { rerender } = render(<Sidebar {...p} />);
    expect(sheet().dataset.tip).toBe('CHARACTER_SHEET');
    expect(sheet()).not.toHaveClass('active');
    const outline = sheet().querySelector('path')!.getAttribute('d');
    fireEvent.click(sheet());
    expect(p.setIsSheetOpen).toHaveBeenLastCalledWith(true);
    rerender(<Sidebar {...p} isSheetOpen />);
    expect(sheet()).toHaveClass('active');
    expect(sheet().querySelector('path')!.getAttribute('d')).not.toBe(outline);
    fireEvent.click(sheet());
    expect(p.setIsSheetOpen).toHaveBeenLastCalledWith(false);
  });

  it('blinks for a new character or a level up, until it is open', () => {
    const { rerender } = render(<Sidebar {...props()} />);
    expect(sheet()).not.toHaveClass('unread-flash');
    rerender(<Sidebar {...props({ newCharacterWaiting: true })} />);
    expect(sheet()).toHaveClass('unread-flash');
    rerender(<Sidebar {...props({ newCharacterWaiting: true, isSheetOpen: true })} />);
    expect(sheet()).not.toHaveClass('unread-flash');
  });
});

describe('ENEMY VEHICLES in CHARACTER_CONTROLS', () => {
  const button = () => screen.queryByRole('button', { name: 'ENEMY VEHICLES' });
  const cwn = (over: object = {}) => props({ activeMenu: 'character_controls', gameSystem: 'cities_without_number', isAdmin: true, token: 'tok', setIsEnemyVehiclesOpen: vi.fn(), isEnemyVehiclesOpen: false, ...over });
  it('is the GM\'s, opens the window and closes it', () => {
    const p = cwn();
    const { rerender } = render(<Sidebar {...p} />);
    fireEvent.click(button()!);
    expect(p.setIsEnemyVehiclesOpen).toHaveBeenLastCalledWith(true);
    rerender(<Sidebar {...p} isEnemyVehiclesOpen />);
    expect(button()).toHaveClass('active');
    fireEvent.click(button()!);
    expect(p.setIsEnemyVehiclesOpen).toHaveBeenLastCalledWith(false);
  });
  it('is no player\'s, nor in a game with no vehicles', () => {
    const { rerender } = render(<Sidebar {...cwn({ isAdmin: false, token: '' })} />);
    expect(button()).toBeNull();
    rerender(<Sidebar {...cwn({ gameSystem: 'generic' })} />);
    expect(button()).toBeNull();
  });
});

describe('where the sidebar ends', () => {
  it('its rail, with its panel once one is open; nothing once it is gone', () => {
    let rail = 50;
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('icon-rail') ? rail : this.classList.contains('menu-content') ? 320 : 0; });
    const edge = renderHook(() => useSidebarEdge()).result;
    const { rerender, unmount } = render(<Sidebar {...props()} />);
    expect(edge.current).toBe(50);
    rerender(<Sidebar {...props({ activeMenu: 'nav_controls' })} />);
    expect(edge.current).toBe(371);
    // The rail is narrower on a lower screen.
    rail = 45;
    fireEvent(window, new Event('resize'));
    expect(edge.current).toBe(366);
    rerender(<Sidebar {...props()} />);
    expect(edge.current).toBe(45);
    unmount();
    expect(edge.current).toBe(0);
  });
});
