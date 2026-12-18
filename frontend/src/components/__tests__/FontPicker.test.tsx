import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { renderHook, act } from '@testing-library/react';
import { SystemInfoMenu } from '../Sidebar';
import { useFont, useFontFollowed, FONT_KEY } from '../../hooks/useFont';

// SYSTEM_INFO's FONT row (approved mockup docs/mockups/user-fonts.html, 2026-12-18), under THEME and above MAP SLOW?.

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });

describe('the FONT row', () => {
  it('under THEME, above MAP SLOW?; the app\'s own, ON THIS COMPUTER only what it has (none in a test, no canvas); a pick sent', () => {
    const onFontChange = vi.fn();
    render(<SystemInfoMenu userName="kes" token="" currentTheme="classic" onThemeChange={() => {}} font="theme" onFontChange={onFontChange} />);
    const text = document.body.textContent!;
    expect([text.indexOf('THEME:') < text.indexOf('FONT:'), text.indexOf('FONT:') < text.indexOf('MAP SLOW?')]).toEqual([true, true]);
    const pick = screen.getByRole('combobox', { name: 'Font' }) as HTMLSelectElement;
    expect([...pick.options].map((o) => o.textContent)).toEqual(["THE THEME'S", 'PLAIN MONO', 'READABLE', 'DYSLEXIA FRIENDLY']);
    fireEvent.change(pick, { target: { value: 'dyslexic' } });
    expect(onFontChange).toHaveBeenCalledWith('dyslexic');
  });

  it('a computer\'s font picked on another computer: kept in the list, said not on this one', () => {
    render(<SystemInfoMenu userName="kes" token="" currentTheme="classic" onThemeChange={() => {}} font="georgia" onFontChange={() => {}} />);
    expect(screen.getByRole('group', { name: 'ON THIS COMPUTER' }).textContent).toBe('Georgia (NOT ON THIS COMPUTER)');
    expect((screen.getByRole('combobox', { name: 'Font' }) as HTMLSelectElement).value).toBe('georgia');
  });

  it('not there without a way to change it', () => {
    render(<SystemInfoMenu userName="kes" token="" currentTheme="classic" font="theme" />);
    expect(screen.queryByRole('combobox', { name: 'Font' })).toBeNull();
  });
});

describe('kept', () => {
  it('the theme\'s to start; one picked kept in the browser and sent to the account', () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ font: null }) }));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useFont('tok'));
    expect(result.current[0]).toBe('theme');
    act(() => result.current[1]('readable'));
    expect(localStorage.getItem(FONT_KEY)).toBe('readable');
    const put = (fetchMock.mock.calls as unknown as [string, RequestInit][]).find((c) => c[1]?.method === 'PUT');
    expect(JSON.parse(String(put![1].body))).toEqual({ font: 'readable' });
  });

  it('the standalone tab follows the main app\'s as it changes', () => {
    localStorage.setItem(FONT_KEY, 'plain');
    const { result } = renderHook(() => useFontFollowed());
    expect(result.current).toBe('plain');
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: FONT_KEY, newValue: 'dyslexic' })); });
    expect(result.current).toBe('dyslexic');
  });
});
