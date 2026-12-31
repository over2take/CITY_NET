// What people can say and change about a bridge: a name, a description, who's there, its photo, the star and danger
// marks a building has, and how it looks.
//
// A bridge works like a building, however it was made: by the generator, drawn by hand, or on an older map. An overpass
// over dry land is only a piece of street. Both are rows of `overpasses`; the map tells them apart by the water below.
// The generator's own choice of look stays in the bridge's points. The columns for its look hold only what someone
// picked instead, so an empty one means AUTOMATIC, and clearing it brings the generator's choice back. `stands` goes with
// a picked style: where on the bridge it stands, as the map worked it out when it was picked.

/** The looks a bridge can be given. */
const STYLES = ['needle', 'gates', 'cable', 'arches', 'suspension', 'plain'];
/** Towers, from the road up. */
const HEIGHT = { min: 5, max: 120 };

/** Run by db.js and by the tests' database. A column that's already there makes its statement fail, which is fine. */
const SCHEMA = [
  'ALTER TABLE overpasses ADD COLUMN name TEXT',
  'ALTER TABLE overpasses ADD COLUMN description TEXT',
  'ALTER TABLE overpasses ADD COLUMN npcs TEXT',
  'ALTER TABLE overpasses ADD COLUMN photo_url TEXT',
  'ALTER TABLE overpasses ADD COLUMN style TEXT',
  'ALTER TABLE overpasses ADD COLUMN tower_height REAL',
  'ALTER TABLE overpasses ADD COLUMN has_sidewalk INTEGER',
  // Named as a building's are, so the map and QUICK_ACCESS can treat both alike.
  'ALTER TABLE overpasses ADD COLUMN isFavorite INTEGER DEFAULT 0',
  'ALTER TABLE overpasses ADD COLUMN isDanger INTEGER DEFAULT 0',
  // What only the GM reads, in a table of its own: everyone downloads the bridges themselves (buildings/gmNotes.js).
  `CREATE TABLE IF NOT EXISTS overpass_gm_notes (
    overpass_id INTEGER PRIMARY KEY,
    notes TEXT NOT NULL DEFAULT '',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  'ALTER TABLE saved_maps ADD COLUMN overpass_gm_notes_data TEXT',
  'ALTER TABLE overpasses ADD COLUMN stands TEXT',
  // The scale of each of its battle maps, as a building keeps them.
  'ALTER TABLE overpasses ADD COLUMN map_scale_multiplier TEXT',
];

const text = (label) => (value) => {
  if (value === null) return { value: null };
  if (typeof value !== 'string') return { error: `${label} must be text` };
  return { value: value.trim() ? value : null };
};

const mark = (label) => (value) => (typeof value === 'boolean'
  ? { value: Number(value) } : { error: `${label} must be true or false` });

const number = (value) => typeof value === 'number' && Number.isFinite(value);
/** The tallest building near it, the first and last place along it where it stands, and whether the sidewalk goes over. */
const stands = (value) => {
  if (value === null) return { value: null };
  const { sky, banks, walk } = value ?? {};
  if (!number(sky) || sky < 0 || !Array.isArray(banks) || banks.length !== 2 || !banks.every(number) || banks[0] < 0 || banks[0] >= banks[1] || typeof walk !== 'boolean') {
    return { error: 'stands must say where the style stands' };
  }
  return { value: JSON.stringify({ sky, banks, walk }) };
};

/** The feet in a unit of each of its battle maps, by floor: '[5,null,10]', as a building's (utils/battlePlaces.ts). */
const mapScales = (value) => {
  let scales;
  try { scales = JSON.parse(value); } catch { /* not a list, refused below */ }
  return Array.isArray(scales) && scales.every((scale) => scale === null || (number(scale) && scale > 0))
    ? { value: JSON.stringify(scales) } : { error: 'map_scale_multiplier must be a list of numbers over 0' };
};

const READ = {
  name: (value) => {
    const read = text('name')(value);
    return read.value ? { value: read.value.trim() } : read;
  },
  description: text('description'),
  npcs: text('npcs'),
  isFavorite: mark('isFavorite'),
  isDanger: mark('isDanger'),
  style: (value) => (value === null || STYLES.includes(value)
    ? { value } : { error: `style must be one of ${STYLES.join(', ')}, or empty for automatic` }),
  tower_height: (value) => (value === null || (typeof value === 'number' && value >= HEIGHT.min && value <= HEIGHT.max)
    ? { value } : { error: `tower_height must be from ${HEIGHT.min} to ${HEIGHT.max}, or empty for automatic` }),
  has_sidewalk: (value) => (value === null || typeof value === 'boolean'
    ? { value: value === null ? null : Number(value) } : { error: 'has_sidewalk must be true or false, or empty for automatic' }),
  stands,
  map_scale_multiplier: mapScales,
};

/** The changes a request asks for: { changes } with only the fields it named, or { error }. */
const readChanges = (body) => {
  const changes = {};
  for (const [field, read] of Object.entries(READ)) {
    if (!body || body[field] === undefined) continue;
    const { value, error } = read(body[field]);
    if (error) return { error };
    changes[field] = value;
  }
  // Another style doesn't stand where the last one did.
  if (changes.style !== undefined && changes.stands === undefined) changes.stands = null;
  return Object.keys(changes).length ? { changes } : { error: 'Nothing to change' };
};

/** Set some of a bridge's fields. They're named in the code above, never by a request. */
const update = (db, id, changes, cb) => {
  const fields = Object.keys(READ).filter((field) => changes[field] !== undefined);
  if (!fields.length) return cb(null);
  db.run(`UPDATE overpasses SET ${fields.map((field) => `${field} = ?`).join(', ')} WHERE id = ?`,
    [...fields.map((field) => changes[field]), id], (err) => cb(err || null));
};

/** Where it runs, which a highway that is drawn on from its end changes. Kept apart, as only the drawing of roads may. */
const PATH = ['points', 'ramp_length', 'ramp_length_start', 'ramp_length_end'];
const readPath = (body) => {
  const { points, ramp_length: ramp, ramp_length_start: start = null, ramp_length_end: end = null } = body ?? {};
  const spot = (p) => p && number(p.x) && number(p.z) && (p.y === undefined || number(p.y));
  if (!Array.isArray(points) || points.length < 2 || !points.every(spot)) return { error: 'points must be two places or more' };
  if (!number(ramp) || ![start, end].every((v) => v === null || number(v))) return { error: 'ramp_length must be a number' };
  return { changes: { points: JSON.stringify(points), ramp_length: ramp, ramp_length_start: start, ramp_length_end: end } };
};
const setPath = (db, id, path, cb) => db.run(`UPDATE overpasses SET ${PATH.map((field) => `${field} = ?`).join(', ')} WHERE id = ?`,
  [...PATH.map((field) => path[field] ?? null), id], (err) => cb(err || null));

module.exports = { STYLES, HEIGHT, SCHEMA, readChanges, update, PATH, readPath, setPath };
