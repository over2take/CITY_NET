// A token's defense kept as its sheet has it, in a game whose defense is FROM THE SHEET (systemBuilder/sheetDefense.js; approved mockup
// docs/mockups/hits-and-defense.html, section 2, 2026-12-28). The number stays on the token (melee_ac, ranged_ac), where every attack,
// window and saved map reads it. It is put there after every write to a sheet, whatever wrote it: armor worn, a condition, a level, the GM
// typing (mutate.js setAfterWrite); for a whole game when its rules change, it starts being played or the server starts; for one token as
// it is placed or given a sheet; and once more as it is attacked. A token with no sheet keeps the number typed on it.
//
// An NPC's is its sheet's as that token's conditions leave it (sheets/npcConditions.js), so two tokens of one sheet may differ. One that reads
// hit points (a penalty while hurt) reads that token's, and follows as they change (dyingTable.js noticeHealth).
//
// Only in the game being played, whose defenses are on the tokens. One at a time, each reading the sheet as it is by then, so two writes
// close together never leave the older number.

const { MINE, defenseRuleOf, sheetDefense, tokenDefense, adjustOn, withTyped } = require('../systemBuilder/sheetDefense');
const { mutateSheetAsync } = require('../sheets/mutate');
const { wornOn } = require('../sheets/npcConditions');
const { HEALTH, numbersIn } = require('../sheets/tokenNumbers');

const get = (db, sql, args = []) => new Promise((ok, no) => db.get(sql, args, (e, row) => (e ? no(e) : ok(row || null))));
const all = (db, sql, args = []) => new Promise((ok, no) => db.all(sql, args, (e, rows) => (e ? no(e) : ok(rows || []))));
const run = (db, sql, args = []) => new Promise((ok, no) => db.run(sql, args, (e) => (e ? no(e) : ok())));
const parse = (text) => { try { return JSON.parse(text || '{}') || {}; } catch { return {}; } };

let last = Promise.resolve();
const inTurn = (job) => { const mine = last.then(job); last = mine.catch(() => {}); return mine; };

/** The game being played, where its defense comes from the sheet: { system, definition }; else null. */
const following = async (db, runtime) => {
  const game = await get(db, "SELECT value FROM global_settings WHERE key = 'game_system'");
  const definition = game && game.value ? runtime.definitionOf(game.value) : null;
  return definition && defenseRuleOf(definition) ? { system: game.value, definition, runtime } : null;
};

const keyOf = (sheet, token) => (sheet.is_npc ? String(token.id) : MINE);

/** The sheet behind a token in `system`: a player's by their name, an NPC's by its link; null for none. */
const sheetOf = (db, system, token) => (token.shape === 'rhombus'
  ? (token.owner ? get(db, 'SELECT id, username, is_npc, data FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0', [token.owner, system]) : Promise.resolve(null))
  : get(db, `SELECT cs.id, cs.username, cs.is_npc, cs.data FROM npc_sheet_links l JOIN character_sheets cs ON cs.id = l.sheet_id
      WHERE l.location_id = ? AND cs.system = ? AND cs.is_npc = 1`, [token.id, system]));

/** The tokens a sheet is on. */
const tokensOf = (db, sheet) => (sheet.is_npc
  ? all(db, `SELECT loc.id, loc.melee_ac, loc.ranged_ac, loc.hp_current, loc.hp_max, loc.hp_temp, loc.conditions FROM npc_sheet_links l JOIN locations loc ON loc.id = l.location_id
      WHERE l.sheet_id = ? AND loc.shape IN ('enemy_rhombus', 'friendly_rhombus')`, [sheet.id])
  : all(db, "SELECT id, melee_ac, ranged_ac, hp_current, hp_max, hp_temp FROM locations WHERE shape = 'rhombus' AND owner = ?", [sheet.username]));

/** What one of a sheet's tokens puts on it: its hit points, never the defense worked out here, and an NPC's its conditions (a player's are on their sheet). */
const wornFor = async (db, { runtime, system }, sheet, token) => (sheet.is_npc
  ? wornOn(db, { runtime, system, token, how: { only: HEALTH } }) : numbersIn(runtime, system, token, { only: HEALTH }));
/** A sheet as it is for one of its tokens. */
const dataFor = async (db, game, sheet, token) => (await wornFor(db, game, sheet, token)).wear(parse(sheet.data));

/** One sheet's tokens given its number; whether any moved. */
const putOn = async (db, game, sheet) => {
  let moved = false;
  for (const token of await tokensOf(db, sheet)) {
    const to = tokenDefense(game.definition, await dataFor(db, game, sheet, token), keyOf(sheet, token));
    if (!to || (to.melee === token.melee_ac && to.ranged === (token.ranged_ac ?? null))) continue;
    await run(db, 'UPDATE locations SET melee_ac = ?, ranged_ac = ? WHERE id = ?', [to.melee, to.ranged, token.id]);
    moved = true;
  }
  return moved;
};

