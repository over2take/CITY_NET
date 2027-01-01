// A condition put on by a feature (2026-12-28; approved mockup docs/mockups/features-and-dice.html, part 3; systemBuilder/putsOn.js): on the
// one who used it, at once, or on who they send it to (healing.js). On already, one with a number adds or keeps the higher as it says, any
// other stays as it is. Every token of a player's is them; an NPC's is the one token.

const { parseTokenConditions, withPutOn } = require('./conditions');
const { npcTokenOf } = require('./thisTurn');

const get = (db, sql, args) => new Promise((ok, no) => db.get(sql, args, (e, row) => (e ? no(e) : ok(row))));
const run = (db, sql, args) => new Promise((ok, no) => db.run(sql, args, (e) => (e ? no(e) : ok())));

/** A condition put on a token (conditions.js withPutOn) and written: a player's (`owner`) on each they have, or the one row. Gives what withPutOn does. */
const putOnToken = async (db, { id, owner = null }, condition, offered) => {
  const row = await get(db, 'SELECT conditions FROM locations WHERE id = ?', [id]);
  const put = row ? withPutOn(parseTokenConditions(row.conditions), condition, offered) : null;
  if (!put || !put.changed) return put;
  const [sql, args] = owner ? ["UPDATE locations SET conditions = ? WHERE shape = 'rhombus' AND owner = ?", [JSON.stringify(put.list), owner]]
    : ['UPDATE locations SET conditions = ? WHERE id = ?', [JSON.stringify(put.list), id]];
  await run(db, sql, args);
  return put;
};

/** A character's own token: a player's, or the one of an NPC's its sheet was opened from (else its first). { id, owner }, or null. */
const ownToken = async (db, { username, npc = null, locationId = null }) => {
  if (npc) { const t = await npcTokenOf(db, npc.id, Number.isInteger(locationId) ? locationId : null); return t ? { id: t.id, owner: null } : null; }
  const t = await get(db, "SELECT id FROM locations WHERE shape = 'rhombus' AND owner = ? ORDER BY id LIMIT 1", [username]);
  return t ? { id: t.id, owner: username } : null;
};

/** Told once on: every map, a player's sheet given its condition (sheets/conditionsOnSheet.js), and an NPC's token (`npcs`) the defense its own leaves. */
const tellPutOn = async (db, { io, runtime }, owners, npcs = []) => {
  io.emit('dataUpdated', { isRhombusOnly: true });
  // Loaded here: it loads the sheets, which load this module's neighbors.
  for (const username of owners) await require('../sheets/conditionsOnSheet').syncConditionsOnSheet(db, { username, io, runtime });
  for (const tokenId of npcs) await require('./sheetDefense').syncTokenDefense(db, { io, runtime, tokenId });
};

/** PUTS ON themselves, `who` as ownToken takes them: the log's words, saying so where they have no token to hold it. Null: nothing to say. */
const putOnThemselves = async (db, { io, runtime, system, who }, putsOn) => {
  const token = await ownToken(db, who);
  if (!token) return `NO TOKEN TO PUT ${putsOn.name.toUpperCase()} ON`;
  const put = await putOnToken(db, token, putsOn.id, runtime.conditionsIn(system));
  if (put && put.changed) await tellPutOn(db, { io, runtime }, token.owner ? [token.owner] : [], token.owner ? [] : [token.id]);
  return put ? put.words : null;
};

module.exports = { putOnToken, ownToken, tellPutOn, putOnThemselves };
