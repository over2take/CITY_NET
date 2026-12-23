import { describe, it, expect, vi } from 'vitest';
import {
  ALL, UNFILED, manyOf, placedWords, deleteFolderWords, deleteWords, folderIdOf, folderNamed, foldersOf, listed, named, groupsOf, npcsFound, orderWith, placeWords, samePlace, underHeaders, pickedAfter, placedToken, placeSpot, sorted, type NpcRow,
} from '../npcLibrary';
import { placeNpc } from '../placeNpc';

/**
 * NPC_LIBRARY.EXE's FIND and PLACE (2026-11-24): every word matching a name or folder; a new enemy or friendly token where
 * the view is, on the battle map being looked at, named for the NPC, then linked to its sheet.
 */

const row = (id: number, npc_label: string, folder: string | null = null): NpcRow => ({ id, npc_label, folder, portrait_url: null, updated_at: '' });
const NPCS = [row(1, 'Gang Member', 'Tygers'), row(2, 'Gang Boss', 'Tygers'), row(3, 'Fixer'), row(4, 'Street Doc', 'Clinic')];

describe('FIND', () => {
  it('every word typed, in the name or the folder, any case; nothing typed, every NPC', () => {
    expect(npcsFound(NPCS, 'gang').map((n) => n.id)).toEqual([1, 2]);
    expect(npcsFound(NPCS, '  TYGERS boss ').map((n) => n.id)).toEqual([2]);
    expect(npcsFound(NPCS, 'clinic').map((n) => n.id)).toEqual([4]);
    expect(npcsFound(NPCS, 'fixer tygers')).toEqual([]);
    expect(npcsFound(NPCS, '   ')).toBe(NPCS);
  });
});

describe('PLACE', () => {
  it('a token named for the NPC where the view is, an enemy or a friendly, on the battle map and floor looked at', () => {
    expect(placedToken(NPCS[0], 'enemy', { tx: 4, tz: -2 }, { locationId: 9, currentFloorIndex: 1 })).toEqual({
      name: 'Gang Member', description: '', npcs: '', x: 4, y: 0, z: -2, width: 1.875, height: 1.875, depth: 1.875,
      shape: 'enemy_rhombus', color: 'var(--danger)', isFavorite: false, isDanger: false, owner: 'SYSTEM', polyCount: 5,
      battle_map_id: 9, floor_index: 1,
    });
    expect(placedToken(NPCS[2], 'friendly', { tx: 0, tz: 0 })).toMatchObject({ name: 'Fixer', shape: 'friendly_rhombus', color: '#00ccff', battle_map_id: null, floor_index: null });
    // At full HP where the library knows its HP; none where it doesn't (not 0/0).
    expect(placedToken({ npc_label: 'Jack', hp_max: 18 }, 'enemy', { tx: 0, tz: 0 })).toMatchObject({ name: 'Jack', hp_current: 18, hp_max: 18 });
    expect(placedToken({ npc_label: 'Jack', hp_max: null }, 'enemy', { tx: 0, tz: 0 })).not.toHaveProperty('hp_max');
  });

  const server = (made = { ok: true, body: { data: [{ id: 77 }] } as unknown }, link = { ok: true }) => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetch = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return url === '/api/locations' ? { ok: made.ok, json: async () => made.body } : { ok: link.ok, json: async () => ({}) };
    });
    return { calls, deps: { fetch, authToken: 'tok', refresh: vi.fn() } };
  };

  it('made, then linked to the NPC\'s sheet, with the sign-in; the map asked again', async () => {
    const { calls, deps } = server();
    expect(await placeNpc(deps, NPCS[1], 'enemy', { tx: 1, tz: 2 })).toBeNull();
    expect(calls.map((c) => [c.url, c.init.method, JSON.parse(String(c.init.body))])).toEqual([
      ['/api/locations', 'POST', expect.objectContaining({ name: 'Gang Boss', shape: 'enemy_rhombus', x: 1, z: 2 })],
      ['/api/sheets/npcs/2/link', 'POST', { location_id: 77 }],
    ]);
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    expect(deps.refresh).toHaveBeenCalledTimes(1);
  });

  it('said in words where it went wrong: not made, made but not linked, no connection', async () => {
    const notMade = server({ ok: false, body: { error: 'no' } });
    expect(await placeNpc(notMade.deps, NPCS[0], 'enemy', { tx: 0, tz: 0 })).toBe('NOT PLACED: THE TOKEN WASN\'T MADE');
    expect(notMade.calls).toHaveLength(1);
    const noId = server({ ok: true, body: { data: [] } });
    expect(await placeNpc(noId.deps, NPCS[0], 'enemy', { tx: 0, tz: 0 })).toBe('NOT PLACED: THE TOKEN WASN\'T MADE');
    const notLinked = server(undefined, { ok: false });
    expect(await placeNpc(notLinked.deps, NPCS[0], 'enemy', { tx: 0, tz: 0 })).toBe('PLACED, BUT NOT LINKED TO ITS SHEET: ATTACH IT');
    expect(notLinked.deps.refresh).toHaveBeenCalledTimes(1);
    const down = { fetch: vi.fn(async () => { throw new Error('offline'); }), authToken: 'tok', refresh: vi.fn() };
    expect(await placeNpc(down, NPCS[0], 'enemy', { tx: 0, tz: 0 })).toBe('NOT PLACED: NO CONNECTION');
  });
});

