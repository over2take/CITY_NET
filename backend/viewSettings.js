// The city map's look, the GM's for everyone: SIDEWALKS, SIGNAGE and SIGN_DENSITY (2026-12-17). Kept in global_settings as one value, so
// whoever signs in later, or after a restart, sees what the GM set; signs are off until a GM turns them on.

const KEY = 'map_view';
const DEFAULTS = { renderSignage: false, signageDensity: 1, renderSidewalks: true };

/** Whatever was sent, as settings: on or off, the density held to the slider's own 0.5 to 5. */
const clean = (data) => ({
  renderSignage: !!data.renderSignage,
  signageDensity: Math.min(5, Math.max(0.5, Number(data.signageDensity) || 1)),
  renderSidewalks: !!data.renderSidewalks,
});

/** The settings kept, or the defaults where there are none to read. */
const read = (db, cb) => db.get('SELECT value FROM global_settings WHERE key = ?', [KEY], (err, row) => {
  if (err || !row) return cb(DEFAULTS);
  let kept;
  try { kept = clean(JSON.parse(row.value)); } catch { kept = DEFAULTS; }
  cb(kept);
});

/** Keep what the GM set, and give it back at once, to tell everyone without waiting on the database. */
const save = (db, data) => {
  const settings = clean(data);
  db.run('INSERT INTO global_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [KEY, JSON.stringify(settings)], (err) => {
    if (err) console.error('Could not keep the map view settings:', err.message);
  });
  return settings;
};

module.exports = { read, save };
