// EXPORT and IMPORT of a whole character at the table (Phase 9; approved mockup docs/mockups/dead-characters.html, 2026-12-22):
// reads the character with their token and money for the file (systemBuilder/characterFile.js), and brings one in over the
// character being played. Games made in the builder; the built-in ones after 2.0.
//
// Brought in, they are as the file has them: rested, with no conditions, the file's maximum and armor class on every token of
// theirs. The player's portrait, their seat in a vehicle and their bank stay as they were. Not in a fight, as it would heal
// them, unless the GM does it; and not with a hit waiting on them, which was the other character's. The log says it, for everyone.

const { mutateSheet } = require('./mutate');
const { applyDerived } = require('./templates');
const identity = require('./identity');
const runtime = require('../systemBuilder/runtime');
const { buildFile, readFile, fileName, ownOnly, STAYS } = require('../systemBuilder/characterFile');
const { fullHealth } = require('../systemBuilder/resting');
const { reachOf } = require('../systemBuilder/rests');
const { withUpload, CREATING_KEY } = require('../systemBuilder/creation');
const { TOKEN_MAX_KEY, bonusOf, moveFor, moveToFormula, syncTokenMax } = require('../systemBuilder/tokenMax');
const { partOn } = require('../systemBuilder/parts');
const { healthOf } = require('../systemBuilder/levels');
const { formatAmount } = require('../systemBuilder/currencies');
const { syncConditionsOnSheet } = require('./conditionsOnSheet');
const { syncSheetDefense } = require('../tokens/sheetDefense');
const { parseTokenConditions } = require('../tokens/conditions');
const { defenseProblem } = require('../tokens/defense');
const { inFight } = require('../tokens/dyingTable');
const { hitsOn } = require('../tokens/waitingHits');
const accounts = require('../bank/accounts');
const currencies = require('../bank/currencies');
const { withThrow } = require('../utils/diceThrow');

const LOG_COLOR = '#00ff00';

const get = (db, sql, args = []) => new Promise((ok, no) => db.get(sql, args, (e, row) => (e ? no(e) : ok(row))));
const run = (db, sql, args = []) => new Promise((ok, no) => db.run(sql, args, (e) => (e ? no(e) : ok())));
const asked = (fn) => new Promise((ok, no) => fn((e, v) => (e ? no(e) : ok(v))));
const parse = (text) => { try { return JSON.parse(text || '{}'); } catch { return {}; } };

/** The character's token, the city's first as their sheet reads it (ownToken.js). */
const tokenOf = (db, username) => get(db, `SELECT id, shape, owner, hp_current, hp_max, hp_temp, melee_ac, ranged_ac, conditions, dying FROM locations
  WHERE shape = 'rhombus' AND owner = ? ORDER BY (battle_map_id IS NULL) DESC, id LIMIT 1`, [username]);
const systemRow = async (db, id) => {
  const row = await get(db, 'SELECT id, origin, name, version FROM custom_systems WHERE id = ?', [id]);
  return row ? { id: row.id, origin: row.origin || row.id, name: row.name, version: row.version } : null;
};
const sheetOf = (db, username, system) => get(db, 'SELECT id, data FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0', [username, system]);

/** Their money in words, a balance or debt of none left out: ["120 gp", "OWES 5 gp"]. `kept`, the money put away with them, or the bank's. */
const moneyWords = async (db, username, system, definition, kept) => {
  if (!partOn(definition, 'bank')) return [];
  const list = runtime.currenciesIn(system);
  const said = (n, currency) => (currency ? formatAmount(currency, n) : `${n}`);
  const held = kept ? (list.length ? list.map((c, i) => (i ? (kept.balances || []).find((b) => b.currency === c.id) : kept.account)) : [kept.account])
    : list.length ? await asked((cb) => currencies.all(db, username, system, cb)) : [await asked((cb) => accounts.get(db, username, system, cb))];
  return held.flatMap((h, i) => [...(h && h.balance ? [said(h.balance, list[i])] : []), ...(h && h.debt ? [`OWES ${said(h.debt, list[i])}`] : [])]);
};

