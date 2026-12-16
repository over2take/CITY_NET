// Every saved sheet of a system worked out again (2026-12-15), when its rules change under them: a version published, a file
// installed over it, a house rule switched. A sheet keeps what its formulas, picks and spells came to when it was last saved, so
// until then it kept the old version's numbers, though WHAT CHANGES had just shown the new ones.
//
// Nothing here but what that next save would do: applyDerived, on each sheet in turn, through its write queue (mutate.js), so a
// player's own save in flight is never lost. Before it, an item the new version renamed is renamed on each line of it
// (systemBuilder/itemRenames.js), so a line keeps its item, and what was changed on it by hand, through the rename. A sheet that comes out the same isn't written. One that can't be read, or whose
// write fails, is left as it is and logged, and the rest go on.

const { mutateSheet } = require('./mutate');
const { applyDerived } = require('./templates');
const { renamesBetween, withRenames } = require('../systemBuilder/itemRenames');

/**
 * Works out every sheet of `system` again, players' and NPCs'. cb({ players, npcs }): the usernames whose sheet changed, each
 * once, and how many NPCs' did. `from` and `to`, the version the sheets were saved in and the new one, for the items renamed.
 */
const reworkSheets = (db, system, cb = () => {}, { from = null, to = null } = {}) => {
  const renames = renamesBetween(from, to);
  db.all('SELECT id, username, is_npc FROM character_sheets WHERE system = ? ORDER BY id', [system], (err, rows) => {
    if (err) { console.error('[sheets] not worked out again:', err.message); return cb({ players: [], npcs: 0 }); }
    const players = [];
    let npcs = 0;
    const next = (i) => {
      if (i === rows.length) return cb({ players, npcs });
      const row = rows[i];
      return mutateSheet(db, row.id, (stored) => {
        const was = JSON.stringify(stored);
        const data = withRenames(stored, renames);
        applyDerived(system, data);
        return JSON.stringify(data) === was ? undefined : data;
      }, (err2, stored) => {
        if (err2) console.error(`[sheets] sheet ${row.id} not worked out again:`, err2.message);
        else if (stored) { if (row.is_npc) npcs += 1; else players.push(row.username); }
        next(i + 1);
      });
    };
    return next(0);
  });
};

module.exports = { reworkSheets };
