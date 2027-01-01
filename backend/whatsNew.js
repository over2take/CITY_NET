// WHAT'S NEW the first time a server runs a new major version, 2.0 for one from 1.x (asked for 2026-12-25).
//
// An update is offered by the version already running, and those before 2.0 have no notes in their notice. So the server keeps
// which version its GM last knew it on: none kept means it comes from before this was, and a new server starts with its own.

const { parseVersion, runningVersion } = require('./updater');

const SEEN_SETTING = 'whats_new_seen';

/** What to show a GM whose server last ran `seen` (undefined: before this was kept): `{ from }`, or null for nothing. */
function whatIsNew(seen, running) {
  const now = parseVersion(running);
  if (!now) return null;
  const [major] = now.core;
  const last = parseVersion(seen ?? '');
  // From before it was kept, nobody knows from which version: told of all that this major version brought.
  if (!last) return { from: `${major}.0.0-dev.0` };
  return last.core[0] < major ? { from: seen } : null;
}

const readSeen = (db, cb) => db.get('SELECT value FROM global_settings WHERE key = ?', [SEEN_SETTING], (err, row) => cb(err, row?.value));

/** Keep the version running as the one the GM knows. */
const keepSeen = (db, cb = () => {}) => db.run('INSERT INTO global_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [SEEN_SETTING, runningVersion()], cb);

module.exports = { SEEN_SETTING, whatIsNew, readSeen, keepSeen };
