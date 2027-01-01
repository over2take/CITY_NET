const express = require('express');
const catalogueDb = require('../shops/catalogueDb');
const fs = require('fs');
const path = require('path');
const { uploadsPath } = require('../uploadsRoot');
const crypto = require('crypto');
const multer = require('multer');
const { authenticate, authenticatePlayer, optionalAuthenticate, requireMainAdmin } = require('../middleware/auth');
const { canReadNpcSheets, redactTokenCard } = require('../sheets/npcPrivacy');
const bankAccounts = require('../bank/accounts');
const { ownToken } = require('../sheets/ownToken');
const { npcTokenOf } = require('../tokens/thisTurn');
const { wornBySheet } = require('../sheets/npcConditions');
const { shownWith, without } = require('../sheets/tokenNumbers');
const { publicTokenConditions } = require('../tokens/conditions');
const tokenVitals = require('../tokens/vitals');
const customSystems = require('../systemBuilder/runtime');
const { HAND_KEY, handProblem, handAfter } = require('../systemBuilder/resistances');
const { syncTokenMax } = require('../systemBuilder/tokenMax');
const { defenseRuleOf } = require('../systemBuilder/sheetDefense');
const { syncAllDefense, syncTokenDefense, typeDefense } = require('../tokens/sheetDefense');
const { maxMove, moveNpcMax } = require('../sheets/npcHealth');
const npcFolders = require('../sheets/npcFolders');
const { listNpcs, copyNpcs } = require('../sheets/npcLibrary');
const playerCharacters = require('../sheets/playerCharacters');
const {
  TEMPLATES, DEFAULT_SYSTEM, isValidSystem, isBuiltIn, getLinkedFields, applyDerived, applyDerivedAll, cwnEffectiveAc,
  TOKEN_SOURCES, acColumns, fillTokenFields,
} = require('../sheets/templates');
const sheetImporters = require('../sheets/importers');
const charwn = require('../sheets/charwn');
const pdfTemplate = require('../sheets/pdfTemplate');
const companionFetch = require('../sheets/companionFetch');
const { rateLimit } = require('../middleware/rateLimit');
const { mutateSheet, patchSheet } = require('../sheets/mutate');
const sheetAttack = require('../sheets/attack');
const headshots = require('../sheets/headshots');
const { cleanCrop, cutOf, ringColor } = require('../sheets/portraitCrop');
const { cleanRing, cleanColor } = require('../sheets/tokenRing');
const identity = require('../sheets/identity');
const tokenAccess = require('../tokens/tokenAccess');
const rests = require('../sheets/rests');
const { restsOf } = require('../systemBuilder/rests');
const { recoveryShown, restingOf } = require('../systemBuilder/recovery');
const { jsonTemplate, withImportedPicks } = require('../systemBuilder/sheetImport');
const { HEALTH_BASE_KEY } = require('../systemBuilder/levels');
const { withGmSet } = require('../systemBuilder/creation');
const { withUploadedHealth } = require('../systemBuilder/healthLevels');
const { inventoryAdded } = require('../sheets/inventoryImport');
const { withChanges } = require('../systemBuilder/uniqueLines');

// Admin-facing character sheet routes. Player self-service (open/edit own
// sheet, quick-sheet lookups) goes through socket events, matching how the
// bank works - players in non-secure mode have no REST token.
//
// authenticate alone is not enough here: secure-mode player tokens also pass
// it. Full-sheet access is admin (or elevated temporary admin) only.
/** What is wrong with a patch's resistances BY HAND (8b3c1) in `system`, or null; a built-in game has none. */
const handRowsProblem = (system, patch) => {
  if (!Object.prototype.hasOwnProperty.call(patch, HAND_KEY)) return null;
  const definition = customSystems.definitionOf(system);
  if (!definition) return 'Resistances by hand are for a game made in the builder';
  return handProblem(definition, patch[HAND_KEY]);
};
/**
 * A sheet after the GM's edit, its resistances by hand (checked already) over what it had: a row kept keeps who added it;
 * none left, none kept.
 */
const withHandRows = (before, data) => {
  if (!Object.prototype.hasOwnProperty.call(data, HAND_KEY)) return data;
  const { rows } = handAfter(before[HAND_KEY], data[HAND_KEY]);
  const next = { ...data };
  if (rows.length) next[HAND_KEY] = rows; else delete next[HAND_KEY];
  return next;
};

const requireAdmin = (req, res, next) => {
  const u = req.user;
  const isAdmin = u && (u.role === 'admin' || u.isTemporary);
  if (!isAdmin) return res.status(403).json({ error: 'Admin only' });
  next();
};

/**
 * The ceiling on Companion imports, per caller.
 *
 * Ten in ten minutes. Importing your own character is something you do once, and a couple
 * more if you mistyped the code — so this is generous to a person and useless to a script
 * walking codes. Module scope rather than per-router: the counters have to outlive any
 * one request, and the router is built once anyway.
 */
const COMPANION_LIMIT = 10;
const companionLimit = rateLimit({ limit: COMPANION_LIMIT, windowMs: 10 * 60 * 1000 });

/** A system's name as a file name: lower case, words joined by dashes, "system" when nothing is left. */
const fileSlug = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'system';

