// The city map's look, the GM's for everyone: SIDEWALKS, SIGNAGE, SIGN_DENSITY and MESH LINES (2026-12-17), TRAFFIC, BIG BANNERS, MOVING SIGNS, LIGHT LINES, GROUND GLOW,
// STREET LIGHTS and LIGHT_DENSITY (2026-12-26). Kept in global_settings as one value, so whoever signs in later, or after a restart, sees what the GM set; signs are off until a GM turns them on.

const KEY = 'map_view';
const DEFAULTS = { renderSignage: false, signageDensity: 1, renderSidewalks: true, renderMeshLines: false, traffic: 'NORMAL', bigBanners: 'SOME', movingSigns: true, groundGlow: true, lightLines: true, streetLights: true, lightDensity: 0.5 };
/** How much traffic there is on the streets. The browser knows the same four (frontend/src/traffic/levels.ts). */
const TRAFFIC = ['OFF', 'QUIET', 'NORMAL', 'BUSY'];
const trafficOf = (level) => (TRAFFIC.includes(level) ? level : DEFAULTS.traffic);

/** Whatever was sent, as settings: on or off, the density held to the slider's own 0.5 to 5. */
const clean = (data) => ({
  renderSignage: !!data.renderSignage,
  signageDensity: Math.min(5, Math.max(0.5, Number(data.signageDensity) || 1)),
  renderSidewalks: !!data.renderSidewalks,
  renderMeshLines: data.renderMeshLines === true,
  traffic: trafficOf(data.traffic),
  bigBanners: data.bigBanners === 'ALL' ? 'ALL' : 'SOME',
  movingSigns: data.movingSigns !== false,
  groundGlow: data.groundGlow !== false,
  lightLines: data.lightLines !== false,
  streetLights: data.streetLights !== false,
  lightDensity: Math.min(1, Math.max(0.1, Number(data.lightDensity) || DEFAULTS.lightDensity)),
});

/** The settings kept, or the defaults where there are none to read. */
const read = (db, cb) => db.get('SELECT value FROM global_settings WHERE key = ?', [KEY], (err, row) => {
  if (err || !row) return cb(DEFAULTS);
  let kept;
  try { kept = clean(JSON.parse(row.value)); } catch { kept = DEFAULTS; }
  cb(kept);
});

/** Keep these beside whatever else is kept. */
const keep = (db, settings) => {
  db.run(`INSERT INTO global_settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = json_patch(
      CASE WHEN json_valid(global_settings.value) THEN global_settings.value ELSE '{}' END,
      excluded.value
    )`, [KEY, JSON.stringify(settings)], (err) => {
    if (err) console.error('Could not keep the map view settings:', err.message);
  });
  return settings;
};

/** Keep what the GM set, and give it back at once, to tell everyone without waiting on the database. */
const save = (db, data) => {
  const settings = clean(data);
  // A client says only what it changed of these, and an older one doesn't know them. Leave the saved choice and live clients' state alone.
  if (typeof data.renderMeshLines !== 'boolean') delete settings.renderMeshLines;
  for (const one of ['traffic', 'bigBanners', 'movingSigns', 'groundGlow', 'lightLines', 'streetLights', 'lightDensity']) if (data[one] === undefined) delete settings[one];
  return keep(db, settings);
};

/** The traffic is saved with the map: a loaded one brings its own, NORMAL if it was saved before there was a choice. */
const loadTraffic = (db, level) => keep(db, { traffic: trafficOf(level) });

module.exports = { read, save, loadTraffic };
