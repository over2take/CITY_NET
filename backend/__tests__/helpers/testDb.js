const sqlite3 = require('sqlite3').verbose();
const { TABLES: characterTables, COLUMNS: characterColumns } = require('../../sheets/characterTables');

/**
 * Creates an in-memory SQLite DB with the schema needed for custom-structure tests.
 * Returns a promise that resolves with the db instance once all tables are ready.
 */
function makeTestDb() {
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(':memory:', (err) => {
      if (err) return reject(err);
    });

    db.serialize(() => {
      db.run(`CREATE TABLE locations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        npcs TEXT,
        x REAL NOT NULL DEFAULT 0,
        y REAL NOT NULL DEFAULT 0,
        z REAL NOT NULL DEFAULT 0,
        width REAL DEFAULT 1,
        height REAL DEFAULT 1,
        depth REAL DEFAULT 1,
        shape TEXT DEFAULT 'box',
        color TEXT DEFAULT '#00ff00',
        district_name TEXT,
        district_color TEXT,
        parent_id INTEGER,
        is_target INTEGER DEFAULT 0,
        isFavorite INTEGER DEFAULT 0,
        isDanger INTEGER DEFAULT 0,
        owner TEXT,
        notifications_enabled INTEGER DEFAULT 0,
        rotation REAL DEFAULT 0,
        rotation_x REAL DEFAULT 0,
        rotation_z REAL DEFAULT 0,
        classification TEXT,
        polyCount INTEGER DEFAULT 5,
        battle_map_id INTEGER,
        floor_index INTEGER,
        hp_current INTEGER,
        hp_max INTEGER,
        hp_temp INTEGER,
        map_scale_multiplier REAL DEFAULT 5,
        melee_ac INTEGER,
        ranged_ac INTEGER,
        injuries TEXT DEFAULT '{}',
        conditions TEXT DEFAULT '[]',
        dying TEXT,
        controllers TEXT,
        is_global INTEGER DEFAULT 0,
        has_sidewalk INTEGER DEFAULT 1,
        has_signage INTEGER DEFAULT 1,
        vehicle_state TEXT,
        building_type TEXT,
        structure_type TEXT,
        -- Nullable with no default on purpose: NULL means "use the global buy-back rate",
        -- which is a different thing from 0, a shop that buys nothing back.
        buyback_pct REAL,
        photo_url TEXT,
        is_hidden INTEGER DEFAULT 0
      )`);

      // Its own table, never a column on locations - see db.js for why.
      db.run(`CREATE TABLE location_gm_notes (
        location_id INTEGER PRIMARY KEY,
        notes TEXT NOT NULL DEFAULT '',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      // A game's own shops, per game (8a7b3c1): the same SQL db.js runs.
      for (const sql of require('../../shops/locationShops').SCHEMA) db.run(sql);

      db.run(`CREATE TABLE districts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        color TEXT NOT NULL
      )`);

      db.run(`CREATE TABLE roads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        x1 REAL NOT NULL, z1 REAL NOT NULL, x2 REAL NOT NULL, z2 REAL NOT NULL, width REAL DEFAULT 4,
        joined INTEGER DEFAULT 0
      )`);

      db.run(`CREATE TABLE overpasses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        points TEXT NOT NULL,
        height REAL NOT NULL,
        width REAL NOT NULL,
        ramp_length REAL NOT NULL,
        ramp_length_start REAL,
        ramp_length_end REAL,
        pillar_spacing REAL DEFAULT 12
      )`);

      db.run(`CREATE TABLE saved_maps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        locations_data TEXT,
        traffic TEXT,
        districts_data TEXT,
        roads_data TEXT,
        overpasses_data TEXT,
        water_bodies_data TEXT,
        signs_data TEXT,
        gm_notes_data TEXT,
        shops_data TEXT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      // A bridge's name, story and look, and the GM's notes on it: the same SQL db.js runs.
      for (const sql of require('../../bridges/details').SCHEMA) db.run(sql);
      for (const sql of require('../../buildings/savedBattleMaps').SCHEMA) db.run(sql);

      db.run(`CREATE TABLE battle_maps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        location_id INTEGER NOT NULL,
        designation TEXT NOT NULL,
        image_url TEXT NOT NULL,
        order_index INTEGER NOT NULL
      )`);

      db.run(`CREATE TABLE battle_map_defaults (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        location_id INTEGER NOT NULL,
        floor_index INTEGER NOT NULL,
        rhombus_id INTEGER,
        rhombus_owner TEXT,
        x REAL NOT NULL,
        z REAL NOT NULL,
        is_enemy INTEGER DEFAULT 0
      )`);

      db.run(`CREATE TABLE custom_structure_library (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT, npcs TEXT,
        x REAL, y REAL, z REAL,
        width REAL, height REAL, depth REAL,
        shape TEXT, color TEXT,
        district_name TEXT, district_color TEXT, parent_id INTEGER,
        isFavorite INTEGER DEFAULT 0, isDanger INTEGER DEFAULT 0,
        rotation REAL DEFAULT 0, rotation_x REAL DEFAULT 0, rotation_z REAL DEFAULT 0,
        classification TEXT, polyCount INTEGER DEFAULT 5,
        hp_current INTEGER, hp_max INTEGER, hp_temp INTEGER,
        map_scale_multiplier REAL DEFAULT 5,
        melee_ac INTEGER, ranged_ac INTEGER,
        injuries TEXT DEFAULT '{}',
        saved_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      db.run(`CREATE TABLE water_bodies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        points_json TEXT NOT NULL,
        map_scale_multiplier TEXT DEFAULT '[1]',
        generated INTEGER DEFAULT 0
      )`);

      db.run(`CREATE TABLE signs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        text TEXT NOT NULL,
        x REAL NOT NULL,
        y REAL NOT NULL,
        z REAL NOT NULL,
        rotation_y REAL DEFAULT 0,
        rotation_x REAL DEFAULT 0,
        rotation_z REAL DEFAULT 0,
        font_size REAL DEFAULT 1.0,
        font_family TEXT DEFAULT 'monospace',
        image_url TEXT,
        use_tv_filter INTEGER DEFAULT 0,
        lines TEXT,
        filter_intensity REAL DEFAULT 1.0
      )`);

      db.run(`CREATE TABLE custom_dice (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        sides INTEGER NOT NULL,
        faces TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);
      db.run(`CREATE UNIQUE INDEX idx_custom_dice_name ON custom_dice(name)`);

      db.run(`CREATE TABLE action_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        payload TEXT NOT NULL,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        change_id TEXT
      )`);

      db.run(`CREATE TABLE admin (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE,
        password TEXT
      )`);

      db.run(`CREATE TABLE player_accounts (
        username TEXT PRIMARY KEY,
        password_hash TEXT NOT NULL,
        security_question TEXT,
        security_answer_hash TEXT,
        temp_password INTEGER DEFAULT 0,
        status TEXT DEFAULT 'pending',
        theme TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      db.run(`CREATE TABLE chat_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sender TEXT NOT NULL,
        text TEXT NOT NULL,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      db.run(`CREATE TABLE private_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sender TEXT NOT NULL,
        recipient TEXT NOT NULL,
        text TEXT NOT NULL,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      db.run(`CREATE TABLE global_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )`);
      db.run(`CREATE TABLE sign_art (
        kind TEXT NOT NULL,
        cell INTEGER NOT NULL,
        picture TEXT NOT NULL,
        original TEXT NOT NULL,
        fit TEXT NOT NULL,
        across INTEGER NOT NULL,
        light TEXT NOT NULL,
        PRIMARY KEY (kind, cell)
      )`);
      db.run(`CREATE TABLE account_settings (
        kind TEXT NOT NULL,
        username TEXT NOT NULL,
        key TEXT NOT NULL,
        value TEXT NOT NULL,
        PRIMARY KEY (kind, username, key)
      )`);

      db.run(`CREATE TABLE character_sheets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL,
        system TEXT NOT NULL,
        data TEXT NOT NULL DEFAULT '{}',
        portrait_url TEXT,
        is_npc INTEGER DEFAULT 0,
        npc_label TEXT,
        folder TEXT,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        header_id INTEGER
      )`);
      db.run(`CREATE UNIQUE INDEX idx_player_sheet ON character_sheets(username, system) WHERE is_npc = 0`);
      // Their characters put away, as db.js makes them.
      characterTables.forEach((sql) => db.run(sql));
      characterColumns.forEach((sql) => db.run(sql, () => {}));

      db.run(`CREATE TABLE npc_sheet_links (
        location_id INTEGER NOT NULL UNIQUE,
        sheet_id INTEGER NOT NULL,
        FOREIGN KEY(sheet_id) REFERENCES character_sheets(id) ON DELETE CASCADE
      )`);

      // The NPC library's folders (2026-12-22), as db.js makes them.
      db.run(`CREATE TABLE npc_folders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        system TEXT NOT NULL,
        name TEXT NOT NULL,
        position INTEGER NOT NULL DEFAULT 0
      )`);

      db.run(`CREATE TABLE npc_headers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        folder_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        position INTEGER NOT NULL DEFAULT 0
      )`);

      // Hits waiting under APPLY DAMAGE CONFIRM (8b6b1), as db.js makes them, gone with their token.
      db.run(`CREATE TABLE waiting_hits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        location_id INTEGER NOT NULL,
        system TEXT NOT NULL,
        target_name TEXT NOT NULL,
        taken INTEGER NOT NULL,
        rolled INTEGER NOT NULL,
        from_name TEXT NOT NULL,
        what TEXT NOT NULL,
        words TEXT NOT NULL,
        players TEXT,
        totals_hidden INTEGER NOT NULL DEFAULT 0,
        by_user TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        roll_id INTEGER,
        save TEXT,
        half_taken INTEGER,
        armor TEXT
      )`);
      db.run(`CREATE TRIGGER waiting_hits_token_gone AFTER DELETE ON locations
        BEGIN DELETE FROM waiting_hits WHERE location_id = OLD.id; END`);

      // SEND TO's kept rolls and where each went (8b7a), as db.js makes them; dice_rolls is each test's own.
      db.run(`CREATE TABLE sendable_rolls (
        roll_id INTEGER PRIMARY KEY,
        system TEXT NOT NULL,
        what TEXT NOT NULL,
        from_name TEXT NOT NULL,
        by_user TEXT,
        total INTEGER NOT NULL,
        parts TEXT NOT NULL
      )`);
      db.run(`CREATE TABLE roll_sends (
        roll_id INTEGER NOT NULL,
        location_id INTEGER NOT NULL,
        target_name TEXT NOT NULL,
        UNIQUE (roll_id, location_id)
      )`);
      // HEALING's kept rolls and who each healed (2026-12-15), as db.js makes them.
      db.run(`CREATE TABLE healing_rolls (
        roll_id INTEGER PRIMARY KEY,
        system TEXT NOT NULL,
        what TEXT NOT NULL,
        from_name TEXT NOT NULL,
        by_user TEXT,
        total INTEGER NOT NULL,
        how TEXT NOT NULL,
        temp INTEGER DEFAULT 0,
        puts_on TEXT
      )`);
      db.run(`CREATE TABLE roll_heals (
        roll_id INTEGER NOT NULL,
        target_key TEXT NOT NULL,
        target_name TEXT NOT NULL,
        amount INTEGER NOT NULL
      )`);

      db.run(`CREATE TABLE vehicle_occupants (
        location_id INTEGER NOT NULL UNIQUE,
        sheet_id INTEGER NOT NULL,
        vehicle_index INTEGER NOT NULL,
        seat TEXT NOT NULL,
        FOREIGN KEY(location_id) REFERENCES locations(id) ON DELETE CASCADE,
        FOREIGN KEY(sheet_id) REFERENCES character_sheets(id) ON DELETE CASCADE
      )`);

      // One bank account per player per system (bank/accounts.js).
      db.run(`CREATE TABLE bank_accounts (
        username TEXT NOT NULL,
        system TEXT NOT NULL,
        balance REAL DEFAULT 0,
        debt REAL DEFAULT 0,
        first_pay_done INTEGER DEFAULT 0,
        high_roller_done INTEGER DEFAULT 0,
        PRIMARY KEY (username, system)
      )`);
      // A custom system's further currencies (bank/currencies.js).
      db.run(`CREATE TABLE bank_balances (
        username TEXT NOT NULL,
        system TEXT NOT NULL,
        currency TEXT NOT NULL,
        balance REAL DEFAULT 0,
        debt REAL DEFAULT 0,
        PRIMARY KEY (username, system, currency)
      )`);

      // A token's health in the systems that are not running (tokens/vitals.js).
      db.run(`CREATE TABLE token_vitals (
        location_id INTEGER NOT NULL,
        system TEXT NOT NULL,
        hp_current INTEGER,
        hp_max INTEGER,
        hp_temp INTEGER,
        melee_ac INTEGER,
        ranged_ac INTEGER,
        injuries TEXT DEFAULT '{}',
        conditions TEXT DEFAULT '[]',
        dying TEXT,
        PRIMARY KEY (location_id, system)
      )`);

      db.run(`CREATE TABLE IF NOT EXISTS custom_systems (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        draft TEXT NOT NULL,
        published TEXT,
        version INTEGER NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        published_at DATETIME,
        origin TEXT,
        source_hash TEXT,
        deleted_at DATETIME
      )`);

      db.run(`CREATE TABLE given_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        system TEXT NOT NULL,
        given_by TEXT NOT NULL,
        catalogue TEXT NOT NULL,
        item TEXT NOT NULL,
        qty INTEGER NOT NULL DEFAULT 1,
        recipients TEXT NOT NULL DEFAULT '[]',
        note TEXT NOT NULL DEFAULT '',
        given_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      db.run(`CREATE TABLE sqlite_sequence (name TEXT, seq INTEGER)`, () => {
        // ignore error — it may already exist
        // Serialized for good, not only for the tables above: in node-sqlite3's default parallel
        // mode every queued statement goes to a worker thread at once and they race for the
        // connection, so on a crowded runner a query queued later can be answered first. That
        // let drain (helpers/until.js) read before a handler's own queries had landed, and
        // tests failed on CI only (3 times in 200 on a busy core; never serialized).
        db.serialize();
        resolve(counted(db));
      });
    });
  });
}

