const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = process.env.DB_PATH || path.resolve(__dirname, 'city.db');
console.log(`[db] opening database at: ${dbPath}`);
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    npcs TEXT,
    x REAL NOT NULL,
    y REAL NOT NULL,
    z REAL NOT NULL,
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
    injuries TEXT DEFAULT '{}'
  )`);
  db.run(`ALTER TABLE locations ADD COLUMN injuries TEXT DEFAULT '{}'`, () => {});
  // A token's conditions (4e2a): JSON [{"id":"prone"},{"id":"poisoned","left":2}], kept per game
  // system like its health (tokens/vitals.js), checked by tokens/conditions.js.
  db.run(`ALTER TABLE locations ADD COLUMN conditions TEXT DEFAULT '[]'`, () => {});
  // A token down under its game's dying rule (8c1b1): JSON { state, saves, fails, made, turns, due }, null when not; kept
  // per game system like its health (tokens/vitals.js), worked out by tokens/dyingTable.js.
  db.run(`ALTER TABLE locations ADD COLUMN dying TEXT`, () => {});
  // Who besides an admin may move this token. JSON: {"all":bool,"users":[names]}.
  // Only friendly NPCs honour it - see backend/sockets/tokenControl.js.
  db.run(`ALTER TABLE locations ADD COLUMN controllers TEXT`, () => {});

  db.run(`CREATE TABLE IF NOT EXISTS battle_maps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    location_id INTEGER NOT NULL,
    designation TEXT NOT NULL,
    image_url TEXT NOT NULL,
    order_index INTEGER NOT NULL,
    FOREIGN KEY(location_id) REFERENCES locations(id) ON DELETE CASCADE
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS districts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    color TEXT NOT NULL
  )`, () => {
    // Migration: Extract existing districts from locations table and insert them into districts table
    db.all('SELECT DISTINCT district_name, district_color FROM locations WHERE district_name IS NOT NULL AND district_name != ""', (err, rows) => {
      if (err) return;
      if (rows && rows.length > 0) {
        const stmt = db.prepare('INSERT OR IGNORE INTO districts (name, color) VALUES (?, ?)');
        rows.forEach(r => {
          stmt.run([r.district_name, r.district_color]);
        });
        stmt.finalize();
      }
    });
  });

  db.run(`CREATE TABLE IF NOT EXISTS admin (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT
  )`, () => {
    // Seed default admin if empty
    db.get('SELECT COUNT(*) as count FROM admin', (err, row) => {
      const bcrypt = require('bcrypt');
      const adminUser = process.env.ADMIN_USER || 'admin';
      const adminPass = process.env.ADMIN_PASS || 'cyberpunk_password';
      
      bcrypt.hash(adminPass, 10, (err, hash) => {
        if (!err) {
          if (row && row.count === 0) {
            db.run('INSERT INTO admin (username, password) VALUES (?, ?)', [adminUser, hash]);
            // A new server has no older version to be told the news since.
            require('./whatsNew').keepSeen(db);
            console.log(`[SYSTEM] Initial admin user '${adminUser}' created.`);
          } else {
            // Update the existing admin user to match .env
            db.run('UPDATE admin SET username = ?, password = ? WHERE id = (SELECT MIN(id) FROM admin)', [adminUser, hash]);
            console.log(`[SYSTEM] Admin credentials synchronized with environment.`);
          }
        }
      });
    });
  });

  db.run(`CREATE TABLE IF NOT EXISTS roads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    x1 REAL NOT NULL,
    z1 REAL NOT NULL,
    x2 REAL NOT NULL,
    z2 REAL NOT NULL,
    width REAL DEFAULT 4
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS overpasses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    points TEXT NOT NULL,
    height REAL NOT NULL,
    width REAL NOT NULL,
    ramp_length REAL NOT NULL,
    pillar_spacing REAL DEFAULT 12
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS dice_rolls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    total INTEGER NOT NULL,
    results TEXT NOT NULL,
    color TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS action_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    payload TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Entries that are one change, such as a generated city, share this (history.js).
  db.run(`ALTER TABLE action_history ADD COLUMN change_id TEXT`, () => {});

  db.run(`CREATE TABLE IF NOT EXISTS chat_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender TEXT NOT NULL,
    text TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS fake_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    isActive INTEGER DEFAULT 1
  )`, () => {
    db.run("ALTER TABLE fake_users ADD COLUMN isActive INTEGER DEFAULT 1", (err) => {});
  });

  db.run(`CREATE TABLE IF NOT EXISTS private_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender TEXT NOT NULL,
    recipient TEXT NOT NULL,
    text TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Add column if it doesn't exist (locations table used for player character data)
  db.run(`ALTER TABLE locations ADD COLUMN notifications_enabled INTEGER DEFAULT 1`, (err) => {
    // Ignore error if column already exists
  });

  db.run(`ALTER TABLE locations ADD COLUMN rotation REAL DEFAULT 0`, (err) => {
    // Ignore error if column already exists
  });

  db.run(`ALTER TABLE locations ADD COLUMN rotation_x REAL DEFAULT 0`, (err) => {
    // Ignore error if column already exists
  });

  db.run(`ALTER TABLE locations ADD COLUMN rotation_z REAL DEFAULT 0`, (err) => {
    // Ignore error if column already exists
  });

  db.run(`ALTER TABLE locations ADD COLUMN classification TEXT`, (err) => {
    // Ignore error if column already exists
  });

  db.run(`ALTER TABLE locations ADD COLUMN polyCount INTEGER DEFAULT 5`, (err) => {
    // Ignore error if column already exists
  });

  db.run(`ALTER TABLE locations ADD COLUMN battle_map_id INTEGER`, (err) => {
    // Ignore error if column already exists
  });

  db.run(`ALTER TABLE locations ADD COLUMN floor_index INTEGER`, (err) => {
    // Ignore error if column already exists
  });

  db.run(`ALTER TABLE locations ADD COLUMN hp_current INTEGER`, (err) => {});
  db.run(`ALTER TABLE locations ADD COLUMN hp_max INTEGER`, (err) => {});
  db.run(`ALTER TABLE locations ADD COLUMN hp_temp INTEGER`, (err) => {});
  db.run(`ALTER TABLE locations ADD COLUMN map_scale_multiplier REAL DEFAULT 5`, (err) => {});

  db.run(`ALTER TABLE locations ADD COLUMN melee_ac INTEGER`, (err) => {});
  db.run(`ALTER TABLE locations ADD COLUMN ranged_ac INTEGER`, (err) => {});
  db.run(`ALTER TABLE locations ADD COLUMN is_global INTEGER DEFAULT 0`, (err) => {});
  db.run(`ALTER TABLE locations ADD COLUMN has_sidewalk INTEGER DEFAULT 1`, (err) => {});
  db.run(`ALTER TABLE locations ADD COLUMN has_signage INTEGER DEFAULT 1`, (err) => {});
  db.run(`ALTER TABLE locations ADD COLUMN is_hidden INTEGER DEFAULT 0`, (err) => {});
  // Mirrored from the owner's character sheet, like name and description: the derived
  // combat numbers of the vehicle a player is riding in, so other players can see the
  // cover they are shooting at without the sheet itself being exposed. NULL = on foot.
  db.run(`ALTER TABLE locations ADD COLUMN vehicle_state TEXT`, (err) => {});

  // What a building is *for*, as opposed to what it looks like. `classification` is
  // already taken and means the mesh a custom structure is drawn from, which is a
  // different question - a ripperdoc and a noodle bar can share a shape.
  //
  // Free text in the column, checked against a known list at the route: a value nobody
  // recognises would put a SHOP button on a building that cannot sell anything.
  db.run(`ALTER TABLE locations ADD COLUMN building_type TEXT`, (err) => {});

  // Which of the PREMADE STRUCTURES it is, or the kind of block it was generated on (buildings/structureTypes.js).
  // NULL is a building of the GM's own, or one from before this, whose name still says it.
  db.run(`ALTER TABLE locations ADD COLUMN structure_type TEXT`, (err) => {});

  // What this shop pays for something sold back to it, as a percentage of the book price.
  //
  // NULL means "no opinion, use the global rate" - which is why it is nullable and has no
  // default. A shop set to 0 is a different thing entirely: one that buys nothing back.
  // Collapsing those two would make it impossible to stop overriding once you started.
  db.run(`ALTER TABLE locations ADD COLUMN buyback_pct REAL`, (err) => {});

  // A picture of the building, shown to everyone in its info window in place of the
  // spinning render. NULL means none, and every building starts that way - adding the
  // column changes nothing about an existing one.
  db.run(`ALTER TABLE locations ADD COLUMN photo_url TEXT`, (err) => {});

  // What the GM knows about a building and the players do not.
  //
  // Its own table rather than a column on `locations`, and that is the whole point: every
  // player downloads every location row (GET /api/locations is public, SELECT l.*), so a
  // column there would reach every browser however carefully the window hid it. Here it is
  // read only through a route that checks for the main admin.
  db.run(`CREATE TABLE IF NOT EXISTS location_gm_notes (
    location_id INTEGER PRIMARY KEY,
    notes TEXT NOT NULL DEFAULT '',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Which of a game's own shops a building is, kept per game (8a7b3c1, shops/locationShops.js): a Magican in one game, a
  // Mechanic in another, its shared building_type in the rest.
  for (const sql of require('./shops/locationShops').SCHEMA) db.run(sql);

  db.run(`ALTER TABLE custom_structure_library ADD COLUMN melee_ac INTEGER`, (err) => {});
  db.run(`ALTER TABLE custom_structure_library ADD COLUMN ranged_ac INTEGER`, (err) => {});

  db.run(`CREATE TABLE IF NOT EXISTS custom_structure_library (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    npcs TEXT,
    x REAL,
    y REAL,
    z REAL,
    width REAL,
    height REAL,
    depth REAL,
    shape TEXT,
    color TEXT,
    district_name TEXT,
    district_color TEXT,
    parent_id INTEGER,
    isFavorite INTEGER DEFAULT 0,
    isDanger INTEGER DEFAULT 0,
    rotation REAL DEFAULT 0,
    rotation_x REAL DEFAULT 0,
    rotation_z REAL DEFAULT 0,
    classification TEXT,
    polyCount INTEGER DEFAULT 5,
    hp_current INTEGER,
    hp_max INTEGER,
    hp_temp INTEGER,
    map_scale_multiplier REAL DEFAULT 5,
    melee_ac INTEGER,
    ranged_ac INTEGER,
    injuries TEXT DEFAULT '{}',
    saved_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`ALTER TABLE dice_rolls ADD COLUMN historyString TEXT`, (err) => {});
  // A roll's line as players saw it, where its target was kept from them (6c4h); none: as the GM's.
  db.run(`ALTER TABLE dice_rolls ADD COLUMN players_history TEXT`, (err) => {});
  // Who a line is for, where not everyone (8c1b1): a player's name (theirs and the GM's), '' the GM's alone; none, everyone's.
  db.run(`ALTER TABLE dice_rolls ADD COLUMN seen_by TEXT`, (err) => {});

  db.run(`CREATE TABLE IF NOT EXISTS saved_maps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    locations_data TEXT,
    districts_data TEXT,
    roads_data TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`ALTER TABLE saved_maps ADD COLUMN overpasses_data TEXT`, () => {});
  db.run(`ALTER TABLE saved_maps ADD COLUMN water_bodies_data TEXT`, () => {});
  db.run(`ALTER TABLE saved_maps ADD COLUMN signs_data TEXT`, () => {});
  // GM notes travel with the map they were written for. Location ids are reused when a map
  // is loaded, so notes left behind in their own table would land on whatever building of
  // the next map happened to get the same id.
  db.run(`ALTER TABLE saved_maps ADD COLUMN gm_notes_data TEXT`, () => {});
  // How much traffic the map has (2026-12-26).
  db.run(`ALTER TABLE saved_maps ADD COLUMN traffic TEXT`, () => {});
  // And which of a game's own shops each building is, per game (8a7b3c1), for the same reason.
  db.run(`ALTER TABLE saved_maps ADD COLUMN shops_data TEXT`, () => {});
  // Which roads join their neighbors in one outline: City Gen 2.0's. Every road already on a map
  // defaults to 0 and keeps the look it has.
  db.run(`ALTER TABLE roads ADD COLUMN joined INTEGER DEFAULT 0`, () => {});
  db.run(`ALTER TABLE overpasses ADD COLUMN ramp_length_start REAL`, () => {});
  db.run(`ALTER TABLE overpasses ADD COLUMN ramp_length_end REAL`, () => {});
  // A bridge's name, story and chosen look, and the GM's notes on it.
  for (const sql of require('./bridges/details').SCHEMA) db.run(sql, () => {});
  for (const sql of require('./buildings/savedBattleMaps').SCHEMA) db.run(sql, () => {});

  db.run(`CREATE TABLE IF NOT EXISTS structure_prefabs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    classification TEXT NOT NULL,
    data TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS battle_map_defaults (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    location_id INTEGER NOT NULL,
    floor_index INTEGER NOT NULL,
    rhombus_id INTEGER,
    rhombus_owner TEXT,
    x REAL NOT NULL,
    z REAL NOT NULL,
    is_enemy INTEGER DEFAULT 0
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS global_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`);

  // The GM's own pictures on the city's generated signs (SIGN_ART, 2026-12-26): each cut to its sign, and as it was picked (signArt.js).
  db.run(`CREATE TABLE IF NOT EXISTS sign_art (
    kind TEXT NOT NULL,
    cell INTEGER NOT NULL,
    picture TEXT NOT NULL,
    original TEXT NOT NULL,
    fit TEXT NOT NULL,
    across INTEGER NOT NULL,
    light TEXT NOT NULL,
    PRIMARY KEY (kind, cell)
  )`);

  // A person's own settings (6c4b3a: the dice tray's ROLL or LANDED), on their account: kind is
  // 'player' or 'gm', as accounts/settings.js names them. Only its own settings go in.
  db.run(`CREATE TABLE IF NOT EXISTS account_settings (
    kind TEXT NOT NULL,
    username TEXT NOT NULL,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    PRIMARY KEY (kind, username, key)
  )`);

  /**
   * Storefront catalogues a GM uploaded.
   *
   * One row per item, keyed by the system it belongs to, the catalogue it sits in and an
   * id slugged from its name. Only UPLOADED items live here - the tables that ship with
   * the app stay in code, so an app update still improves them, and these are added on top.
   *
   * `fields` is the JSON an item writes onto a character sheet when it is bought. Which
   * columns are meaningful depends on the system, so it is stored as given rather than
   * split into columns that would differ per ruleset.
   */
  db.run(`CREATE TABLE IF NOT EXISTS shop_catalogues (
    system TEXT NOT NULL,
    catalogue TEXT NOT NULL,
    id TEXT NOT NULL,
    name TEXT NOT NULL,
    price REAL NOT NULL DEFAULT 0,
    fields TEXT NOT NULL DEFAULT '{}',
    PRIMARY KEY (system, catalogue, id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS player_banks (
    username TEXT PRIMARY KEY,
    balance REAL DEFAULT 0.00,
    debt REAL DEFAULT 0.00,
    first_pay_done INTEGER DEFAULT 0,
    high_roller_done INTEGER DEFAULT 0
  )`);
  // Migrate existing rows that predate the first_pay_done column
  db.run(`ALTER TABLE player_banks ADD COLUMN first_pay_done INTEGER DEFAULT 0`, () => {});
  db.run(`ALTER TABLE player_banks ADD COLUMN high_roller_done INTEGER DEFAULT 0`, () => {});
  // player_banks above is the old one-bank-per-player table. It is kept, never changed, as the
  // record of balances before banks became per system; nothing reads it after the one-time move
  // (startup/bankAccounts.js). Every account now lives here, one per player per system.
  db.run(`CREATE TABLE IF NOT EXISTS bank_accounts (
    username TEXT NOT NULL,
    system TEXT NOT NULL,
    balance REAL DEFAULT 0,
    debt REAL DEFAULT 0,
    first_pay_done INTEGER DEFAULT 0,
    high_roller_done INTEGER DEFAULT 0,
    PRIMARY KEY (username, system)
  )`);
  // A custom system's further currencies (bank/currencies.js). Its first, main one is the
  // balance above, so nothing already held moves; this starts empty and only ever gains rows.
  db.run(`CREATE TABLE IF NOT EXISTS bank_balances (
    username TEXT NOT NULL,
    system TEXT NOT NULL,
    currency TEXT NOT NULL,
    balance REAL DEFAULT 0,
    debt REAL DEFAULT 0,
    PRIMARY KEY (username, system, currency)
  )`);

  // A token's health, defense and injuries in the systems that are NOT running. The running
  // system's live on the token itself; switching swaps them (tokens/vitals.js).
  db.run(`CREATE TABLE IF NOT EXISTS token_vitals (
    location_id INTEGER NOT NULL,
    system TEXT NOT NULL,
    hp_current INTEGER,
    hp_max INTEGER,
    hp_temp INTEGER,
    melee_ac INTEGER,
    ranged_ac INTEGER,
    injuries TEXT DEFAULT '{}',
    PRIMARY KEY (location_id, system)
  )`);
  db.run(`ALTER TABLE token_vitals ADD COLUMN conditions TEXT DEFAULT '[]'`, () => {});
  db.run(`ALTER TABLE token_vitals ADD COLUMN dying TEXT`, () => {});

  db.run(`CREATE TABLE IF NOT EXISTS water_bodies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    points_json TEXT NOT NULL,
    map_scale_multiplier TEXT DEFAULT '[1]'
  )`);
  // Tells a generated river from a lake the GM drew. Without it, regenerating an area
  // cannot clear its own water without destroying hand-drawn work. Existing rows
  // default to 0, so everything already on a map counts as hand-drawn.
  db.run(`ALTER TABLE water_bodies ADD COLUMN generated INTEGER DEFAULT 0`, () => {});

  db.run(`CREATE TABLE IF NOT EXISTS player_accounts (
    username TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL,
    security_question TEXT,
    security_answer_hash TEXT,
    temp_password INTEGER DEFAULT 0,
    status TEXT DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`ALTER TABLE player_accounts ADD COLUMN status TEXT DEFAULT 'pending'`, () => {});
  db.run(`ALTER TABLE player_accounts ADD COLUMN theme TEXT`, () => {});

  db.run(`CREATE TABLE IF NOT EXISTS music_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    parent_id INTEGER,
    type TEXT NOT NULL,
    name TEXT NOT NULL,
    path TEXT,
    sort_order INTEGER DEFAULT 0,
    FOREIGN KEY(parent_id) REFERENCES music_items(id) ON DELETE CASCADE
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS signs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    text TEXT NOT NULL,
    x REAL NOT NULL,
    y REAL NOT NULL,
    z REAL NOT NULL,
    rotation_y REAL DEFAULT 0,
    font_size REAL DEFAULT 1.0,
    font_family TEXT DEFAULT 'monospace',
    image_url TEXT,
    use_tv_filter INTEGER DEFAULT 0
  )`);
  db.run(`ALTER TABLE signs ADD COLUMN font_family TEXT DEFAULT 'monospace'`, () => {});
  db.run(`ALTER TABLE signs ADD COLUMN lines TEXT`, () => {});
  db.run(`ALTER TABLE signs ADD COLUMN filter_intensity REAL DEFAULT 1.0`, () => {});
  // Pitch and roll, so a sign can be laid flat and used as a ground label rather
  // than only standing upright. Default 0 keeps every existing sign as it was.
  db.run(`ALTER TABLE signs ADD COLUMN rotation_x REAL DEFAULT 0`, () => {});
  db.run(`ALTER TABLE signs ADD COLUMN rotation_z REAL DEFAULT 0`, () => {});

  // GM-defined custom dice. Shared with every client; only admins may mutate.
  // `faces` is a JSON array of { value } whose length always equals `sides`.
  db.run(`CREATE TABLE IF NOT EXISTS custom_dice (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    sides INTEGER NOT NULL,
    faces TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  // Uniqueness lives in a named index rather than an inline UNIQUE so it can be
  // redefined later (e.g. UNIQUE(name, system)) without rebuilding the table.
  db.run(`CREATE UNIQUE INDEX IF NOT EXISTS idx_custom_dice_name ON custom_dice(name)`, () => {});

  // Character sheets: one sheet per player PER SYSTEM (switching game systems
  // never destroys sheets - the old system's rows stay dormant until switched back)
  db.run(`CREATE TABLE IF NOT EXISTS character_sheets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    system TEXT NOT NULL,
    data TEXT NOT NULL DEFAULT '{}',
    portrait_url TEXT,
    is_npc INTEGER DEFAULT 0,
    npc_label TEXT,
    folder TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  // One sheet per player per system - but NPC sheets (is_npc=1) are exempt,
  // the admin owns many of them
  db.run(`CREATE UNIQUE INDEX IF NOT EXISTS idx_player_sheet
          ON character_sheets(username, system) WHERE is_npc = 0`);

  // A player's other characters, put away, and the health of one with no token to hold it (2026-12-22).
  const characterTables = require('./sheets/characterTables');
  characterTables.TABLES.forEach((sql) => db.run(sql));
  characterTables.COLUMNS.forEach((sql) => db.run(sql, () => {}));

  // NPC sheets attach to rhombus tokens via links so one sheet can back many tokens
  db.run(`CREATE TABLE IF NOT EXISTS npc_sheet_links (
    location_id INTEGER NOT NULL UNIQUE,
    sheet_id INTEGER NOT NULL,
    FOREIGN KEY(sheet_id) REFERENCES character_sheets(id) ON DELETE CASCADE
  )`);

  // The NPC library's folders (2026-12-22), each game's own: which there are, empty ones too, and their order. An NPC is in one by its
  // name (character_sheets.folder); those named before this table was are put in it as the library is first listed (sheets/npcFolders.js).
  db.run(`CREATE TABLE IF NOT EXISTS npc_folders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    system TEXT NOT NULL,
    name TEXT NOT NULL,
    position INTEGER NOT NULL DEFAULT 0
  )`);

  // The headers inside a folder (2026-12-22), such as a building's floors, and which each NPC is under (character_sheets.header_id): one
  // that isn't its folder's counts as none.
  db.run(`CREATE TABLE IF NOT EXISTS npc_headers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    folder_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    position INTEGER NOT NULL DEFAULT 0
  )`);
  db.run(`ALTER TABLE character_sheets ADD COLUMN header_id INTEGER`, () => {});

  // Hits waiting on a token under APPLY DAMAGE CONFIRM (8b6b1; mockup waiting-hits, answered 2026-11-25), until someone
  // APPLYs or DISMISSes them: what it would take, worked out when hit (resistances then), and the words to say it. A token
  // deleted, however, takes its waiting hits with it.
  db.run(`CREATE TABLE IF NOT EXISTS waiting_hits (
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
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run('CREATE INDEX IF NOT EXISTS waiting_hits_by_token ON waiting_hits(location_id)');
  // The tray's line it was said on (8w1), so APPLY and DISMISS can sit under that line; none where it has no line yet.
  db.run('ALTER TABLE waiting_hits ADD COLUMN roll_id INTEGER', () => {});
  // A hit with a SAVE (9d6c3a): its words, and what it would take on a made save (each part halved, then its resistances), for
  // the GM's ALL / HALF / NONE.
  db.run('ALTER TABLE waiting_hits ADD COLUMN save TEXT', () => {});
  db.run('ALTER TABLE waiting_hits ADD COLUMN half_taken INTEGER', () => {});
  // How it was worked out against its target's armor (2026-12-29), as JSON: worked out again on APPLY, as a hit before it may have used the armor up.
  db.run('ALTER TABLE waiting_hits ADD COLUMN armor TEXT', () => {});
  db.run(`CREATE TRIGGER IF NOT EXISTS waiting_hits_token_gone AFTER DELETE ON locations
    BEGIN DELETE FROM waiting_hits WHERE location_id = OLD.id; END`);

  // SEND TO (8b7a; mockup send-to, approved 2026-11-26): a damage roll that reached no target, kept with its line in the log
  // (dice_rolls.id) so the GM's send is the server's own numbers, and each token it was sent to, once (tokens/sendTo.js).
  // Gone with its line when the history is purged.
  db.run(`CREATE TABLE IF NOT EXISTS sendable_rolls (
    roll_id INTEGER PRIMARY KEY,
    system TEXT NOT NULL,
    what TEXT NOT NULL,
    from_name TEXT NOT NULL,
    by_user TEXT,
    total INTEGER NOT NULL,
    parts TEXT NOT NULL
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS roll_sends (
    roll_id INTEGER NOT NULL,
    location_id INTEGER NOT NULL,
    target_name TEXT NOT NULL,
    UNIQUE (roll_id, location_id)
  )`);
  db.run(`CREATE TRIGGER IF NOT EXISTS sendable_rolls_line_gone AFTER DELETE ON dice_rolls
    BEGIN DELETE FROM sendable_rolls WHERE roll_id = OLD.id; DELETE FROM roll_sends WHERE roll_id = OLD.id; END`);

  // A HEALING roll (2026-12-15; mockup healing-spells), kept the same way, and who it healed with how much (tokens/healing.js).
  db.run(`CREATE TABLE IF NOT EXISTS healing_rolls (
    roll_id INTEGER PRIMARY KEY,
    system TEXT NOT NULL,
    what TEXT NOT NULL,
    from_name TEXT NOT NULL,
    by_user TEXT,
    total INTEGER NOT NULL,
    how TEXT NOT NULL
  )`);
  // Temporary health, and the condition it puts on who it goes to (2026-12-28): { id, name } as JSON.
  db.run(`ALTER TABLE healing_rolls ADD COLUMN temp INTEGER DEFAULT 0`, () => {});
  db.run(`ALTER TABLE healing_rolls ADD COLUMN puts_on TEXT`, () => {});
  db.run(`CREATE TABLE IF NOT EXISTS roll_heals (
    roll_id INTEGER NOT NULL,
    target_key TEXT NOT NULL,
    target_name TEXT NOT NULL,
    amount INTEGER NOT NULL
  )`);
  db.run(`CREATE TRIGGER IF NOT EXISTS healing_rolls_line_gone AFTER DELETE ON dice_rolls
    BEGIN DELETE FROM healing_rolls WHERE roll_id = OLD.id; DELETE FROM roll_heals WHERE roll_id = OLD.id; END`);

  // Which of the GM's tokens are riding in which enemy vehicle.
  //
  // Keyed by the token rather than by a character sheet, because an enemy token need not
  // have one — a nameless ganger in the back of a van is a location row and nothing else.
  // It is also the thing that moves, so filtering the seat pickers down to the map the GM
  // is looking at becomes a join rather than a guess.
  //
  // UNIQUE on location_id is the rule "a token is in one seat" expressed once, in the
  // place that cannot drift: no amount of client mischief can seat the same ganger twice.
  // Both foreign keys cascade, so deleting a token or an NPC sheet empties its seat.
  db.run(`CREATE TABLE IF NOT EXISTS vehicle_occupants (
    location_id INTEGER NOT NULL UNIQUE,
    sheet_id INTEGER NOT NULL,
    vehicle_index INTEGER NOT NULL,
    seat TEXT NOT NULL,
    FOREIGN KEY(location_id) REFERENCES locations(id) ON DELETE CASCADE,
    FOREIGN KEY(sheet_id) REFERENCES character_sheets(id) ON DELETE CASCADE
  )`);

  // NPC links ride along in map snapshots (location ids are preserved on load)
  db.run(`ALTER TABLE saved_maps ADD COLUMN npc_links_data TEXT`, () => {});

  // ── Initiative Tracker ────────────────────────────────────────────────────────
  // One row per active combat: its system and mode, and the scenes JOINed to it. Its turn / pass counters are no longer read:
  // each scene counts its own (8a8, below).
  db.run(`CREATE TABLE IF NOT EXISTS initiative_combat (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    turn_counter INTEGER DEFAULT 1,
    pass_counter INTEGER DEFAULT 1,
    system TEXT DEFAULT 'generic',
    mode TEXT DEFAULT 'individual',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  // Migrations: add columns for existing DBs
  db.run(`ALTER TABLE initiative_combat ADD COLUMN system TEXT DEFAULT 'generic'`, () => {});
  db.run(`ALTER TABLE initiative_combat ADD COLUMN mode TEXT DEFAULT 'individual'`, () => {});

  // One row per active scene; combatants JSON ordered highest → lowest.
  db.run(`CREATE TABLE IF NOT EXISTS initiative_scene (
    scene_key TEXT PRIMARY KEY,
    combat_id INTEGER NOT NULL,
    combatants TEXT NOT NULL DEFAULT '[]',
    sides TEXT NOT NULL DEFAULT '[]',
    turn_index INTEGER DEFAULT 0,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(combat_id) REFERENCES initiative_combat(id) ON DELETE CASCADE
  )`);
  db.run(`ALTER TABLE initiative_scene ADD COLUMN sides TEXT NOT NULL DEFAULT '[]'`, () => {});
  // Each scene its own ROUND (and Shadowrun's PASS) (8a8, the user, 2026-11-19: "each initiative should have it's own round
  // counter"): a scene JOINed to another's combat had added one to the combat's shared counter on each of its own laps. Added
  // once; a fight running when it is added keeps the count it had.
  db.run(`ALTER TABLE initiative_scene ADD COLUMN turn_counter INTEGER DEFAULT 1`, (err) => {
    if (!err) db.run(`UPDATE initiative_scene SET turn_counter = COALESCE((SELECT c.turn_counter FROM initiative_combat c WHERE c.id = initiative_scene.combat_id), 1)`, () => {});
  });
  // A condition's EACH TURN rolled by the player, or the GM for an NPC, waiting till rolled (8a9a2, tokens/turnEffects.js).
  db.run(`CREATE TABLE IF NOT EXISTS turn_asks (id INTEGER PRIMARY KEY AUTOINCREMENT, scene_key TEXT NOT NULL, location_id INTEGER NOT NULL,
    player TEXT, condition_id TEXT NOT NULL, effect INTEGER NOT NULL, moment TEXT NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  // Round 1 begun (8a9a): BEGIN fires its START OF ROUND and first turn. A fight running when it is added has begun.
  db.run(`ALTER TABLE initiative_scene ADD COLUMN begun INTEGER DEFAULT 0`, (err) => {
    if (!err) db.run(`UPDATE initiative_scene SET begun = 1`, () => {});
  });
  db.run(`ALTER TABLE initiative_scene ADD COLUMN pass_counter INTEGER DEFAULT 1`, (err) => {
    if (!err) db.run(`UPDATE initiative_scene SET pass_counter = COALESCE((SELECT c.pass_counter FROM initiative_combat c WHERE c.id = initiative_scene.combat_id), 1)`, () => {});
  });

  // Game systems a GM built: a draft the builder edits and the published copy a game runs.
  // See systemBuilder/store.js; published ones are loaded into the game by systemBuilder/runtime.js.
  db.run(`CREATE TABLE IF NOT EXISTS custom_systems (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    draft TEXT NOT NULL,
    published TEXT,
    version INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    published_at DATETIME
  )`);
  // Sharing systems as files (systemBuilder/citysys.js). `origin` is who the system is across
  // servers, kept by every copy installed from its file; `source_hash` is what was installed,
  // so an update can tell a copy edited since; `deleted_at` hides a deleted system while
  // keeping it, so reinstalling its file brings it back with every character played in it.
  db.run(`ALTER TABLE custom_systems ADD COLUMN origin TEXT`, () => {});
  db.run(`ALTER TABLE custom_systems ADD COLUMN source_hash TEXT`, () => {});
  db.run(`ALTER TABLE custom_systems ADD COLUMN deleted_at DATETIME`, () => {});
  // A system made before files existed is its own origin.
  db.run(`UPDATE custom_systems SET origin = id WHERE origin IS NULL`, () => {});

  // GIVE ITEM's GIVEN list (sheets/givenList.js): the last 50 gifts in each game, for the GM's
  // window. `recipients` is the names given it, as JSON. Starts empty; nothing else reads it.
  db.run(`CREATE TABLE IF NOT EXISTS given_items (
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

  // Migration: CP:R's name field was stored as 'handle'; it is now 'name'
  // (uniform across systems — the sheet is the source of truth for player
  // identity, see backend/sheets/identity.js). Copy handle → name once.
  db.all(`SELECT id, data FROM character_sheets WHERE system = 'cyberpunk_red'`, (err, rows) => {
    if (err || !rows) return;
    rows.forEach((row) => {
      let data;
      try { data = JSON.parse(row.data || '{}'); } catch { return; }
      if (data.handle !== undefined && (data.name === undefined || data.name === '')) {
        data.name = data.handle;
        delete data.handle;
        // The one sheet write that deliberately does not go through sheets/mutate.js.
        // This is a migration in the schema-setup block: it runs once while the module is
        // being loaded, before the server is listening and before any socket exists, so
        // there is nothing for it to race with. Routing it through a queue would also
        // mean db.js reaching for a helper that takes `db` as an argument while `db` is
        // still being built.
        db.run(`UPDATE character_sheets SET data = ? WHERE id = ?`, [JSON.stringify(data), row.id]);
      }
    });
  });

  // Migration: CP:R cyberware was a line of free text and is now rows, so that the
  // augmentation window and the Companion import have something to read. The line is all
  // there is to go on — names, and nothing about cost or where anything was installed —
  // so each piece arrives unfiled, which is also how an import arrives.
  //
  // Only when there are no rows yet: re-running this over a sheet somebody has already
  // filled in would duplicate every piece.
  db.all(`SELECT id, data FROM character_sheets WHERE system = 'cyberpunk_red'`, (err, rows) => {
    if (err || !rows) return;
    const cyberware = require('./sheets/cyberware');
    rows.forEach((row) => {
      let data;
      try { data = JSON.parse(row.data || '{}'); } catch { return; }
      const notes = data.cyberware_notes;
      if (!notes || Array.isArray(data[cyberware.FIELD])) return;
      const converted = cyberware.fromNotes(notes);
      if (!converted.length) return;
      data[cyberware.FIELD] = converted;
      // Kept rather than deleted: the parse is a comma split, and if it read somebody's
      // line badly the original is the only way to see what it should have said.
      db.run(`UPDATE character_sheets SET data = ? WHERE id = ?`, [JSON.stringify(data), row.id]);
    });
  });

  // Move the old per-player banks into per-system accounts, once. It starts last in the queue,
  // so every table above exists, but bank operations are told to wait for it right now, while
  // the database is still being opened - before any socket can connect.
  const banksMoved = new Promise((resolve, reject) => {
    db.get('SELECT 1', () => {
      require('./startup/bankAccounts').migrateBankAccounts(db, dbPath).then(resolve, (err) => {
        console.error('[bank] Moving banks to per-system accounts failed, so the bank is unavailable until the next start:', err.message);
        reject(err);
      });
    });
  });
  require('./bank/accounts').setReady(banksMoved);

  // Save each token's current health under every system it could be shown in, once; a system
  // switch waits for it. After the bank move, so the two never share a transaction.
  const tokensSaved = banksMoved.catch(() => {}).then(() => require('./startup/tokenVitals').migrateTokenVitals(db))
    .catch((err) => {
      console.error('[tokens] Saving token health per system failed, so switching systems is unavailable until the next start:', err.message);
      throw err;
    });
  // Then move BLIND and BLEED from the injury map into conditions, once (4e2b1). A switch waits for
  // this too, so it never swaps a row the move is rewriting.
  const conditionsMoved = tokensSaved.then(() => require('./startup/injuryConditions').moveInjuryConditions(db)
    .catch((err) => {
      console.error('[tokens] Moving BLIND and BLEED into conditions failed, so switching systems is unavailable until the next start:', err.message);
      throw err;
    }));
  require('./tokens/vitals').setReady(conditionsMoved);
});

module.exports = db;
