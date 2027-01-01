// NPC_LIBRARY.EXE's folders (2026-12-22; approved mockup docs/mockups/npc-library.html): made empty, renamed, put in order and
// deleted by the GM, each game's own. An NPC is in a folder by its name (character_sheets.folder), as it always was, so what reads
// that goes on working; npc_folders holds which there are and their order. Two spellings of a name ("Gangs", "GANGS") are one
// folder, as they read the same in the library.
//
// Inside a folder, headers (npc_headers; the user, 2026-12-22: "collapsible headers with in folders", a building's floors), each its
// folder's own. An NPC is under one by its id (character_sheets.header_id). One that isn't of the folder the NPC is in counts as none,
// so what only changes the folder needn't know of headers.
//
// Everything here goes through one queue: a rename is two writes, and a list read between them would find the old name still on the
// NPCs and make its folder again. Cut off between them, that is also what puts it right: nobody is lost.

const MOST_LETTERS = 40;
/** The library's own, always there: no folder of the GM's may read the same. */
const OWN = ['ALL', 'UNFILED', 'PLAYER CHARACTERS'];

const fail = (status, message) => Object.assign(new Error(message), { status });
const q = (db, method, sql, args = []) => new Promise((ok, no) => db[method](sql, args, function done(err, rows) {
  if (err) no(err); else ok(method === 'run' ? this : rows);
}));

const queues = new WeakMap();
const queued = (db, work) => {
  const next = (queues.get(db) || Promise.resolve()).then(work);
  queues.set(db, next.catch(() => {}));
  return next;
};

const keyOf = (name) => String(name ?? '').trim().toUpperCase();
/** A folder's or a header's name as typed, tidied; or thrown out, in words. */
const nameOf = (typed, what = 'folder') => {
  const name = typeof typed === 'string' ? typed.trim().replace(/\s+/g, ' ') : '';
  if (!name) throw fail(400, `A ${what} needs a name`);
  if (name.length > MOST_LETTERS) throw fail(400, `A ${what}'s name is ${MOST_LETTERS} letters at most`);
  if (what === 'folder' && OWN.includes(keyOf(name))) throw fail(409, `${keyOf(name)} is always there. Pick another name`);
  return name;
};

const rowsOf = (db, system) => q(db, 'all', 'SELECT id, name FROM npc_folders WHERE system = ? ORDER BY position, id', [system]);
/** The game's headers, each with the folder it is in, in their order. */
const headersOf = (db, system) => q(db, 'all', `SELECT h.id, h.name, h.folder_id, f.name AS folder FROM npc_headers h JOIN npc_folders f ON f.id = h.folder_id
  WHERE f.system = ? ORDER BY h.position, h.id`, [system]);
const setOrder = async (db, ids, table = 'npc_folders') => {
  for (const [i, id] of ids.entries()) await q(db, 'run', `UPDATE ${table} SET position = ? WHERE id = ?`, [i, id]);
};
/** What is in `order` put as `ids` has it; any left out after them, as they were. */
const orderedBy = (order, ids) => {
  const first = [...new Set(ids.map(Number))].filter((id) => order.includes(id));
  return [...first, ...order.filter((id) => !first.includes(id))];
};
const add = async (db, system, name, position) => (await q(db, 'run', 'INSERT INTO npc_folders (system, name, position) VALUES (?, ?, ?)', [system, name, position])).lastID;
const found = async (db, system, id) => {
  const folder = (await rowsOf(db, system)).find((f) => f.id === Number(id));
  if (!folder) throw fail(404, 'No such folder');
  return folder;
};
const free = async (db, system, name, but = null) => {
  if ((await rowsOf(db, system)).some((f) => f.id !== but && keyOf(f.name) === keyOf(name))) throw fail(409, `There is already a folder ${keyOf(name)}`);
};
const addHeader = async (db, folderId, name, position) => (await q(db, 'run', 'INSERT INTO npc_headers (folder_id, name, position) VALUES (?, ?, ?)', [folderId, name, position])).lastID;
const foundHeader = async (db, system, id) => {
  const header = (await headersOf(db, system)).find((h) => h.id === Number(id));
  if (!header) throw fail(404, 'No such header');
  return header;
};
const freeHeader = async (db, system, folderId, name, but = null) => {
  if ((await headersOf(db, system)).some((h) => h.folder_id === folderId && h.id !== but && keyOf(h.name) === keyOf(name))) throw fail(409, `There is already a header ${keyOf(name)} here`);
};
const idList = (ids, what) => { if (!Array.isArray(ids)) throw fail(400, `${what} is a list of ids`); return ids; };
/** The NPCs of `system` among `ids`, each with the folder and header it is in. */
const npcsOf = async (db, system, ids) => {
  const want = new Set(ids.map(Number));
  return (await q(db, 'all', 'SELECT id, folder, header_id FROM character_sheets WHERE is_npc = 1 AND system = ?', [system])).filter((n) => want.has(n.id));
};
/** Those in the folder called `name`, however it is spelled on them. */
const inFolder = async (db, system, name) => (await q(db, 'all', 'SELECT id, folder, header_id FROM character_sheets WHERE is_npc = 1 AND system = ?', [system]))
  .filter((n) => keyOf(n.folder) === keyOf(name));
