// A bridge's battle maps, kept and used as a building's are (routes/battle_maps.js).
//
// A battle map is known by the place it belongs to: its maps, the tokens on it, who is there, its fights and its start
// positions all carry that one number. A building's is its id. Bridges are numbered apart, so theirs goes below zero, where
// no building ever is, and everything that asks "the same map?" works for both. -1 is taken: it is a token being cleared
// off a map (sockets/index.js), so the first bridge is -2. The frontend has the same rule in utils/battlePlaces.ts.
//
// Ids of bridges wind back when a map is cleared or loaded, so these go with their bridges then, as the GM's notes do
// (buildings/gmNotes.js): each bridge has its own maps, never another's.

/** The number a bridge's battle maps go by. */
const battlePlaceOf = (bridgeId) => -1 - Number(bridgeId);

/** What belongs to a bridge in the two tables. */
const BRIDGES = 'location_id < -1';

const KEPT = {
  maps: { table: 'battle_maps', columns: ['location_id', 'designation', 'image_url', 'order_index'] },
  starts: { table: 'battle_map_defaults', columns: ['location_id', 'floor_index', 'rhombus_id', 'rhombus_owner', 'x', 'z', 'is_enemy'] },
};

/** Every bridge's maps and the start positions on them, for a saved map to carry. */
const all = (db, cb) => {
  const read = (kind, next) => db.all(`SELECT ${KEPT[kind].columns.join(', ')} FROM ${KEPT[kind].table} WHERE ${BRIDGES} ORDER BY id`, next);
  read('maps', (err, maps) => (err ? cb(err) : read('starts', (err2, starts) => cb(err2, { maps, starts }))));
};

const removeAll = (db) => Object.values(KEPT).forEach(({ table }) => db.run(`DELETE FROM ${table} WHERE ${BRIDGES}`));

/** Put back what a saved map carried, in place of what was there. Only for bridges that are on the map once it is in. */
const replaceAll = (db, saved, cb = () => {}) => {
  db.serialize(() => {
    removeAll(db);
    for (const [kind, { table, columns }] of Object.entries(KEPT)) {
      const rows = saved && Array.isArray(saved[kind]) ? saved[kind] : [];
      const stmt = db.prepare(`INSERT INTO ${table} (${columns.join(', ')}) SELECT ${columns.map(() => '?').join(', ')}
        WHERE EXISTS (SELECT 1 FROM overpasses WHERE -1 - id = ?)`);
      for (const row of rows) stmt.run([...columns.map((column) => row[column] ?? null), row.location_id]);
      stmt.finalize();
    }
    db.run('SELECT 1', (err) => cb(err || null));
  });
};

module.exports = { battlePlaceOf, all, replaceAll, removeAll };