/** The game asked about, or why this can't be done in it. */
const gameOf = async (db, system) => {
  const definition = runtime.definitionOf(system);
  const row = definition ? await systemRow(db, system) : null;
  return row ? { definition, row } : { error: 'Only in a game made in the builder' };
};
/** The same to bring one in, which is SHEET IMPORT's to allow, as every other upload is. */
const importGameOf = async (db, system) => {
  const game = await gameOf(db, system);
  return game.error || partOn(game.definition, 'sheet_import') ? game : { error: 'This game has SHEET IMPORT off' };
};

/** Their maximum without the conditions on them, which can move it: what it goes back to when they come off. */
const maxOf = (definition, data, token) => {
  const own = { ...ownOnly(definition, data), ...(data[TOKEN_MAX_KEY] ? { [TOKEN_MAX_KEY]: data[TOKEN_MAX_KEY] } : {}) };
  const move = moveToFormula(definition, own, token.id, token.hp_max) || moveFor(definition, own, token.id);
  return (token.hp_max || 0) + (move ? move.by : 0);
};

/** One of theirs put away (characterTables.js), as the file reads one: { data, token, kept }, the token as it was, or null. */
const putAwayOf = async (db, username, system, id) => {
  const row = await get(db, 'SELECT data, bank FROM put_away_characters WHERE id = ? AND username = ? AND system = ?', [id, username, system]);
  if (!row) return null;
  const data = parse(row.data);
  const health = await get(db, 'SELECT * FROM character_health WHERE sheet_id = ?', [id]);
  // What their features added to the maximum is said of the token they were last on.
  return { data, token: health ? { ...health, id: data[TOKEN_MAX_KEY]?.token } : null, kept: parse(row.bank) };
};

/** A character's file, for whoever plays them or the GM: buildFile's answer and `filename`, or { ok: false, error }. `id` for one put away. */
const exportCharacter = async (db, { system, username, id }) => {
  const game = await gameOf(db, system);
  if (game.error) return { ok: false, error: game.error };
  const away = id === undefined ? null : await putAwayOf(db, username, system, id);
  if (id !== undefined && !away) return { ok: false, error: 'They are not put away any more' };
  const sheet = away || await sheetOf(db, username, system);
  if (!sheet) return { ok: false, error: 'They have no character yet' };
  const data = away ? away.data : parse(sheet.data);
  const t = away ? away.token : await tokenOf(db, username);
  const healthOn = partOn(game.definition, 'token_health');
  const made = buildFile(game.definition, {
    system: game.row,
    data,
    token: t ? {
      current: t.hp_current, max: healthOn ? maxOf(game.definition, data, t) : 0, temp: t.hp_temp, conditions: parseTokenConditions(t.conditions), down: !!t.dying && t.dying !== 'null',
      ...(partOn(game.definition, 'combat') ? { melee: t.melee_ac, ranged: t.ranged_ac } : {}),
    } : null,
    money: await moneyWords(db, username, system, game.definition, away && away.kept),
    who: username,
    work: (d) => { applyDerived(system, d); return d; },
  });
  return made.ok ? { ...made, filename: fileName(made.name) } : made;
};

/** Why `username` can't have a character brought in just now, in words, or null. */
const heldUp = async (db, { system, username, gm }) => {
  const token = await tokenOf(db, username);
  if (!gm && await inFight(db, { shape: 'rhombus', owner: username })) return 'Not during a fight. Your GM can';
  if (token && (await new Promise((ok) => hitsOn(db, token, system, ok))).length) return 'A hit is waiting on their HEALTH. Apply or dismiss it first';
  return null;
};

/** A file as IMPORT shows it before anything is done: who it is, and who it would replace. */
const previewCharacter = async (db, { system, username, file, gm = false }) => {
  const game = await importGameOf(db, system);
  if (game.error) return { ok: false, error: game.error };
  const read = readFile(game.definition, file, game.row);
  if (!read.ok) return read;
  const [mine, token, refused] = [await sheetOf(db, username, system), await tokenOf(db, username), await heldUp(db, { system, username, gm })];
  const had = mine ? parse(mine.data) : {};
  const { sheet, ...shown } = read;
  // Their maximum has nowhere to go with no token on the map, unless the game works it out for the next one.
  const lost = !token && !!read.max && partOn(game.definition, 'token_health') && healthOf(game.definition).how === 'as_is';
  return {
    ...shown, ...(lost ? { noToken: true } : {}), here: game.row.version, over: typeof had.name === 'string' && had.name.trim() ? had.name.trim() : null, ...(refused ? { refused } : {}),
  };
};

