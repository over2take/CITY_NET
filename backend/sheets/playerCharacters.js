// The GM's PLAYER CHARACTERS in NPC_LIBRARY.EXE (Phase 9; approved mockup docs/mockups/dead-characters.html, 2026-12-22): every
// character of every player in the game running, played or put away (characterLibrary.js), and what the GM does with them there.
//
//   BRING BACK        a dead one healed by 1, as the game's own HEAL heals, so they are down no longer; put away, they stay so
//   TURN INTO AN NPC  a copy with a sheet of its own; the player keeps theirs
//   REMOVE            for good, one put away only: the one being played is on the table
//
// PLAY is characterLibrary.js's, over the socket. All of it is the main GM's alone, not a player's given
// editing: who is dead is told nobody else here, and only the GM removes a character.

const { holdSheets } = require('./mutate');
const identity = require('./identity');
const { inTurn, tokenOf, nameOf, parse } = require('./characterLibrary');
const { q, fail } = require('./npcFolders');
const { listNpcs, nextName } = require('./npcLibrary');
const { getLinkedFields, applyDerived, fillTokenFields } = require('./templates');
const runtime = require('../systemBuilder/runtime');
const { applyHealthAction, outNow } = require('../systemBuilder/health');
const { stateOf } = require('../systemBuilder/dying');
const { TABLE_KEYS, SEAT_KEYS } = require('../systemBuilder/characterFile');
const { TOKEN_MAX_KEY } = require('../systemBuilder/tokenMax');
const { maxOf } = require('./characterFile');
const { noticeHealth } = require('../tokens/dyingTable');
const { publicTokenConditions } = require('../tokens/conditions');

const MINE = `shape = 'rhombus' AND owner = ?`;
const HEALTH = 'hp_current, hp_max, hp_temp, dying';

/** Everyone's sheet in a game, played or put away; one opened and still blank is nobody yet, unless others are put away for them. */
const everyone = async (db, system) => {
  const rows = await q(db, 'all', `SELECT id, username, data, portrait_url, 1 AS playing FROM character_sheets WHERE system = ? AND is_npc = 0
    UNION ALL SELECT id, username, data, portrait_url, 0 FROM put_away_characters WHERE system = ? ORDER BY username COLLATE NOCASE, playing DESC, id`, [system, system]);
  return rows.map((r) => ({ ...r, data: parse(r.data) }))
    .filter((r, i, all) => Object.keys(r.data).length > 0 || all.some((o) => o.username === r.username && o.id !== r.id));
};

/** The health of one of them: their token's while they are played on the map, else what is kept (characterTables.js); null for none. */
const healthRow = async (db, { id, username, playing }, columns = HEALTH) => {
  const token = playing ? await tokenOf(db, username) : null;
  const row = token ? await q(db, 'get', `SELECT ${columns} FROM locations WHERE id = ?`, [token.id])
    : await q(db, 'get', `SELECT ${columns} FROM character_health WHERE sheet_id = ?`, [id]);
  return { token: token ? token.id : null, row: row || null };
};

/** [{ id, username, name, portrait_url, playing, hp_current, hp_max, state }]: a name '' till it has one, `state` dying, stable or dead. */
const listPlayerCharacters = async (db, system) => {
  const out = [];
  for (const c of await everyone(db, system)) {
    const { row } = await healthRow(db, c);
    const down = row && stateOf(row.dying);
    out.push({
      id: c.id, username: c.username, name: nameOf(system, c.data), portrait_url: c.portrait_url || null, playing: !!c.playing,
      hp_current: row ? row.hp_current : null, hp_max: row ? row.hp_max : null, state: down ? down.state : null,
    });
  }
  return out;
};

const one = async (db, system, id) => {
  const found = (await everyone(db, system)).find((c) => c.id === Number(id));
  if (!found) throw fail(404, 'No such character');
  return found;
};

/** A put-away character's sheet to look at: their own health, armor and money in the fields that show them. */
const readPutAway = async (db, system, id) => {
  const row = await q(db, 'get', 'SELECT * FROM put_away_characters WHERE id = ? AND system = ?', [Number(id), system]);
  if (!row) throw fail(404, 'They are not put away any more');
  const { row: health } = await healthRow(db, row, `${HEALTH}, melee_ac, ranged_ac, conditions`);
  const [data, linked, bank] = [parse(row.data), getLinkedFields(system), parse(row.bank)];
  fillTokenFields(linked, health, data);
  for (const [field, source] of Object.entries(linked)) if (source === 'bank_balance') data[field] = bank.account ? bank.account.balance : 0;
  return { id: row.id, username: row.username, system, data, portrait_url: row.portrait_url, conditions: health ? publicTokenConditions(health.conditions) : null };
};

/** Health up by just enough to be down no longer, by the game's own HEAL: { token, sheetPatch }, or null where it can't. */
const upAgain = (health, token, sheet) => {
  const amount = 1 - Math.min(0, Number(token.current) || 0);
  // Harm heals one level at a time: the lowest with any.
  const tries = health && health.model === 'harm' ? (health.levels || []).map((l) => ({ level: l.id })) : [{}];
  for (const at of tries) {
    const made = applyHealthAction(health, token, sheet, { kind: 'heal', amount, ...at });
    if (made.ok && !outNow(health, made.token, { ...sheet, ...made.sheetPatch })) return made;
  }
  return null;
};

