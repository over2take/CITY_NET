// UNDO: the last change to the map taken back, all of it.
//
// A change is one entry of `action_history`, or every entry sharing its `change_id` (history.js): a
// generated city goes in one press, and with REGENERATE what stood there before comes back in the
// same one. Newest first, each taken off the history once done, so one that fails is what the next
// press tries again.
//
// An entry nothing can be made of is said and taken off too. It used to throw inside a database
// callback, which stopped the server (a token taken off a battle map), or to be refused for good, with
// everything older out of reach behind it (a building hidden, a custom die made).

const { deleteByIds } = require('./bulk');
const { columnsOf, insertRows } = require('./buildings/locationRows');
const bridgeDetails = require('./bridges/details');
const { unpack } = require('./history');

/** What EDIT_STRUCTURE writes (PUT /api/locations/:id). The rest of a row, its health say, may have moved on since. */
const EDITED = ['name', 'description', 'npcs', 'x', 'y', 'z', 'width', 'height', 'depth', 'shape', 'color', 'district_name', 'district_color',
  'parent_id', 'isFavorite', 'isDanger', 'owner', 'rotation', 'rotation_x', 'rotation_z', 'classification', 'polyCount', 'battle_map_id',
  'floor_index', 'map_scale_multiplier', 'melee_ac', 'ranged_ac', 'has_sidewalk', 'has_signage', 'structure_type'];

/** Values put back in rows still there: [{ id, old_data }]. Only what is a column, and in `only` where it's given. */
const putBack = (db, table, items, cb, only) => columnsOf(db, table, (err, columns) => {
  if (err) return cb(err);
  const allowed = new Set(only ? columns.filter((c) => only.includes(c)) : columns);
  const left = [...items];
  const next = (failed) => {
    if (failed || !left.length) return cb(failed || null);
    const { id, old_data: old } = left.shift();
    const keys = Object.keys(old).filter((k) => k !== 'id' && allowed.has(k));
    if (!keys.length) return next();
    db.run(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...keys.map((k) => old[k]), id], next);
  };
  next();
});

const REGION = ['locations', 'roads', 'overpasses', 'water'];
const removeAll = (table) => ({ reads: (p) => Array.isArray(p.ids), undo: (db, p, cb) => deleteByIds(db, [{ table, ids: p.ids }], cb) });
const bringBack = (table) => ({
  reads: (p) => !!p.data && typeof p.data === 'object',
  // With every column it had, not a hand-kept list of them, which always falls behind.
  undo: (db, p, cb) => insertRows(db, table, [].concat(p.data), {}, cb),
});
const hasOld = (p) => p.id != null && !!p.old_data && typeof p.old_data === 'object';

/** Each kind of entry: whether this one can be read, and how it is taken back. */
const KINDS = {
  location_create: removeAll('locations'),
  // The GM's notes are kept through a delete for exactly this, waiting under the same id.
  location_delete: bringBack('locations'),
  location_update: { reads: hasOld, undo: (db, p, cb) => putBack(db, 'locations', [p], cb, EDITED) },
  location_update_batch: { reads: (p) => Array.isArray(p.data) && p.data.every((d) => d && hasOld(d)), undo: (db, p, cb) => putBack(db, 'locations', p.data, cb) },
  road_create: removeAll('roads'),
  road_delete_all: bringBack('roads'),
  road_delete_segment: bringBack('roads'),
  water_create: removeAll('water_bodies'),
  // One, or all of a city's.
  overpass_create: { reads: (p) => p.id != null || Array.isArray(p.ids), undo: (db, p, cb) => deleteByIds(db, [{ table: 'overpasses', ids: p.ids ?? [p.id] }], cb) },
  overpass_delete: bringBack('overpasses'),
  overpass_update: { reads: hasOld, undo: (db, p, cb) => bridgeDetails.update(db, p.id, p.old_data, cb) },
  overpass_path: { reads: hasOld, undo: (db, p, cb) => bridgeDetails.setPath(db, p.id, p.old_data, cb) },
  sign_create: { reads: (p) => p.id != null, undo: (db, p, cb) => db.run('DELETE FROM signs WHERE id = ?', [p.id], cb) },
  sign_delete: bringBack('signs'),
  sign_update: { reads: hasOld, undo: (db, p, cb) => putBack(db, 'signs', [p], cb) },
  // An area cleared, by hand or before a regenerate: all it took comes back.
  region_purge: {
    reads: (p) => REGION.every((k) => p[k] === undefined || Array.isArray(p[k])),
    undo: (db, p, cb) => {
      const left = [...REGION];
      const next = (err) => {
        if (err || !left.length) return cb(err || null);
        const k = left.shift();
        insertRows(db, k === 'water' ? 'water_bodies' : k, p[k] || [], {}, next);
      };
      next();
    },
  },
};

/** One entry taken back. cb(err, problem): `problem` is 'tooLarge', or 'unreadable'. */
const takeBack = (db, entry, cb) => {
  const p = unpack(entry.payload);
  if (p?.tooLarge) return cb(null, 'tooLarge');
  const kind = Object.hasOwn(KINDS, entry.type) ? KINDS[entry.type] : null;
  if (!kind || !p || !kind.reads(p)) return cb(null, 'unreadable');
  kind.undo(db, p, (err) => cb(err || null));
};

/**
 * The last change taken back. cb(err, done): `done` is null with nothing to undo, or
 * { type, undone, tooLarge, unreadable }: its newest entry's type, and how many went back or could not.
 */
function undoLast(db, cb) {
  db.get('SELECT * FROM action_history ORDER BY id DESC LIMIT 1', [], (err, last) => {
    if (err || !last) return cb(err || null, null);
    const same = last.change_id ? ['change_id', last.change_id] : ['id', last.id];
    db.all(`SELECT * FROM action_history WHERE ${same[0]} = ? ORDER BY id DESC`, [same[1]], (err2, entries) => {
      if (err2) return cb(err2);
      const done = { type: last.type, undone: 0, tooLarge: 0, unreadable: 0 };
      const next = () => {
        const entry = entries.shift();
        if (!entry) return cb(null, done);
        takeBack(db, entry, (failed, problem) => {
          if (failed) return cb(failed);
          done[problem || 'undone'] += 1;
          db.run('DELETE FROM action_history WHERE id = ?', [entry.id], (e) => (e ? cb(e) : next()));
        });
      };
      next();
    });
  });
}

module.exports = { undoLast };
