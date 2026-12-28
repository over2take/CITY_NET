import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { battlePlaceOf } from '../../utils/battlePlaces';
import { useBattleMaps } from '../useBattleMaps';

// The battle maps of what is picked (2026-12-24): those of one place are never shown for another, however late an answer is.

/** Each request, answered when the test says so. */
let asked: { url: string; answer: (maps: unknown) => void; fail: () => void }[];
beforeEach(() => {
  asked = [];
  vi.stubGlobal('fetch', vi.fn((url: string) => new Promise((resolve, reject) => {
    asked.push({ url, answer: (maps) => resolve({ json: async () => maps }), fail: () => reject(new Error('offline')) });
  })));
});
afterEach(() => vi.unstubAllGlobals());

const map = (id: number) => ({ id, designation: `Level ${id}` });
const show = (place: number | null) => renderHook(({ at }: { at: number | null }) => useBattleMaps(at), { initialProps: { at: place } });
const ids = (r: ReturnType<typeof show>) => r.result.current[0].map((m) => m.id);
const settle = () => act(async () => { await Promise.resolve(); });

describe('useBattleMaps', () => {
  it("reads a building's or a bridge's", async () => {
    const r = show(4);
    expect(ids(r)).toEqual([]);
    asked[0].answer([map(1), map(2)]);
    await waitFor(() => expect(ids(r)).toEqual([1, 2]));
    r.rerender({ at: battlePlaceOf(4) });
    // Not the building's, while the bridge's are on their way.
    expect(ids(r)).toEqual([]);
    asked[1].answer([map(3)]);
    await waitFor(() => expect(ids(r)).toEqual([3]));
    expect(asked.map((a) => a.url)).toEqual(['/api/locations/4/battle_maps', '/api/overpasses/4/battle_maps']);
  });

  it('leaves out an answer that comes after something else was picked', async () => {
    const r = show(4);
    r.rerender({ at: 5 });
    asked[1].answer([map(5)]);
    await waitFor(() => expect(ids(r)).toEqual([5]));
    asked[0].answer([map(4)]);
    await settle();
    expect(ids(r)).toEqual([5]);
    // And after nothing is.
    act(() => r.result.current[1]());
    r.rerender({ at: null });
    asked[2].answer([map(6)]);
    await settle();
    expect(ids(r)).toEqual([]);
    expect(asked).toHaveLength(3);
  });

  it('reads them again when asked, keeping those it has meanwhile', async () => {
    const r = show(4);
    asked[0].answer([map(1)]);
    await waitFor(() => expect(ids(r)).toEqual([1]));
    act(() => r.result.current[1]());
    expect(ids(r)).toEqual([1]);
    asked[1].answer([map(1), map(2)]);
    await waitFor(() => expect(ids(r)).toEqual([1, 2]));
  });

  it('has none when the server says something else or nothing', async () => {
    const r = show(4);
    asked[0].answer([map(1)]);
    await waitFor(() => expect(ids(r)).toEqual([1]));
    act(() => r.result.current[1]());
    asked[1].answer({ error: 'No.' });
    await waitFor(() => expect(ids(r)).toEqual([]));
    act(() => r.result.current[1]());
    asked[2].answer([map(2)]);
    await waitFor(() => expect(ids(r)).toEqual([2]));
    act(() => r.result.current[1]());
    asked[3].fail();
    await waitFor(() => expect(ids(r)).toEqual([]));
  });
});