describe('the window (2026-12-22)', () => {
  const ids = (rows: NpcRow[]) => rows.map((n) => n.id);

  it('several PLACEd at once: the first where the view is, the rest beside it, none on another', () => {
    expect(placeSpot({ tx: 4, tz: -2 }, 0)).toEqual({ tx: 4, tz: -2 });
    const spots = Array.from({ length: 10 }, (_, n) => placeSpot({ tx: 0, tz: 0 }, n));
    for (const [i, a] of spots.entries()) for (const b of spots.slice(i + 1)) expect(Math.max(Math.abs(a.tx - b.tx), Math.abs(a.tz - b.tz))).toBeGreaterThan(1.875);
    expect(spots[5]).toEqual({ tx: 0, tz: 2.5 });
  });

  it('HOW MANY of each: 1 to 10, whatever is typed; what was placed, in words', () => {
    expect(['3', '1', '10', '11', '0', '-4', '', 'lots', '2.9'].map(manyOf)).toEqual([3, 1, 10, 10, 1, 1, 1, 1, 2]);
    const [a, b] = [row(1, 'Goblin'), row(2, 'Rat')];
    expect(placedWords([a], 1, 'enemy')).toBe('GOBLIN PLACED AS AN ENEMY');
    expect(placedWords([a], 1, 'friendly')).toBe('GOBLIN PLACED AS A FRIENDLY');
    expect(placedWords([a, b], 1, 'friendly')).toBe('2 NPCS PLACED AS FRIENDLIES');
    expect(placedWords([a], 3, 'enemy')).toBe('3 TOKENS PLACED AS ENEMIES');
    expect(placedWords([a, b], 4, 'enemy')).toBe('8 TOKENS PLACED AS ENEMIES');
  });

  it('its folders by name, two spellings of one as one; an NPC with none, or a blank one, UNFILED', () => {
    const rows = [row(1, 'A', 'Gangs'), row(2, 'B', ' GANGS '), row(3, 'C', 'Clinic'), row(4, 'D'), row(5, 'E', '  ')];
    expect(foldersOf(rows)).toEqual([{ id: 'f:CLINIC', name: 'Clinic', count: 1, headers: [] }, { id: 'f:GANGS', name: 'Gangs', count: 2, headers: [] }]);
    // The GM's own, in their order and empty ones too, before any only an NPC names.
    expect(foldersOf(rows, [{ id: 7, name: 'Zoo', headers: [{ id: 1, name: 'Cages' }] }, { id: 3, name: 'GANGS' }])).toEqual([
      { id: 'f:ZOO', name: 'Zoo', count: 0, row: 7, headers: [{ id: 1, name: 'Cages' }] }, { id: 'f:GANGS', name: 'GANGS', count: 2, row: 3, headers: [] }, { id: 'f:CLINIC', name: 'Clinic', count: 1, headers: [] },
    ]);
    expect(rows.map(folderIdOf)).toEqual(['f:GANGS', 'f:GANGS', 'f:CLINIC', UNFILED, UNFILED]);
    expect(folderNamed(foldersOf(rows), ' gangs')).toBe('Gangs');
    expect(folderNamed(foldersOf(rows), ' Docks ')).toBe('Docks');
    expect(folderNamed(foldersOf(rows), '  ')).toBeNull();
    expect(ids(listed(rows, ALL, ''))).toEqual([1, 2, 3, 4, 5]);
    expect(ids(listed(rows, 'f:GANGS', '  '))).toEqual([1, 2]);
    expect(ids(listed(rows, UNFILED, ''))).toEqual([4, 5]);
    // FIND looks past the folder open.
    expect(ids(listed(rows, UNFILED, 'clinic'))).toEqual([3]);
  });

  it('sorted by name as people count, by HP, folder or tokens; those alike by name; turned over whole', () => {
    const rows = [
      { ...row(1, 'Rat 10', 'B'), hp_max: 5, on_map: 1 }, { ...row(2, 'rat 2', 'a'), hp_max: 5 },
      { ...row(3, 'Boss', 'b'), hp_max: null, on_map: 3 }, { ...row(4, 'Ogre'), hp_max: 30, on_map: 1 },
    ];
    expect(ids(sorted(rows, 'name'))).toEqual([3, 4, 2, 1]);
    expect(ids(sorted(rows, 'name', true))).toEqual([1, 2, 4, 3]);
    expect(ids(sorted(rows, 'hp'))).toEqual([3, 2, 1, 4]);
    expect(ids(sorted(rows, 'folder'))).toEqual([4, 2, 3, 1]);
    expect(ids(sorted(rows, 'map'))).toEqual([3, 4, 1, 2]);
    expect(ids(rows)).toEqual([1, 2, 3, 4]);
  });

  it('a click picks one; Ctrl adds or lets go; Shift from the last clicked, either way, or as a click with none', () => {
    const rows = [1, 2, 3, 4];
    expect(pickedAfter([1, 2], rows, 2, 4, {})).toEqual([4]);
    expect(pickedAfter([1], rows, 1, 4, { add: true })).toEqual([1, 4]);
    expect(pickedAfter([1, 4], rows, 4, 1, { add: true })).toEqual([4]);
    expect(pickedAfter([1], rows, 1, 3, { range: true })).toEqual([1, 2, 3]);
    expect(pickedAfter([4], rows, 4, 3, { range: true })).toEqual([3, 4]);
    expect(pickedAfter([], rows, null, 3, { range: true })).toEqual([3]);
    // The last clicked in a folder since closed.
    expect(pickedAfter([], rows, 9, 3, { range: true })).toEqual([3]);
  });

  it('a folder put above or below another; null where nothing changes', () => {
    expect(orderWith([1, 2, 3], 3, 1, 'before')).toEqual([3, 1, 2]);
    expect(orderWith([1, 2, 3], 1, 3, 'after')).toEqual([2, 3, 1]);
    expect(orderWith([1, 2, 3], 1, 2, 'before')).toBeNull();
    expect(orderWith([1, 2, 3], 1, 1, 'after')).toBeNull();
    expect(orderWith([1, 2, 3], 9, 1, 'after')).toBeNull();
    expect(orderWith([1, 2, 3], 2, 9, 'after')).toBeNull();
  });

  it('deleting a folder says where its NPCs go', () => {
    const f = { id: 'f:GANGS', name: 'Gangs', headers: [] as { id: number; name: string }[] };
    expect(deleteFolderWords({ ...f, count: 3 })).toBe('DELETE THE FOLDER GANGS? Its 3 NPCs go to UNFILED: none is deleted.');
    expect(deleteFolderWords({ ...f, count: 1 })).toBe('DELETE THE FOLDER GANGS? Its NPC goes to UNFILED: none is deleted.');
    expect(deleteFolderWords({ ...f, count: 0 })).toBe('DELETE THE FOLDER GANGS? It is empty.');
    const two = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }];
    expect(deleteFolderWords({ ...f, count: 0, headers: two.slice(1) })).toBe('DELETE THE FOLDER GANGS? It is empty. Its header goes with it.');
    expect(deleteFolderWords({ ...f, count: 3, headers: two })).toBe('DELETE THE FOLDER GANGS? Its 3 NPCs go to UNFILED: none is deleted. Its 2 headers go with it.');
  });

  it('headers: each NPC\'s, none where it isn\'t its folder\'s; found, sorted and said by them', () => {
    const kept = [{ id: 1, name: 'Inn', headers: [{ id: 5, name: 'Cellar' }, { id: 6, name: 'Attic' }] }, { id: 2, name: 'Shop', headers: [{ id: 7, name: 'Counter' }] }];
    const rows = underHeaders([{ ...row(1, 'Rat', 'INN'), header_id: 5 }, { ...row(2, 'Bat', 'Inn'), header_id: 6 }, { ...row(3, 'Moved', 'Inn'), header_id: 7 }, { ...row(4, 'Loose'), header_id: 5 }, row(5, 'Plain', 'Inn')], kept);
    expect(rows.map((n) => [n.header_id, n.header])).toEqual([[5, 'Cellar'], [6, 'Attic'], [null, null], [null, null], [null, null]]);
    expect(rows.map(placeWords)).toEqual(['INN · CELLAR', 'INN · ATTIC', 'INN', 'UNFILED', 'INN']);
    expect(ids(npcsFound(rows, 'inn cell'))).toEqual([1]);
    expect(ids(sorted(rows, 'folder'))).toEqual([4, 3, 5, 2, 1]);
    // Those under none first, then the headers in their order, empty ones too; no first part where all are under one.
    const inn = rows.filter((n) => n.folder);
    expect(groupsOf(inn, kept[0].headers).map((g) => [g.header?.name, ids(g.rows)])).toEqual([[undefined, [3, 5]], ['Cellar', [1]], ['Attic', [2]]]);
    expect(groupsOf(inn.slice(0, 1), kept[0].headers).map((g) => [g.header?.name, ids(g.rows)])).toEqual([['Cellar', [1]], ['Attic', []]]);
    expect(samePlace(rows[0], { folder: 'inn', header_id: 5 })).toBe(true);
    expect(samePlace(rows[0], { folder: 'Inn', header_id: null })).toBe(false);
    expect(samePlace(rows[0], { folder: 'Shop', header_id: 5 })).toBe(false);
    expect(samePlace(row(9, 'X'), { folder: null, header_id: null })).toBe(true);
  });

  it('deleting asked by name or how many, and what stays on the map', () => {
    expect(named([NPCS[2]])).toBe('FIXER');
    expect(deleteWords([NPCS[2]])).toBe('DELETE FIXER? This can\'t be undone.');
    expect(deleteWords([{ ...NPCS[2], on_map: 1 }])).toBe('DELETE FIXER? This can\'t be undone. 1 token on the map stays, with no sheet.');
    expect(deleteWords([{ ...NPCS[2], on_map: 1 }, { ...NPCS[0], on_map: 2 }])).toBe('DELETE 2 NPCS? This can\'t be undone. 3 tokens on the map stay, with no sheet.');
  });
});
