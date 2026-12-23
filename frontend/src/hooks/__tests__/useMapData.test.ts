import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useMapData } from '../useMapData';

/** NPC sheets and silhouetted faces come with the map list only for a signed-in GM. */
describe('useMapData location list', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  const stubFetch = () => {
    const fetchMock = vi.fn((_url: string, _init?: RequestInit) =>
      Promise.resolve({ json: () => Promise.resolve([]) } as Response));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  };
  const authOf = (init?: RequestInit) => (init?.headers as Record<string, string> | undefined)?.Authorization;

  it('waits for a quiet half second even if the uploader stops after a partial save', async () => {
    vi.useFakeTimers();
    const fetchMock = stubFetch();
    const { result } = renderHook(() => useMapData());
    result.current.fetchLocations('city');
    vi.advanceTimersByTime(400);
    result.current.fetchLocations('city');
    vi.advanceTimersByTime(499);
    expect(fetchMock).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('an ordinary refresh supersedes the timer and unmount cancels pending work', async () => {
    vi.useFakeTimers();
    const fetchMock = stubFetch();
    const { result, unmount } = renderHook(() => useMapData());
    result.current.fetchLocations('city');
    await act(async () => { result.current.fetchLocations(); });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(500);
    result.current.fetchLocations('city');
    unmount();
    vi.advanceTimersByTime(500);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('ignores older responses and responses from a previous sign-in', async () => {
    let finish!: (r: Response) => void;
    const fetchMock = stubFetch();
    const { result } = renderHook(() => useMapData());
    for (const changeAuth of [false, true]) {
      fetchMock.mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; }));
      result.current.fetchLocations();
      await act(async () => {
        if (changeAuth) result.current.setMapAuthToken('new');
        else result.current.fetchLocations();
        finish({ json: async () => [{ id: 42 }] } as Response);
      });
      expect(result.current.locations).toEqual([]);
    }
  });

  it.each([['roads', 'fetchRoads'], ['overpasses', 'fetchOverpasses']] as const)('keeps the same %s when nothing about them changed', async (list, refresh) => {
    const fetchMock = stubFetch();
    const { result } = renderHook(() => useMapData());
    const get = async (width: number) => {
      fetchMock.mockImplementationOnce(() => Promise.resolve({ json: () => Promise.resolve([{ id: 1, width }]) } as Response));
      await act(async () => { result.current[refresh](); });
      return result.current[list];
    };
    const first = await get(4);
    expect(first).toEqual([{ id: 1, width: 4 }]);
    expect(await get(4)).toBe(first);
    expect(await get(8)).toEqual([{ id: 1, width: 8 }]);
  });

  it('asks anonymously until someone signs in', async () => {
    const fetchMock = stubFetch();
    const { result } = renderHook(() => useMapData());
    act(() => result.current.fetchLocations());
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(authOf(fetchMock.mock.calls[0][1])).toBeUndefined();
  });

  it("sends the GM's sign-in once it is set, and stops after sign-out", async () => {
    const fetchMock = stubFetch();
    const { result } = renderHook(() => useMapData());
    const before = result.current.fetchLocations;

    act(() => { result.current.setMapAuthToken('gm-token'); result.current.fetchLocations(); });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(authOf(fetchMock.mock.calls[0][1])).toBe('Bearer gm-token');

    act(() => { result.current.setMapAuthToken(''); result.current.fetchLocations(); });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(authOf(fetchMock.mock.calls[1][1])).toBeUndefined();

    // Signing in does not hand everything that depends on fetchLocations a new function.
    expect(result.current.fetchLocations).toBe(before);
  });
});