/** A dead character back, where they are: on the map, or put away until played. */
const bringBack = (db, io, system, id) => inTurn(async () => {
  const who = await one(db, system, id);
  const name = nameOf(system, who.data) || who.username;
  const { token } = await holdSheets([who.id], async () => {
    // Read again: a hit or a heal may have landed since.
    const table = who.playing ? 'character_sheets' : 'put_away_characters';
    const data = parse((await q(db, 'get', `SELECT data FROM ${table} WHERE id = ?`, [who.id])).data);
    const { token: on, row } = await healthRow(db, who);
    if (stateOf(row && row.dying)?.state !== 'dead') throw fail(409, 'They are not dead');
    const made = upAgain(runtime.health(system), { current: row.hp_current, max: row.hp_max, temp: row.hp_temp }, data);
    if (!made) throw fail(409, 'Heal them in the HEALTH folder of their token');
    if (Object.keys(made.sheetPatch).length) {
      const next = { ...data, ...made.sheetPatch };
      applyDerived(system, next);
      await q(db, 'run', `UPDATE ${table} SET data = ? WHERE id = ?`, [JSON.stringify(next), who.id]);
    }
    const now = [made.token.current, made.token.max, made.token.temp];
    if (on) await q(db, 'run', `UPDATE locations SET hp_current = ?, hp_max = ?, hp_temp = ? WHERE ${MINE}`, [...now, who.username]);
    else await q(db, 'run', 'UPDATE character_health SET hp_current = ?, hp_max = ?, hp_temp = ?, dying = NULL WHERE sheet_id = ?', [...now, who.id]);
    return { token: on };
  });
  // On the map: down no longer, and said to them and the GM, as any heal is.
  if (token) await noticeHealth(db, { runtime, owner: who.username });
  io.emit('dataUpdated', { isRhombusOnly: true });
  io.emit('sheetUpdated', { username: who.username, system });
  return { name, playing: !!who.playing };
});

/** What an NPC has no use for: what was the table's moment, their seat, and being made or leveled up. */
const NOT_AN_NPCS = [...TABLE_KEYS, ...SEAT_KEYS, '_creating', '_leveling', '_levels_owed'];
/** Their maximum as theirs, without what a condition on them moves it by; null where they have none. */
const ownMax = (system, data, token, row) => {
  if (!row || !(row.hp_max > 0)) return null;
  const definition = runtime.definitionOf(system);
  // Off the map, what their features added is already in it, said of the token they were last on (tokenMax.js).
  const on = token ?? data[TOKEN_MAX_KEY]?.token;
  return definition ? maxOf(definition, data, { id: on, hp_max: row.hp_max }) : row.hp_max;
};

/** Each of `ids` as a new NPC, a copy with a sheet of its own, in `to` ({ folder, header_id }), named as they are or the next name free. */
const turnIntoNpcs = async (db, system, ids, to, by) => {
  if (!Array.isArray(ids) || !ids.length) throw fail(400, 'ids is a list of characters');
  const all = await everyone(db, system);
  const taken = new Set((await listNpcs(db, system)).map((n) => String(n.npc_label).toUpperCase()));
  const made = [];
  for (const who of all.filter((c) => ids.includes(c.id))) {
    const name = nameOf(system, who.data) || who.username;
    const called = taken.has(name.toUpperCase()) ? nextName(name, taken) : name;
    taken.add(called.toUpperCase());
    const { token, row } = await healthRow(db, who);
    const sheet = Object.fromEntries(Object.entries(who.data).filter(([k]) => !NOT_AN_NPCS.includes(k)));
    sheet[identity.nameField(system)] = called;
    const max = ownMax(system, who.data, token, row);
    if (max) sheet.hp_max = max;
    applyDerived(system, sheet);
    const { lastID } = await q(db, 'run', 'INSERT INTO character_sheets (username, system, data, is_npc, npc_label, portrait_url, folder, header_id) VALUES (?, ?, ?, 1, ?, ?, ?, ?)',
      [by, system, JSON.stringify(sheet), called, who.portrait_url, to.folder, to.header_id]);
    made.push({ id: lastID, npc_label: called });
  }
  if (!made.length) throw fail(404, 'No such character');
  return { made };
};

/** One put away gone for good: sheet, gear, health and money. */
const removeCharacter = (db, io, system, id) => inTurn(async () => {
  const who = await one(db, system, id);
  if (who.playing) throw fail(409, 'They are being played. Play another of theirs first');
  await q(db, 'run', 'DELETE FROM put_away_characters WHERE id = ?', [who.id]);
  await q(db, 'run', 'DELETE FROM character_health WHERE sheet_id = ?', [who.id]);
  io.emit('sheetUpdated', { username: who.username, system });
  return { name: nameOf(system, who.data) || who.username };
});

module.exports = { listPlayerCharacters, readPutAway, bringBack, turnIntoNpcs, removeCharacter };