/** What the browsers are told: the map, and a player's open sheets, whose vitals box shows it. */
const tell = (io, system, sheet) => {
  if (!io) return;
  io.emit('dataUpdated', { isRhombusOnly: true });
  if (!sheet.is_npc) io.emit('sheetUpdated', { username: sheet.username, system });
};

const quiet = (job) => job.catch((e) => { console.error('[defense] not brought in step:', e.message); return false; });

/** After a sheet is written: its tokens. Resolves to whether any moved; never rejects. */
const syncSheetDefense = (db, { io = null, runtime, sheetId }) => quiet(inTurn(async () => {
  const game = await following(db, runtime);
  const sheet = game && await get(db, 'SELECT id, username, is_npc, data FROM character_sheets WHERE id = ? AND system = ?', [sheetId, game.system]);
  if (!sheet || !await putOn(db, game, sheet)) return false;
  tell(io, game.system, sheet);
  return true;
}));

/** The hook sheets/mutate.js calls after each write; not a query asked unless a game here takes its defense from the sheet. */
const sheetDefenseHook = ({ io, runtime }) => (db, sheetId) => (runtime.list().some((s) => defenseRuleOf(runtime.definitionOf(s.id)))
  ? syncSheetDefense(db, { io, runtime, sheetId }) : Promise.resolve(false));

/** Every token of the game being played, where that is `system` or none is named. Resolves to whether any moved; the map is told. */
const syncAllDefense = (db, { io = null, runtime, system = null }) => quiet(inTurn(async () => {
  const game = await following(db, runtime);
  if (!game || (system && game.system !== system)) return false;
  let moved = false;
  for (const sheet of await all(db, 'SELECT id, username, is_npc, data FROM character_sheets WHERE system = ?', [game.system])) {
    if (!await putOn(db, game, sheet)) continue;
    moved = true;
    if (io && !sheet.is_npc) io.emit('sheetUpdated', { username: sheet.username, system: game.system });
  }
  if (moved && io) io.emit('dataUpdated', { isRhombusOnly: true });
  return moved;
}));

/** One token, as it is placed, given a sheet or attacked. */
const syncTokenDefense = async (db, { io = null, runtime, tokenId }) => {
  const at = await quiet(followed(db, runtime, tokenId));
  return at ? syncSheetDefense(db, { io, runtime, sheetId: at.sheet.id }) : false;
};

/** Where a token's defense is its sheet's: { system, definition, sheet, data, token, key }, `data` the sheet as it is for that token; null where it is the number typed on it. */
const followed = async (db, runtime, tokenId) => {
  const game = await following(db, runtime);
  const token = game && await get(db, 'SELECT id, shape, owner, conditions, hp_current, hp_max, hp_temp FROM locations WHERE id = ?', [tokenId]);
  const sheet = token && await sheetOf(db, game.system, token);
  if (!sheet) return null;
  const data = await dataFor(db, game, sheet, token);
  return sheetDefense(game.definition, data) ? { ...game, sheet, data, token, key: keyOf(sheet, token) } : null;
};

/**
 * A token's defense typed where it is its sheet's, or `to` null for BACK TO THE SHEET'S: the difference kept on the sheet, and its tokens
 * following. Answers what is on it now, { melee, ranged }; null where it isn't its sheet's, so is typed on the token as ever.
 */
const typeDefense = async (db, { io = null, runtime, tokenId, to }) => {
  const at = await followed(db, runtime, tokenId);
  if (!at) return null;
  // Measured from the number this token has, all it puts on the sheet on.
  const worn = await wornFor(db, at, at.sheet, at.token);
  await mutateSheetAsync(db, at.sheet.id, (data) => worn.bare(withTyped(at.definition, worn.wear(data), at.key, to)));
  await syncSheetDefense(db, { io, runtime, sheetId: at.sheet.id });
  const row = await get(db, 'SELECT melee_ac, ranged_ac FROM locations WHERE id = ?', [tokenId]);
  return row ? { melee: row.melee_ac, ranged: row.ranged_ac ?? null } : null;
};

/** What the GM is shown beside a token's defense: { sheet: { melee, ranged }, by: { melee, ranged } }; null where it is typed on the token. */
const defenseShown = async (db, runtime, tokenId) => {
  const at = await followed(db, runtime, tokenId);
  if (!at) return null;
  return { sheet: sheetDefense(at.definition, at.data), by: adjustOn(at.data, at.key) };
};

module.exports = { sheetDefenseHook, syncSheetDefense, syncAllDefense, syncTokenDefense, followed, typeDefense, defenseShown };
