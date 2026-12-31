const express = require('express');
const { changeOf } = require('../history');
const { deleteUnused } = require('../buildings/battleMapFiles');
const { authenticate, optionalAuthenticate, verifyHeader, isMainAdmin } = require('../middleware/auth');
const identity = require('../sheets/identity');
const { mutateSheet, patchSheet } = require('../sheets/mutate');
const { DEFAULT_SYSTEM, applyDerived } = require('../sheets/templates');
const customSystems = require('../systemBuilder/runtime');
const { applyHealthAction } = require('../systemBuilder/health');
const { noticeHealth, publicDying } = require('../tokens/dyingTable');
const { BUILDING_TYPES, isValidType } = require('../buildingTypes');
const { ownShops, ownShopOf } = require('../systemBuilder/buildings');
const { readPct } = require('../shops/buyback');
const locationShops = require('../shops/locationShops');
const { shopsOpen } = require('../shops/availability');
const { selectByIds, deleteByIds } = require('../bulk');
const { canReadNpcSheets, redactLocation } = require('../sheets/npcPrivacy');
const tokenAccess = require('../tokens/tokenAccess');
const { readDefense, defenseProblem } = require('../tokens/defense');
const { followed, typeDefense, defenseShown, syncTokenDefense } = require('../tokens/sheetDefense');
const { checkTokenConditions, publicTokenConditions, parseTokenConditions, atMost, numberWords } = require('../tokens/conditions');
const { withThrow } = require('../utils/diceThrow');
/** A number's change in the log (8d3b), green as the game's other quiet lines (bandConditions.js, rests.js). */
const NUMBER_LOG_COLOR = '#00ff00';
const { syncConditionsOnSheet } = require('../sheets/conditionsOnSheet');
const { claimHealth } = require('../sheets/characterLibrary');
const { poolAfter } = require('../tokens/poolHealth');
const { withMaxSet } = require('../systemBuilder/tokenMax');
const { HAND_KEY, REVEALED_KEY, handProblem, handAfter, revealedProblem } = require('../systemBuilder/resistances');
const { resistancesShown } = require('../systemBuilder/resistancesShown');
const { structureTypeOf } = require('../buildings/structureTypes');

/** A change to a token refused (tokens/tokenAccess.js): 401 when nobody said who they are. */
const refuse = (res, caller, message = 'You can only change your own token') =>
  res.status(caller.editor || caller.player ? 403 : 401).json({ error: message });

const ZONE_TYPE_NAMES = new Set(['CORPO', 'URBAN', 'SLUMS', 'INDUSTRIAL', 'PARK', 'HOLOTREE_TRUNK', 'HOLOTREE_CANOPY', 'LANDMARK', 'MARKETS', 'CUSTOM']);
const isUserDefinedName = (name) => !!name && name.trim() !== '' && !ZONE_TYPE_NAMES.has(name.trim());

/** Player, enemy and friendly tokens. Map content is everything that is not one. */
const TOKEN_SHAPES = new Set(['rhombus', 'enemy_rhombus', 'friendly_rhombus']);

