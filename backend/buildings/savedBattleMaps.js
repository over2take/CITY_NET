// The battle maps a saved city carries (2026-12-26): those of its buildings and bridges, with the start positions on them.
//
// They are kept by the number of the place they belong to (bridges/battleMaps.js), and those numbers wind back when a map is
// cleared or loaded. So they go with their city then, as the GM's notes do (gmNotes.js): what stayed behind would show up in
// the next city, in whichever building has the same number.

/** Run by db.js and by the tests' database. */
const SCHEMA = ['ALTER TABLE saved_maps ADD COLUMN battle_maps_data TEXT'];

const KEPT = {
  maps: { table: 'battle_maps', columns: ['location_id', 'designation', 'image_url', 'order_index'] },
  starts: { table: 'battle_map_defaults', columns: ['location_id', 'floor_index', 'rhombus_id', 'rhombus_owner', 'x', 'z', 'is_enemy'] },
};

/** Whether the building or bridge with this number is on the map. */
const onTheMap = (place) => `(EXISTS (SELECT 1 FROM locations WHERE id = ${place}) OR EXISTS (SELECT 1 FROM overpasses WHERE -1 - id = ${place}))`;

const read = (db, where, cb) => {
  const rowsOf = (kind, next) => db.all(`SELECT ${KEPT[kind].columns.join(', ')} FROM ${KEPT[kind].table} ${where} ORDER BY id`, next);
  rowsOf('maps', (err, maps) => (err ? cb(err) : rowsOf('starts', (err2, starts) => cb(err2, { maps, starts }))));
};

/** Those of every building and bridge on the map, for a saved city to carry. */
const all = (db, cb) => read(db, `WHERE ${onTheMap('location_id')}`, cb);

const removeAll = (db) => Object.values(KEPT).forEach(({ table }) => db.run(`DELETE FROM ${table}`));

/** Put back what a saved city carried, in place of what was there. Only for places that are on the map once it is in. */
const replaceAll = (db, saved, cb = () => {}) => {
  db.serialize(() => {
    removeAll(db);
    for (const [kind, { table, columns }] of Object.entries(KEPT)) {
      const stmt = db.prepare(`INSERT INTO ${table} (${columns.join(', ')}) SELECT ${columns.map((_, i) => `?${i + 1}`).join(', ')} WHERE ${onTheMap('?1')}`);
      for (const row of saved[kind]) stmt.run(columns.map((column) => row[column] ?? null));
      stmt.finalize();
    }
    db.run('SELECT 1', (err) => cb(err || null));
  });
};

const parsed = (text) => { try { return JSON.parse(text); } catch { return null; } };

/** Give each city saved before they traveled the battle maps that a LOAD of it would have shown until now: what is on the
 * server for its buildings. Its bridges have what they were saved with, if they had any. Before anything is taken off the
 * map, so an update costs nobody a battle map. Nothing to do from then on, as every city says what it has. */
const fillOlder = (db, cb) => {
  db.all('SELECT * FROM saved_maps WHERE battle_maps_data IS NULL', (err, cities) => {
    if (err || !cities.length) return cb(err || null);
    read(db, '', (err2, here) => {
      if (err2) return cb(err2);
      const next = ([city, ...rest]) => {
        if (!city) return cb(null);
        const ids = new Set((parsed(city.locations_data) || []).map((building) => building.id)), bridges = parsed(city.overpass_battle_maps_data);
        const data = Object.fromEntries(Object.keys(KEPT).map((kind) => [kind, [...here[kind].filter((row) => ids.has(row.location_id)), ...(bridges?.[kind] || [])]]));
        db.run('UPDATE saved_maps SET battle_maps_data = ? WHERE id = ?', [JSON.stringify(data), city.id], (err3) => (err3 ? cb(err3) : next(rest)));
      };
      next(cities);
    });
  });
};

module.exports = { SCHEMA, all, fillOlder, removeAll, replaceAll };
