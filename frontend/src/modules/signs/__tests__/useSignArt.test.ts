import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSignArt } from '../hooks/useSignArt';

const ONE = [{ kind: 'banner', cell: 0, url: '/a.webp', fit: 'zoom', across: 2, light: '#ffffff' }];
const ears = () => { const heard = new Map<string, () => void>(); return { heard, on: (e: string, f: () => void) => heard.set(e, f), off: (e: string, f: () => void) => { if (heard.get(e) === f) heard.delete(e); } }; };
const answers = (...rows: unknown[]) => { const f = vi.fn(async () => { const next = rows.length > 1 ? rows.shift() : rows[0]; return { ok: next !== 'no', json: async () => next }; }); vi.stubGlobal('fetch', f); return f; };
afterEach(() => vi.unstubAllGlobals());

describe('the pictures the server has', () => {
  it('unknown until it has answered, then again when one changes or the connection is back', async () => {
    const ask = answers([], ONE, []), socket = ears(), { result, unmount } = renderHook(() => useSignArt(socket, null));
    expect(result.current).toBeUndefined();
    await waitFor(() => expect(result.current).toEqual([]));
    act(() => socket.heard.get('signArtChanged')!());
    await waitFor(() => expect(result.current).toEqual(ONE));
    act(() => socket.heard.get('connect')!());
    await waitFor(() => expect(result.current).toEqual([]));
    expect(ask.mock.calls).toEqual([['/api/sign-art', undefined], ['/api/sign-art', undefined], ['/api/sign-art', undefined]]);
    unmount();
    expect(socket.heard.size).toBe(0);
  });

  it('asks as the GM once there is one', async () => {
    const ask = answers(ONE);
    renderHook(() => useSignArt(null, 'gm'));
    await waitFor(() => expect(ask).toHaveBeenCalledWith('/api/sign-art', { headers: { Authorization: 'Bearer gm' } }));
  });

  it('none when the server can\'t say, and what there was when it can\'t say later', async () => {
    answers('no');
    const first = renderHook(() => useSignArt(null));
    await waitFor(() => expect(first.result.current).toEqual([]));
    answers(ONE, 'no');
    const socket = ears(), then = renderHook(() => useSignArt(socket));
    await waitFor(() => expect(then.result.current).toEqual(ONE));
    act(() => socket.heard.get('signArtChanged')!());
    await act(async () => {});
    expect(then.result.current).toEqual(ONE);
  });
});
