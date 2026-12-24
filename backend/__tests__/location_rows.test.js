import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { makeTestDb, all, run } from './helpers/testDb.js';
import { batchesOf, insertRows } from '../buildings/locationRows.js';

/**
 * Whole rows put back, hundreds a statement (2026-12-24): a saved map loaded, a delete undone. One a row took 8 seconds
 * for a city of 3,800 buildings, each its own write to the disk. What a row held has to come back all the same, and one
 * bad row must not cost its neighbors.
 */

let db;
let warned;
beforeEach(async () => {
  db = await makeTestDb();
  warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { warned.mockRestore(); });

const put = (rows, opts, table = 'locations') => new Promise((ok, no) => { insertRows(db, table, rows, opts, (e) => (e ? no(e) : ok())); });
const building = (id, over = {}) => ({ id, name: 'CORPO', x: id / 3, y: 0, z: -id / 7, ...over });
const names = async () => (await all(db, 'SELECT id, name FROM locations ORDER BY id')).map((l) => [l.id, l.name]);

describe('batchesOf', () => {
  const columns = ['id', 'name', 'x'];

  it('puts rows with the same columns together, in their order, and leaves out what is no column', () => {
    const rows = [{ id: 1, name: 'A', gone: 1 }, { id: 2, name: null }, { id: 3, name: 'C', x: undefined }];
    expect(batchesOf(columns, rows)).toEqual([{ keys: ['id', 'name'], rows }]);
  });

  it('gives rows with other columns a batch of their own, so what one has is never written on another', () => {
    const rows = [{ id: 1, name: 'A' }, { id: 2, x: 5 }, { id: 3, name: 'C' }];
    expect(batchesOf(columns, rows)).toEqual([{ keys: ['id', 'name'], rows: [rows[0], rows[2]] }, { keys: ['id', 'x'], rows: [rows[1]] }]);
  });

  it('never asks for more values than a statement takes, and loses no row between batches', () => {
    const rows = Array.from({ length: 12_345 }, (_, i) => ({ id: i + 1, name: 'A', x: i }));
    const batches = batchesOf(columns, rows);
    expect(Math.max(...batches.map((b) => b.rows.length * b.keys.length))).toBeLessThanOrEqual(10_000);
    expect(batches).toHaveLength(4);
    expect(batches.flatMap((b) => b.rows)).toEqual(rows);
  });

  it('puts rows saved without an id together too', () => {
    const rows = [{ name: 'A' }, { name: 'B' }, { id: null, name: 'C' }, { id: null, name: 'D' }];
    expect(batchesOf(columns, rows).map((b) => b.rows.length)).toEqual([2, 2]);
  });

  it('skips what is no row at all', () => {
    expect(batchesOf(columns, [null, 7, { other: 1 }])).toEqual([]);
    expect(batchesOf(columns, null)).toEqual([]);
  });
});

describe('insertRows', () => {
  it('puts a big city back in a few statements, every value to the last digit', async () => {
    const rows = Array.from({ length: 2_000 }, (_, i) => building(i + 1, { x: 0.1 + i * 0.2, z: -2.0483614804334138e-14 * i, name: i % 2 ? "O'Brien; \"quoted\" ナイト" : 'CORPO', description: null, width: i }));
    const spy = vi.spyOn(db, 'run');
    await put(rows);
    expect(spy.mock.calls.length).toBeLessThan(5);
    spy.mockRestore();
    const back = await all(db, 'SELECT id, name, x, y, z, description, width FROM locations ORDER BY id');
    expect(back).toHaveLength(2_000);
    expect(back).toEqual(rows.map(({ id, name, x, y, z, description, width }) => ({ id, name, x, y, z: z || 0, description, width })));
    expect(warned).not.toHaveBeenCalled();
  });

  it('lets the table fill in what a row was saved without', async () => {
    await run(db, "INSERT INTO locations (name, x, y, z) VALUES ('PLAIN', 0, 0, 0)");
    await put([building(11), building(12, { width: 9 })]);
    const [plain, first, second] = await all(db, 'SELECT width, polyCount FROM locations ORDER BY id');
    expect(first).toEqual(plain);
    expect(second).toEqual({ ...plain, width: 9 });
  });

  it('keeps the row already there under an id, without a word for a map load, and says so anywhere else', async () => {
    await run(db, "INSERT INTO locations (id, name, x, y, z, shape) VALUES (2, 'MY TOKEN', 0, 0, 0, 'rhombus')");
    await put([building(1), building(2), building(3)], { orIgnore: true });
    expect(await names()).toEqual([[1, 'CORPO'], [2, 'MY TOKEN'], [3, 'CORPO']]);
    expect(warned).not.toHaveBeenCalled();
    await put([building(3), building(4)]);
    expect(await names()).toEqual([[1, 'CORPO'], [2, 'MY TOKEN'], [3, 'CORPO'], [4, 'CORPO']]);
    expect(warned.mock.calls).toEqual([['Could not restore 1 of 2 rows of locations']]);
  });

  it('leaves out only the bad row: one with no place, one with an id that is no number', async () => {
    await put([building(1), building(2, { x: null }), building('three'), building(4)]);
    expect((await names()).map(([id]) => id)).toEqual([1, 4]);
    expect(warned).toHaveBeenCalledWith('Could not restore 1 rows of locations:', expect.stringContaining('mismatch'));
  });

  it('answers once every row is in', async () => {
    await put([{ id: 5, x1: 0, z1: 0, x2: 3, z2: 4, width: 2 }], {}, 'roads');
    expect(await all(db, 'SELECT id, x2 FROM roads')).toEqual([{ id: 5, x2: 3 }]);
  });
});
