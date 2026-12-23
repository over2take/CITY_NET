// One writer at a time, per sheet.
//
// A character sheet is a single JSON blob in one column, so changing one field means
// reading the whole thing, altering it, and writing the whole thing back. There are
// twenty-two places that do this. Between the read and the write is a callback gap, and
// nothing held anything across it — so two writers to the same sheet each built their new
// blob from the same starting point, and whichever wrote second silently discarded the
// other's change. No error, no conflict, no retry. The hit points come back.
//
// Two different players never collided: every query is scoped by username, so they are
// different rows. The collision is one sheet with two writers, which is an ordinary
// moment at a table — a GM applying damage while that player edits their gear, an
// automatic effect landing mid-edit, one person with the sheet open in two tabs.
//
// The fix is a queue per sheet id rather than a lock over all of them: writes to different
// sheets are genuinely independent and should not wait on each other, and during a fight
// they are happening constantly.
//
// Everything here is per-process, which is all it needs to be — one Node process owns the
// SQLite file. If this ever became more than one process, this would have to become a
// transaction with `BEGIN IMMEDIATE`, and the comment would need to move rather than the
// guarantee quietly weakening.

/** The tables a sheet can be in: a player's played or an NPC's, and a player's put away (characterTables.js), its id the same in both. */
const PLAYED = 'character_sheets';
const PUT_AWAY = 'put_away_characters';

/** sheet id -> promise for the last queued write, so the next one can chain onto it. */
const chains = new Map();

/**
 * What runs after each sheet is written (8a5d1): a band's condition put on or taken off (sheets/bandConditions.js), whatever
 * wrote it, and the points of its stress or sanity (sheets/gaugePoints.js). Set by the sockets, all at once; each is handed the
 * database, the sheet's id, what was written and the text that was there before, and a throw from one reaches no writer.
 */
let afterWrite = [];
const setAfterWrite = (...fns) => { afterWrite = fns.filter((fn) => typeof fn === 'function'); };

/**
 * Read a sheet, change it, write it back, with nothing else touching it in between.
 *
 * `mutate` receives the parsed sheet and returns the version to store. Returning nothing
 * declines the write — useful for a caller that has to read the sheet to discover there
 * is nothing to do — and still releases the queue.
 *
 * `cb(err, data)` is called with what was stored, or with an error. A mutator that throws
 * is reported to its own caller and does not strand the writes queued behind it.
 *
 * A player's character put away has no sheet to anyone here, so what was meant for it as it was put away is refused, not done
 * to the next one. `anywhere` reaches it too, for what is every sheet's: the rules changing under them (reworkSheets.js). `settled`
 * says the writer sees to its points itself: a rest (rests.js), which writes the token's conditions after.
 */
function mutateSheet(db, sheetId, mutate, cb = () => {}, { anywhere = false, settled = false } = {}) {
  const write = (table, missing) => new Promise((settle) => {
    db.get(`SELECT id, data FROM ${table} WHERE id = ?`, [sheetId], (err, row) => {
      if (err) { cb(err); return settle(); }
      if (!row && missing) return settle(missing());
      if (!row) { cb(new Error(`No character sheet with id ${sheetId}`)); return settle(); }

      let next;
      try {
        next = mutate(JSON.parse(row.data || '{}'));
      } catch (e) {
        // The caller's problem, not the next writer's.
        cb(e);
        return settle();
      }

      if (next === undefined || next === null) { cb(null, null); return settle(); }

      db.run(
        `UPDATE ${table} SET data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [JSON.stringify(next), row.id],
        (err2) => {
          cb(err2 || null, err2 ? undefined : next);
          settle();
          if (err2) return;
          for (const after of afterWrite) {
            try { Promise.resolve(after(db, row.id, next, row.data, { settled })).catch((e) => console.error('[sheets] after a write:', e.message)); } catch (e) { console.error('[sheets] after a write:', e.message); }
          }
        }
      );
    });
  });

  return holdSheets([sheetId], () => write(PLAYED, anywhere ? () => write(PUT_AWAY) : null)).catch(() => {});
}

/**
 * Do `job` with nothing else writing to these sheets: after what is already queued for each, and before anything asked
 * since. Resolves or rejects as it does. Empty ids are left out.
 */
function holdSheets(ids, job) {
  const keys = ids.filter(Boolean).map(String);
  // Chain onto whatever is already queued for each. The `catch` is what stops one rejected
  // link breaking every write behind it.
  const result = Promise.all(keys.map((k) => chains.get(k))).then(job);
  const mine = result.catch(() => {});
  keys.forEach((k) => chains.set(k, mine));

  // Forget the sheet once its queue is empty, or this map grows one entry per sheet ever
  // written and never gives one back.
  mine.then(() => keys.forEach((k) => { if (chains.get(k) === mine) chains.delete(k); }));
  return result;
}

/**
 * The same, for the many call sites that know a player rather than a row id.
 *
 * The lookup happens outside the queue on purpose: a sheet's id never changes, so two
 * callers resolving the same player concurrently arrive at the same id and then queue
 * behind each other correctly. Locking the lookup as well would serialise reads that do
 * not need it.
 */
function mutateSheetForUser(db, { username, system }, mutate, cb = () => {}) {
  db.get(
    'SELECT id FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0',
    [username, system],
    (err, row) => {
      if (err) return cb(err);
      if (!row) return cb(new Error(`No ${system} sheet for ${username}`));
      return mutateSheet(db, row.id, mutate, cb);
    }
  );
}

/**
 * Apply a handful of fields to a sheet, leaving the rest as it is.
 *
 * The overwhelmingly common shape: a caller loads a sheet, spreads it, sets one or two
 * keys and writes the whole thing back — which is what discards a concurrent edit to some
 * *other* field. Spreading over a fresh read instead means only the fields being patched
 * are contested, and everything else survives.
 *
 * `patch` may be an object or a function of the current sheet, for values that depend on
 * what is actually there rather than on what was read a moment ago.
 */
const patchSheet = (db, sheetId, patch, cb) =>
  mutateSheet(db, sheetId, (data) => ({
    ...data,
    ...(typeof patch === 'function' ? patch(data) : patch),
  }), cb);

/** Promise-shaped, for callers that would rather await than nest. */
const mutateSheetAsync = (db, sheetId, mutate) => new Promise((resolve, reject) => {
  mutateSheet(db, sheetId, mutate, (err, data) => (err ? reject(err) : resolve(data)));
});

/** Tests only: how many sheets currently have a write queued. */
const pendingSheets = () => chains.size;

module.exports = { holdSheets, mutateSheet, mutateSheetForUser, patchSheet, mutateSheetAsync, pendingSheets, setAfterWrite };
