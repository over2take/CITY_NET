// The tables under a player's characters (Phase 9; approved mockup docs/mockups/dead-characters.html, 2026-12-22). db.js makes
// them, and the tests' database the same way.
//
// The character a player is playing is their one row in character_sheets, as it always was, so everything that reads a player's
// sheet reads that one. The others are put away here whole, each keeping the id its sheet has always had, so nothing ever
// takes one character for another: a change meant for a sheet put away since finds no sheet, rather than the wrong one.
//
//   put_away_characters   a sheet's own columns, and `bank`, its money: { account, balances } as its rows were
//   character_health      what a token holds of a character (tokens/vitals.js FIELDS), for one with no token to hold it: put
//                         away, or played with none on the map. Kept as a player's token is removed, by whatever removes it.

const { FIELDS } = require('../tokens/vitals');
const { DEFAULT_SYSTEM } = require('./templates');

const RUNNING = `COALESCE((SELECT value FROM global_settings WHERE key = 'game_system'), '${DEFAULT_SYSTEM}')`;
const from = (row) => FIELDS.map((f) => `${row}.${f}`).join(', ');

const TABLES = [
  `CREATE TABLE IF NOT EXISTS put_away_characters (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL,
    system TEXT NOT NULL,
    data TEXT NOT NULL DEFAULT '{}',
    portrait_url TEXT,
    backdrop_url TEXT,
    bank TEXT NOT NULL DEFAULT '{}',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  'CREATE INDEX IF NOT EXISTS idx_put_away ON put_away_characters(username, system)',
  `CREATE TABLE IF NOT EXISTS character_health (
    sheet_id INTEGER PRIMARY KEY,
    hp_current INTEGER,
    hp_max INTEGER,
    hp_temp INTEGER,
    melee_ac INTEGER,
    ranged_ac INTEGER,
    injuries TEXT DEFAULT '{}',
    conditions TEXT DEFAULT '[]',
    dying TEXT
  )`,
  // The running game's from the token itself, and the other games' from where they wait (token_vitals).
  `CREATE TRIGGER IF NOT EXISTS player_token_gone AFTER DELETE ON locations WHEN OLD.shape = 'rhombus' AND OLD.owner IS NOT NULL
    BEGIN
      INSERT OR REPLACE INTO character_health (sheet_id, ${FIELDS.join(', ')})
        SELECT s.id, ${from('OLD')} FROM character_sheets s WHERE s.username = OLD.owner AND s.is_npc = 0 AND s.system = ${RUNNING};
      INSERT OR REPLACE INTO character_health (sheet_id, ${FIELDS.join(', ')})
        SELECT s.id, ${from('v')} FROM character_sheets s JOIN token_vitals v ON v.system = s.system
        WHERE v.location_id = OLD.id AND s.username = OLD.owner AND s.is_npc = 0 AND s.system <> ${RUNNING};
    END`,
];

/** The picture behind a character's card, where the face is in their portrait (portraitCrop.js) and their token's ring (tokenRing.js), for a database from before: run with its error let go. An NPC's
 * token's color too, which a player's token has itself. */
const COLUMNS = [
  ...['character_sheets', 'put_away_characters'].flatMap((t) => ['backdrop_url', 'portrait_crop', 'token_ring'].map((c) => `ALTER TABLE ${t} ADD COLUMN ${c} TEXT`)),
  'ALTER TABLE character_sheets ADD COLUMN token_color TEXT',
];

module.exports = { TABLES, COLUMNS };
