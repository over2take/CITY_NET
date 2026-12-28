const express = require('express');
const { authenticate } = require('../middleware/auth');
const gmNotes = require('../buildings/gmNotes');
const savedBattleMaps = require('../buildings/savedBattleMaps');
const locationShops = require('../shops/locationShops');
const tokenVitals = require('../tokens/vitals');
const { columnsOfAll, queueInserts } = require('../buildings/locationRows');
const viewSettings = require('../viewSettings');

/**
 * Remember which saved map is live, so exports can name their files after it.
 *
 * Nothing tracked this before: loading a map replaced the world and forgot where it
 * came from. Kept in global_settings rather than client state so every admin agrees
 * and it survives a restart.
 */
const setActiveMapName = (db, name) => {
  if (name) {
    db.run(
      `INSERT INTO global_settings (key, value) VALUES ('active_map_name', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [String(name).slice(0, 120)],
      () => {},
    );
  } else {
    db.run(`DELETE FROM global_settings WHERE key = 'active_map_name'`, () => {});
  }
};

/** A player's token inside a building or on a bridge stands on this city's battle map, and the next city has places of the same
 * numbers: it comes back out, onto the city map, or goes if its player has another one. They all have the same health. One that
 * is off the maps (-1) stays off. */
const bringPlayersOut = (db) => {
  const inside = "shape = 'rhombus' AND battle_map_id IS NOT NULL AND battle_map_id <> -1";
  db.run(`DELETE FROM locations WHERE ${inside} AND EXISTS (SELECT 1 FROM locations other WHERE other.shape = 'rhombus' AND other.owner = locations.owner
    AND (other.battle_map_id IS NULL OR other.battle_map_id = -1 OR other.id < locations.id))`);
  db.run(`UPDATE locations SET battle_map_id = NULL, floor_index = NULL WHERE ${inside}`);
};

module.exports = (db, io, { emitUpdate, recordAction }) => {
  const router = express.Router();

  // --- Saved Maps ---
  router.get('/', (req, res) => {
    db.all('SELECT id, name, timestamp FROM saved_maps ORDER BY timestamp DESC', [], (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    });
  });

  router.post('/save', authenticate, (req, res) => {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'Map name required' });
    // Saving under a name makes that the live map.
    setActiveMapName(db, name);

    db.serialize(() => {
      db.all("SELECT * FROM locations WHERE shape != 'rhombus' OR shape IS NULL", (err1, locations) => {
        if (err1) return res.status(500).json({ error: err1.message });
        db.all('SELECT * FROM districts', (err2, districts) => {
          if (err2) return res.status(500).json({ error: err2.message });
          db.all('SELECT * FROM roads', (err3, roads) => {
            if (err3) return res.status(500).json({ error: err3.message });
            db.all('SELECT * FROM overpasses', (err4, overpasses) => {
              if (err4) return res.status(500).json({ error: err4.message });
              db.all('SELECT * FROM water_bodies', (err5, waterBodies) => {
                if (err5) return res.status(500).json({ error: err5.message });
                db.all('SELECT * FROM signs', (err6, signs) => {
                  if (err6) return res.status(500).json({ error: err6.message });
                  // The GM's notes on these buildings travel with the map: location ids are
                  // reused on load, so notes left behind would land on the next map's
                  // buildings. Only ever read back through the authenticated load below -
                  // the public listing returns names and timestamps, nothing else.
                  gmNotes.all(db, (err7, notes) => {
                    if (err7) return res.status(500).json({ error: err7.message });
                    // Which of a game's own shops each building is, per game (8a7b3c1), with the buildings, as the notes.
                    locationShops.all(db, (err8, shops) => {
                    if (err8) return res.status(500).json({ error: err8.message });
                    // And the GM's notes on the bridges.
                    gmNotes.bridges.all(db, (err9, bridgeNotes) => {
                    if (err9) return res.status(500).json({ error: err9.message });
                    // And the battle maps of both.
                    savedBattleMaps.all(db, (err10, battleMaps) => {
                    if (err10) return res.status(500).json({ error: err10.message });

                    viewSettings.read(db, ({ traffic }) => {
                    const sql = `INSERT INTO saved_maps (name, locations_data, districts_data, roads_data, overpasses_data, water_bodies_data, signs_data, gm_notes_data, shops_data, overpass_gm_notes_data, battle_maps_data, traffic)
                                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                                 ON CONFLICT(name) DO UPDATE SET
                                   locations_data=excluded.locations_data,
                                   districts_data=excluded.districts_data,
                                   roads_data=excluded.roads_data,
                                   overpasses_data=excluded.overpasses_data,
                                   water_bodies_data=excluded.water_bodies_data,
                                   signs_data=excluded.signs_data,
                                   gm_notes_data=excluded.gm_notes_data,
                                   shops_data=excluded.shops_data,
                                   overpass_gm_notes_data=excluded.overpass_gm_notes_data,
                                   battle_maps_data=excluded.battle_maps_data,
                                   traffic=excluded.traffic,
                                   timestamp=CURRENT_TIMESTAMP`;
                    db.run(sql, [name, JSON.stringify(locations), JSON.stringify(districts), JSON.stringify(roads), JSON.stringify(overpasses), JSON.stringify(waterBodies), JSON.stringify(signs), JSON.stringify(notes), JSON.stringify(shops), JSON.stringify(bridgeNotes), JSON.stringify(battleMaps), traffic], function(err) {
                      if (err) return res.status(500).json({ error: err.message });
                      res.json({ message: 'Map saved successfully' });
                    });
                    });
                    });
                    });
                    });
                  });
                });
              });
            });
          });
        });
      });
    });
  });

  router.post('/load/:name', authenticate, (req, res) => {
    savedBattleMaps.fillOlder(db, (oldErr) => {
    if (oldErr) return res.status(500).json({ error: oldErr.message });
    db.get("SELECT *, (SELECT value FROM global_settings WHERE key = 'active_map_name') AS shown FROM saved_maps WHERE name = ?", [req.params.name], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row) return res.status(404).json({ error: 'Map not found' });
      const again = row.shown === row.name.slice(0, 120);
      setActiveMapName(db, req.params.name);

      const locations = JSON.parse(row.locations_data || '[]');
      const districts = JSON.parse(row.districts_data || '[]');
      const roads = JSON.parse(row.roads_data || '[]');
      const overpasses = JSON.parse(row.overpasses_data || '[]');
      const waterBodies = JSON.parse(row.water_bodies_data || '[]');
      const signs = JSON.parse(row.signs_data || '[]');
      // Null for a map saved before notes traveled with it. That map had none to carry,
      // so whatever is in the table now belongs to a different map and goes.
      const notes = JSON.parse(row.gm_notes_data || '[]');
      // Likewise the game's own shops per building (8a7b3c1); none for a map saved before they traveled.
      const shops = JSON.parse(row.shops_data || '[]');
      const bridgeNotes = JSON.parse(row.overpass_gm_notes_data || '[]');
      const battleMaps = JSON.parse(row.battle_maps_data);

      // The tables' columns, looked up before anything is queued so the inserts below keep
      // their place in the serialized order - the id sequence is reset after them.
      columnsOfAll(db, ['locations', 'roads', 'overpasses', 'water_bodies'], (colErr, columns) => {
        if (colErr) return res.status(500).json({ error: colErr.message });

        // Everybody's map waits from here until `newMap` below: what is open for the old one must not write to the new.
        io.emit('mapChanging');
        db.serialize(() => {
          // Delete all locations except live player rhombuses; enemy/friendly tokens are map content and get replaced
          db.run(`DELETE FROM locations WHERE shape IS NULL OR shape != 'rhombus'`);
          if (!again) bringPlayersOut(db);
          // The removed tokens' NPC links go with them (2026-12-07): the server never turns SQLite's foreign keys on, so
          // nothing else does, and the id sequence is wound back below, so a token loaded or made next under an old number
          // would show the old NPC's sheet. A single token deleted keeps its link, for UNDO.
          db.run('DELETE FROM npc_sheet_links WHERE location_id NOT IN (SELECT id FROM locations)');
          db.run('DELETE FROM districts');
          db.run('DELETE FROM roads');
          db.run('DELETE FROM overpasses');
          db.run('DELETE FROM water_bodies');
          db.run('DELETE FROM signs');
          // UNDO is for the map that was: its steps go by number, and the next map uses the same numbers again.
          db.run('DELETE FROM action_history');

          // Every column each building was saved with. The hand-kept list this replaced had
          // fallen behind the table, so a loaded map lost every building's type, buy-back
          // rate, AC, sidewalk and signage settings and hidden flag. A column the snapshot
          // predates takes the table's default, as it would for a new building.
          queueInserts(db, columns.locations, locations, { orIgnore: true });

          if (districts.length > 0) {
            const stmtD = db.prepare(`INSERT INTO districts (id, name, color) VALUES (?, ?, ?)`);
            districts.forEach(d => stmtD.run([d.id, d.name, d.color]));
            stmtD.finalize();
          }

          queueInserts(db, columns.roads, roads, { table: 'roads' });

          queueInserts(db, columns.overpasses, overpasses, { table: 'overpasses' });

          db.run('UPDATE sqlite_sequence SET seq = (SELECT MAX(id) FROM locations) WHERE name="locations"');
          db.run('UPDATE sqlite_sequence SET seq = (SELECT MAX(id) FROM districts) WHERE name="districts"');
          db.run('UPDATE sqlite_sequence SET seq = (SELECT MAX(id) FROM roads) WHERE name="roads"');
          db.run('UPDATE sqlite_sequence SET seq = COALESCE((SELECT MAX(id) FROM overpasses), 0) WHERE name="overpasses"');

          queueInserts(db, columns.water_bodies, waterBodies, { table: 'water_bodies' });
          db.run('UPDATE sqlite_sequence SET seq = COALESCE((SELECT MAX(id) FROM water_bodies), 0) WHERE name="water_bodies"');

          if (signs.length > 0) {
            const stmtS = db.prepare(`INSERT INTO signs (id, text, x, y, z, rotation_y, font_size, font_family, image_url, use_tv_filter, lines, filter_intensity) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
            signs.forEach(s => stmtS.run([s.id, s.text, s.x, s.y, s.z, s.rotation_y, s.font_size, s.font_family, s.image_url ?? null, s.use_tv_filter ?? 0, s.lines ?? null, s.filter_intensity ?? 1.0]));
            stmtS.finalize();
          }
          db.run('UPDATE sqlite_sequence SET seq = COALESCE((SELECT MAX(id) FROM signs), 0) WHERE name="signs"');

          db.run('SELECT 1', () => {
            // After the buildings are in, so a note is only restored onto a building the map
            // actually has.
            gmNotes.replaceAll(db, notes, () => {
              locationShops.replaceAll(db, shops, () => {
              gmNotes.bridges.replaceAll(db, bridgeNotes, () => {
              savedBattleMaps.replaceAll(db, battleMaps, () => {
              // The loaded tokens are new here: no other system has seen them.
              tokenVitals.pruneAfterMapChange(db, () => {
                emitUpdate({ newMap: true });
                viewSettings.loadTraffic(db, row.traffic);
                viewSettings.read(db, (settings) => io.emit('viewSettingsUpdated', settings));
                res.json({ message: 'Map loaded successfully' });
              });
              });
              });
              });
            });
          });
        });
      });
    });
    });
  });

  router.post('/clear', authenticate, (req, res) => {
    savedBattleMaps.fillOlder(db, (oldErr) => {
    if (oldErr) return res.status(500).json({ error: oldErr.message });
    // Wiping the world leaves no map loaded.
    setActiveMapName(db, null);
    db.serialize(() => {
      // Preserve only live player rhombuses; enemy/friendly tokens are map content
      db.run(`DELETE FROM locations WHERE shape IS NULL OR shape != 'rhombus'`);
      bringPlayersOut(db);
      // The removed tokens' NPC links go with them (2026-12-07): the server never turns SQLite's foreign keys on, so
      // nothing else does, and the id sequence is wound back below, so a token loaded or made next under an old number
      // would show the old NPC's sheet. A single token deleted keeps its link, for UNDO.
      db.run('DELETE FROM npc_sheet_links WHERE location_id NOT IN (SELECT id FROM locations)');
      db.run('DELETE FROM districts');
      db.run('DELETE FROM roads');
      db.run('DELETE FROM overpasses');
      db.run('DELETE FROM water_bodies');
      db.run('DELETE FROM signs');
      // UNDO is for the map that was: its steps go by number, and the next map uses the same numbers again.
      db.run('DELETE FROM action_history');
      db.run('UPDATE sqlite_sequence SET seq = COALESCE((SELECT MAX(id) FROM locations), 0) WHERE name="locations"');
      db.run('UPDATE sqlite_sequence SET seq = 0 WHERE name="districts"');
      db.run('UPDATE sqlite_sequence SET seq = 0 WHERE name="roads"');
      db.run('UPDATE sqlite_sequence SET seq = 0 WHERE name="overpasses"');
      db.run('UPDATE sqlite_sequence SET seq = 0 WHERE name="water_bodies"');
      db.run('UPDATE sqlite_sequence SET seq = 0 WHERE name="signs"');
      // The id sequence was just wound back, so the next building made gets an id a
      // cleared one had. Its notes must not be waiting for it.
      gmNotes.pruneOrphans(db);
      gmNotes.bridges.pruneOrphans(db);
      savedBattleMaps.removeAll(db);
      // And which of a game's own shops they were (8a7b3c1).
      locationShops.pruneOrphans(db);
      // Likewise a token's health saved under other systems.
      tokenVitals.pruneAfterMapChange(db);

      db.run('SELECT 1', () => {
        // Nothing to load, so no loading sign: only what is open for the old map has to close.
        emitUpdate({ emptied: true });
        res.json({ message: 'Map cleared completely' });
      });
    });
    });
  });

  router.delete('/:id', authenticate, (req, res) => {
    db.run('DELETE FROM saved_maps WHERE id = ?', [req.params.id], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ message: 'Map deleted' });
    });
  });

  return router;
};
