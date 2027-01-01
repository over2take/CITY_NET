import { afterEach, expect, it, vi } from 'vitest';
import { uploadCityLocations } from '../uploadCityLocations';

afterEach(() => vi.unstubAllGlobals());

it('keeps Unicode batches bounded and returns IDs from every root request in order', async () => {
  const rows = Array.from({ length: 9 }, (_, i) => ({ temp_block_id: 'plot' + i, name: '界'.repeat(100000) }));
  const sent: typeof rows = [];
  const api = vi.fn(async (url, init) => {
    expect(url).toBe('/api/locations');
    expect(init.headers['X-City-Batch']).toBe('1');
    expect(init.headers.Authorization).toBe('Bearer gm');
    expect(init.headers['X-Change']).toBe('city');
    expect(new TextEncoder().encode(init.body).length).toBeLessThanOrEqual(1024 * 1024);
    const data = JSON.parse(init.body).map((row: typeof rows[number]) => ({ ...row, id: sent.push(row) }));
    return { ok: true, json: async () => ({ data }) };
  });
  vi.stubGlobal('fetch', api);
  const roots = await uploadCityLocations(rows, 'gm', 'Building', { 'X-Change': 'city' });
  expect(api).toHaveBeenCalledTimes(3);
  expect(sent).toEqual(rows);
  expect(roots.map(r => r.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

it('sends every child once with its parent and stops on the first failed batch', async () => {
  const rows = Array.from({ length: 3 }, (_, parent_id) => ({ parent_id, name: 'a'.repeat(600000) }));
  const api = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ data: [] }) })
    .mockResolvedValue({ ok: false, status: 413 });
  vi.stubGlobal('fetch', api);
  await uploadCityLocations([], 'gm', 'Child building');
  await expect(uploadCityLocations(rows, 'gm', 'Child building')).rejects.toThrow('Child building creation failed: 413');
  expect(api.mock.calls.map(([, init]) => JSON.parse(init.body))).toEqual([[rows[0]], [rows[1]]]);
});

it('reports partial inserts even when the server returns HTTP 200', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ errors: ['failed'] }) }));
  await expect(uploadCityLocations([{}], 'gm', 'Building')).rejects.toThrow('Building creation failed for 1 locations');
});
