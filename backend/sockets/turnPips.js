// THIS TURN in INITIATIVE.EXE (2026-12-16, the user: the tracker "shows small pips, not words"): the GM sees everyone's; a player their own
// character's, or every character's where KINDS OF ACTION says PLAYERS SEE EACH OTHER'S (2026-12-17), never an NPC's: each combatant's pips in a scene, worked out from their sheet (systemBuilder/thisTurn.js), each kind in its
// color. Asked again by the tracker whenever the fight or a sheet changes.
//
//   requestTurnPips { sceneKey } -> 'turnPips' { sceneKey, kinds: [{ id, label, color }], rows: { [combatant id]: [{ kind, max, spent }] } }

const customSystems = require('../systemBuilder/runtime');
const { kindsShown, othersSeen } = require('../systemBuilder/actionKinds');
const { pipsOf, stoppedBy } = require('../systemBuilder/thisTurn');
const { sheetBehind, conditionsOnCombatant } = require('../tokens/thisTurn');

const get = (db, sql, args = []) => new Promise((ok, no) => db.get(sql, args, (e, row) => (e ? no(e) : ok(row))));

/** The pips of each combatant in `sceneKey` the viewer may see: every one for the GM; for player `username` their own, or every character's. */
const turnPipsFor = async (db, { system, sceneKey, gm, username = '' }) => {
  const definition = system ? customSystems.definitionOf(system) : null;
  const kinds = definition ? kindsShown(definition) : [];
  const none = { sceneKey, kinds, rows: {} };
  if (typeof sceneKey !== 'string') return none;
  const scene = await get(db, 'SELECT combatants FROM initiative_scene WHERE scene_key = ?', [sceneKey]).catch(() => null);
  let combatants = [];
  try { combatants = scene ? JSON.parse(scene.combatants || '[]') : []; } catch { combatants = []; }
  const rows = {};
  const mine = `player:${String(username).toLowerCase()}`;
  const others = definition ? othersSeen(definition) : false;
  for (const c of combatants) {
    const id = c && typeof c.id === 'string' ? c.id : '';
    if (!id || (!gm && !(id.toLowerCase() === mine || (others && id.startsWith('player:'))))) continue;
    const sheet = await sheetBehind(db, id, system);
    if (!sheet) continue;
    const row = await get(db, 'SELECT data FROM character_sheets WHERE id = ?', [sheet.id]).catch(() => null);
    let data = {};
    try { data = row ? JSON.parse(row.data || '{}') : {}; } catch { data = {}; }
    // A kind a condition stops, crossed out (2026-12-17).
    const pips = pipsOf(definition, data, stoppedBy(definition, await conditionsOnCombatant(db, id)));
    if (pips && pips.length) rows[id] = pips;
  }
  return { sceneKey, kinds, rows };
};

const registerTurnPipHandlers = (socket, { db, userSockets, isAdminSocket, getGameSystem }) => {
  socket.on('requestTurnPips', (payload) => {
    const info = userSockets.get(socket.id);
    if (!info) return;
    const sceneKey = payload && typeof payload.sceneKey === 'string' ? payload.sceneKey : null;
    getGameSystem((err, system) => {
      if (err) return;
      turnPipsFor(db, { system, sceneKey, gm: isAdminSocket(socket), username: info.userName })
        .then((pips) => socket.emit('turnPips', pips), (e) => console.error('[turn pips]', e.message));
    });
  });
};

module.exports = { registerTurnPipHandlers, turnPipsFor };