const put = (db, ids, folder, header = null) => Promise.all(ids.map((id) => q(db, 'run', 'UPDATE character_sheets SET folder = ?, header_id = ? WHERE id = ? AND is_npc = 1', [folder, header, id])));
const underHeader = (db, ids, header) => Promise.all(ids.map((id) => q(db, 'run', 'UPDATE character_sheets SET header_id = ? WHERE id = ? AND is_npc = 1', [header, id])));

/**
 * The game's folders in order, each with its headers in theirs. One an NPC names that isn't there (from before folders were kept, or
 * typed making an NPC) is made, after the rest by name; one spelled another way is put right on the NPC.
 */
const listFolders = (db, system) => queued(db, async () => {
  const folders = await rowsOf(db, system);
  const byKey = new Map(folders.map((f) => [keyOf(f.name), f]));
  const inUse = (await q(db, 'all', "SELECT DISTINCT folder FROM character_sheets WHERE is_npc = 1 AND system = ? AND TRIM(COALESCE(folder, '')) <> ''", [system]))
    .map((r) => r.folder).sort((a, b) => keyOf(a).localeCompare(keyOf(b)) || a.localeCompare(b));
  for (const text of inUse) {
    let folder = byKey.get(keyOf(text));
    if (!folder) {
      const name = text.trim();
      folder = { id: await add(db, system, name, folders.length), name };
      folders.push(folder);
      byKey.set(keyOf(name), folder);
    }
    if (folder.name !== text) await q(db, 'run', 'UPDATE character_sheets SET folder = ? WHERE is_npc = 1 AND system = ? AND folder = ?', [folder.name, system, text]);
  }
  const headers = await headersOf(db, system);
  return folders.map((f) => ({ ...f, headers: headers.filter((h) => h.folder_id === f.id).map(({ id, name }) => ({ id, name })) }));
});

/** A folder made, last, or at `at` in the order with `npcs` in it, `headers` each with its own of them: a deleted one put back. */
const makeFolder = (db, system, { name: typed, at, npcs = [], headers = [] }) => queued(db, async () => {
  const name = nameOf(typed);
  idList(npcs, 'npcs');
  if (!Array.isArray(headers)) throw fail(400, 'headers is a list of { name, npcs }');
  const its = headers.map((h) => ({ name: nameOf(h?.name, 'header'), npcs: idList(h?.npcs ?? [], 'npcs') }));
  await free(db, system, name);
  const order = (await rowsOf(db, system)).map((f) => f.id);
  const id = await add(db, system, name, order.length);
  if (Number.isInteger(at) && at >= 0 && at < order.length) {
    order.splice(at, 0, id);
    await setOrder(db, order);
  }
  const back = (await npcsOf(db, system, npcs)).map((n) => n.id);
  await put(db, back, name);
  for (const [i, h] of its.entries()) await underHeader(db, back.filter((n) => h.npcs.includes(n)), await addHeader(db, id, h.name, i));
  return { id, name };
});

/** Renamed, its NPCs with it. What it was called comes back, for UNDO. */
const renameFolder = (db, system, id, typed) => queued(db, async () => {
  const folder = await found(db, system, id);
  const name = nameOf(typed);
  await free(db, system, name, folder.id);
  await q(db, 'run', 'UPDATE npc_folders SET name = ? WHERE id = ?', [name, folder.id]);
  for (const n of await inFolder(db, system, folder.name)) await q(db, 'run', 'UPDATE character_sheets SET folder = ? WHERE id = ?', [name, n.id]);
  return { id: folder.id, name, was: folder.name };
});

/** Put in the order of `ids`; any it leaves out (another GM's, made meanwhile) after them, as they were. The order before comes back. */
const orderFolders = (db, system, ids) => queued(db, async () => {
  idList(ids, 'ids');
  const was = (await rowsOf(db, system)).map((f) => f.id);
  await setOrder(db, orderedBy(was, ids));
  return { was };
});