/** The character in `file` brought in over the one `username` plays; `by` the GM's name where it is theirs. { ok, name } or { ok: false, error }. */
const importCharacter = async (db, io, { system, username, file, gm = false, by = null }) => {
  const game = await importGameOf(db, system);
  if (game.error) return { ok: false, error: game.error };
  const { definition } = game;
  const read = readFile(definition, file, game.row);
  if (!read.ok) return read;
  const row = await sheetOf(db, username, system);
  if (!row) return { ok: false, error: 'They have no sheet to bring it into yet' };
  const refused = await heldUp(db, { system, username, gm });
  if (refused) return { ok: false, error: refused };

  const token = await tokenOf(db, username);
  const mine = `shape = 'rhombus' AND owner = ?`;
  // The token first: their old conditions gone before the sheet is written, so what their new gear puts on (bandConditions.js) stays.
  if (token) {
    await run(db, `UPDATE locations SET conditions = '[]', dying = NULL, hp_temp = 0 WHERE ${mine}`, [username]);
    if (partOn(definition, 'token_health') && read.max) await run(db, `UPDATE locations SET hp_max = ?, hp_current = ? WHERE ${mine}`, [read.max, read.max, username]);
    if (read.armor && !defenseProblem(system, gm)) await run(db, `UPDATE locations SET melee_ac = ?, ranged_ac = ? WHERE ${mine}`, [read.armor.melee, read.armor.ranged, username]);
  }
  await new Promise((ok, no) => mutateSheet(db, row.id, (had) => {
    const next = { ...Object.fromEntries(Object.entries(had).filter(([k]) => STAYS.includes(k))), ...read.sheet };
    // Made already, whatever the game asks of a new one.
    if (!next[CREATING_KEY]) Object.assign(next, withUpload(definition, next));
    // The file's maximum has their features' part in it: said, so it isn't added again (tokenMax.js).
    if (token && read.max) next[TOKEN_MAX_KEY] = { token: token.id, amount: bonusOf(definition, next) };
    // A file with no maximum (they had no token): the token's stays, less what the last character's features added to it.
    else if (had[TOKEN_MAX_KEY]) next[TOKEN_MAX_KEY] = had[TOKEN_MAX_KEY];
    applyDerived(system, next);
    return next;
  }, (e) => (e ? no(e) : ok())));
  await new Promise((ok) => syncTokenMax(db, system, username, ok));
  const health = reachOf(definition).health;
  if (token && partOn(definition, 'token_health') && health && health.model !== 'none') {
    const [now, stored] = [await tokenOf(db, username), await sheetOf(db, username, system)];
    const full = fullHealth(health, { current: now.hp_current, max: now.hp_max }, parse(stored.data)).token;
    await run(db, `UPDATE locations SET hp_current = ?, hp_max = ? WHERE ${mine}`, [full.current, full.max, username]);
  }
  await syncConditionsOnSheet(db, { username, io, runtime });
  await syncSheetDefense(db, { io, runtime, sheetId: row.id });
  await new Promise((ok) => identity.syncToken(db, system, username, ok));

  const line = `${gm && by ? `${by} (GM)` : username} IMPORTED ${read.name.toUpperCase()}${read.is ? `, ${read.is}` : ''}, FROM A FILE${gm && by ? ` FOR ${username}` : ''}`;
  await run(db, 'INSERT INTO dice_rolls (username, total, results, color, historyString) VALUES (?, ?, ?, ?, ?)', [username, 0, '{}', LOG_COLOR, line]);
  io.emit('diceRollBroadcast', withThrow({ userName: read.name, account: username, results: {}, modifiers: [], color: LOG_COLOR, total: 0, historyString: line, quiet: true }));
  io.emit('dataUpdated', { isRhombusOnly: true });
  io.emit('sheetUpdated', { username, system });
  return { ok: true, name: read.name };
};

module.exports = { heldUp, maxOf, exportCharacter, previewCharacter, importCharacter };
