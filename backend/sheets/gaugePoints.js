// The points of stress, sanity and the like, at the table (approved mockup docs/mockups/stress.html, 2026-12-23): as a character's
// number reaches a point the GM set, or changes by enough at once, its condition goes on their token and its words are said, to the
// player and the GM alone. What the points make of a change is systemBuilder/gauges.js's; this reads and writes the tokens.
//
// One it REACHES is noticed after every write to a sheet (sheets/mutate.js setAfterWrite), so chrome installed that takes HUMANITY's
// most down counts as − does. One it CHANGES BY is only − and +'s, which hands it here itself (sockets/choices.js). A rest puts its
// own conditions on (sheets/rests.js), as it writes the token's whole list. While a new character is still being made, nothing.

const { mutateSheet } = require('./mutate');
const { gaugesOf, crossed, pointsDone, startedOver, overLine } = require('../systemBuilder/gauges');
const { parseTokenConditions } = require('../tokens/conditions');
const { sayPrivately } = require('../utils/privateLines');

const get = (db, sql, args) => new Promise((ok, no) => db.get(sql, args, (e, row) => (e ? no(e) : ok(row))));
const all = (db, sql, args) => new Promise((ok, no) => db.all(sql, args, (e, rows) => (e ? no(e) : ok(rows || []))));
const run = (db, sql, args) => new Promise((ok, no) => db.run(sql, args, (e) => (e ? no(e) : ok())));

/** One sheet's one after another, so two changes together each count. */
const chains = new Map();
const inTurn = (key, job) => {
  const mine = (chains.get(key) || Promise.resolve()).then(job).catch((e) => console.error('[gauges]', e.message));
  chains.set(key, mine);
  mine.then(() => { if (chains.get(key) === mine) chains.delete(key); });
  return mine;
};

/** Each of `gauges` started over on a sheet, and what the sheet is then. */
const startOver = (db, system, sheetId, gauges) => new Promise((ok) => mutateSheet(db, sheetId, (d) => {
  const next = startedOver(d, gauges);
  // Loaded here: the sheet templates load the running systems, which load this module's neighbours.
  require('./templates').applyDerived(system, next);
  return next;
}, (e, stored) => ok(stored || null)));

/** What one write made of a sheet's points, of kind `when`: conditions on and off its tokens, and the lines said. */
const settle = (db, { io, runtime, sheetId, before, after, when }) => inTurn(String(sheetId), async () => {
  const sheet = await get(db, 'SELECT username, npc_label, system, is_npc FROM character_sheets WHERE id = ?', [sheetId]);
  const game = await get(db, "SELECT value FROM global_settings WHERE key = 'game_system'", []);
  // Only the game being played: a token's conditions are that game's.
  if (!sheet || !game || game.value !== sheet.system) return;
  const definition = runtime.definitionOf(sheet.system);
  if (!definition) return;
  const hits = crossed(definition, before, after, when).filter(({ gauge }) => !sheet.is_npc || gauge.npcs);
  if (!hits.length) return;
  const who = (typeof after.name === 'string' && after.name.trim()) || (sheet.is_npc ? sheet.npc_label || 'An NPC' : sheet.username);
  const tokens = sheet.is_npc
    ? await all(db, 'SELECT loc.id, loc.conditions FROM npc_sheet_links l JOIN locations loc ON loc.id = l.location_id WHERE l.sheet_id = ?', [sheetId])
    : await all(db, "SELECT id, conditions FROM locations WHERE shape = 'rhombus' AND owner = ? ORDER BY id LIMIT 1", [sheet.username]);
  const offered = runtime.conditionsIn(sheet.system);
  const done = (tokens.length ? tokens : [null]).map((t) => ({ t, ...pointsDone(definition, { who, had: t ? parseTokenConditions(t.conditions) : null, offered, hits, after }) }));
  for (const { t, list, changed } of done.filter((d) => d.changed)) {
    if (sheet.is_npc) await run(db, 'UPDATE locations SET conditions = ? WHERE id = ?', [JSON.stringify(list), t.id]);
    else await run(db, "UPDATE locations SET conditions = ? WHERE shape = 'rhombus' AND owner = ?", [JSON.stringify(list), sheet.username]);
  }
  const lines = [...done[0].lines];
  if (done[0].over.length) {
    const fresh = await startOver(db, sheet.system, sheetId, done[0].over);
    if (fresh) for (const g of done[0].over) lines.push(overLine(who, g, fresh));
  }
  sayPrivately(lines.map((line) => ({ line, userName: who, ...(sheet.is_npc ? { seenBy: '' } : { seenBy: sheet.username, account: sheet.username }) })));
  if (done.some((d) => d.changed)) {
    io.emit('dataUpdated', { isRhombusOnly: true });
    if (!sheet.is_npc) await require('./conditionsOnSheet').syncConditionsOnSheet(db, { username: sheet.username, io, runtime });
    else for (const { t } of done.filter((d) => d.changed)) await require('../tokens/sheetDefense').syncTokenDefense(db, { io, runtime, tokenId: t.id });
  }
  io.emit('sheetUpdated', sheet.is_npc ? { npc_id: sheetId, system: sheet.system } : { username: sheet.username, system: sheet.system });
});

/** The hook sheets/mutate.js calls after each write, with the sheet's text before it: the points it REACHES. */
const gaugePointsHook = ({ io, runtime }) => (db, sheetId, data, beforeText, { settled = false } = {}) => {
  // Nothing to do, and not a query asked, unless a system running here has any and this sheet's moved.
  const ids = new Set(runtime.list().flatMap((s) => gaugesOf(runtime.definitionOf(s.id)).map((g) => g.id)));
  if (settled || !ids.size || data._creating) return Promise.resolve();
  let before;
  try { before = JSON.parse(beforeText || '{}'); } catch { return Promise.resolve(); }
  if (![...ids].some((id) => Number.isInteger(before[id]) && before[id] !== data[id])) return Promise.resolve();
  return settle(db, { io, runtime, sheetId, before, after: data, when: 'reaches' });
};

/** The points − and + CHANGES BY enough at once, after its write. */
const settleChange = (db, { io, runtime, sheetId, before, after }) => settle(db, { io, runtime, sheetId, before, after, when: 'changes' });

module.exports = { gaugePointsHook, settleChange, startOver };