/**
 * Every query with an answer to give is counted until its answer reaches the code: `__pending` is how many are
 * out, `__asked` how many there have been. drain (helpers/until.js) waits for both to stop moving, so it waits
 * for a handler's whole chain of queries, however long, rather than a fixed number of round trips.
 *
 * TEST_SLOW_DB=1 (a timing check, never on in CI): every answer arrives a random few milliseconds late
 * (TEST_SLOW_DB_MS, 12 unless set), as on a crowded runner. The queries still run in order; only when their
 * answers reach the code moves. A test that checks something before the server has written it, such as reading
 * the dice log having waited only for the sheet, then fails here instead of now and then on CI. Run the suite
 * with it now and then: TEST_SLOW_DB=1 npx vitest run.
 */
const SLOW_MS = process.env.TEST_SLOW_DB ? (Number(process.env.TEST_SLOW_DB_MS) || 12) : 0;
function counted(db) {
  db.__pending = 0;
  db.__asked = 0;
  for (const method of ['run', 'get', 'all', 'exec']) {
    const own = db[method].bind(db);
    db[method] = (...args) => {
      const at = args.findIndex((a) => typeof a === 'function');
      if (at < 0) return own(...args);
      const answer = args[at];
      db.__pending += 1;
      db.__asked += 1;
      args[at] = function answered(...results) {
        const self = this;
        const give = () => { db.__pending -= 1; answer.apply(self, results); };
        if (SLOW_MS) setTimeout(give, Math.floor(Math.random() * SLOW_MS)); else give();
      };
      return own(...args);
    };
  }
  return db;
}

/** Promisified db.get */
const get = (db, sql, params = []) =>
  new Promise((res, rej) => db.get(sql, params, (err, row) => err ? rej(err) : res(row)));

/** Promisified db.all */
const all = (db, sql, params = []) =>
  new Promise((res, rej) => db.all(sql, params, (err, rows) => err ? rej(err) : res(rows)));

/** Promisified db.run */
const run = (db, sql, params = []) =>
  new Promise((res, rej) => db.run(sql, params, function(err) { err ? rej(err) : res(this); }));

module.exports = { makeTestDb, get, all, run };
