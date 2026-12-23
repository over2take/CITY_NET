import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useTheme } from '../useTheme';
import { THEME_STORAGE_KEY } from '../../components/SecureLogin';

/**
 * The theme (2026-12-12: one picked in the game was lost on a refresh or a sign-in): on the signed-in person's account, the
 * GM's as a player's, and in the browser under the login screen's own key, so the two pickers are one (useAccountSetting).
 */

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);
const ok = (body: unknown) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) } as Response);

beforeEach(() => { mockFetch.mockReset(); localStorage.clear(); });

describe('the theme', () => {
  it('starts CLASSIC; one picked on the login screen stands after a refresh', () => {
    expect(renderHook(() => useTheme(null)).result.current[0]).toBe('classic');
    localStorage.setItem(THEME_STORAGE_KEY, 'ocean');
    expect(renderHook(() => useTheme(null)).result.current[0]).toBe('ocean');
  });

  it('one picked in the game is kept in the browser where a refresh finds it, and on the account', async () => {
    mockFetch.mockImplementation(() => ok({ theme: null }));
    const { result } = renderHook(() => useTheme('tok'));
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    act(() => result.current[1]('crimson'));
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('crimson');
    const put = mockFetch.mock.calls.find((c) => c[1]?.method === 'PUT');
    expect(JSON.parse(put![1].body)).toEqual({ theme: 'crimson' });
    expect(renderHook(() => useTheme(null)).result.current[0]).toBe('crimson');
  });

  it('the account\'s, once signed in, on another computer; none saved leaves the browser\'s', async () => {
    mockFetch.mockImplementation(() => ok({ theme: 'solar' }));
    const signedIn = renderHook(() => useTheme('tok'));
    await waitFor(() => expect(signedIn.result.current[0]).toBe('solar'));
    localStorage.setItem(THEME_STORAGE_KEY, 'ocean');
    mockFetch.mockImplementation(() => ok({ theme: null }));
    const none = renderHook(() => useTheme('tok'));
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    expect(none.result.current[0]).toBe('ocean');
  });

  it('ignores a theme the app doesn\'t have', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'hotdog-stand');
    expect(renderHook(() => useTheme(null)).result.current[0]).toBe('classic');
    mockFetch.mockImplementation(() => ok({ theme: 'hotdog-stand' }));
    const { result } = renderHook(() => useTheme('tok'));
    await waitFor(() => expect(mockFetch).toHaveBeenCalled());
    expect(result.current[0]).toBe('classic');
  });

  it('two accounts on one computer: the next sign-in brings its own, though the last one picked one (2026-12-12)', async () => {
    const saved: Record<string, string> = { 'tok-1': 'crimson', 'tok-2': 'ocean' };
    mockFetch.mockImplementation((_url: string, init?: RequestInit) => {
      const who = String((init?.headers as Record<string, string>).Authorization).replace('Bearer ', '');
      if (init?.method === 'PUT') { saved[who] = JSON.parse(String(init.body)).theme; return ok({}); }
      return ok({ theme: saved[who] ?? null });
    });
    const { result, rerender } = renderHook(({ tok }) => useTheme(tok), { initialProps: { tok: 'tok-1' as string | null } });
    await waitFor(() => expect(result.current[0]).toBe('crimson'));
    act(() => result.current[1]('solar'));
    expect(saved['tok-1']).toBe('solar');
    // Signed out, then the other account in.
    rerender({ tok: null });
    rerender({ tok: 'tok-2' });
    await waitFor(() => expect(result.current[0]).toBe('ocean'));
    rerender({ tok: null });
    rerender({ tok: 'tok-1' });
    await waitFor(() => expect(result.current[0]).toBe('solar'));
  });
});
