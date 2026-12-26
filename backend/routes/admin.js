const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { authenticate } = require('../middleware/auth');
const { CONDITIONS_SETTING, syncAllConditionsOnSheets } = require('../sheets/conditionsOnSheet');
const { BAND_SETTING, syncAllBandConditions } = require('../sheets/bandConditions');
const { deleteByIds } = require('../bulk');
const { insertLocations, insertRows } = require('../buildings/locationRows');
const bridgeDetails = require('../bridges/details');

const SECRET = process.env.JWT_SECRET;
let currentController = 'GM';

const fs = require('fs');
const path = require('path');
const updater = require('../updater');
const updateChannel = require('../updateChannel');
const { notesFor } = require('../releaseNotes');
const { whatIsNew, readSeen, keepSeen } = require('../whatsNew');

module.exports = (db, io, { emitUpdate, recordAction }) => {
  const router = express.Router();

  router.post('/login', (req, res) => {
    const { username, password } = req.body;
    db.get('SELECT * FROM admin WHERE username = ?', [username], async (err, user) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!user) return res.status(400).json({ error: 'User not found' });
      const validPass = await bcrypt.compare(password, user.password);
      if (!validPass) return res.status(400).json({ error: 'Invalid password' });
      const token = jwt.sign({ id: user.id, username: user.username, role: 'admin', isTemporary: false }, SECRET);
      res.json({ token });
    });
  });

  router.get('/settings', (req, res) => {
    db.all('SELECT * FROM global_settings', (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    });
  });

  router.post('/settings', authenticate, (req, res) => {
    const { key, value } = req.body;
    // Not through here: the game system changes with every token's health in one transaction
    // (PUT /api/sheets/system), and the migration markers record one-time moves that must not
    // be undone by hand.
    if (key === 'game_system' || String(key || '').startsWith('migration_')) {
      return res.status(400).json({ error: 'That setting is not changed here' });
    }
    db.run('INSERT INTO global_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=?', [key, value, value], (err) => {
      if (err) return res.status(500).json({ error: err.message });
      io.emit('settingsUpdated');
      // APPLY CONDITION MODIFIERS (8a5e1): every player's numbers worked out again with it, or without.
      if (key === CONDITIONS_SETTING) syncAllConditionsOnSheets(db, { io, runtime: require('../systemBuilder/runtime') });
      // BAND CONDITIONS (8a6b): what the bands put on taken off at once, or put back.
      if (key === BAND_SETTING) syncAllBandConditions(db, { io, runtime: require('../systemBuilder/runtime') });
      res.json({ message: 'Settings updated' });
    });
  });

  router.get('/control', (req, res) => {
    res.json({ controller: currentController });
  });

  router.post('/control', authenticate, (req, res) => {
    const { controller } = req.body;
    currentController = controller;
    res.json({ message: 'Control updated', controller: currentController });
  });

  router.get('/env-status', authenticate, (req, res) => {
    const requiredVars = ['JWT_SECRET', 'ADMIN_USER', 'ADMIN_PASS'];
    const missing = requiredVars.filter(v => !process.env[v]);
    res.json({ missing, all_present: missing.length === 0 });
  });

  router.post('/undo', authenticate, (req, res) => {
    // By id, not timestamp: timestamps are to the second, so two actions in the same second
    // came back in either order.
    db.get('SELECT * FROM action_history ORDER BY id DESC LIMIT 1', [], (err, action) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!action) return res.status(400).json({ error: 'No history to undo' });

      const dropAction = (cb) => {
        db.run('DELETE FROM action_history WHERE id = ?', [action.id], (err) => {
          if (err) console.error('Failed to remove action from history:', err.message);
          cb();
        });
      };
      const finishUndo = (err) => {
        if (err) {
          console.error(`Undo of "${action.type}" failed:`, err.message);
          return res.status(500).json({ error: err.message });
        }
        dropAction(() => {
          emitUpdate();
          res.json({ message: 'Undo successful', type: action.type });
        });
      };

      let payload;
      try { payload = JSON.parse(action.payload); } catch { payload = { tooLarge: true }; }

      // Recorded without its copy (see history.js). Say so once and take it off the history,
      // so the next undo reaches the change before it rather than repeating this forever.
      if (payload.tooLarge) {
        return dropAction(() => res.status(409).json({
          error: 'The last change was too large to undo',
          type: action.type,
          tooLarge: true,
        }));
      }

      const deleteCreated = (table) => deleteByIds(db, [{ table, ids: payload.ids }], finishUndo);

      db.serialize(() => {
        if (action.type === 'location_create') {
          deleteCreated('locations');
        } else if (action.type === 'location_delete') {
          // Every column the building had, not a hand-kept list of them. The list this
          // replaced predated building types, buy-back rates, AC, photos and more, and an
          // undone delete came back without all of them. GM notes are kept through a
          // single delete for exactly this, so they are already waiting under the same id.
          insertLocations(db, payload.data, {}, finishUndo);
        } else if (action.type === 'location_update') {
          const d = payload.old_data;
          const sql = `UPDATE locations SET name=?, description=?, npcs=?, x=?, y=?, z=?, width=?, height=?, depth=?, shape=?, color=?, district_name=?, district_color=?, parent_id=?, isFavorite=?, isDanger=?, owner=?, rotation=?, rotation_x=?, rotation_z=?, classification=?, polyCount=?, map_scale_multiplier=? WHERE id=?`;
          db.run(sql, [d.name, d.description, d.npcs, d.x, d.y, d.z, d.width, d.height, d.depth, d.shape, d.color, d.district_name, d.district_color, d.parent_id, d.isFavorite, d.isDanger, d.owner, d.rotation, d.rotation_x, d.rotation_z, d.classification, d.polyCount, d.map_scale_multiplier, payload.id], finishUndo);
        } else if (action.type === 'location_update_batch') {
          db.serialize(() => {
            payload.data.forEach(item => {
              const d = item.old_data;
              const keys = Object.keys(d);
              const fields = keys.map(k => `${k}=?`).join(',');
              const params = [...keys.map(k => d[k]), item.id];
              db.run(`UPDATE locations SET ${fields} WHERE id=?`, params, (e) => {
                if (e) console.error('Undo of a batch update failed on', item.id, e.message);
              });
            });
          });
          setTimeout(finishUndo, 100);
        } else if (action.type === 'road_create') {
          deleteCreated('roads');
        } else if (action.type === 'road_delete_all') {
          insertRows(db, 'roads', payload.data, {}, finishUndo);
        } else if (action.type === 'road_delete_segment') {
          insertRows(db, 'roads', [payload.data], {}, finishUndo);
        } else if (action.type === 'region_purge') {
          // An area cleared, by hand or before a regenerate: all it took comes back.
          const tables = [['locations', payload.locations], ['roads', payload.roads],
            ['overpasses', payload.overpasses], ['water_bodies', payload.water]];
          const next = (err) => {
            if (err || !tables.length) return finishUndo(err);
            const [table, rows] = tables.shift();
            insertRows(db, table, rows, {}, next);
          };
          next();
        } else if (action.type === 'water_create') {
          deleteCreated('water_bodies');
        } else if (action.type === 'overpass_create') {
          db.run(`DELETE FROM overpasses WHERE id = ?`, [payload.id], finishUndo);
        } else if (action.type === 'overpass_delete') {
          // With its name, story and look. The GM's notes were kept, and wait under the same id.
          insertRows(db, 'overpasses', [payload.data], {}, finishUndo);
        } else if (action.type === 'overpass_update') {
          bridgeDetails.update(db, payload.id, payload.old_data, finishUndo);
        } else if (action.type === 'sign_create') {
          db.run(`DELETE FROM signs WHERE id = ?`, [payload.id], finishUndo);
        } else if (action.type === 'sign_delete') {
          const s = payload.data;
          db.run(
            `INSERT INTO signs (id, text, x, y, z, rotation_y, font_size, image_url, use_tv_filter) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [s.id, s.text, s.x, s.y, s.z, s.rotation_y, s.font_size, s.image_url, s.use_tv_filter],
            finishUndo
          );
        } else if (action.type === 'sign_update') {
          const d = payload.old_data;
          db.run(
            `UPDATE signs SET text=?, x=?, y=?, z=?, rotation_y=?, font_size=?, image_url=?, use_tv_filter=? WHERE id=?`,
            [d.text, d.x, d.y, d.z, d.rotation_y, d.font_size, d.image_url, d.use_tv_filter, payload.id],
            finishUndo
          );
        } else {
          res.status(400).json({ error: 'Unknown action type' });
        }
      });
    });
  });

  // --- Districts ---
  router.get('/districts', (req, res) => {
    db.all('SELECT * FROM districts', (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    });
  });

  router.post('/districts', authenticate, (req, res) => {
    const { name, color } = req.body;
    if (!name || !color) return res.status(400).json({ error: 'Name and color required' });
    db.run('INSERT INTO districts (name, color) VALUES (?, ?)', [name, color], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      emitUpdate();
      res.json({ id: this.lastID, name, color });
    });
  });

  /**
   * Rename or recolor a district.
   *
   * Both cascade, for the same reason: `locations` carries a copy of the district's name
   * AND its color on every building in it. The name is the key those rows are filed
   * under, so renaming has to rewrite them in step or the buildings are orphaned from a
   * district that no longer answers to that name.
   *
   * Done in one statement each rather than a transaction because SQLite runs these
   * serialized on one connection, and the districts row is updated first - so a failure
   * between them leaves buildings pointing at the old name, which the next rename repairs,
   * rather than at a name nothing owns.
   */
  router.put('/districts/:name', authenticate, (req, res) => {
    const current = req.params.name;
    const { color, name } = req.body;
    const nextName = name === undefined ? current : String(name).trim();
    if (!color) return res.status(400).json({ error: 'Color required' });
    if (!nextName) return res.status(400).json({ error: 'Name required' });

    const apply = () => {
      db.run('UPDATE districts SET name = ?, color = ? WHERE name = ?', [nextName, color, current], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) return res.status(404).json({ error: 'District not found' });
        db.run(
          'UPDATE locations SET district_name = ?, district_color = ? WHERE district_name = ?',
          [nextName, color, current],
          (err2) => {
            if (err2) return res.status(500).json({ error: err2.message });
            emitUpdate();
            res.json({ name: nextName, color });
          }
        );
      });
    };

    // A rename onto a name already in use would merge two districts by accident, and the
    // UNIQUE index would fail the write anyway - so say so plainly instead.
    if (nextName === current) return apply();
    db.get('SELECT name FROM districts WHERE name = ?', [nextName], (err, clash) => {
      if (err) return res.status(500).json({ error: err.message });
      if (clash) return res.status(409).json({ error: 'A district already uses that name' });
      apply();
    });
  });

  router.delete('/districts/:name', authenticate, (req, res) => {
    const name = req.params.name;
    db.run('DELETE FROM districts WHERE name = ?', [name], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      db.run('UPDATE locations SET district_name = NULL, district_color = NULL WHERE district_name = ?', [name], (err2) => {
        if (err2) return res.status(500).json({ error: err2.message });
        emitUpdate();
        res.json({ message: 'Deleted' });
      });
    });
  });

  // --- Water ---
  router.get('/water', (req, res) => {
    db.all('SELECT * FROM water_bodies', [], (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows.map(r => {
        try { r.points = JSON.parse(r.points_json); } catch (e) { r.points = []; }
        return r;
      }));
    });
  });

  router.post('/water', authenticate, (req, res) => {
    const { points, generated } = req.body;
    if (!points || !Array.isArray(points)) return res.status(400).json({ error: 'Invalid points array' });
    // Generated water is cleared by a regenerate; hand-drawn water never is.
    db.run('INSERT INTO water_bodies (points_json, generated) VALUES (?, ?)',
      [JSON.stringify(points), generated ? 1 : 0], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      const newId = this.lastID;
      recordAction('water_create', { ids: [newId] });
      emitUpdate();
      res.json({ id: newId, message: 'Water body saved' });
    });
  });

  router.delete('/water/:id', authenticate, (req, res) => {
    db.run('DELETE FROM water_bodies WHERE id = ?', [req.params.id], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      emitUpdate();
      res.json({ message: 'Water body deleted' });
    });
  });

  router.delete('/water', authenticate, (req, res) => {
    db.run('DELETE FROM water_bodies', function(err) {
      if (err) return res.status(500).json({ error: err.message });
      emitUpdate();
      res.json({ message: 'All water purged' });
    });
  });

  // --- Current version (no auth, no Docker Hub) ---
  //
  // Open on purpose, so a client can watch for the restart after an update. That is also
  // why the Docker probe behind `isDockerAvailable` is asked once per process rather than
  // once per request: it shells out, and `execSync` holds the event loop while it waits,
  // so a probe on an unauthenticated route was a way for anyone to stall the server.
  router.get('/version', (req, res) => {
    const isDocker = updater.isDockerAvailable();
    // bootId changes on every process start. The client waits for *that*, not for the
    // version to differ: a build without APP_VERSION reports 'dev' before and after, so
    // waiting on the version hangs even when the update worked.
    res.json({ version: process.env.APP_VERSION || 'dev', isDocker, bootId: updater.BOOT_ID });
  });

  // --- Version Check (Docker Hub) ---
  router.post('/check-update', authenticate, (req, res) => {
    if (req.user.isTemporary) return res.status(403).json({ error: 'Primary admin only' });

    const currentVersion = updater.runningVersion();

    updater.fetchVersionTags({ allowDev: updater.allowsDevBuilds() })
      .then((versionTags) => {
        const latestTag = versionTags[0] || 'unknown';
        // Strictly newer, not merely different. Comparing with !== offers a downgrade
        // whenever the published tag trails the running one.
        const hasUpdate = latestTag !== 'unknown' && updater.isNewerVersion(latestTag, currentVersion);

        res.json({
          current: currentVersion,
          latest: latestTag,
          hasUpdate,
          message: hasUpdate
            ? `Update available: ${currentVersion} → ${latestTag}`
            : `You're up to date (${currentVersion})`,
        });
      })
      .catch((err) => {
        if (err.message === 'Failed to parse Docker Hub response') {
          return res.status(500).json({ error: err.message });
        }
        // The message is one of ours, not one of theirs. An upstream error string can
        // carry detail we did not choose to publish, and none of it helps here.
        res.status(502).json({ error: err.message });
      });
  });

  // What the update to `to` brings, for the notice (releaseNotes.js). Asked for on its own, after the notice is up, so a slow
  // GitHub never delays being told there is an update.
  router.get('/update/notes', authenticate, async (req, res) => {
    if (req.user.isTemporary) return res.status(403).json({ error: 'Primary admin only' });
    const latest = String(req.query.to ?? '');
    if (!updater.parseVersion(latest)) return res.status(400).json({ error: 'Which version?' });
    res.json(await notesFor({ current: updater.runningVersion(), latest, allowDev: updater.allowsDevBuilds() }));
  });

  // The first time on a new major version, what it brings (whatsNew.js): due until the GM closes it. Any other update was told
  // of in its own notice, so its version is only kept.
  router.get('/update/whats-new', authenticate, (req, res) => {
    if (req.user.isTemporary) return res.status(403).json({ error: 'Primary admin only' });
    readSeen(db, async (err, seen) => {
      if (err) return res.status(500).json({ error: err.message });
      const version = updater.runningVersion();
      const due = whatIsNew(seen, version);
      if (due) return res.json({ show: true, version, ...await notesFor({ current: due.from, latest: version, allowDev: updater.allowsDevBuilds() }) });
      if (seen === version) return res.json({ show: false });
      keepSeen(db, () => res.json({ show: false }));
    });
  });

  router.post('/update/whats-new/seen', authenticate, (req, res) => {
    if (req.user.isTemporary) return res.status(403).json({ error: 'Primary admin only' });
    keepSeen(db, (err) => (err ? res.status(500).json({ error: err.message }) : res.json({ ok: true })));
  });

  router.post('/update', authenticate, (req, res) => {
    if (req.user.isTemporary) return res.status(403).json({ error: 'Primary admin only' });

    // An update already under way is not a queue to join. Two `compose pull` runs and
    // two privileged helper containers against the same stack, each recreating what the
    // other is recreating, is not twice an update — so the second press is refused
    // rather than honoured, and the run in flight is left alone.
    if (updater.isRunning()) {
      return res.status(409).json({
        error: 'An update is already running. Watch the status for it to finish.',
        phase: updater.getState().phase,
      });
    }

    // Checked before answering, so a stack that cannot update says why instead of
    // reporting success and leaving the client polling for a restart that never comes.
    const check = updater.preflight();
    if (!check.ok) return res.status(409).json({ error: check.error });

    const start = () => {
      // Refused inside runUpdate as well, which is what actually holds if two requests
      // arrive close enough together to both pass the check above.
      if (!updater.runUpdate(check.labels)) {
        return res.status(409).json({ error: 'An update is already running.' });
      }
      return res.json({ message: 'Update started' });
    };

    // On dev builds, a docker-compose.yml from before 1.8.1 names its images `:latest`, and an
    // update would download and restart on the stable release whatever IMAGE_TAG says (a real
    // install did, every time). Its images are made to follow IMAGE_TAG first, the original kept,
    // and the .env files put in step with the channel this server follows.
    if (updater.allowsDevBuilds() && !composeFollowsTag()) {
      if (switching) return res.status(409).json({ error: 'The release channel is being changed. Try again in a moment.' });
      switching = true;
      return updateChannel.syncChannel({ tag: 'dev', labels: check.labels })
        .then(start, (err) => {
          console.error('[update] docker-compose.yml:', err.message);
          res.status(500).json({ error: 'docker-compose.yml could not be set to follow the dev builds, so nothing was updated.' });
        })
        .finally(() => { switching = false; });
    }
    return start();
  });

  /** Whether this server's docker-compose.yml names its CITY_NET images to follow IMAGE_TAG. */
  const composeFollowsTag = () => {
    try { return updateChannel.followsTag(fs.readFileSync(updater.COMPOSE_FILE, 'utf8')); } catch { return true; }
  };

  // --- Release channel: the LOOK FOR DEV BUILDS box (updateChannel.js) ---
  //
  // What the box shows: whether this deployment follows dev builds, and whether the app can
  // switch it. Where it can't (no Docker socket, say), `manual` is the line to set by hand.
  const MANUAL_DEV = 'Set IMAGE_TAG=dev in backend/.env and in the .env beside docker-compose.yml, then run "docker compose pull && docker compose up -d".';
  const MANUAL_BACK = 'Set IMAGE_TAG=latest in backend/.env and in the .env beside docker-compose.yml, run "docker compose down", put the city.db.before-dev-builds-<time>.bak copy back as backend/data/city.db (setting the dev one aside), then run "docker compose pull && docker compose up -d".';
  /** A channel switch under way; going back and switching wait for each other. */
  let switching = false;
  const dbPathNow = () => process.env.DB_PATH || path.resolve(__dirname, '..', 'city.db');
  router.get('/update/channel', authenticate, (req, res) => {
    if (req.user.isTemporary) return res.status(403).json({ error: 'Primary admin only' });
    const check = updater.preflight();
    const devBuild = updater.isDevBuild();
    // On a dev build, the copy GO BACK TO STABLE would put back: its name, read off the data folder.
    let copy = null;
    if (devBuild) {
      try { copy = updateChannel.newestDevCopy(fs.readdirSync(path.dirname(dbPathNow())), path.basename(dbPathNow())); } catch { /* none */ }
    }
    res.json({
      channel: updater.imageTag(),
      dev: updater.allowsDevBuilds(),
      canSwitch: check.ok,
      devBuild,
      ...(devBuild ? { copy } : {}),
      ...(check.ok ? {} : { reason: check.error, manual: MANUAL_DEV }),
    });
  });

  // GO BACK TO STABLE, from a dev build: the copy made when dev builds were turned on put back
  // (the dev database set aside, never deleted), and the stable release started, by a helper that
  // outlives this server (updateChannel.js startRevert). The page waits for the restart.
  router.post('/update/revert', authenticate, (req, res) => {
    if (req.user.isTemporary) return res.status(403).json({ error: 'Primary admin only' });
    if (!updater.isDevBuild()) return res.status(409).json({ error: 'This server is not running a dev build.' });
    if (switching || updater.isRunning()) return res.status(409).json({ error: 'An update is running. Try again when it has finished.' });
    const check = updater.preflight();
    if (!check.ok) return res.status(409).json({ error: check.error, manual: MANUAL_BACK });
    const plan = updateChannel.revertPlan(dbPathNow());
    if (!plan.ok) return res.status(409).json({ error: plan.error, manual: MANUAL_BACK });
    let out = 'ignore';
    try { out = fs.openSync(updater.logPath(), 'a'); } catch { /* the log is a convenience */ }
    const helper = updateChannel.startRevert({ plan, labels: check.labels, dbPath: dbPathNow(), out });
    updater.trackRevert(helper);
    res.json({ copy: plan.copy });
  });

  // Tick or untick it: { dev: true | false }. Turning dev on copies the database first.
  router.put('/update/channel', authenticate, (req, res) => {
    if (req.user.isTemporary) return res.status(403).json({ error: 'Primary admin only' });
    const { dev } = req.body || {};
    if (typeof dev !== 'boolean') return res.status(400).json({ error: 'dev is true or false' });
    // Not while an update is pulling or restarting: it reads the channel as it goes.
    if (switching || updater.isRunning()) return res.status(409).json({ error: 'An update is running. Try again when it has finished.' });
    const check = updater.preflight();
    if (!check.ok) return res.status(409).json({ error: check.error, manual: MANUAL_DEV });
    switching = true;
    updateChannel.switchChannel({
      tag: dev ? 'dev' : 'latest',
      labels: check.labels,
      db,
      dbPath: process.env.DB_PATH || path.resolve(__dirname, '..', 'city.db'),
    }).then(({ channel, backup }) => {
      // The copy's name, not where it is on the host.
      res.json({ channel, dev: channel === 'dev', backup: backup ? path.basename(backup) : null });
    }, (err) => {
      console.error('[update channel]', err.message);
      res.status(500).json({ error: 'The channel could not be changed. Nothing was switched.' });
    }).finally(() => { switching = false; });
  });

  // --- Update progress ---
  // Unauthenticated on purpose: it carries no secrets, and the client needs to keep
  // reading it across the restart that drops its session.
  router.get('/update/status', (req, res) => {
    res.json(updater.getState());
  });

  // --- Chat ---
  router.post('/chat/purge', authenticate, (req, res) => {
    db.run('DELETE FROM chat_logs', (err) => {
      if (err) return res.status(500).json({ error: err.message });
      db.run('DELETE FROM private_messages', (err2) => {
        if (err2) return res.status(500).json({ error: err2.message });
        io.emit('chatHistory', []);
        io.emit('purgePrivateMessages');
        res.json({ message: 'Chat history purged' });
      });
    });
  });

  return router;
};

module.exports.buildUpdateHelperArgs = updater.buildUpdateHelperArgs;
