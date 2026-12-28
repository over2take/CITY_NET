// Putting whole rows back: a saved map being loaded, a delete being undone. Buildings, and the
// roads, overpasses and water that come and go with them.
//
// Both used to list the columns they restored by hand, and both lists had fallen behind
// the table. Loading a saved map dropped every building's type and buy-back rate, its AC,
// whether it had a sidewalk or signage and whether it was hidden; undoing a delete dropped
// the same and more. Every column added to `locations` since those lists were written was
// silently lost the first time either ran. Water had lost its `generated` flag the same way.
//
// So the columns come from the table itself. A row carries whatever it was saved with; the
// insert writes every key that is still a column and lets the table's own defaults fill the
// rest - which is exactly right for an old snapshot saved before a column existed.

/** The table's columns, asked of SQLite rather than written down here. */
const columnsOf = (db, table, cb) => {
  db.all(`PRAGMA table_info(${table})`, (err, rows) => {
    if (err) return cb(err);
    cb(null, (rows || []).map((r) => r.name));
  });
};

/** The same for several tables: cb(err, { table: columns }). */
const columnsOfAll = (db, tables, cb, found = {}) => {
  if (!tables.length) return cb(null, found);
  const [table, ...rest] = tables;
  columnsOf(db, table, (err, columns) => {
    if (err) return cb(err);
    columnsOfAll(db, rest, cb, { ...found, [table]: columns });
  });
};

// SQLite takes 32,766 bound values in a statement. A building has some 45 columns, so this is over 200 of them at a time.
const VALUES = 10000;

/** Rows with the same columns, put together as many as one statement takes: [{ keys, rows }], each kind in its own order. */
const batchesOf = (columns, rows) => {
  const known = new Set(columns);
  const open = new Map();
  const out = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || typeof row !== 'object') continue;
    const keys = Object.keys(row).filter((k) => known.has(k) && row[k] !== undefined);
    if (!keys.length) continue;
    // An id that is no number fails its whole statement, so it goes in one of its own.
    if (row.id != null && !Number.isInteger(row.id)) { out.push({ keys, rows: [row] }); continue; }
    const kind = keys.join();
    let batch = open.get(kind);
    if (!batch || (batch.rows.length + 1) * keys.length > VALUES) {
      batch = { keys, rows: [] };
      open.set(kind, batch);
      out.push(batch);
    }
    batch.rows.push(row);
  }
  return out;
};

/**
 * Queue the inserts for a table's rows, every column they have, with no lookup of its own.
 * The table is named in the code, never by a request.
 *
 * Synchronous on purpose: it only queues statements, so a caller inside `db.serialize`
 * keeps its order - a map load resets the id sequence after the rows go in, and an insert
 * that landed after that reset would leave the sequence behind the ids.
 *
 * Hundreds of rows a statement (2026-12-24): each statement is its own write to the disk, and
 * one a row took 8 seconds for a city of 3,800 buildings. The values are bound, not sent as
 * JSON, so every coordinate comes back to the last digit.
 *
 * A row whose id is already taken is skipped, never written over the one there. For a map
 * load that is the point (`orIgnore`): live player tokens are never cleared, and a snapshot
 * may hold the same id. Anywhere else it is a fault, and said.
 */
const queueInserts = (db, columns, rows, { orIgnore = false, table = 'locations' } = {}) => {
  for (const { keys, rows: some } of batchesOf(columns, rows)) {
    const marks = `(${keys.map(() => '?').join(', ')})`;
    db.run(
      `INSERT OR IGNORE INTO ${table} (${keys.join(', ')}) VALUES ${some.map(() => marks).join(', ')}`,
      some.flatMap((row) => keys.map((k) => row[k])),
      // One bad row is reported and skipped rather than taking the rest down with it,
      // which is how the hand-written inserts behaved. A callback is also what keeps a
      // failure from surfacing as an unhandled 'error' event on the database.
      function done(err) {
        if (err) console.warn(`Could not restore ${some.length} rows of ${table}:`, err.message);
        else if (!orIgnore && this.changes < some.length) console.warn(`Could not restore ${some.length - this.changes} of ${some.length} rows of ${table}`);
      },
    );
  }
};

/** Look the columns up, insert the rows, then call back once they are all in. */
const insertRows = (db, table, rows, opts = {}, cb = () => {}) => {
  columnsOf(db, table, (err, columns) => {
    if (err) return cb(err);
    db.serialize(() => {
      queueInserts(db, columns, rows, { ...opts, table });
      db.run('SELECT 1', (e) => cb(e || null));
    });
  });
};

const insertLocations = (db, rows, opts, cb) => insertRows(db, 'locations', rows, opts, cb);

module.exports = { columnsOf, columnsOfAll, batchesOf, queueInserts, insertRows, insertLocations };
