// NPC_LIBRARY.EXE's folders (2026-12-22; approved mockup docs/mockups/npc-library.html): made empty, renamed, put in order and
// deleted by the GM, each game's own. An NPC is in a folder by its name (character_sheets.folder), as it always was, so what reads
// that goes on working; npc_folders holds which there are and their order. Two spellings of a name ("Gangs", "GANGS") are one
// folder, as they read the same in the library.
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
/** A name as typed, tidied; or thrown out, in words. */
const nameOf = (typed) => {
  const name = typeof typed === 'string' ? typed.trim().replace(/\s+/g, ' ') : '';
  if (!name) throw fail(400, 'A folder needs a name');
  if (name.length > MOST_LETTERS) throw fail(400, `A folder's name is ${MOST_LETTERS} letters at most`);
  if (OWN.includes(keyOf(name))) throw fail(409, `${keyOf(name)} is always there. Pick another name`);
  return name;
};

const rowsOf = (db, system) => q(db, 'all', 'SELECT id, name FROM npc_folders WHERE system = ? ORDER BY position, id', [system]);
const setOrder = async (db, ids) => {
  for (const [i, id] of ids.entries()) await q(db, 'run', 'UPDATE npc_folders SET position = ? WHERE id = ?', [i, id]);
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
/** The NPCs of `system` among `ids`, each with the folder it is in. */
const npcsOf = async (db, system, ids) => {
  const want = new Set(ids.map(Number));
  return (await q(db, 'all', 'SELECT id, folder FROM character_sheets WHERE is_npc = 1 AND system = ?', [system])).filter((n) => want.has(n.id));
};
const put = (db, ids, folder) => Promise.all(ids.map((id) => q(db, 'run', 'UPDATE character_sheets SET folder = ? WHERE id = ? AND is_npc = 1', [folder, id])));

/**
 * The game's folders in order. One an NPC names that isn't there (from before folders were kept, or typed making an NPC) is made,
 * after the rest by name; one spelled another way is put right on the NPC.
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
  return folders;
});

/** A folder made, last, or at `at` in the order with `npcs` in it: a deleted one put back. */
const makeFolder = (db, system, { name: typed, at, npcs = [] }) => queued(db, async () => {
  const name = nameOf(typed);
  if (!Array.isArray(npcs)) throw fail(400, 'npcs is a list of ids');
  await free(db, system, name);
  const order = (await rowsOf(db, system)).map((f) => f.id);
  const id = await add(db, system, name, order.length);
  if (Number.isInteger(at) && at >= 0 && at < order.length) {
    order.splice(at, 0, id);
    await setOrder(db, order);
  }
  await put(db, (await npcsOf(db, system, npcs)).map((n) => n.id), name);
  return { id, name };
});

/** Renamed, its NPCs with it. What it was called comes back, for UNDO. */
const renameFolder = (db, system, id, typed) => queued(db, async () => {
  const folder = await found(db, system, id);
  const name = nameOf(typed);
  await free(db, system, name, folder.id);
  await q(db, 'run', 'UPDATE npc_folders SET name = ? WHERE id = ?', [name, folder.id]);
  const its = (await q(db, 'all', 'SELECT id, folder FROM character_sheets WHERE is_npc = 1 AND system = ?', [system])).filter((n) => keyOf(n.folder) === keyOf(folder.name));
  await put(db, its.map((n) => n.id), name);
  return { id: folder.id, name, was: folder.name };
});

/** Put in the order of `ids`; any it leaves out (another GM's, made meanwhile) after them, as they were. The order before comes back. */
const orderFolders = (db, system, ids) => queued(db, async () => {
  if (!Array.isArray(ids)) throw fail(400, 'ids is a list of folders');
  const was = (await rowsOf(db, system)).map((f) => f.id);
  const first = [...new Set(ids.map(Number))].filter((id) => was.includes(id));
  await setOrder(db, [...first, ...was.filter((id) => !first.includes(id))]);
  return { was };
});

/** Gone, its NPCs to UNFILED: none is deleted. All that UNDO needs to put it back comes back. */
const deleteFolder = (db, system, id) => queued(db, async () => {
  const folder = await found(db, system, id);
  const at = (await rowsOf(db, system)).findIndex((f) => f.id === folder.id);
  const npcs = (await q(db, 'all', 'SELECT id, folder FROM character_sheets WHERE is_npc = 1 AND system = ?', [system]))
    .filter((n) => keyOf(n.folder) === keyOf(folder.name)).map((n) => n.id);
  // The NPCs first: cut off here, the folder is only left empty.
  await put(db, npcs, null);
  await q(db, 'run', 'DELETE FROM npc_folders WHERE id = ?', [folder.id]);
  return { name: folder.name, at, npcs };
});

/** NPCs put in folders, each { id, folder } (null for none). A folder not there yet is made. Where each was comes back, for UNDO. */
const moveNpcs = (db, system, moves) => queued(db, async () => {
  if (!Array.isArray(moves) || !moves.length || moves.some((m) => !m || !Number.isInteger(m.id) || !(m.folder === null || typeof m.folder === 'string'))) {
    throw fail(400, 'moves is a list of { id, folder }');
  }
  const folders = await rowsOf(db, system);
  const there = new Map((await npcsOf(db, system, moves.map((m) => m.id))).map((n) => [n.id, n]));
  // Every name checked before any NPC is moved.
  const names = new Map();
  for (const { folder } of moves) if (folder !== null && !names.has(folder)) names.set(folder, folders.find((f) => keyOf(f.name) === keyOf(folder))?.name ?? nameOf(folder));
  const was = [];
  for (const { id, folder } of moves) {
    const npc = there.get(id);
    if (!npc) continue;
    await put(db, [id], folder === null ? null : names.get(folder));
    was.push({ id, folder: npc.folder || null });
  }
  if (!was.length) throw fail(404, 'NPC not found');
  return { was };
});

module.exports = { listFolders, makeFolder, renameFolder, orderFolders, deleteFolder, moveNpcs, MOST_LETTERS };