module.exports = (db, io) => {
  const router = express.Router();

  const portraitsDir = uploadsPath('portraits');
  if (!fs.existsSync(portraitsDir)) fs.mkdirSync(portraitsDir, { recursive: true });
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });

  /** An uploaded picture kept with the portraits, named by what is in it, so one uploaded twice is there once: its url, or null for another kind of file. */
  const keepPicture = (file) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    if (!['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext)) return null;
    const filename = crypto.createHash('sha256').update(file.buffer).digest('hex') + ext;
    const filepath = path.join(portraitsDir, filename);
    if (!fs.existsSync(filepath)) fs.writeFileSync(filepath, file.buffer);
    return '/uploads/portraits/' + filename;
  };

  const getGameSystem = (cb) => {
    db.get(`SELECT value FROM global_settings WHERE key = 'game_system'`, (err, row) => {
      cb(err, row ? row.value : DEFAULT_SYSTEM);
    });
  };

  // --- Game system setting ---

  // Public: every client needs to know the active system to pick a template
  router.get('/system', (req, res) => {
    getGameSystem((err, system) => {
      if (err) return res.status(500).json({ error: err.message });
      // Built-in systems, then published custom ones (systemBuilder/runtime.js).
      res.json({ system, systems: [...Object.entries(TEMPLATES).map(([id, t]) => ({ id, name: t.name })), ...customSystems.list()] });
    });
  });

  router.put('/system', authenticate, requireAdmin, (req, res) => {
    const { system } = req.body;
    if (!isValidSystem(system)) return res.status(400).json({ error: 'Unknown game system' });
    // Tokens carry each system's health, defense and injuries: the swap and the setting change
    // are one transaction (tokens/vitals.js).
    tokenVitals.switchSystem(db, system, { defaultSystem: DEFAULT_SYSTEM }).then((switched) => {
      /**
       * The uploaded catalogues in memory belong to the system that was running a
       * moment ago. Left alone they would price the new game's shops from the old
       * game's list, so they are swapped before anybody is told the system changed.
       */
      catalogueDb.refresh(db, system, async () => {
        // A defense that is the sheet's, for whatever changed on the sheets while another game was played.
        await syncAllDefense(db, { runtime: customSystems });
        io.emit('gameSystemChanged', { system });
        // Every token's health may have changed with it: have every screen redraw the map.
        // Rhombus-only, so it does not mark the map as having unsaved changes.
        if (switched.switched) io.emit('dataUpdated', { isRhombusOnly: true });
        res.json({ message: 'Game system updated', system });
      });
    }, (err) => {
      console.error('[system switch]', err.message);
      res.status(500).json({ error: 'Could not switch systems; nothing was changed' });
    });
  });

  // --- Admin sheet access ---

  // List all sheets (players and NPCs, every system) for the admin panel
  router.get('/', authenticate, requireAdmin, (req, res) => {
    db.all(
      `SELECT id, username, system, is_npc, npc_label, folder, portrait_url, updated_at
       FROM character_sheets ORDER BY is_npc, username`,
      (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
      }
    );
  });

  // Player's own sheet — used by non-admin players to fetch stats (e.g. SR6 initiative roll).
  router.get('/own', authenticatePlayer, (req, res) => {
    getGameSystem((err, system) => {
      if (err) return res.status(500).json({ error: err.message });
      db.get(
        `SELECT data FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0`,
        [req.user.username, system],
        (err2, row) => {
          if (err2) return res.status(500).json({ error: err2.message });
          if (!row) return res.status(404).json({ error: 'No sheet found' });
          res.json(JSON.parse(row.data || '{}'));
        }
      );
    });
  });

  // Full sheet for one player on the active system (admin view/edit).
  // Linked fields (token HP, bank cash) are overlaid at read time, same as
  // the player's own socket fetch.
  router.get('/user/:username', authenticate, requireAdmin, (req, res) => {
    getGameSystem((err, system) => {
      if (err) return res.status(500).json({ error: err.message });
      db.get(
        `SELECT * FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0`,
        [req.params.username, system],
        (err2, row) => {
          if (err2) return res.status(500).json({ error: err2.message });
          if (!row) return res.status(404).json({ error: 'No sheet for this player on the active system' });
          let data = JSON.parse(row.data || '{}');
          const linked = getLinkedFields(system);
          // The player's token too (8s3d2), for the vitals box in the GM's view of the sheet: the GM's, rounds left and all.
          const done = () => ownToken(db, req.params.username, { rounds: true }, (token) => res.json({ ...row, data, token }));
          const overlayCash = () => {
            if (!Object.values(linked).includes('bank_balance')) return done();
            bankAccounts.get(db, req.params.username, system, (e3, account) => {
              Object.entries(linked).forEach(([fieldId, source]) => {
                if (source === 'bank_balance') data[fieldId] = account ? account.balance : 0;
              });
              done();
            });
          };
          if (!Object.values(linked).some(s => TOKEN_SOURCES.has(s))) return overlayCash();
          db.get(
            `SELECT hp_current, hp_max, hp_temp, melee_ac, ranged_ac FROM locations WHERE shape = 'rhombus' AND owner = ?
             ORDER BY (battle_map_id IS NULL) DESC LIMIT 1`,
            [req.params.username],
            (e2, hpRow) => {
              data = shownWith(customSystems, system, data, hpRow);
              overlayCash();
            }
          );
        }
      );
    });
  });

  // Admin per-field patch of any player's active-system sheet
  router.put('/user/:username', authenticate, requireAdmin, (req, res) => {
    const { fields, picks, upload, sheet } = req.body; // { fieldId: value, ... }, and whether it is an upload, with its picks (7c6)
    if (!fields || typeof fields !== 'object') return res.status(400).json({ error: 'fields object required' });
    getGameSystem((err, system) => {
      if (err) return res.status(500).json({ error: err.message });
      db.get(
        `SELECT id, data FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0`,
        [req.params.username, system],
        (err2, row) => {
          if (err2) return res.status(500).json({ error: err2.message });
          if (!row) return res.status(404).json({ error: 'No sheet for this player on the active system' });
          // Typed on a character the player isn't playing any more (sheets/characterLibrary.js).
          if (sheet !== undefined && sheet !== row.id) return res.status(409).json({ error: 'Another character is being played now' });
          // Linked fields (token HP, cash) live in other systems and are
          // edited through their own windows - never stored in sheet JSON.
          // token_ac is writable: it routes to the player's token.
          const linked = getLinkedFields(system);
          const patch = Object.fromEntries(Object.entries(fields).filter(([k]) => !linked[k]));
          // The GM's own resistances (8b3c1), checked against the game.
          const handWrong = handRowsProblem(system, patch);
          if (handWrong) return res.status(400).json({ error: handWrong });
          const acCols = acColumns(linked, fields);
          const routeAc = (done) => {
            if (!acCols) return done();
            // The sheet's own (2026-12-28): the GM's typing kept as a difference, the token following.
            if (defenseRuleOf(customSystems.definitionOf(system))) {
              return db.get("SELECT id FROM locations WHERE shape = 'rhombus' AND owner = ? LIMIT 1", [req.params.username], (e2, mine) => (e2 || !mine ? done()
                : typeDefense(db, { io, runtime: customSystems, tokenId: mine.id, to: { melee: acCols.values[0], ranged: null } }).then(() => done(), () => done())));
            }
            db.run(
              `UPDATE locations SET ${acCols.sets} WHERE shape = 'rhombus' AND owner = ?`,
              [...acCols.values, req.params.username],
              () => { io.emit('dataUpdated', { isRhombusOnly: true }); done(); }
            );
          };
          // Through the queue. This is the GM editing a player's sheet, which is the
          // pairing most likely to collide with that player editing it themselves.
          mutateSheet(
            db,
            row.id,
            (current) => {
              const next = withHandRows(current, { ...current, ...patch });
              applyDerivedAll(system, next, Object.keys(patch));
              const definition = customSystems.definitionOf(system);
              // The GM changing a line from its item (G5a): noted as theirs.
              if (!upload && patch.inventory !== undefined) next.inventory = withChanges(definition, current.inventory, patch.inventory, { by: req.user.username, gm: true });
              // The GM typing over a stat a new character's step sets (9d2a fix): theirs, and the step counts it done.
              if (definition && !upload) Object.assign(next, withGmSet(definition, next, Object.keys(patch).filter((k) => current[k] !== patch[k])));
              if (!definition || !upload) return next;
              // As a player's upload is (sockets/index.js): their picks whole, and adding to the inventory.
              if (current.inventory !== undefined) next.inventory = inventoryAdded(current.inventory, patch.inventory);
              const picked = withImportedPicks(definition, next, picks, { whole: true });
              // Its maximum the base for the levels it has, where health is per level (7d7c).
              const health = withUploadedHealth(definition, picked, fields[HEALTH_BASE_KEY]);
              applyDerived(system, health);
              return health;
            },
            (err3, data) => {
              if (err3) return res.status(500).json({ error: err3.message });
              // Armor fields drive the token AC when set (overrides a direct
              // ac patch - armor is authoritative while equipped).
              const effAc = system === 'cities_without_number' ? cwnEffectiveAc(data) : null;
              const pushAc = effAc !== null
                ? (done) => db.run(
                    `UPDATE locations SET melee_ac = ?, ranged_ac = ? WHERE shape = 'rhombus' AND owner = ?`,
                    [effAc.melee, effAc.ranged, req.params.username],
                    () => { io.emit('dataUpdated', { isRhombusOnly: true }); done(); }
                  )
                : routeAc;
              // Sheet name/description are the source of truth for the
              // player's token label - mirror them onto their rhombus
              if (Object.keys(patch).some((k) => k === identity.nameField(system) || k === 'description')) {
                identity.syncToken(db, system, req.params.username, (changed) => {
                  if (changed) io.emit('dataUpdated', { isRhombusOnly: true });
                });
              }
              // A custom system's feature may read what changed and move the token's maximum (7a5a3).
              pushAc(() => syncTokenMax(db, system, req.params.username, (moved) => {
                if (moved) io.emit('dataUpdated', { isRhombusOnly: true });
                io.emit('sheetUpdated', { username: req.params.username, system });
                res.json({ message: 'Sheet updated' });
              }));
            }
          );
        }
      );
    });
  });

  // --- Sheet import ---

  // The blank form the upload above expects.
  //
  // Without it, "upload a fillable PDF" meant finding one whose field names happened to
  // match our aliases. This is that PDF, generated from a layout the round-trip test walks
  // through the importer — so what comes back out is what went in.
  //
  // Unauthenticated like the preview: it is a blank form with nobody's data in it.
  // A custom system's is made from its own published sheet (4h2b), while it has SHEET IMPORT on.
  router.get('/import/template.pdf', (req, res) => {
    getGameSystem(async (err, system) => {
      if (err) return res.status(500).json({ error: err.message });
      const definition = customSystems.definitionOf(system);
      const custom = !!definition && customSystems.partIn(system, 'sheet_import');
      if (!pdfTemplate.hasTemplate(system) && !custom) {
        return res.status(400).json({ error: `No import form for ${system} yet` });
      }
      try {
        const { version } = customSystems.list().find((s) => s.id === system) || {};
        const pdf = custom ? await pdfTemplate.buildCustomTemplate(definition, { version }) : await pdfTemplate.buildTemplate(system);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="citynet-${custom ? fileSlug(definition.name) : system}-import.pdf"`);
        res.send(pdf);
      } catch (e) {
        res.status(500).json({ error: 'Could not build the form' });
      }
    });
  });

  // A custom system's JSON template (4h2a; approved mockup docs/mockups/sheet-import.html): its
  // sheet's fields by id, empty, a HELP line for each and instructions, for a player to fill in
  // and upload in IMPORT. Made from the running system's published sheet, so it asks for exactly
  // what the importer reads. Open, like the blank PDF: it holds nobody's data.
  router.get('/import/template.json', (req, res) => {
    getGameSystem((err, system) => {
      if (err) return res.status(500).json({ error: err.message });
      const definition = customSystems.definitionOf(system);
      if (!definition || !customSystems.partIn(system, 'sheet_import')) {
        return res.status(400).json({ error: `No JSON template for ${system}` });
      }
      const { version } = customSystems.list().find((s) => s.id === system) || {};
      const template = jsonTemplate(definition, { version });
      res.setHeader('Content-Disposition', `attachment; filename="citynet-${fileSlug(template.system)}-import.json"`);
      res.type('application/json').send(JSON.stringify(template, null, 2));
    });
  });
  // Stage-1+2 preview: extract candidates from a fillable PDF, JSON paste, or
  // raw text, and map them onto the active system's fields. No auth needed -
  // it only transforms what the caller sends; applying is where identity is
  // enforced (socket for players, admin PUTs for admins).
  router.post('/import/preview', upload.single('pdf'), (req, res) => {
    getGameSystem(async (err, system) => {
      if (err) return res.status(500).json({ error: err.message });
      const importer = sheetImporters.getImporter(system);
      if (!importer) return res.status(400).json({ error: `No importer for ${system} yet` });
      try {
        let raw = null;
        let source = null;
        if (req.file) {
          raw = await sheetImporters.extractPdfFields(req.file.buffer);
          source = 'pdf-form';
          if (!raw) return res.status(422).json({ error: 'PDF has no fillable form fields. Copy the character text and paste it instead.' });
        } else if (req.body && req.body.json) {
          const parsed = typeof req.body.json === 'string' ? JSON.parse(req.body.json) : req.body.json;
          // A Characters Without Number export is a Foundry actor with their own block
          // inside it, so it is flattened into the same candidates a filled-in form
          // produces and mapped by the ordinary importer - see sheets/charwn.js.
          if (charwn.isCharwnExport(parsed)) {
            raw = charwn.toCandidates(parsed);
            source = 'charwn';
          } else {
            raw = parsed;
            source = 'json';
          }
        } else if (req.body && req.body.text) {
          raw = importer.parseText(String(req.body.text));
          source = 'text';
        } else {
          return res.status(400).json({ error: 'Send a PDF file, json, or text' });
        }
        // A custom system's importer also says what it left and why (workedOut, gmOnly, notAChoice).
        res.json({ system, source, ...importer.mapFields(raw) });
      } catch (e) {
        res.status(422).json({ error: `Could not read input: ${e.message}` });
      }
    });
  });

  // A Cyberpunk RED Companion character, by its six-digit code.
  //
  // A third source for the same preview the PDF and the paste box feed, so nothing is
  // written here either — the player looks at what came back and then applies it.
  //
  // Server-side rather than from the browser: it avoids CORS, and it keeps the player's
  // address out of a request to a third party they did not choose to contact. One code is
  // one pair of requests, and a bad code is refused before any of it leaves the building.
  //
  // Rate limited, and anonymous on purpose. This is the only open route that spends our
  // outbound requests on a caller's say-so, which makes it two things without a limit: a
  // way to point our address at someone else's service as fast as you can ask, and an
  // oracle for walking a six-character keyspace to read back other people's characters.
  // Requiring a token would close both and take the feature away from open installs,
  // where players have none — so the ceiling is on the rate instead of on who may knock.
  router.post('/import/companion', companionLimit, (req, res) => {
    getGameSystem(async (err, system) => {
      if (err) return res.status(500).json({ error: err.message });
      // The Companion is a Cyberpunk tool. Offering it under another system would be a
      // button that could only ever fail.
      if (system !== 'cyberpunk_red') {
        return res.status(400).json({ error: 'Companion codes are Cyberpunk RED only' });
      }
      const importer = sheetImporters.getImporter(system);
      if (!importer) return res.status(400).json({ error: `No importer for ${system} yet` });

      const result = await companionFetch.fetchCharacter(req.body && req.body.code);
      if (result.error) {
        // 400 for a code the player can fix, 502 for their service failing us.
        const theirFault = ['TIMEOUT', 'UNREACHABLE', 'SERVICE_ERROR', 'BAD_RESPONSE'].includes(result.error);
        return res.status(theirFault ? 502 : 400).json({
          error: companionFetch.REASONS[result.error] || 'Could not read that code',
          reason: result.error,
        });
      }

      const { mapped, unmapped, skipped } = importer.mapFields(result.candidates);
      res.json({
        system,
        source: 'companion',
        mapped,
        unmapped,
        skipped,
        // What the export could not give up — vehicle stats, weapon damage, an older
        // format's stats. Shown beside the preview so nobody reads a gap as a failure.
        missing: result.missing,
        // Rows rather than fields, so they travel beside `mapped` rather than in it —
        // `mapFields` maps names to sheet fields and cyberware is a list under one.
        cyberware: result.cyberware || [],
        exportVersion: result.version,
      });
    });
  });

  // --- NPC library (admin-only) ---

  /** A route answered by `work(req, system)`, a promise, for the game running; what it throws said, with its `status`. */
  const inGame = (work) => (req, res) => getGameSystem((err, system) => {
    if (err) return res.status(500).json({ error: err.message });
    return work(req, system).then((done) => res.json(done), (e) => res.status(e.status || 500).json({ error: e.message }));
  });

  // List all NPC sheets for the current game system, grouped by folder
  // The library's list. Its label is the sheet's own Name where the label is still the one GENERATE_SHEET gave an unnamed
  // token ("Token #13698": the user, 2026-11-24, "why is the token still Token #"); and the HP a token PLACEd for it
  // starts with: a token already using it, else what the sheet holds. And how many tokens on the map use it (2026-12-22).
  router.get('/npcs', authenticate, requireAdmin, inGame((req, system) => listNpcs(db, system)));

  // The library's folders (2026-12-22, sheets/npcFolders.js), of the game running: listed, made, renamed, ordered, deleted, and NPCs
  // moved into them. Each answers with what puts it back, for UNDO.
  router.get('/npc-folders', authenticate, requireAdmin, inGame((req, system) => npcFolders.listFolders(db, system)));
  router.post('/npc-folders', authenticate, requireAdmin, inGame((req, system) => npcFolders.makeFolder(db, system, req.body || {})));
  // Before /:id, which would take "order" for one.
  router.put('/npc-folders/order', authenticate, requireAdmin, inGame((req, system) => npcFolders.orderFolders(db, system, req.body?.ids)));
  router.put('/npc-folders/:id', authenticate, requireAdmin, inGame((req, system) => npcFolders.renameFolder(db, system, req.params.id, req.body?.name)));
  router.delete('/npc-folders/:id', authenticate, requireAdmin, inGame((req, system) => npcFolders.deleteFolder(db, system, req.params.id)));
  router.post('/npcs/move', authenticate, requireAdmin, inGame((req, system) => npcFolders.moveNpcs(db, system, req.body?.moves)));
  // The headers inside a folder.
  router.post('/npc-folders/:id/headers', authenticate, requireAdmin, inGame((req, system) => npcFolders.makeHeader(db, system, req.params.id, req.body || {})));
  router.put('/npc-folders/:id/headers', authenticate, requireAdmin, inGame((req, system) => npcFolders.orderHeaders(db, system, req.params.id, req.body?.ids)));
  router.put('/npc-headers/:id', authenticate, requireAdmin, inGame((req, system) => npcFolders.renameHeader(db, system, req.params.id, req.body?.name)));
  router.delete('/npc-headers/:id', authenticate, requireAdmin, inGame((req, system) => npcFolders.deleteHeader(db, system, req.params.id)));
  // COPY, beside each or into a folder.
  const placeIn = (body) => ({ folder: body?.folder || null, header_id: Number.isInteger(body?.header_id) ? body.header_id : null });
  router.post('/npcs/copy', authenticate, requireAdmin, inGame((req, system) => copyNpcs(db, system, req.body?.ids,
    req.body?.folder === undefined ? null : placeIn(req.body), req.user.username)));

  // The library's PLAYER CHARACTERS (2026-12-22, sheets/playerCharacters.js): every player's, played or put away. PLAY is the
  // socket's (sockets/characterLibrary.js).
  router.get('/characters', authenticate, requireMainAdmin, inGame((req, system) => playerCharacters.listPlayerCharacters(db, system)));
  router.get('/characters/:id', authenticate, requireMainAdmin, inGame((req, system) => playerCharacters.readPutAway(db, system, req.params.id)));
  router.post('/characters/to-npc', authenticate, requireMainAdmin, inGame((req, system) => playerCharacters.turnIntoNpcs(db, system, req.body?.ids, placeIn(req.body), req.user.username)));
  router.post('/characters/:id/back', authenticate, requireMainAdmin, inGame((req, system) => playerCharacters.bringBack(db, io, system, req.params.id)));
  router.delete('/characters/:id', authenticate, requireMainAdmin, inGame((req, system) => playerCharacters.removeCharacter(db, io, system, req.params.id)));

  // Get full NPC sheet data (for editing). Like player sheets, HP is a
  // linked field: when the sheet is attached to a token, the token's HP is
  // overlaid at read time (the token it was opened from if the sheet is on several, else its first).
  /** An NPC's sheet changed: the open window of every token it is on told. */
  const tellItsTokens = (npcId) => db.all('SELECT location_id FROM npc_sheet_links WHERE sheet_id = ?', [npcId], (e, links) => {
    for (const link of e ? [] : links) io.emit('npcLinkChanged', { location_id: link.location_id, sheet_id: Number(npcId) });
  });
  /** How a token looks is on its sheet (its face, SHADOW, ring and color): everyone's tokens read again. */
  const tokensLookOther = () => io.emit('dataUpdated', { isRhombusOnly: true });
  /**
   * An NPC sheet row as sent: its data, with the values that live on the token it was opened from (`locationId`) filled in, and that
   * token's conditions, which ACTIONS says the stops of (2026-12-22), as everyone sees them on the map.
   */
  const sendNpcSheet = async (res, row, locationId) => {
    const token = await npcTokenOf(db, row.id, locationId);
    const conditions = token ? publicTokenConditions(token.conditions) : null;
    const data = JSON.parse(row.data || '{}');
    const linked = getLinkedFields(row.system);
    // Its numbers as that token's conditions leave them, never stored (sheets/npcConditions.js).
    const worn = await wornBySheet(db, { runtime: customSystems, system: row.system, sheetId: row.id, locationId });
    const seen = without(worn.wear(data));
    if (token && Object.values(linked).some(s => TOKEN_SOURCES.has(s))) fillTokenFields(linked, token, seen);
    res.json({ ...row, data: seen, conditions });
  };

  router.get('/npcs/:id', authenticate, requireAdmin, (req, res) => {
    db.get(
      `SELECT * FROM character_sheets WHERE id = ? AND is_npc = 1`,
      [req.params.id],
      (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!row) return res.status(404).json({ error: 'NPC not found' });
        sendNpcSheet(res, row, req.query.location_id);
      }
    );
  });

  /**
   * The sheet behind a friendly NPC, read-only, for the player the GM gave it to (4b5b2; asked
   * for by the user 2026-10-07): its sheet as the GM's window draws it, the token's HP and armor
   * filled in, for the running system. Only a signed-in player named in the token's grant, or the
   * GM and editors; never an enemy (tokens/tokenAccess.js controls). Nothing here writes.
   */
  router.get('/npcs/controlled/:location_id', authenticatePlayer, (req, res) => {
    db.get(`SELECT id, shape, owner, controllers FROM locations WHERE id = ?`, [req.params.location_id], (err, loc) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!loc) return res.status(404).json({ error: 'Not found' });
      const allowed = canReadNpcSheets(req.user) || tokenAccess.controls(loc, req.user.username);
      if (!allowed) return res.status(403).json({ error: 'Only the GM, or a player the GM gave this NPC to' });
      getGameSystem((e2, system) => {
        if (e2) return res.status(500).json({ error: e2.message });
        db.get(
          `SELECT cs.* FROM npc_sheet_links l JOIN character_sheets cs ON cs.id = l.sheet_id
           WHERE l.location_id = ? AND cs.is_npc = 1 AND cs.system = ?`,
          [loc.id, system],
          (e3, row) => {
            if (e3) return res.status(500).json({ error: e3.message });
            if (!row) return res.status(404).json({ error: 'This NPC has no sheet yet' });
            sendNpcSheet(res, row, loc.id);
          }
        );
      });
    });
  });

  // Create a new NPC sheet
  router.post('/npcs', authenticate, requireAdmin, (req, res) => {
    const { npc_label, folder, data, header_id: header } = req.body;
    if (!npc_label) return res.status(400).json({ error: 'npc_label required' });
    getGameSystem((err, system) => {
      if (err) return res.status(500).json({ error: err.message });
      // A custom system's formulas, and where its stress or sanity starts, worked out at once and not only at the first change.
      const made = { ...(data || {}) };
      if (!isBuiltIn(system)) applyDerived(system, made, null);
      db.run(
        `INSERT INTO character_sheets (username, system, data, is_npc, npc_label, folder, header_id)
         VALUES (?, ?, ?, 1, ?, ?, ?)`,
        [req.user.username, system, JSON.stringify(made), npc_label, folder || null, Number.isInteger(header) ? header : null],
        function (err2) {
          if (err2) return res.status(500).json({ error: err2.message });
          res.json({ id: this.lastID, npc_label, folder: folder || null, system });
        }
      );
    });
  });

  // Patch NPC sheet data / metadata. A sheet on several tokens (2026-12-22): an AC typed, its name and its description go to the token it was
  // opened from (`?location_id`), else its first; the AC of armor worn on it to them all, as they share it.
  router.put('/npcs/:id', authenticate, requireAdmin, (req, res) => {
    db.get(`SELECT id, data, system FROM character_sheets WHERE id = ? AND is_npc = 1`, [req.params.id], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row) return res.status(404).json({ error: 'NPC not found' });
      const { fields, npc_label, folder } = req.body;
      // Linked fields (token HP) live on the location - never store them in
      // the sheet's JSON, same rule as player sheets. token_ac is writable:
      // it routes to the linked token when the sheet is attached to one.
      let cleanFields = fields;
      let acCols;
      let acOfAll = false;
      if (fields) {
        const linked = getLinkedFields(row.system);
        cleanFields = Object.fromEntries(Object.entries(fields).filter(([k]) => !linked[k]));
        acCols = acColumns(linked, fields);
        // The GM's own resistances (8b3c1), checked against the NPC's game.
        const handWrong = handRowsProblem(row.system, cleanFields);
        if (handWrong) return res.status(400).json({ error: handWrong });
      }
      const routeAc = (done) => {
        if (!acCols) return done();
        const write = (where, id) => db.run(`UPDATE locations SET ${acCols.sets} WHERE ${where}`, [...acCols.values, id],
          function () { if (this && this.changes > 0) io.emit('dataUpdated', { isRhombusOnly: true }); done(); });
        if (acOfAll) return write('id IN (SELECT location_id FROM npc_sheet_links WHERE sheet_id = ?)', row.id);
        npcTokenOf(db, row.id, req.query.location_id).then(async (token) => {
          if (!token) return done();
          // Its sheet's own (2026-12-28): the difference kept, where the game's defense is the sheet's.
          const kept = await typeDefense(db, { io, runtime: customSystems, tokenId: token.id, to: { melee: acCols.values[0], ranged: null } }).catch(() => null);
          return kept ? done() : write('id = ?', token.id);
        });
      };
      // Through the sheet's write queue (2026-12-15), as everything done on an NPC's sheet now is: a box typed as the GM casts or
      // wears on it loses neither. What it changes of max health moves its tokens' (sheets/npcHealth.js).
      const definition = customSystems.definitionOf(row.system);
      let by = 0;
      const writeFields = (done) => (!cleanFields ? done(null, null) : mutateSheet(db, row.id, (stored) => {
        const merged = withHandRows(stored, { ...stored, ...cleanFields });
        // An NPC's line changed from its item (G5a): the GM's.
        if (cleanFields.inventory !== undefined) merged.inventory = withChanges(definition, stored.inventory, cleanFields.inventory, { by: req.user.username, gm: true });
        applyDerivedAll(row.system, merged, Object.keys(cleanFields));
        if (definition) by = maxMove(definition, stored, merged);
        return merged;
      }, done));
      const moveHealth = (done) => (!by ? done() : db.get("SELECT value FROM global_settings WHERE key = 'game_system'", [], (e, game) => (e || !game || game.value !== row.system ? done()
        : moveNpcMax(db, row.id, by, (moved) => { if (moved) io.emit('dataUpdated', { isRhombusOnly: true }); done(); }))));
      writeFields((wErr, mergedData) => {
        if (wErr) return res.status(500).json({ error: wErr.message });
        // Armor fields drive the linked token's AC when set
        if (mergedData && row.system === 'cities_without_number') {
          const effAc = cwnEffectiveAc(mergedData);
          if (effAc !== null) {
            acCols = { sets: 'melee_ac = ?, ranged_ac = ?', values: [effAc.melee, effAc.ranged] };
            acOfAll = true;
          }
        }
        const sets = ['updated_at = CURRENT_TIMESTAMP'];
        const params = [];
        if (npc_label !== undefined) { sets.push('npc_label = ?'); params.push(npc_label); }
        if (folder !== undefined) { sets.push('folder = ?'); params.push(folder || null); }
        params.push(req.params.id);
        db.run(`UPDATE character_sheets SET ${sets.join(', ')} WHERE id = ?`, params, (err2) => {
          if (err2) return res.status(500).json({ error: err2.message });
          // Open token info windows refetch link data (name, description,
          // portrait shadow) when the sheet behind a linked token changes
          tellItsTokens(row.id);
          if (cleanFields && 'portrait_shadow_filter' in cleanFields) tokensLookOther();
          npcTokenOf(db, row.id, req.query.location_id).then((token) => {
            if (token) {
              // Mirror name/description back to the linked token so the map
              // label and info panel stay in sync with the sheet.
              if (cleanFields) {
                const locCols = [];
                const locVals = [];
                if ('name' in cleanFields) { locCols.push('name = ?'); locVals.push(cleanFields.name); }
                if ('description' in cleanFields) { locCols.push('description = ?'); locVals.push(cleanFields.description); }
                if (locCols.length > 0) {
                  locVals.push(token.id);
                  db.run(`UPDATE locations SET ${locCols.join(', ')} WHERE id = ?`, locVals,
                    () => io.emit('dataUpdated', { isRhombusOnly: true }));
                }
              }
            }
          });
          moveHealth(() => routeAc(() => res.json({ message: 'NPC updated' })));
        });
      });
    });
  });

  // Delete NPC sheet, and its tokens' links to it (2026-12-07: they were left pointing at nothing, as the server never
  // turns SQLite's foreign keys on and ON DELETE CASCADE never runs). Its tokens stay on the map, unlinked.
  router.delete('/npcs/:id', authenticate, requireAdmin, (req, res) => {
    db.run(`DELETE FROM character_sheets WHERE id = ? AND is_npc = 1`, [req.params.id], function (err) {
      if (err) return res.status(500).json({ error: err.message });
      if (this.changes === 0) return res.status(404).json({ error: 'NPC not found' });
      db.run('DELETE FROM npc_sheet_links WHERE sheet_id = ?', [req.params.id], (linkErr) => {
        if (linkErr) return res.status(500).json({ error: linkErr.message });
        tokensLookOther();
        res.json({ message: 'NPC deleted' });
      });
    });
  });

  // Public: name, description + portrait for enemy/friendly tokens so players
  // see who it is without exposing the full sheet (stats, etc). Admin can
  // still build mystery manually by leaving a token unlinked or unnamed. A silhouetted face
  // is withheld here rather than darkened on the player's screen (sheets/npcPrivacy.js).
  router.get('/npcs/link-public/:location_id', optionalAuthenticate, (req, res) => {
    db.get(
      `SELECT cs.portrait_url, cs.portrait_crop, json_extract(cs.data, '$.name') AS sheet_name,
              json_extract(cs.data, '$.description') AS sheet_description,
              json_extract(cs.data, '$.portrait_shadow_filter') AS portrait_shadow_filter
       FROM npc_sheet_links l
       JOIN character_sheets cs ON cs.id = l.sheet_id
       JOIN locations loc ON loc.id = l.location_id
       WHERE l.location_id = ? AND loc.shape IN ('friendly_rhombus', 'enemy_rhombus')`,
      [req.params.location_id],
      (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(redactTokenCard(row, canReadNpcSheets(req.user)) || {});
      }
    );
  });

  // Public: the SR6 Stun track for the sheet backing a token (player sheet
  // by owner, or the linked NPC sheet). Drives the STUN bar in the health
  // review window. Two numbers only - no other sheet data leaks.
  router.get('/stun/:location_id', (req, res) => {
    getGameSystem((err, system) => {
      if (err) return res.status(500).json({ error: err.message });
      if (system !== 'shadowrun_6e') return res.json({});
      db.get(`SELECT id, shape, owner FROM locations WHERE id = ?`, [req.params.location_id], (err2, loc) => {
        if (err2 || !loc) return res.json({});
        const send = (row) => {
          if (!row) return res.json({});
          let data;
          try { data = JSON.parse(row.data || '{}'); } catch { return res.json({}); }
          res.json({
            stun_current: Number(data.stun_current) || 0,
            stun_monitor: Number(data.stun_monitor) || 0,
          });
        };
        if (loc.shape === 'rhombus' && loc.owner) {
          db.get(`SELECT data FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0`,
            [loc.owner, system], (e3, row) => send(e3 ? null : row));
        } else {
          db.get(`SELECT cs.data FROM npc_sheet_links l JOIN character_sheets cs ON cs.id = l.sheet_id WHERE l.location_id = ?`,
            [loc.id], (e3, row) => send(e3 ? null : row));
        }
      });
    });
  });

  // Which NPC sheet (if any) is linked to a token - drives the token menu's
  // GENERATE_SHEET vs OPEN_SHEET button
  router.get('/npcs/link/:location_id', authenticate, requireAdmin, (req, res) => {
    db.get(
      `SELECT cs.id AS sheet_id, cs.system, cs.npc_label, cs.portrait_url, cs.portrait_crop,
              json_extract(cs.data, '$.name') AS sheet_name,
              json_extract(cs.data, '$.description') AS sheet_description,
              json_extract(cs.data, '$.portrait_shadow_filter') AS portrait_shadow_filter
       FROM npc_sheet_links l
       JOIN character_sheets cs ON cs.id = l.sheet_id WHERE l.location_id = ?`,
      [req.params.location_id],
      (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(row || { sheet_id: null });
      }
    );
  });

  // Attach NPC sheet to a token (location). Under CP:R the sheet also stamps
  // the token's melee DV (6 + DEX + Evasion) - a starting value the GM can
  // override any time via EDIT_DV.
  router.post('/npcs/:id/link', authenticate, requireAdmin, (req, res) => {
    const { location_id } = req.body;
    if (!location_id) return res.status(400).json({ error: 'location_id required' });
    db.get(`SELECT id, system, data FROM character_sheets WHERE id = ? AND is_npc = 1`, [req.params.id], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!row) return res.status(404).json({ error: 'NPC not found' });
      db.run(
        `INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)
         ON CONFLICT(location_id) DO UPDATE SET sheet_id = excluded.sheet_id`,
        [location_id, req.params.id],
        (err2) => {
          if (err2) return res.status(500).json({ error: err2.message });
          const finish = () => {
            io.emit('npcLinkChanged', { location_id, sheet_id: Number(req.params.id) });
            tokensLookOther();
            res.json({ message: 'Linked' });
          };
          // Its defense is its sheet's from here, where the game says so.
          if (row.system !== 'cyberpunk_red') return void syncTokenDefense(db, { io, runtime: customSystems, tokenId: location_id }).then(finish);
          let data;
          try { data = JSON.parse(row.data || '{}'); } catch { return finish(); }
          db.get(`SELECT value FROM global_settings WHERE key = 'melee_dv_take10'`, (sErr, sRow) => {
            db.run(
              `UPDATE locations SET melee_ac = ? WHERE id = ?`,
              [sheetAttack.staticMeleeDv(data, !sErr && sRow?.value === '1'), location_id],
              finish
            );
          });
        }
      );
    });
  });

  // Detach NPC sheet from a token
  router.delete('/npcs/:id/link/:location_id', authenticate, requireAdmin, (req, res) => {
    db.run(
      `DELETE FROM npc_sheet_links WHERE sheet_id = ? AND location_id = ?`,
      [req.params.id, req.params.location_id],
      (err) => {
        if (err) return res.status(500).json({ error: err.message });
        io.emit('npcLinkChanged', { location_id: Number(req.params.location_id), sheet_id: null });
        tokensLookOther();
        res.json({ message: 'Unlinked' });
      }
    );
  });

  /** An NPC's picture changed (2026-12-18, an upload too, not only a stock headshot): its open token window, the token list and the NPC library told. */
  const npcPictureChanged = (npcId) => {
    tellItsTokens(npcId);
    io.emit('dataUpdated', {});
    io.emit('npcPictureChanged', {});
  };

  // The picture behind a character's card in MY_CHARACTERS.EXE (Phase 9, 2026-12-22), one being played or put away: its own player's to
  // set and take off, or for the GM anyone's. `?character=` its id.
  const backdropOn = (req, res, url) => {
    const id = Number(req.query.character);
    const any = req.user.role === 'admin' || req.user.isTemporary ? 1 : 0;
    const set = (table, cb) => db.run(`UPDATE ${table} SET backdrop_url = ? WHERE id = ? AND (username = ? OR ?)${table === 'character_sheets' ? ' AND is_npc = 0' : ''}`,
      [url, id, req.user.username, any], function (e) { cb(e, this && this.changes); });
    set('character_sheets', (e, played) => (e || played ? done(e, played) : set('put_away_characters', done)));
    function done(e, changed) {
      if (e) return res.status(500).json({ error: e.message });
      if (!changed) return res.status(404).json({ error: 'No such character' });
      return res.json({ backdrop_url: url });
    }
  };
  router.post('/backdrop', authenticatePlayer, upload.single('backdrop'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'A picture is needed' });
    const url = keepPicture(req.file);
    return url ? backdropOn(req, res, url) : res.status(400).json({ error: 'Unsupported image format' });
  });
  router.delete('/backdrop', authenticatePlayer, (req, res) => backdropOn(req, res, null));

  // Portrait upload — player uploads their own portrait; admin can upload
  // for any username via ?username= query param.
  router.post('/portrait', authenticatePlayer, upload.single('portrait'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'portrait file required' });
    const portrait_url = keepPicture(req.file);
    if (!portrait_url) return res.status(400).json({ error: 'Unsupported image format' });

    // Determine whose sheet to update
    const u = req.user;
    const isAdmin = u && (u.role === 'admin' || u.isTemporary);

    // Admin can target an NPC sheet directly by id
    if (isAdmin && req.query.npc_id) {
      return db.run(
        `UPDATE character_sheets SET portrait_url = ?, portrait_crop = NULL WHERE id = ? AND is_npc = 1`,
        [portrait_url, req.query.npc_id],
        function (err2) {
          if (err2) return res.status(500).json({ error: err2.message });
          if (this.changes === 0) return res.status(404).json({ error: 'NPC not found' });
          npcPictureChanged(req.query.npc_id);
          res.json({ portrait_url });
        }
      );
    }

    const targetUsername = isAdmin && req.query.username ? req.query.username : u.username;
    if (!targetUsername) return res.status(400).json({ error: 'Cannot determine target username' });

    getGameSystem((err, system) => {
      if (err) return res.status(500).json({ error: err.message });
      db.run(
        `UPDATE character_sheets SET portrait_url = ?, portrait_crop = NULL WHERE username = ? AND system = ? AND is_npc = 0`,
        [portrait_url, targetUsername, system],
        (err2) => {
          if (err2) return res.status(500).json({ error: err2.message });
          io.emit('sheetUpdated', { username: targetUsername });
          // ID.EXE draws it from the token list (2026-12-18: a new picture never reached it): read again.
          io.emit('dataUpdated', {});
          res.json({ portrait_url });
        }
      );
    });
  });

  // CROP.EXE (2026-12-27): where the face is in their picture, for the tracker, the cards and the photo tokens. A player's own; for the GM
  // anyone's, ?username= or ?npc_id=, as for the picture itself. A new picture starts with none.
  const pictured = (req, res, then) => theirs(req, res, (row) => (row && row.portrait_url ? then(row) : res.status(404).json({ error: 'THEY HAVE NO PICTURE' })));
  const theirs = (req, res, then) => {
    const isAdmin = req.user.role === 'admin' || req.user.isTemporary;
    const found = (err, row) => (err ? res.status(500).json({ error: err.message }) : then(row));
    const columns = 'id, username, is_npc, portrait_url, portrait_crop, token_ring, token_color';
    if (isAdmin && req.query.npc_id) return db.get(`SELECT ${columns} FROM character_sheets WHERE id = ? AND is_npc = 1`, [req.query.npc_id], found);
    return getGameSystem((err, system) => (err ? found(err) : db.get(`SELECT ${columns} FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0`,
      [isAdmin && req.query.username ? req.query.username : req.user.username, system], found)));
  };
  router.get('/portrait-crop', authenticatePlayer, (req, res) => pictured(req, res, (row) => {
    const token = row.is_npc
      ? ['SELECT l.shape, l.color FROM npc_sheet_links k JOIN locations l ON l.id = k.location_id WHERE k.sheet_id = ? ORDER BY l.id LIMIT 1', row.id]
      : ["SELECT shape, color FROM locations WHERE shape = 'rhombus' AND owner = ? ORDER BY (battle_map_id IS NULL) DESC, id LIMIT 1", row.username];
    db.get(token[0], [token[1]], (err, on) => (err ? res.status(500).json({ error: err.message })
      : res.json({ portrait_url: row.portrait_url, portrait_crop: row.portrait_crop || null, ring: row.token_ring || null, color: ringColor(on, row.token_color) })));
  }));
  // The crop, `of` the picture it was made on, and either a new `cut`-out file or `keep_cut` for the one it had.
  router.put('/portrait-crop', authenticatePlayer, upload.single('cut'), (req, res) => {
    const crop = cleanCrop(req.body && req.body.crop);
    if (!crop) return res.status(400).json({ error: 'crop is needed' });
    if (req.file && path.extname(req.file.originalname).toLowerCase() !== '.png') return res.status(400).json({ error: 'Unsupported image format' });
    return pictured(req, res, (row) => {
      if (req.body.of !== row.portrait_url) return res.status(409).json({ error: 'THE PICTURE HAS CHANGED SINCE. OPEN CROP AGAIN' });
      const cut = req.file ? keepPicture(req.file) : req.body.keep_cut ? cutOf(row.portrait_crop) : null;
      const kept = JSON.stringify(cut ? { ...crop, cut } : crop);
      return db.run('UPDATE character_sheets SET portrait_crop = ? WHERE id = ? AND portrait_url = ?', [kept, row.id, row.portrait_url], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        if (row.is_npc) npcPictureChanged(row.id);
        else { io.emit('sheetUpdated', { username: row.username }); io.emit('dataUpdated', {}); }
        return res.json({ portrait_crop: kept });
      });
    });
  });

  // The ring of their photo token (sheets/tokenRing.js): each player's own character's, and for the GM anyone's, ?username= or ?npc_id=.
  router.get('/token-ring', authenticatePlayer, (req, res) => theirs(req, res, (row) => res.json({ ring: (row && row.token_ring) || null })));
  router.put('/token-ring', authenticatePlayer, (req, res) => {
    const ring = cleanRing(req.body && req.body.ring);
    if (!ring) return res.status(400).json({ error: 'ring is needed' });
    return theirs(req, res, (row) => (!row ? res.status(404).json({ error: req.query.npc_id ? 'NPC not found' : 'OPEN YOUR CHARACTER SHEET ONCE FIRST' })
      : db.run('UPDATE character_sheets SET token_ring = ? WHERE id = ?', [ring, row.id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        tokensLookOther();
        return res.json({ ring });
      })));
  });
  // An NPC's token's color, for the GM: null, its side's again.
  router.put('/npcs/:id/token-color', authenticate, requireAdmin, (req, res) => {
    const sent = req.body && req.body.color;
    const color = cleanColor(sent);
    if (!color && sent !== null) return res.status(400).json({ error: 'color is a color like #ff8800, or null' });
    return db.run('UPDATE character_sheets SET token_color = ? WHERE id = ? AND is_npc = 1', [color, req.params.id], function (err) {
      if (err) return res.status(500).json({ error: err.message });
      if (this.changes === 0) return res.status(404).json({ error: 'NPC not found' });
      tokensLookOther();
      return res.json({ color });
    });
  });

  // Set portrait to a bundled stock headshot URL (admin-only).
  // Accepts { npc_id, url } or { username, url }; url must be a stock headshot.
  router.post('/portrait-url', authenticate, requireAdmin, (req, res) => {
    const { npc_id, username, url } = req.body || {};
    if (!url || typeof url !== 'string' || !headshots.isStockHeadshot(url)) {
      return res.status(400).json({ error: 'url must be a bundled stock headshot' });
    }
    if (npc_id) {
      return db.run(
        `UPDATE character_sheets SET portrait_url = ?, portrait_crop = NULL WHERE id = ? AND is_npc = 1`,
        [url, npc_id],
        function (err) {
          if (err) return res.status(500).json({ error: err.message });
          if (this.changes === 0) return res.status(404).json({ error: 'NPC not found' });
          npcPictureChanged(npc_id);
          res.json({ portrait_url: url });
        }
      );
    }
    if (username) {
      getGameSystem((err, system) => {
        if (err) return res.status(500).json({ error: err.message });
        db.run(
          `UPDATE character_sheets SET portrait_url = ?, portrait_crop = NULL WHERE username = ? AND system = ? AND is_npc = 0`,
          [url, username, system],
          (err2) => {
            if (err2) return res.status(500).json({ error: err2.message });
            io.emit('sheetUpdated', { username });
            io.emit('dataUpdated', {});
            res.json({ portrait_url: url });
          }
        );
      });
      return;
    }
    res.status(400).json({ error: 'npc_id or username required' });
  });

  // Reset all player LUCK to max for the active system (admin-only)
  router.post('/reset-luck', authenticate, requireAdmin, (req, res) => {
    getGameSystem((err, system) => {
      if (err) return res.status(500).json({ error: err.message });
      const meta = TEMPLATES[system];
      if (!meta || !meta.luckField || !meta.luckMaxField) {
        return res.json({ reset: 0, reason: 'System has no LUCK field' });
      }
      const { luckField, luckMaxField } = meta;
      db.all(
        `SELECT id, username, data FROM character_sheets WHERE system = ? AND is_npc = 0`,
        [system],
        (err2, rows) => {
          if (err2) return res.status(500).json({ error: err2.message });
          const updates = [];
          for (const row of rows) {
            let data;
            try { data = JSON.parse(row.data || '{}'); } catch { data = {}; }
            const max = data[luckMaxField];
            if (max === undefined || max === null) continue;
            updates.push({ id: row.id, username: row.username });
          }
          if (updates.length === 0) return res.json({ reset: 0 });
          let done = 0;
          for (const u of updates) {
            // The scan decides who is reset; the value is read again at write time, so a
            // player editing their sheet during a table-wide reset does not lose it.
            patchSheet(db, u.id, (d) => ({ [luckField]: Number(d[luckMaxField]) }), () => {
              io.emit('sheetUpdated', { username: u.username });
              done++;
              if (done === updates.length) res.json({ reset: updates.length });
            });
          }
        }
      );
    });
  });

  // CWN long rest: every character sheet on the active CWN system recovers
  // 1 System Strain (floored at 0). Admin-triggered, mirrors reset-luck.
  router.post('/cwn-rest', authenticate, requireAdmin, (req, res) => {
    getGameSystem((err, system) => {
      if (err) return res.status(500).json({ error: err.message });
      if (system !== 'cities_without_number') {
        return res.json({ rested: 0, reason: 'Active system is not CWN' });
      }
      db.all(
        `SELECT id, username, data, is_npc FROM character_sheets WHERE system = ?`,
        [system],
        (err2, rows) => {
          if (err2) return res.status(500).json({ error: err2.message });
          const updates = [];
          for (const row of rows) {
            let data;
            try { data = JSON.parse(row.data || '{}'); } catch { data = {}; }
            const strain = Number(data.system_strain) || 0;
            if (strain <= 0) continue;
            updates.push({ id: row.id, username: row.username, isNpc: row.is_npc });
          }
          if (updates.length === 0) return res.json({ rested: 0 });
          let done = 0;
          for (const u of updates) {
            // Strain read again at write time, as LUCK and EDGE are. (821dae0 wrote SR6's Edge
            // here by mistake, so a long rest recovered no strain until 4f2b.)
            patchSheet(db, u.id, (d) => ({ system_strain: Math.max(0, (Number(d.system_strain) || 0) - 1) }),
              () => {
                if (!u.isNpc) io.emit('sheetUpdated', { username: u.username });
                done++;
                if (done === updates.length) res.json({ rested: updates.length });
              }
            );
          }
        }
      );
    });
  });

  // SR6 Edge replenishment: reset all player sheets' edge to their edge_max.
  router.post('/reset-edge', authenticate, requireAdmin, (req, res) => {
    getGameSystem((err, system) => {
      if (err) return res.status(500).json({ error: err.message });
      if (system !== 'shadowrun_6e') {
        return res.json({ reset: 0, reason: 'Active system is not Shadowrun 6E' });
      }
      db.all(
        `SELECT id, username, data FROM character_sheets WHERE system = ? AND is_npc = 0`,
        [system],
        (err2, rows) => {
          if (err2) return res.status(500).json({ error: err2.message });
          const updates = [];
          for (const row of rows) {
            let data;
            try { data = JSON.parse(row.data || '{}'); } catch { data = {}; }
            const max = data['edge_max'];
            if (max === undefined || max === null) continue;
            updates.push({ id: row.id, username: row.username });
          }
          if (updates.length === 0) return res.json({ reset: 0 });
          let done = 0;
          for (const u of updates) {
            // As with LUCK: the scan chooses who, the write reads the maximum again.
            patchSheet(db, u.id, (d) => ({ edge: Number(d['edge_max']) }), () => {
              io.emit('sheetUpdated', { username: u.username });
              done++;
              if (done === updates.length) res.json({ reset: updates.length });
            });
          }
        }
      );
    });
  });

  /**
   * A custom system's rests (4f2b; approved mockup docs/mockups/builder-rests.html, 2026-10-09):
   * the running game's rests that are on, for the GAME tab. A built-in game has none here; its
   * rests are the buttons above.
   */
  router.get('/rests', authenticate, requireAdmin, (req, res) => {
    getGameSystem((err, system) => {
      if (err) return res.status(500).json({ error: err.message });
      const definition = customSystems.definitionOf(system);
      // The recovery dice's name and who says when they're spent (R2b): the GAME tab's OPEN SPENDING.
      const shown = definition ? recoveryShown(definition) : null;
      // And who finishes a called rest (R3b): on each sheet, CALL opens it there; with the latest
      // call, who has finished it (R4).
      const answer = (call) => res.json({ system, rests: definition ? restsOf(definition).map((r) => ({ id: r.id, name: r.name })) : [], recovery: shown ? { name: shown.name, spend: shown.spend } : null,
        finish: definition ? restingOf(definition).finish : 'call', call });
      if (!definition) return answer(null);
      return rests.calledShown(db, system, definition).then(answer).catch((e) => res.status(500).json({ error: e.message }));
    });
  });

  /**
   * Finish the latest rest called on the players' sheets for those still resting (R4): { players:
   * true | [names] }. The GM and granted editors, as calling it is.
   */
  router.post('/rest/finish', authenticate, requireAdmin, (req, res) => {
    const { players } = req.body || {};
    if (players !== true && (!Array.isArray(players) || !players.length || rests.whoProblem(players))) {
      return res.status(400).json({ error: `players: true, or a list of up to ${rests.LIMITS.players} player names` });
    }
    getGameSystem((err, system) => {
      if (err) return res.status(500).json({ error: err.message });
      const definition = customSystems.definitionOf(system);
      if (!definition) return res.status(409).json({ error: 'This game\'s rests are its own buttons' });
      return rests.finishCalled(db, io, { system, definition, players })
        .then((done) => (done.error ? res.status(409).json({ error: done.error }) : res.json(done)))
        .catch((e) => res.status(500).json({ error: e.message }));
    });
  });

  /**
   * Call a rest, or preview one: { rest, players: true | [names], npcs: [token ids], preview }.
   * The GM and granted editors, as with the built-in games' rest buttons (sheets/rests.js).
   */
  router.post('/rest', authenticate, requireAdmin, (req, res) => {
    const { rest: restId, players, npcs, preview } = req.body || {};
    const problem = rests.whoProblem(players, npcs);
    if (problem) return res.status(400).json({ error: problem });
    getGameSystem((err, system) => {
      if (err) return res.status(500).json({ error: err.message });
      const definition = customSystems.definitionOf(system);
      if (!definition) return res.status(409).json({ error: 'This game\'s rests are its own buttons' });
      const rest = restsOf(definition).find((r) => r.id === restId);
      if (!rest) return res.status(400).json({ error: 'Not one of this game\'s rests' });
      const args = { system, definition, rest, players, npcs };
      (preview === true ? rests.previewRest(db, args) : rests.callRest(db, io, args))
        .then((characters) => res.json({ rest: { id: rest.id, name: rest.name }, preview: preview === true, characters }))
        .catch((e) => res.status(500).json({ error: e.message }));
    });
  });

  // SR6 Edge grant: give 1 Edge to a specific player (capped at edge_max).
  // Body: { username: string }
  router.post('/grant-edge', authenticate, requireAdmin, (req, res) => {
    const { username } = req.body || {};
    if (!username) return res.status(400).json({ error: 'username required' });
    getGameSystem((err, system) => {
      if (err) return res.status(500).json({ error: err.message });
      if (system !== 'shadowrun_6e') {
        return res.json({ granted: false, reason: 'Active system is not Shadowrun 6E' });
      }
      db.get(
        `SELECT id, data FROM character_sheets WHERE system = ? AND username = ? AND is_npc = 0`,
        [system, username],
        (err2, row) => {
          if (err2) return res.status(500).json({ error: err2.message });
          if (!row) return res.status(404).json({ error: 'Sheet not found' });
          let data;
          try { data = JSON.parse(row.data || '{}'); } catch { data = {}; }
          const max = Number(data['edge_max']) || 0;
          const cur = Number(data['edge']) || 0;
          if (cur >= max) return res.json({ granted: false, reason: 'Already at maximum Edge', edge: cur, edge_max: max });
          patchSheet(
            db,
            row.id,
            // Recomputed at write time: two grants landing together must be +2, not +1.
            (d) => ({ edge: Math.min(Number(d['edge_max']) || 0, (Number(d['edge']) || 0) + 1) }),
            (err3, next) => {
              if (err3) return res.status(500).json({ error: err3.message });
              io.emit('sheetUpdated', { username });
              res.json({ granted: true, edge: next['edge'], edge_max: max });
            }
          );
        }
      );
    });
  });

  return router;
};

// The limiter outlives any one router, which is the point of it — and is also why a test
// has to be able to forget what it has counted between cases.
module.exports.companionLimit = companionLimit;
module.exports.COMPANION_LIMIT = COMPANION_LIMIT;
