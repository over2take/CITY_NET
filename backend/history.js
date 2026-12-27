// The undo history (`action_history`), kept to a sensible size.
//
// It used to grow forever: every delete stored a full copy of every row it removed, and nothing
// but an undo ever took an entry out. Deleting a map-sized city wrote one entry of hundreds of
// megabytes, every retry another, until the database could not grow and every write failed. So:
//
//  - only the last HISTORY_LIMIT changes are kept;
//  - a large copy is kept packed, about a seventh of its size;
//  - a change too large to keep a copy of is still recorded, as "too large to undo", so the undo
//    button says so rather than undoing something older by mistake;
//  - a failed write is logged, never left to crash the server as an unhandled 'error' event.
//
// One change may be several entries: a generated city is saved as water, roads, each bridge, then
// buildings. The app names the change on each of those requests (CHANGE_HEADER), the entries keep
// the name in `change_id`, and UNDO takes back all that share it (undo.js).

const { gzipSync, gunzipSync } = require('zlib');

const HISTORY_LIMIT = 50;
/** The most one entry takes in the database. A larger copy is packed first. */
const MAX_PAYLOAD_BYTES = 2 * 1024 * 1024;
/** Past this, a change is recorded without its copy. Close to twenty thousand buildings. */
const MAX_COPY_BYTES = 16 * 1024 * 1024;
const TOO_LARGE = JSON.stringify({ tooLarge: true });

const CHANGE_HEADER = 'X-Change';
/** Which change a request is part of, as the app named it, or null: a change of its own. */
const changeOf = (req) => {
  const name = req.get(CHANGE_HEADER);
  return name && /^[\w-]{1,64}$/.test(name) ? name : null;
};

/** What goes in `payload`: the copy as it is, packed, or a word that it was too large. */
const pack = (payload) => {
  const json = JSON.stringify(payload);
  if (json.length <= MAX_PAYLOAD_BYTES) return json;
  if (json.length > MAX_COPY_BYTES) return TOO_LARGE;
  const packed = JSON.stringify({ gz: gzipSync(json, { level: 1 }).toString('base64') });
  return packed.length > MAX_PAYLOAD_BYTES ? TOO_LARGE : packed;
};

/** What pack() was given, { tooLarge: true }, or null for one that can't be read. */
const unpack = (text) => {
  try {
    const kept = JSON.parse(text);
    return kept?.gz ? JSON.parse(gunzipSync(Buffer.from(kept.gz, 'base64')).toString()) : kept;
  } catch { return null; }
};

/** Keep the newest HISTORY_LIMIT changes, each with all its entries. cb(err) optional. */
function pruneHistory(db, cb) {
  db.run(
    `DELETE FROM action_history WHERE COALESCE(change_id, id) NOT IN
       (SELECT COALESCE(change_id, id) FROM action_history GROUP BY COALESCE(change_id, id) ORDER BY MAX(id) DESC LIMIT ?)`,
    [HISTORY_LIMIT],
    (err) => {
      if (err) console.error('Failed to trim the undo history:', err.message);
      if (cb) cb(err);
    },
  );
}

/**
 * Once at startup: trim the history, and drop the copies from any entry too large to keep.
 *
 * What lets a database that already ballooned recover by updating and restarting: freed pages
 * are reused by SQLite, so the next write has room again.
 */
function tidyHistory(db, cb) {
  pruneHistory(db, () => {
    db.run(
      'UPDATE action_history SET payload = ? WHERE length(payload) > ?',
      [TOO_LARGE, MAX_PAYLOAD_BYTES],
      (err) => {
        if (err) console.error('Failed to shrink the undo history:', err.message);
        if (cb) cb(err);
      },
    );
  });
}

/** recordAction(type, payload, change?) for the routes, bound to this database. `change`: changeOf(req), where one may span requests. */
function makeRecordAction(db) {
  return (type, payload, change = null) => {
    db.run('INSERT INTO action_history (type, payload, change_id) VALUES (?, ?, ?)', [type, pack(payload), change], (err) => {
      if (err) {
        console.error(`Failed to record "${type}" for undo:`, err.message);
        return;
      }
      pruneHistory(db);
    });
  };
}

module.exports = { makeRecordAction, pruneHistory, tidyHistory, changeOf, unpack, CHANGE_HEADER, HISTORY_LIMIT, MAX_PAYLOAD_BYTES, MAX_COPY_BYTES };