/** Gone with its headers, its NPCs to UNFILED: none is deleted. All that UNDO needs to put it back comes back. */
const deleteFolder = (db, system, id) => queued(db, async () => {
  const folder = await found(db, system, id);
  const at = (await rowsOf(db, system)).findIndex((f) => f.id === folder.id);
  const its = await inFolder(db, system, folder.name);
  const npcs = its.map((n) => n.id);
  const headers = (await headersOf(db, system)).filter((h) => h.folder_id === folder.id).map((h) => ({ name: h.name, npcs: its.filter((n) => n.header_id === h.id).map((n) => n.id) }));
  // The NPCs first: cut off here, the folder is only left empty.
  await put(db, npcs, null);
  await q(db, 'run', 'DELETE FROM npc_headers WHERE folder_id = ?', [folder.id]);
  await q(db, 'run', 'DELETE FROM npc_folders WHERE id = ?', [folder.id]);
  return { name: folder.name, at, npcs, headers };
});

/**
 * NPCs put in folders, each { id, folder, header_id } (a null folder for none; the header one of that folder's, or left out). A folder
 * not there yet is made. Where each was comes back, for UNDO.
 */
const moveNpcs = (db, system, moves) => queued(db, async () => {
  if (!Array.isArray(moves) || !moves.length || moves.some((m) => !m || !Number.isInteger(m.id) || !(m.folder === null || typeof m.folder === 'string') || !(m.header_id == null || Number.isInteger(m.header_id)))) {
    throw fail(400, 'moves is a list of { id, folder, header_id }');
  }
  const folders = await rowsOf(db, system);
  const there = new Map((await npcsOf(db, system, moves.map((m) => m.id))).map((n) => [n.id, n]));
  // Every name checked before any NPC is moved.
  const names = new Map();
  for (const { folder } of moves) if (folder !== null && !names.has(folder)) names.set(folder, folders.find((f) => keyOf(f.name) === keyOf(folder))?.name ?? nameOf(folder));
  const headers = await headersOf(db, system);
  const was = [];
  for (const { id, folder, header_id: header } of moves) {
    const npc = there.get(id);
    if (!npc) continue;
    const to = folder === null ? null : names.get(folder);
    // One deleted meanwhile, or another folder's: the folder alone.
    await put(db, [id], to, headers.some((h) => h.id === header && keyOf(h.folder) === keyOf(to)) ? header : null);
    was.push({ id, folder: npc.folder || null, header_id: npc.header_id });
  }
  if (!was.length) throw fail(404, 'NPC not found');
  return { was };
});

// ---- the headers inside a folder

/** A header made in a folder, last, or at `at` with `npcs` under it: a deleted one put back. */
const makeHeader = (db, system, folderId, { name: typed, at, npcs = [] }) => queued(db, async () => {
  const folder = await found(db, system, folderId);
  const name = nameOf(typed, 'header');
  idList(npcs, 'npcs');
  await freeHeader(db, system, folder.id, name);
  const order = (await headersOf(db, system)).filter((h) => h.folder_id === folder.id).map((h) => h.id);
  const id = await addHeader(db, folder.id, name, order.length);
  if (Number.isInteger(at) && at >= 0 && at < order.length) {
    order.splice(at, 0, id);
    await setOrder(db, order, 'npc_headers');
  }
  // Those moved out of the folder meanwhile stay where they went.
  await underHeader(db, (await inFolder(db, system, folder.name)).map((n) => n.id).filter((n) => npcs.includes(n)), id);
  return { id, name };
});

/** Renamed. What it was called comes back, for UNDO. */
const renameHeader = (db, system, id, typed) => queued(db, async () => {
  const header = await foundHeader(db, system, id);
  const name = nameOf(typed, 'header');
  await freeHeader(db, system, header.folder_id, name, header.id);
  await q(db, 'run', 'UPDATE npc_headers SET name = ? WHERE id = ?', [name, header.id]);
  return { id: header.id, name, was: header.name };
});

/** A folder's headers put in the order of `ids`, as orderFolders does the folders. */
const orderHeaders = (db, system, folderId, ids) => queued(db, async () => {
  const folder = await found(db, system, folderId);
  idList(ids, 'ids');
  const was = (await headersOf(db, system)).filter((h) => h.folder_id === folder.id).map((h) => h.id);
  await setOrder(db, orderedBy(was, ids), 'npc_headers');
  return { was };
});

/** Gone, its NPCs left in the folder under none. What UNDO needs to put it back comes back. */
const deleteHeader = (db, system, id) => queued(db, async () => {
  const header = await foundHeader(db, system, id);
  const at = (await headersOf(db, system)).filter((h) => h.folder_id === header.folder_id).findIndex((h) => h.id === header.id);
  const npcs = (await inFolder(db, system, header.folder)).filter((n) => n.header_id === header.id).map((n) => n.id);
  await underHeader(db, npcs, null);
  await q(db, 'run', 'DELETE FROM npc_headers WHERE id = ?', [header.id]);
  return { folder_id: header.folder_id, name: header.name, at, npcs };
});

module.exports = {
  listFolders, makeFolder, renameFolder, orderFolders, deleteFolder, moveNpcs,
  makeHeader, renameHeader, orderHeaders, deleteHeader, q, fail,
};