/** Ray casting on the XZ plane. Mirrors the generator's own test. */
const pointInPolygon = (points, x, z) => {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    const straddles = (a.z > z) !== (b.z > z);
    if (straddles && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
};

/**
 * Is (x, z) inside the region the caller asked about?
 *
 * A polygon takes precedence when given, so a drawn boundary clears exactly the shape
 * that was drawn rather than its bounding box.
 */
const makeRegionTest = ({ bounds, polygon }) => {
  if (Array.isArray(polygon) && polygon.length >= 3) {
    return (x, z) => pointInPolygon(polygon, x, z);
  }
  if (!bounds || !bounds.min || !bounds.max) return null;
  const minX = Math.min(bounds.min.x, bounds.max.x);
  const maxX = Math.max(bounds.min.x, bounds.max.x);
  const minZ = Math.min(bounds.min.z, bounds.max.z);
  const maxZ = Math.max(bounds.min.z, bounds.max.z);
  return (x, z) => x >= minX && x <= maxX && z >= minZ && z <= maxZ;
};

const upsertLibrary = (db, loc) => {
  db.run(`INSERT INTO custom_structure_library
    (id, name, description, npcs, x, y, z, width, height, depth, shape, color,
     district_name, district_color, parent_id, isFavorite, isDanger, rotation,
     rotation_x, rotation_z, classification, polyCount, hp_current, hp_max, hp_temp,
     map_scale_multiplier, melee_ac, ranged_ac, injuries, saved_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)
    ON CONFLICT(id) DO UPDATE SET
      name=excluded.name, description=excluded.description, npcs=excluded.npcs,
      x=excluded.x, y=excluded.y, z=excluded.z, width=excluded.width,
      height=excluded.height, depth=excluded.depth, shape=excluded.shape,
      color=excluded.color, district_name=excluded.district_name,
      district_color=excluded.district_color, parent_id=excluded.parent_id,
      isFavorite=excluded.isFavorite, isDanger=excluded.isDanger,
      rotation=excluded.rotation, rotation_x=excluded.rotation_x,
      rotation_z=excluded.rotation_z, classification=excluded.classification,
      polyCount=excluded.polyCount, hp_current=excluded.hp_current,
      hp_max=excluded.hp_max, hp_temp=excluded.hp_temp,
      map_scale_multiplier=excluded.map_scale_multiplier,
      melee_ac=excluded.melee_ac, ranged_ac=excluded.ranged_ac,
      injuries=excluded.injuries, saved_at=CURRENT_TIMESTAMP`,
    [loc.id, loc.name, loc.description || null, loc.npcs || null,
     loc.x, loc.y, loc.z, loc.width, loc.height, loc.depth,
     loc.shape || 'box', loc.color || '#00ff00',
     loc.district_name || null, loc.district_color || null, loc.parent_id || null,
     loc.isFavorite ? 1 : 0, loc.isDanger ? 1 : 0,
     loc.rotation || 0, loc.rotation_x || 0, loc.rotation_z || 0,
     loc.classification || null, loc.polyCount || 5,
     loc.hp_current ?? null, loc.hp_max ?? null, loc.hp_temp ?? null,
     loc.map_scale_multiplier ?? 5,
     loc.melee_ac ?? null, loc.ranged_ac ?? null,
     loc.injuries || '{}'],
    (err) => { if (err) console.error('[library] upsert failed:', err.message); }
  );
};

module.exports = (db, io, { emitUpdate, recordAction }) => {
  const router = express.Router();

  // Public - every player loads the map - so an NPC's sheet and a silhouetted face go only to
  // those who may open the sheet anyway (sheets/npcPrivacy.js).
  router.get('/', optionalAuthenticate, (req, res) => {
    const canRead = canReadNpcSheets(req.user);
    // Who is asking, a player too (req.user is an editor's alone): a player's own token's dying is theirs (8c1b1).
    const viewer = req.headers.authorization ? verifyHeader(req.headers.authorization) : null;
    // Each building's type in the running game (8a7b3c1): the game's own shop it is there, else its shared type.
    db.get(`SELECT value FROM global_settings WHERE key = 'game_system'`, (sErr, setting) => {
    const system = (!sErr && setting && setting.value) || DEFAULT_SYSTEM;
    const definition = customSystems.definitionOf(system);
    locationShops.shopsIn(db, system, (shErr, shops) => {
    if (shErr) return res.status(500).json({ error: shErr.message });
    db.all(
      `SELECT l.*, COALESCE(npc_cs.portrait_url, CASE WHEN l.shape = 'rhombus' THEN player_cs.portrait_url END) AS portrait_url,
              CASE WHEN npc_cs.portrait_url IS NOT NULL THEN npc_cs.portrait_crop WHEN l.shape = 'rhombus' THEN player_cs.portrait_crop END AS portrait_crop,
              CASE WHEN l.shape = 'rhombus' THEN player_cs.token_ring ELSE npc_cs.token_ring END AS token_ring, npc_cs.token_color,
              npc_cs.data AS sheet_data,
              json_extract(npc_cs.data, '$.portrait_shadow_filter') AS portrait_shadow_filter
       FROM locations l
       LEFT JOIN npc_sheet_links nsl ON nsl.location_id = l.id
       LEFT JOIN character_sheets npc_cs ON npc_cs.id = nsl.sheet_id
       LEFT JOIN (
         SELECT username, portrait_url, portrait_crop, token_ring FROM character_sheets
         WHERE is_npc = 0 AND system = ?
         GROUP BY username
       ) player_cs ON player_cs.username = l.owner`,
      // The running game's picture (2026-12-18): a player with a sheet in another game got that one's now and then.
      [system],
      (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        // Everyone sees which conditions a token has; how many rounds each has left is the GM's.
        res.json(rows.map((raw) => {
          const row = shops.has(raw.id) ? { ...raw, building_type: locationShops.typeIn(definition, raw.building_type, shops.get(raw.id)) } : raw;
          const shown = canRead || row.conditions === undefined ? row : { ...row, conditions: publicTokenConditions(row.conditions) };
          // Down (8c1b1): the word everyone's; the count, and that one is dead, its player's and the main GM's, not an editor's.
          const own = !!viewer && row.shape === 'rhombus' && row.owner === viewer.username;
          const dying = isMainAdmin(viewer) || own || shown.dying === undefined || shown.dying === null ? shown : { ...shown, dying: publicDying(shown.dying) };
          return redactLocation(dying, canRead);
        }));
      }
    );
    });
    });
  });

  router.patch('/:id/toggle-hidden', authenticate, (req, res) => {
    db.get('SELECT is_hidden, parent_id FROM locations WHERE id = ?', [req.params.id], (err, row) => {
      if (err || !row) return res.status(404).json({ error: 'Not found' });
      if (row.parent_id) return res.status(400).json({ error: 'Toggle hidden on root structures only' });
      const next = row.is_hidden ? 0 : 1;
      db.run('UPDATE locations SET is_hidden = ? WHERE id = ?', [next, req.params.id], (err2) => {
        if (err2) return res.status(500).json({ error: err2.message });
        emitUpdate();
        recordAction('location_update_batch', { data: [{ id: Number(req.params.id), old_data: { is_hidden: row.is_hidden } }] });
        res.json({ is_hidden: next });
      });
    });
  });

  /**
   * Building types exist where shops do (shops/availability.js): a system whose sheet shape the
   * shops know, with shops and the bank on.
   *
   * Still gated on the server rather than only hidden in the client: a button nobody can see
   * is not a rule, and an unrecognised system is still refused.
   */

  const withShopSystem = (res, next) => {
    db.get(`SELECT value FROM global_settings WHERE key = 'game_system'`, (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      const system = (row && row.value) || DEFAULT_SYSTEM;
      if (!shopsOpen(system)) {
        return res.status(409).json({ error: `Building types are not available under ${system}` });
      }
      next(system);
    });
  };

  /**
   * The list the admin picker is built from, so the vocabulary has one owner: the types this
   * game has, by its own names (a custom system can rename and turn off types, buildings.js).
   */
  router.get('/building-types', (req, res) =>
    withShopSystem(res, (system) => res.json([
      ...BUILDING_TYPES
        .filter((t) => customSystems.buildingIn(system, 'types', t.id))
        .map((t) => ({ ...t, label: customSystems.buildingNameIn(system, 'types', t.id) || t.label })),
      // The game's own shops (8a7b), after the app's, marked as its own; selling only the types that tick them.
      ...ownShops(customSystems.definitionOf(system)).filter((s) => s.on).map((s) => ({ id: s.id, label: s.name, shop: true, sells: [], own: true })),
    ])));

  /**
   * What a building is for.
   *
   * Its own route rather than a field on the big PUT: that one demands name, x, y and z
   * and rewrites the whole row, which is a lot of blast radius for setting one label. It
   * also leaves building_type alone, so the two do not fight.
   */
  router.patch('/:id/building-type', authenticate, (req, res) => withShopSystem(res, (system) => {
    const { building_type, buyback_pct } = req.body;
    const next = building_type === '' || building_type === undefined ? null : building_type;

    /**
     * What this shop pays for second-hand goods, or nothing to say.
     *
     * Blank clears the override and returns the shop to the global rate, which is the
     * only way back once one has been set - so an empty box has to mean "unset" rather
     * than "zero". `readPct` already draws that line and refuses anything unusable; a
     * value it rejects is treated as blank rather than refused, because a mistyped rate
     * should not also block the building type being saved.
     */
    const pct = buyback_pct === undefined ? undefined : readPct(buyback_pct);

    locationShops.buildingIn(db, req.params.id, system, (err, building) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!building) return res.status(404).json({ error: 'Not found' });
      const definition = customSystems.definitionOf(system);
      // Its type in this game (8a7b3c1): what saving the building sends again, and what counts as no change.
      const row = { building_type: locationShops.typeIn(definition, building.building_type, building.shop) };
      const own = next !== null && !!ownShopOf(definition, next);
      // A value nobody recognises would put a SHOP button on a building that cannot sell
      // anything, so it is refused rather than stored and puzzled over later: the app's types,
      // or one of the running game's own shops (8a7b). One the building already has (another
      // game's own shop, 8a7b3a) is kept, as saving the building sends it again.
      if (next !== null && next !== row.building_type && !isValidType(next) && !own) {
        return res.status(400).json({ error: 'Unknown building type' });
      }
      // A type this game turned off is not one a building can be given here. One already given
      // keeps it, unused, for when the type is turned back on - and saving the building again
      // (the editor sends its type on every save) is not giving it anything new.
      if (next !== null && next !== row.building_type && !customSystems.buildingIn(system, 'types', next)) {
        return res.status(409).json({ error: 'Not a building type in this game' });
      }

      // One of the game's own shops is this game's alone: kept per game, the shared type left as it is for the rest. One
      // of the app's (or none) is the shared type, as ever, and this game's own shop comes off, so it shows (8a7b3c1).
      const sql = own
        ? (pct === undefined ? 'SELECT 1' : 'UPDATE locations SET buyback_pct = ? WHERE id = ?')
        : (pct === undefined ? 'UPDATE locations SET building_type = ? WHERE id = ?' : 'UPDATE locations SET building_type = ?, buyback_pct = ? WHERE id = ?');
      const args = own
        ? (pct === undefined ? [] : [pct, building.id])
        : (pct === undefined ? [next, building.id] : [next, pct, building.id]);

      db.run(sql, args, (err2) => {
        if (err2) return res.status(500).json({ error: err2.message });
        locationShops.setShop(db, building.id, system, own ? next : null, (err3) => {
        if (err3) return res.status(500).json({ error: err3.message });
        emitUpdate();
        res.json({
          id: Number(req.params.id),
          building_type: next,
          ...(pct === undefined ? {} : { buyback_pct: pct }),
        });
        });
      });
    });
  }));

  // Custom structure library — structures saved via JOIN → CUSTOM classification
  router.get('/custom-library', authenticate, (req, res) => {
    db.all(`SELECT * FROM custom_structure_library WHERE classification = 'CUSTOM' OR parent_id IS NOT NULL ORDER BY saved_at DESC`, (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      const roots = rows.filter(r => !r.parent_id);
      const children = rows.filter(r => r.parent_id);
      const result = roots.map(root => ({
        ...root,
        parts: children.filter(c => c.parent_id === root.id),
      }));
      res.json(result);
    });
  });

  /**
   * Clear a previously generated city from a region, so it can be generated afresh.
   *
   * Generating over an occupied area otherwise infills around what is already there,
   * which is useful in its own right but not what regenerating means.
   *
   * What survives is the point. Anything a GM named or renamed is kept and becomes an
   * obstacle the new city builds around — losing hand-placed work is the one outcome
   * that cannot be undone by generating again. Tokens, water and signs are never map
   * generation output and are never touched.
   *
   * Done in one transaction with a single broadcast: a client deleting hundreds of
   * rows one at a time is slow, leaves the map half-cleared if it fails part way, and
   * floods every connected player with updates.
   */
  router.post('/purge-region', authenticate, (req, res) => {
    const inRegion = makeRegionTest(req.body || {}), keepDrawn = req.body?.keepDrawn === true;
    if (!inRegion) return res.status(400).json({ error: 'bounds or polygon required' });

    db.all('SELECT * FROM locations', [], (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });

      const doomed = [];
      let keptNamed = 0;

      for (const row of rows) {
        if (row.battle_map_id != null) continue;          // battle map content, not the world
        if (TOKEN_SHAPES.has(row.shape)) continue;         // tokens are never map content
        if (!inRegion(row.x, row.z)) continue;
        if (isUserDefinedName(row.name)) { keptNamed++; continue; }
        doomed.push(row);
      }

      // A root's parts sit at their own coordinates, so a child can fall outside the
      // region while its root is inside. Taking the children too avoids orphaning them.
      const doomedIds = new Set(doomed.map(r => r.id));
      for (const row of rows) {
        if (doomedIds.has(row.id)) continue;
        if (row.parent_id != null && doomedIds.has(row.parent_id)) {
          doomed.push(row);
          doomedIds.add(row.id);
        }
      }

      db.all('SELECT * FROM roads', [], (err2, roadRows) => {
        if (err2) return res.status(500).json({ error: err2.message });
        // A road counts as inside when its midpoint is: an approach running out of the
        // region should go with the city it served.
        const roads = roadRows.filter(r => inRegion((r.x1 + r.x2) / 2, (r.z1 + r.z2) / 2));

        db.all('SELECT * FROM overpasses', [], (err3, overpassRows) => {
          if (err3) return res.status(500).json({ error: err3.message });
          const overpasses = (overpassRows || []).filter(o => {
            let points;
            try { points = JSON.parse(o.points); } catch { return false; }
            if (!Array.isArray(points) || points.length === 0) return false;
            // What someone drew stays for a city that is made around it. Its first point says so (byHand in overpassHelpers.ts).
            if (keepDrawn && points[0].hand) return false;
            // A straight one has only its ends, and those of a highway are on the edge of the region.
            const [a, b] = points, mid = points.length === 2 ? { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 } : points[Math.floor(points.length / 2)];
            return mid && inRegion(mid.x, mid.z);
          });

          const ids = doomed.map(r => r.id);
          const roadIds = roads.map(r => r.id);
          const overpassIds = overpasses.map(o => o.id);

          // Only water the generator made. A lake the GM drew is hand-placed work and
          // survives a regenerate exactly as a named structure does.
          db.all('SELECT * FROM water_bodies WHERE generated = 1', [], (err4, waterRows) => {
            if (err4) return res.status(500).json({ error: err4.message });
            const water = (waterRows || []).filter(w => {
              let points;
              try { points = JSON.parse(w.points_json); } catch { return false; }
              if (!Array.isArray(points) || points.length === 0) return false;
              // Its centroid decides, so a river trimmed at the region edge goes with
              // the city it belonged to.
              const cx = points.reduce((a, p) => a + p.x, 0) / points.length;
              const cz = points.reduce((a, p) => a + p.z, 0) / points.length;
              return inRegion(cx, cz);
            });
            const waterIds = water.map(w => w.id);

            deleteByIds(db, [
              { table: 'locations', ids },
              { table: 'roads', ids: roadIds },
              { table: 'overpasses', ids: overpassIds },
              { table: 'water_bodies', ids: waterIds },
            ], (err5) => {
              if (err5) {
                console.error('Region purge failed:', err5.message);
                return res.status(500).json({ error: err5.message });
              }
              recordAction('region_purge', {
                locations: doomed,
                roads,
                overpasses,
                water,
              }, changeOf(req));
              emitUpdate();
              res.json({
                locations: ids.length,
                roads: roadIds.length,
                overpasses: overpassIds.length,
                water: waterIds.length,
                keptNamed,
              });
            });
          });
        });
      });
    });
  });

  router.post('/', optionalAuthenticate, async (req, res) => {
    const locations = Array.isArray(req.body) ? req.body : [req.body];

    if (!req.user) {
      const hasInvalidShape = locations.some(loc => loc.shape !== 'rhombus');
      if (hasInvalidShape) {
        return res.status(401).json({ error: 'Access denied: Unauthenticated users can only create rhombuses.' });
      }
    }

    for (let loc of locations) {
      if (loc.shape === 'rhombus' && loc.owner) {
        const inherited = await new Promise(resolve => {
          db.get('SELECT hp_current, hp_max, hp_temp FROM locations WHERE shape = "rhombus" AND owner = ? AND battle_map_id IS NULL LIMIT 1', [loc.owner], (err, row) => resolve(row));
        });
        if (inherited) {
          loc.hp_current = inherited.hp_current;
          loc.hp_max = inherited.hp_max;
          loc.hp_temp = inherited.hp_temp;
        }
      }
    }

    const errors = [];
    locations.forEach((loc, index) => {
      if (loc.x === undefined || loc.y === undefined || loc.z === undefined) {
        errors.push(`Location at index ${index} missing coordinates`);
      }
    });
    if (errors.length) return res.status(500).json({ error: 'All insertions failed', details: errors });
    if (!locations.length) return res.json({ message: 'Processed 0 locations', data: [] });

    // One statement gives the batch one implicit transaction without leaving
    // BEGIN open across callbacks on the shared connection. One JSON parameter
    // also avoids SQLite's bind limit for large uploads.
    const rows = locations.map(loc => [
      loc.name, loc.description || null, loc.npcs || null, loc.x, loc.y, loc.z,
      loc.width || 1, loc.height || 1, loc.depth || 1, loc.shape || 'box',
      loc.color || '#00ff00', loc.district_name || null, loc.district_color || null,
      loc.parent_id || null, loc.isFavorite ? 1 : 0, loc.isDanger ? 1 : 0, loc.owner || null,
      loc.rotation || 0, loc.rotation_x || 0, loc.rotation_z || 0, loc.classification || null, loc.polyCount || 5,
      loc.battle_map_id || null, loc.floor_index !== undefined ? loc.floor_index : null,
      loc.hp_current !== undefined ? loc.hp_current : null,
      loc.hp_max !== undefined ? loc.hp_max : null,
      loc.hp_temp !== undefined ? loc.hp_temp : null,
      loc.map_scale_multiplier !== undefined ? loc.map_scale_multiplier : 5,
      loc.has_signage !== undefined ? loc.has_signage : 1,
      structureTypeOf(loc)
    ]);
    const fields = rows[0].map((_, i) => `json_extract(value, '$[${i}]')`);
    const sql = `INSERT OR ABORT INTO locations (name, description, npcs, x, y, z, width, height, depth, shape, color, district_name, district_color, parent_id, isFavorite, isDanger, owner, rotation, rotation_x, rotation_z, classification, polyCount, battle_map_id, floor_index, hp_current, hp_max, hp_temp, map_scale_multiplier, has_signage, structure_type)
                 SELECT ${fields.join(', ')} FROM json_each(?) ORDER BY key RETURNING id`;
    db.all(sql, [JSON.stringify(rows)], (err, inserted) => {
      if (err) return res.status(500).json({ error: 'All insertions failed', details: [err.message] });
      // RETURNING order is unspecified. Auto-increment IDs follow the ordered input.
      inserted.sort((a, b) => a.id - b.id);
      const results = locations.map((loc, i) => ({ ...loc, id: inserted[i].id }));
      const placed = () => {
      if (results.length > 0) {
        recordAction('location_create', { ids: results.map(r => r.id) }, changeOf(req));
        results.forEach(loc => {
          if (loc.shape === 'rhombus') io.emit('rhombusAppearing', { id: loc.id, owner: loc.owner });
        });
        // Player tokens take their name/description from the owner's
        // character sheet (single source of truth)
        const owners = [...new Set(results.filter(r => r.shape === 'rhombus' && r.owner).map(r => r.owner))];
        if (owners.length > 0) {
          db.get(`SELECT value FROM global_settings WHERE key = 'game_system'`, (eGs, rowGs) => {
            const system = rowGs ? rowGs.value : DEFAULT_SYSTEM;
            owners.forEach(o => identity.syncToken(db, system, o, (changed) => {
              if (changed) emitUpdate({ isRhombusOnly: true });
            }));
          });
        }
      }
      const isRhombusOnly = results.length > 0 && results.every(r => r.shape === 'rhombus');
      // A generation batch changes only locations. Keep token and ordinary edits immediate.
      const cityBatch = req.user && req.get('X-City-Batch') === '1' && Array.isArray(req.body)
        && results.length > 0 && results.every(row => row.shape !== 'rhombus');
      emitUpdate(cityBatch ? { isRhombusOnly, cityBatch: true } : { isRhombusOnly });
      res.json({ message: `Processed ${results.length} locations`, data: results });
      };
      // A player's token has the health kept with their character, whatever their browser last knew (sheets/characterLibrary.js).
      const theirs = results.filter((r) => r.shape === 'rhombus' && r.owner);
      if (!theirs.length) return placed();
      db.get(`SELECT value FROM global_settings WHERE key = 'game_system'`, async (eGs, row) => {
        const system = row ? row.value : DEFAULT_SYSTEM;
        for (const r of theirs) {
          await claimHealth(db, io, { system, username: r.owner, tokenId: r.id });
          // Its defense its sheet's, where the game says so.
          await syncTokenDefense(db, { io, runtime: customSystems, tokenId: r.id });
        }
        placed();
      });
    });
  });

  router.post('/batch-delete', authenticate, (req, res) => {
    const { ids } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'Invalid IDs provided' });
    }
    selectByIds(db, 'locations', ids, (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      deleteByIds(db, [{ table: 'locations', ids }], (err) => {
        if (err) {
          console.error('Batch delete failed:', err.message);
          return res.status(500).json({ error: err.message });
        }
        recordAction('location_delete', { data: rows }, changeOf(req));
        emitUpdate();
        res.json({ message: 'Batch deleted' });
      });
    });
  });

  /**
   * Put these buildings in this district.
   *
   * Additive. What replaced it - a wipe of the whole district followed by a re-insert of
   * whatever the client posted - meant the posted list WAS the district, so a stale or
   * mis-dragged selection silently unassigned buildings with nothing to undo from. Here the
   * posted ids are the only rows touched.
   *
   * A building belongs to one district, so assigning one that is already filed elsewhere
   * moves it rather than refusing: the UPDATE overwrites whatever it had.
   *
   * The color is read from the districts table rather than taken from the request, so the
   * copy on the building cannot drift from the district it names.
   */
  router.post('/assign-district', authenticate, (req, res) => {
    const { ids, district_name } = req.body;
    if (!Array.isArray(ids) || !district_name) return res.status(400).json({ error: 'Invalid data' });
    if (ids.length === 0) return res.json({ message: 'Nothing to assign', assigned: 0 });

    db.get('SELECT color FROM districts WHERE name = ?', [district_name], (err, district) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!district) return res.status(404).json({ error: 'District not found' });
      const placeholders = ids.map(() => '?').join(',');
      db.run(
        `UPDATE locations SET district_name = ?, district_color = ? WHERE id IN (${placeholders})`,
        [district_name, district.color, ...ids],
        function (err2) {
          if (err2) return res.status(500).json({ error: err2.message });
          emitUpdate();
          res.json({ message: 'District updated', assigned: this.changes });
        }
      );
    });
  });

  /** Take these buildings out of whatever district they are in. */
  router.post('/unassign-district', authenticate, (req, res) => {
    const { ids } = req.body;
    if (!Array.isArray(ids)) return res.status(400).json({ error: 'Invalid data' });
    if (ids.length === 0) return res.json({ message: 'Nothing to unassign', unassigned: 0 });
    const placeholders = ids.map(() => '?').join(',');
    db.run(
      `UPDATE locations SET district_name = NULL, district_color = NULL WHERE id IN (${placeholders})`,
      ids,
      function (err) {
        if (err) return res.status(500).json({ error: err.message });
        emitUpdate();
        res.json({ message: 'Removed from district', unassigned: this.changes });
      }
    );
  });

  router.post('/join', authenticate, (req, res) => {
    const { ids, classification } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length < 1) return res.status(400).json({ error: 'Need at least 1 ID to join/classify' });

    const rootId = ids[0];
    const childrenIds = ids.slice(1);

    const updateRoot = new Promise((resolve, reject) => {
      if (classification !== undefined) {
        db.run(`UPDATE locations SET classification = ? WHERE id = ?`, [classification, rootId], function(err) {
          if (err) return reject(err);
          resolve();
        });
      } else {
        resolve();
      }
    });

    const saveGroupToLibrary = () => {
      if (classification !== 'CUSTOM') return;
      db.get('SELECT * FROM locations WHERE id = ?', [rootId], (err, root) => {
        if (err || !root) return;
        root.classification = 'CUSTOM';
        if (!root.name) root.name = `CUSTOM_${rootId}`;
        upsertLibrary(db, root);
        db.all('SELECT * FROM locations WHERE parent_id = ?', [rootId], (err2, children) => {
          if (err2 || !children) return;
          children.forEach(child => upsertLibrary(db, child));
        });
      });
    };

    updateRoot.then(() => {
      if (childrenIds.length === 0) {
        saveGroupToLibrary();
        emitUpdate();
        return res.json({ message: 'Structure classified', rootId });
      }
      const placeholders = childrenIds.map(() => '?').join(',');
      db.all(`SELECT id, parent_id FROM locations WHERE id IN (${placeholders})`, childrenIds, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        db.run(`UPDATE locations SET parent_id = ? WHERE id IN (${placeholders})`, [rootId, ...childrenIds], function(err) {
          if (err) return res.status(500).json({ error: err.message });
          recordAction('location_update_batch', { data: rows.map(r => ({ id: r.id, old_data: { parent_id: r.parent_id } })) });
          saveGroupToLibrary();
          emitUpdate();
          res.json({ message: 'Structures joined', rootId });
        });
      });
    }).catch(err => res.status(500).json({ error: err.message }));
  });

  router.put('/:id', optionalAuthenticate, (req, res) => {
    const { name, description, npcs, x, y, z, width, height, depth, shape, color, district_name, district_color, parent_id, isFavorite, isDanger, owner, rotation, rotation_x, rotation_z, classification, polyCount, battle_map_id, floor_index, map_scale_multiplier, melee_ac, ranged_ac, has_sidewalk, has_signage } = req.body;

    console.log(`[DEBUG] PUT /api/locations/${req.params.id} map_scale_multiplier:`, map_scale_multiplier);
    if (name === undefined || x === undefined || y === undefined || z === undefined) {
      return res.status(400).json({ error: 'Missing required fields (name, x, y, z)' });
    }

    db.get('SELECT * FROM locations WHERE id = ?', [req.params.id], async (err, oldRow) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!oldRow) return res.status(404).json({ error: 'Location not found' });

      const caller = tokenAccess.callerOf(req);
      const problem = tokenAccess.updateProblem(oldRow, req.body, caller);
      if (problem) return refuse(res, caller, problem);

      const sql = `UPDATE locations SET name=?, description=?, npcs=?, x=?, y=?, z=?, width=?, height=?, depth=?, shape=?, color=?, district_name=?, district_color=?, parent_id=?, isFavorite=?, isDanger=?, owner=?, rotation=?, rotation_x=?, rotation_z=?, classification=?, polyCount=?, battle_map_id=?, floor_index=?, map_scale_multiplier=?, melee_ac=?, ranged_ac=?, has_sidewalk=?, has_signage=?, structure_type=? WHERE id=?`;
      // A whole token sent (moved, renamed) never sets a defense that is its sheet's: what it had when it was read may be old. Typing one is
      // PUT /:id/defense.
      const kept = TOKEN_SHAPES.has(oldRow.shape) && !!await followed(db, customSystems, oldRow.id).catch(() => null);
      const meleAcVal = kept ? oldRow.melee_ac : melee_ac !== undefined ? (melee_ac === '' || melee_ac === null ? null : parseInt(melee_ac, 10)) : oldRow.melee_ac;
      const rangedAcVal = kept ? oldRow.ranged_ac : ranged_ac !== undefined ? (ranged_ac === '' || ranged_ac === null ? null : parseInt(ranged_ac, 10)) : oldRow.ranged_ac;
      const hasSidewalkVal = has_sidewalk !== undefined ? (has_sidewalk ? 1 : 0) : (oldRow.has_sidewalk ?? 1);
      const hasSignageVal = has_signage !== undefined ? (has_signage ? 1 : 0) : (oldRow.has_signage ?? 1);
      const params = [name, description, npcs, x, y, z, width, height, depth, shape || 'box', color, district_name || null, district_color || null, parent_id || null, isFavorite ? 1 : 0, isDanger ? 1 : 0, owner || null, rotation || 0, rotation_x || 0, rotation_z || 0, classification || null, polyCount || 5, battle_map_id || null, floor_index !== undefined ? floor_index : null, map_scale_multiplier !== undefined ? map_scale_multiplier : oldRow.map_scale_multiplier, meleAcVal, rangedAcVal, hasSidewalkVal, hasSignageVal,
        // Renamed, a building from before it had a type would lose what its name said.
        structureTypeOf(oldRow), req.params.id];

      db.run(sql, params, function(err) {
        if (err) return res.status(500).json({ error: err.message });
        recordAction('location_update', { id: req.params.id, old_data: oldRow });
        emitUpdate();
        // A player's token's armor class changed: their open sheets re-read, the vitals box showing it (8s3c).
        if (oldRow.shape === 'rhombus' && oldRow.owner && (meleAcVal !== oldRow.melee_ac || rangedAcVal !== oldRow.ranged_ac)) {
          io.emit('sheetUpdated', { username: oldRow.owner });
        }
        res.json({ id: req.params.id, ...req.body });
        // Mirror name/description to any linked NPC sheet so the sheet stays
        // in sync with the token label (enemy_rhombus / friendly_rhombus only).
        const nameChanged = name !== oldRow.name;
        const descChanged = description !== oldRow.description;
        if ((nameChanged || descChanged) && (oldRow.shape === 'enemy_rhombus' || oldRow.shape === 'friendly_rhombus')) {
          db.get(`SELECT sheet_id FROM npc_sheet_links WHERE location_id = ? LIMIT 1`, [req.params.id], (le, link) => {
            if (le || !link) return;
            db.get(`SELECT id FROM character_sheets WHERE id = ? AND is_npc = 1`, [link.sheet_id], (se, sheet) => {
              if (se || !sheet) return;
              patchSheet(db, sheet.id, {
                ...(nameChanged ? { name } : {}),
                ...(descChanged ? { description } : {}),
              });
            });
          });
        }
      });
    });
  });

  // What a token's defense is on its sheet, and what the GM typed over it (tokens/sheetDefense.js); {} where it is typed on the token.
  router.get('/:id/defense', authenticate, (req, res) => {
    defenseShown(db, customSystems, req.params.id).then((shown) => res.json(shown || {}), (e) => res.status(500).json({ error: e.message }));
  });

  // A token's armor class, typed on its sheet's vitals box (tokens/defense.js); a player's on every map they have a token on, as their health is.
  // Where it is its sheet's (2026-12-28), only the GM types over it: the difference is kept, and { sheet: true } is BACK TO THE SHEET'S.
  router.put('/:id/defense', optionalAuthenticate, (req, res) => {
    db.get('SELECT id, shape, owner FROM locations WHERE id = ?', [req.params.id], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row) return res.status(404).json({ error: 'Location not found' });
      const caller = tokenAccess.callerOf(req);
      if (!tokenAccess.mayChangeToken(row, caller)) return refuse(res, caller);
      if (!TOKEN_SHAPES.has(row.shape)) return res.status(400).json({ error: 'Only a token has an armor class' });
      const back = req.body?.sheet === true;
      const typed = back ? {} : readDefense(req.body);
      if (typed.error) return res.status(400).json({ error: typed.error });
      db.get(`SELECT value FROM global_settings WHERE key = 'game_system'`, async (gErr, gRow) => {
        if (gErr) return res.status(500).json({ error: gErr.message });
        const problem = defenseProblem(gRow ? gRow.value : DEFAULT_SYSTEM, caller.editor);
        if (problem) return res.status(problem.status).json({ error: problem.error });
        try {
          if (await followed(db, customSystems, row.id)) {
            if (!caller.editor) return res.status(403).json({ error: 'Only the GM sets this' });
            return res.json(await typeDefense(db, { io, runtime: customSystems, tokenId: row.id, to: back ? null : typed }) || {});
          }
        } catch (e) { return res.status(500).json({ error: e.message }); }
        if (back) return res.status(409).json({ error: 'Typed on the token: no sheet to go back to' });
        const mine = row.shape === 'rhombus' && row.owner;
        db.run(`UPDATE locations SET melee_ac = ?, ranged_ac = ? WHERE ${mine ? `shape = 'rhombus' AND owner = ?` : 'id = ?'}`, [typed.melee, typed.ranged, mine ? row.owner : row.id], (uErr) => {
          if (uErr) return res.status(500).json({ error: uErr.message });
          emitUpdate({ isRhombusOnly: true });
          if (mine) io.emit('sheetUpdated', { username: row.owner });
          res.json({ melee: typed.melee, ranged: typed.ranged });
        });
      });
    });
  });

  /**
   * A game with token health turned off (a custom system's choice, 3b6d) has no HP on its
   * tokens to change: every health action is refused, whatever the model would have done.
   */
  const requireTokenHealth = (req, res, next) => {
    db.get(`SELECT value FROM global_settings WHERE key = 'game_system'`, (gErr, gRow) => {
      if (!gErr && gRow && !customSystems.partIn(gRow.value, 'token_health')) {
        return res.status(409).json({ error: 'This game has no token health' });
      }
      next();
    });
  };

  router.put('/:id/health', optionalAuthenticate, requireTokenHealth, (req, res) => {
    const { id } = req.params;
    const { hp_current, hp_max, hp_temp, action, amount } = req.body;

    db.get('SELECT shape, owner, controllers, hp_current, hp_max, hp_temp FROM locations WHERE id = ?', [id], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row) return res.status(404).json({ error: 'Location not found' });

      const caller = tokenAccess.callerOf(req);
      if (!tokenAccess.mayChangeHealth(row, caller)) return refuse(res, caller);

      // Resolve the CWN sheet behind this token (player rhombus by owner,
      // NPC by sheet link) - used by the stim_heal strain gate below.
      const resolveCwnSheet = (cb) => {
        db.get(`SELECT value FROM global_settings WHERE key = 'game_system'`, (gErr, gRow) => {
          if (gErr || !gRow || gRow.value !== 'cities_without_number') return cb(null);
          if (row.shape === 'rhombus' && row.owner) {
            db.get(
              `SELECT id, username, data, is_npc FROM character_sheets WHERE username = ? AND system = 'cities_without_number' AND is_npc = 0`,
              [row.owner], (e, s) => cb(e ? null : s || null)
            );
          } else {
            db.get(
              `SELECT cs.id, cs.username, cs.data, cs.is_npc FROM npc_sheet_links l
               JOIN character_sheets cs ON cs.id = l.sheet_id WHERE l.location_id = ?`,
              [id], (e, s) => cb(e ? null : s || null)
            );
          }
        });
      };

      /** DAMAGE, HEAL or a track's SET MAX: by the custom model where it isn't one pool, else as before. */
      const modelOrPool = () => db.get(`SELECT value FROM global_settings WHERE key = 'game_system'`, (gErr, gRow) => {
        const system = !gErr && gRow ? gRow.value : null;
        const health = system ? customSystems.health(system) : null;
        if (!health || health.model === 'pool') return runHealth(action);
        if (action === 'set_max') {
          const second = health.model === 'tracks' && Array.isArray(health.tracks) ? health.tracks[1] : null;
          if (!second || req.body.track !== second.id) return runHealth(action);
        }
        runModelHealth(system, health);
      });

      const runHealth = (effAction) => {
      let newCurrent = hp_current !== undefined ? hp_current : row.hp_current;
      let newMax = hp_max !== undefined ? hp_max : row.hp_max;
      let newTemp = hp_temp !== undefined ? hp_temp : row.hp_temp;

      if (newCurrent === null) newCurrent = 0;
      if (newMax === null) newMax = 0;
      if (newTemp === null) newTemp = 0;

      if (effAction === 'set_max' && (row.hp_current === null || row.hp_current === 0)) {
        newCurrent = newMax;
      }

      // Current never over max; damage takes TEMP first, healing stops at MAX (tokens/poolHealth.js, shared with a
      // condition's EACH TURN, 8a9a).
      ({ current: newCurrent, max: newMax, temp: newTemp } = poolAfter({ current: newCurrent, max: newMax, temp: newTemp }, effAction, amount));

      if (row.shape === 'rhombus' && row.owner) {
        db.run('UPDATE locations SET hp_current = ?, hp_max = ?, hp_temp = ? WHERE shape = "rhombus" AND owner = ?', [newCurrent, newMax, newTemp, row.owner], function(err2) {
          if (err2) return res.status(500).json({ error: err2.message });
          emitUpdate();
          // Down, hurt while down or back up, under the game's dying rule (8c1b1).
          noticeHealth(db, { runtime: customSystems, locationId: id, hurt: effAction === 'damage' && amount > 0 });
          // Character sheets mirror token HP - tell open sheets to re-fetch
          io.emit('sheetUpdated', { username: row.owner });
          // Back above 0 HP: no longer mortally wounded, death-save penalty resets
          if (newCurrent > 0) {
            db.all('SELECT id, data FROM character_sheets WHERE username = ? AND is_npc = 0', [row.owner], (err3, sheets) => {
              if (err3 || !sheets) return;
              sheets.forEach((s) => {
                try {
                  const data = JSON.parse(s.data || '{}');
                  // CP:R death-save penalty and CWN mortal-wound round count
                  // both reset above 0 HP. CWN's frail flag deliberately
                  // persists - it clears via care, not healing.
                  const needsClearing = Number(data.death_save_penalty) > 0 || Number(data.rounds_since_downed) > 0;
                  if (needsClearing) {
                    // Re-checked at write time: healing lands while the sheet is being
                    // written from several other directions, this being the moment
                    // somebody was on the floor.
                    mutateSheet(db, s.id, (d) => {
                      const pen = Number(d.death_save_penalty) > 0;
                      const rounds = Number(d.rounds_since_downed) > 0;
                      if (!pen && !rounds) return undefined;
                      return {
                        ...d,
                        ...(pen ? { death_save_penalty: 0 } : {}),
                        ...(rounds ? { rounds_since_downed: 0 } : {}),
                      };
                    });
                  }
                } catch (e) { /* bad JSON - leave it */ }
              });
            });
          }
          res.json({ id, hp_current: newCurrent, hp_max: newMax, hp_temp: newTemp });
        });
      } else {
        db.run('UPDATE locations SET hp_current = ?, hp_max = ?, hp_temp = ? WHERE id = ?', [newCurrent, newMax, newTemp, id], function(err2) {
          if (err2) return res.status(500).json({ error: err2.message });
          emitUpdate();
          noticeHealth(db, { runtime: customSystems, locationId: id, hurt: effAction === 'damage' && amount > 0 });
          res.json({ id, hp_current: newCurrent, hp_max: newMax, hp_temp: newTemp });
        });
      }
      }; // runHealth

      /**
       * MAX set on a player's token in a game whose maximum is worked out (8s4a): kept on their sheet as an ADJUST over the
       * formula, so the next working out leaves it where it was set; then set on the token as any MAX is. A second track's
       * maximum, an NPC's, or a game where it is the GM's number: `plain`, as before.
       */
      const setMax = (plain) => {
        const want = Number(hp_max);
        if (!(row.shape === 'rhombus' && row.owner) || !Number.isFinite(want) || want < 0) return plain();
        db.get(`SELECT value FROM global_settings WHERE key = 'game_system'`, (gErr, gRow) => {
          const system = !gErr && gRow ? gRow.value : null;
          const definition = system ? customSystems.definitionOf(system) : null;
          const health = system ? customSystems.health(system) : null;
          const second = health && health.model === 'tracks' && Array.isArray(health.tracks) ? health.tracks[1] : null;
          if (!definition || (second && req.body.track === second.id)) return plain();
          db.get('SELECT id FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0', [row.owner, system], (sErr, sheet) => {
            if (sErr || !sheet) return plain();
            mutateSheet(db, sheet.id, (data) => withMaxSet(definition, data, want) || undefined, () => plain());
          });
        });
      };

      // CWN stim heal: field healing costs +1 System Strain, and a character
      // whose strain is maxed gets NO stim benefit (the heal is refused).
      // Natural/rest healing stays on the plain 'heal' action, strain-free.
      if (action === 'stim_heal' && amount > 0) {
        resolveCwnSheet((sheet) => {
          if (!sheet) return runHealth('heal'); // no CWN sheet - plain heal
          const data = JSON.parse(sheet.data || '{}');
          const strain = Number(data.system_strain) || 0;
          const strainMax = Number(data.system_strain_max) || 0;
          if (strainMax > 0 && strain >= strainMax) {
            return res.status(409).json({ error: 'STRAIN MAXED — NO STIM BENEFIT' });
          }
          patchSheet(
            db,
            sheet.id,
            (d) => ({ system_strain: (Number(d.system_strain) || 0) + 1 }),
            () => {
              if (!sheet.is_npc) io.emit('sheetUpdated', { username: sheet.username });
              runHealth('heal');
            }
          );
        });
      } else if (action === 'set_max' && hp_max !== undefined) {
        // MAX set on the token: an ADJUST kept first where the game works it out (8s4a), then as before.
        setMax(() => (req.body.track !== undefined ? modelOrPool() : runHealth(action)));
      } else if (action === 'damage' || action === 'heal' || (action === 'set_max' && req.body.track !== undefined)) {
        // A custom system whose health is not one pool takes damage by its own model
        // (systemBuilder/health.js). Everything else, the built-in systems included, goes
        // through runHealth exactly as before. So does every SET MAX but a second track's,
        // whose maximum lives on the sheet.
        modelOrPool();
      } else {
        runHealth(action);
      }

      /**
       * DAMAGE or HEAL under a custom health model. The detail lives on the sheet behind the
       * token (a second track, marked boxes, harm notes), so the rule runs inside that sheet's
       * write queue: it reads the sheet as it is at write time, and a player typing into it
       * at that moment cannot lose their edit or have the damage worked out from stale marks.
       */
      function runModelHealth(system, health) {
        const act = {
          kind: action, amount,
          track: req.body.track, type: req.body.type, level: req.body.level,
          slot: req.body.slot, note: req.body.note, location: req.body.location,
        };
        const token = { current: row.hp_current, max: row.hp_max, temp: row.hp_temp };
        const findSheet = (cb) => (row.shape === 'rhombus' && row.owner
          ? db.get(`SELECT id, username, is_npc FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0`,
            [row.owner, system], (e, s) => cb(e ? null : s || null))
          : db.get(`SELECT cs.id, cs.username, cs.is_npc FROM npc_sheet_links l
               JOIN character_sheets cs ON cs.id = l.sheet_id WHERE l.location_id = ? AND cs.system = ?`,
            [id, system], (e, s) => cb(e ? null : s || null)));

        const writeToken = (result) => {
          const t = result.token;
          const [sql, params] = row.shape === 'rhombus' && row.owner
            ? ['UPDATE locations SET hp_current = ?, hp_max = ?, hp_temp = ? WHERE shape = "rhombus" AND owner = ?', [t.current, t.max, t.temp, row.owner]]
            : ['UPDATE locations SET hp_current = ?, hp_max = ?, hp_temp = ? WHERE id = ?', [t.current, t.max, t.temp, id]];
          db.run(sql, params, (err2) => {
            if (err2) return res.status(500).json({ error: err2.message });
            // As runHealth: the map redraws, and a player's open sheet re-reads. An NPC's sheet
            // window re-reads on the map update.
            emitUpdate();
            if (row.shape === 'rhombus' && row.owner) io.emit('sheetUpdated', { username: row.owner });
            noticeHealth(db, { runtime: customSystems, locationId: id, hurt: action === 'damage' });
            res.json({
              id, hp_current: t.current, hp_max: t.max, hp_temp: t.temp, out: result.out,
              ...(result.overflow ? { overflow: result.overflow } : {}),
              ...(result.penalty !== undefined ? { penalty: result.penalty } : {}),
              ...(result.turned ? { turned: result.turned } : {}),
              ...(result.placed ? { placed: result.placed } : {}),
            });
          });
        };

        findSheet((sheet) => {
          if (!sheet) {
            const result = applyHealthAction(health, token, {}, act);
            if (!result.ok) return res.status(400).json({ error: result.error });
            if (Object.keys(result.sheetPatch).length) {
              return res.status(409).json({ error: 'This token has no sheet to keep that on. Give it one first.' });
            }
            return writeToken(result);
          }
          let result = null;
          mutateSheet(db, sheet.id, (data) => {
            result = applyHealthAction(health, token, data, act);
            if (!result.ok || !Object.keys(result.sheetPatch).length) return undefined;
            const next = { ...data, ...result.sheetPatch };
            applyDerived(system, next);
            return next;
          }, (err3) => {
            if (err3) return res.status(500).json({ error: err3.message });
            if (!result) return res.status(500).json({ error: 'Could not read the sheet' });
            if (!result.ok) return res.status(400).json({ error: result.error });
            writeToken(result);
          });
        });
      }
    });
  });

  router.put('/:id/injuries', optionalAuthenticate, (req, res) => {
    const { id } = req.params;
    const { injuries } = req.body;
    if (typeof injuries !== 'object') return res.status(400).json({ error: 'injuries must be an object' });
    const json = JSON.stringify(injuries);
    db.get('SELECT shape, owner, controllers FROM locations WHERE id = ?', [id], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row) return res.status(404).json({ error: 'Not found' });
      const caller = tokenAccess.callerOf(req);
      if (!tokenAccess.mayChangeHealth(row, caller)) return refuse(res, caller);
      const query = row.shape === 'rhombus' && row.owner
        ? ['UPDATE locations SET injuries = ? WHERE shape = "rhombus" AND owner = ?', [json, row.owner]]
        : ['UPDATE locations SET injuries = ? WHERE id = ?', [json, id]];
      db.run(query[0], query[1], (err2) => {
        if (err2) return res.status(500).json({ error: err2.message });
        emitUpdate();
        // A player's open sheets re-read, as on a health change: their vitals strip shows the token (8s3a).
        if (row.shape === 'rhombus' && row.owner) io.emit('sheetUpdated', { username: row.owner });
        res.json({ id, injuries });
      });
    });
  });

  /**
   * A token's conditions (4e2a): the whole list, as with injuries, each one the running system
   * offers (runtime.conditionsIn). Whoever may change the token's health may change them; a
   * player's conditions follow them onto every token of theirs, as their health does. Those a
   * house rule switched off hides stay on the token as they were (4j2b).
   */
  router.put('/:id/conditions', optionalAuthenticate, (req, res) => {
    const { id } = req.params;
    db.get('SELECT name, shape, owner, controllers, conditions FROM locations WHERE id = ?', [id], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row) return res.status(404).json({ error: 'Not found' });
      const caller = tokenAccess.callerOf(req);
      if (!tokenAccess.mayChangeHealth(row, caller)) return refuse(res, caller);
      db.get(`SELECT value FROM global_settings WHERE key = 'game_system'`, (gErr, gRow) => {
        if (gErr) return res.status(500).json({ error: gErr.message });
        const system = (gRow && gRow.value) || DEFAULT_SYSTEM;
        const hidden = customSystems.hiddenConditionsIn(system);
        const kept = parseTokenConditions(row.conditions).filter((c) => hidden.has(c.id));
        // What it has now, so a condition kept keeps the turn it started (8a9a, AT THE END OF ITS NEXT TURN).
        const offered = customSystems.conditionsIn(system);
        const checked = checkTokenConditions(req.body && req.body.conditions, offered, kept, parseTokenConditions(row.conditions));
        if (!checked.ok) return res.status(400).json({ error: checked.error });
        // A number come to its most (8d1b1): AT THE MOST's condition put on too, or its words said back.
        const topped = atMost(parseTokenConditions(row.conditions), checked.value, offered);
        const json = JSON.stringify(topped.list);
        const query = row.shape === 'rhombus' && row.owner
          ? ['UPDATE locations SET conditions = ? WHERE shape = "rhombus" AND owner = ?', [json, row.owner]]
          : ['UPDATE locations SET conditions = ? WHERE id = ?', [json, id]];
        db.run(query[0], query[1], (err2) => {
          if (err2) return res.status(500).json({ error: err2.message });
          emitUpdate();
          // A number changed (8d3b), said in the log for everyone, as the number shows to everyone: "MIRA · EXHAUSTION 2 → 3".
          const said = numberWords(parseTokenConditions(row.conditions), topped.list, offered, topped.reached);
          if (said.length) {
            const player = row.shape === 'rhombus' && !!row.owner;
            const who = `${String(row.name || row.owner || 'TOKEN').toUpperCase()}${player ? '' : ' (NPC)'}`;
            const historyString = `${who} · ${said.join(', ')}`;
            db.run('INSERT INTO dice_rolls (username, total, results, color, historyString) VALUES (?, ?, ?, ?, ?)', [player ? row.owner : who, 0, '{}', NUMBER_LOG_COLOR, historyString], () => {
              io.emit('diceRollBroadcast', withThrow({ userName: who, account: player ? row.owner : who, results: {}, modifiers: [], color: NUMBER_LOG_COLOR, total: 0, historyString, quiet: true }));
            });
          }
          // A player's open sheets re-read: their vitals strip shows the token's conditions (8s3a); and one APPLIED changes
          // their numbers (8a5e1), worked out again.
          if (row.shape === 'rhombus' && row.owner) {
            io.emit('sheetUpdated', { username: row.owner });
            syncConditionsOnSheet(db, { username: row.owner, io, runtime: customSystems });
          } else syncTokenDefense(db, { io, runtime: customSystems, tokenId: Number(id) });
          res.json({ id: Number(id), conditions: topped.list, ...(topped.reached.length ? { reached: topped.reached } : {}) });
        });
      });
    });
  });

  /**
   * What the token's character resists, for its HEALTH (8b3c2a): the game's damage types, what each kind means, what it has
   * by type from its sheet and the token's conditions, the rows added by hand and what the one asking may add. The GM and
   * editors any token's; a player their own or an NPC given them, as they change its health. A built-in game: { on: false }.
   * Anyone else (8b4a): another player's character to read, an NPC only as far as the GM has revealed it.
   */
  router.get('/:id/resistances', optionalAuthenticate, (req, res) => {
    const { id } = req.params;
    const caller = tokenAccess.callerOf(req);
    db.get('SELECT shape, owner, controllers, conditions FROM locations WHERE id = ?', [id], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row) return res.status(404).json({ error: 'Not found' });
      const player = row.shape === 'rhombus' && !!row.owner;
      const theirs = caller.editor || (!!caller.player && tokenAccess.mayChangeHealth(row, caller));
      const look = theirs ? 'full' : player ? 'watch' : 'revealed';
      db.get(`SELECT value FROM global_settings WHERE key = 'game_system'`, (gErr, gRow) => {
        if (gErr) return res.status(500).json({ error: gErr.message });
        const system = (gRow && gRow.value) || DEFAULT_SYSTEM;
        const definition = customSystems.definitionOf(system);
        if (!definition) return res.json({ on: false });
        const conditionIds = parseTokenConditions(row.conditions).map((c) => c.id);
        const found = (e, sheet) => {
          if (e) return res.status(500).json({ error: e.message });
          let data = null;
          try { data = sheet ? JSON.parse(sheet.data || '{}') : null; } catch { data = {}; }
          res.json({ on: true, ...resistancesShown(definition, data, conditionIds, caller.editor ? null : caller.player, { look, npc: !player }) });
        };
        if (row.shape === 'rhombus' && row.owner) {
          db.get('SELECT data FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0', [row.owner, system], found);
        } else {
          db.get(`SELECT cs.data FROM npc_sheet_links l JOIN character_sheets cs ON cs.id = l.sheet_id
            WHERE l.location_id = ? AND cs.system = ?`, [id, system], found);
        }
      });
    });
  });

  /**
   * REVEAL (8b4a; the user, 2026-11-24): which of an NPC's resistances its players may see, the whole list, kept on the NPC's
   * sheet so every token using it shows the same. The GM's and editors' only; an NPC's token with a sheet only.
   */
  router.put('/:id/revealed', optionalAuthenticate, (req, res) => {
    const { id } = req.params;
    if (!tokenAccess.callerOf(req).editor) return res.status(403).json({ error: 'Only the GM reveals an NPC\'s resistances' });
    db.get('SELECT shape, owner FROM locations WHERE id = ?', [id], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row) return res.status(404).json({ error: 'Not found' });
      if (row.shape === 'rhombus' && row.owner) return res.status(400).json({ error: 'A player\'s character shows its resistances already: only an NPC\'s are revealed' });
      db.get(`SELECT value FROM global_settings WHERE key = 'game_system'`, (gErr, gRow) => {
        if (gErr) return res.status(500).json({ error: gErr.message });
        const system = (gRow && gRow.value) || DEFAULT_SYSTEM;
        const definition = customSystems.definitionOf(system);
        if (!definition) return res.status(400).json({ error: 'Resistances are for a game made in the builder' });
        const revealed = req.body ? req.body.revealed : undefined;
        const wrong = revealedProblem(definition, revealed);
        if (wrong) return res.status(400).json({ error: wrong });
        db.get(`SELECT cs.id FROM npc_sheet_links l JOIN character_sheets cs ON cs.id = l.sheet_id WHERE l.location_id = ? AND cs.system = ?`, [id, system], (sErr, sheet) => {
          if (sErr) return res.status(500).json({ error: sErr.message });
          if (!sheet) return res.status(409).json({ error: 'This token has no sheet to keep that on. Give it one first.' });
          mutateSheet(db, sheet.id, (data) => {
            const next = { ...data };
            if (revealed.length) next[REVEALED_KEY] = revealed; else delete next[REVEALED_KEY];
            return next;
          }, (err2) => {
            if (err2) return res.status(500).json({ error: err2.message });
            // Every screen watching this NPC asks again.
            emitUpdate();
            res.json({ id: Number(id), revealed });
          });
        });
      });
    });
  });

  /**
   * Resistances by hand (8b3c1; the user, 2026-11-23): the whole list, kept on the sheet behind the token (a player's in the
   * running game, or the NPC's it is linked to), so it is the same list on the sheet and here, and tokens sharing one NPC sheet
   * share it. The GM and editors change any; a player (the user, 2026-11-24) only on a token whose health they may change, as
   * with conditions, and only the rows they added. Each row checked against the game's damage types.
   */
  router.put('/:id/resistances', optionalAuthenticate, (req, res) => {
    const { id } = req.params;
    const caller = tokenAccess.callerOf(req);
    db.get('SELECT shape, owner, controllers FROM locations WHERE id = ?', [id], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row) return res.status(404).json({ error: 'Not found' });
      // A player by name, so their rows are theirs: never anyone unnamed.
      if (!caller.editor && !(caller.player && tokenAccess.mayChangeHealth(row, caller))) return res.status(403).json({ error: 'You can only change your own character\'s resistances' });
      const who = caller.editor ? null : caller.player;
      db.get(`SELECT value FROM global_settings WHERE key = 'game_system'`, (gErr, gRow) => {
        if (gErr) return res.status(500).json({ error: gErr.message });
        const system = (gRow && gRow.value) || DEFAULT_SYSTEM;
        const definition = customSystems.definitionOf(system);
        if (!definition) return res.status(400).json({ error: 'Resistances by hand are for a game made in the builder' });
        // None sent is no list: said so, as anything else that isn't one.
        const rows = req.body && req.body.resistances !== undefined ? req.body.resistances : null;
        const wrong = handProblem(definition, rows);
        if (wrong) return res.status(400).json({ error: wrong });
        const found = (e, sheet) => {
          if (e) return res.status(500).json({ error: e.message });
          if (!sheet) return res.status(409).json({ error: 'This token has no sheet to keep that on. Give it one first.' });
          let after = null;
          mutateSheet(db, sheet.id, (data) => {
            after = handAfter(data[HAND_KEY], rows, who);
            if (after.error) return undefined;
            const next = { ...data };
            if (after.rows.length) next[HAND_KEY] = after.rows; else delete next[HAND_KEY];
            return next;
          }, (err2) => {
            if (err2) return res.status(500).json({ error: err2.message });
            if (after && after.error) return res.status(403).json({ error: after.error });
            // The map redraws, an NPC's sheet window with it; a player's open sheets re-read.
            emitUpdate();
            if (!sheet.is_npc) io.emit('sheetUpdated', { username: sheet.username });
            res.json({ id: Number(id), resistances: after.rows });
          });
        };
        if (row.shape === 'rhombus' && row.owner) {
          db.get('SELECT id, username, is_npc FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0', [row.owner, system], found);
        } else {
          db.get(`SELECT cs.id, cs.username, cs.is_npc FROM npc_sheet_links l JOIN character_sheets cs ON cs.id = l.sheet_id
            WHERE l.location_id = ? AND cs.system = ?`, [id, system], found);
        }
      });
    });
  });

  router.delete('/:id', authenticate, (req, res) => {
    db.get('SELECT * FROM locations WHERE id = ?', [req.params.id], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row) return res.status(404).json({ error: 'Not found' });

      db.all('SELECT image_url FROM battle_maps WHERE location_id = ?', [req.params.id], (errMaps, mapRows) => {
        db.run('DELETE FROM battle_maps WHERE location_id = ?', [req.params.id], (errDelMaps) => {
          if (errDelMaps) console.error('Error deleting battle maps:', errDelMaps.message);
          db.run('DELETE FROM locations WHERE id = ?', req.params.id, (errDelLoc) => {
            if (errDelLoc) return res.status(500).json({ error: errDelLoc.message });
            deleteUnused(db, (mapRows || []).map((map) => map.image_url), () => {
              recordAction('location_delete', { data: [row] });
              emitUpdate();
              res.json({ message: 'Deleted' });
            });
          });
        });
      });
    });
  });

  return router;
};
