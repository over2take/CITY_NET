// THIS TURN at the table (systemBuilder/thisTurn.js): the initiative tracker's moments put each combatant's sheet in the fight and give
// back what comes back, and the fight's end takes it off. Each sheet written in its own queue (sheets/mutate.js), and every open copy told.

const get = (db, sql, args = []) => new Promise((ok, no) => db.get(sql, args, (e, row) => (e ? no(e) : ok(row))));
const { mutateSheetAsync } = require('../sheets/mutate');
const { turnStarts, turnEnds } = require('../systemBuilder/thisTurn');
const { kindsShown } = require('../systemBuilder/actionKinds');

/** The sheet behind a tracker id (`player:<name>` or `npc:<token id>`) in `system`: { id, username } or { id, npc }; null for none. */
const sheetBehind = async (db, id, system) => {
  const m = /^(npc|player):(.+)$/.exec(String(id));
  if (!m) return null;
  if (m[1] === 'player') {
    const row = await get(db, 'SELECT id FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0', [m[2], system]).catch(() => null);
    return row ? { id: row.id, username: m[2] } : null;
  }
  if (!/^\d+$/.test(m[2])) return null;
  const row = await get(db, 'SELECT sheet_id FROM npc_sheet_links WHERE location_id = ?', [Number(m[2])]).catch(() => null);
  return row ? { id: row.sheet_id, npc: true } : null;
};

/** Each sheet behind `ids` changed by `change`, and told; nothing where the game has no kinds of action. */
const eachSheet = async (db, { io, runtime, system, ids }, change) => {
  const definition = system ? runtime.definitionOf(system) : null;
  if (!definition || !kindsShown(definition).length) return;
  for (const id of new Set(ids)) {
    const sheet = await sheetBehind(db, id, system);
    if (!sheet) continue;
    let changed = false;
    await mutateSheetAsync(db, sheet.id, (data) => {
      const next = change(definition, data);
      changed = JSON.stringify(next) !== JSON.stringify(data);
      return next;
    }).catch(() => null);
    if (changed && io) io.emit('sheetUpdated', sheet.npc ? { npc_id: sheet.id, system } : { username: sheet.username, system });
  }
};

/** The tracker's moments (`[{ when, ids }]`, tokens/turnEffects.js): each turn or round starting, or a combatant joining ('join'), puts them in the fight. */
const turnMoments = async (db, { io, runtime, system, moments }) => {
  for (const { when, ids } of moments || []) {
    if (when !== 'turn_start' && when !== 'round_start' && when !== 'join') continue;
    await eachSheet(db, { io, runtime, system, ids }, (definition, data) => turnStarts(definition, data, when));
  }
};

/** A fight over for `ids`: their THIS TURN taken off. */
const turnsEnd = (db, { io, runtime, system, ids }) => eachSheet(db, { io, runtime, system, ids }, (definition, data) => turnEnds(data));

module.exports = { turnMoments, turnsEnd, sheetBehind };
