// Every saved sheet of the games made here worked out again as the server starts (2026-12-17). An update can change what a sheet comes to: a
// spell written by hand had no PREPARE and no CAST, on a sheet saved before the server knew of them, until something on it was next saved.
// The same as a version published (sheets/reworkSheets.js): only what differs is written, and one that can't be read is left and logged.
// Anyone back before it is done is told, so their sheet comes again.

const runtime = require('../systemBuilder/runtime');
const { reworkSheets } = require('../sheets/reworkSheets');
const { syncAllTokenMax } = require('../systemBuilder/tokenMax');
const { syncAllDefense } = require('../tokens/sheetDefense');

/** Works out every published game's sheets again, one game at a time; the systems are loaded. cb(how many changed). */
module.exports = (db, io = null, cb = () => {}) => {
  const ids = runtime.list().map((s) => s.id);
  let changed = 0;
  const next = (i) => {
    if (i === ids.length) {
      if (changed) console.log(`[sheets] ${changed} saved sheet(s) brought up to date`);
      return cb(changed);
    }
    const system = ids[i];
    return reworkSheets(db, system, ({ players, npcs, away }) => syncAllTokenMax(db, system, async (raised) => {
      const moved = await syncAllDefense(db, { runtime, system }) || raised;
      changed += players.length + npcs + away;
      if (io) {
        for (const username of players) io.emit('sheetUpdated', { username, system });
        if (moved || npcs) io.emit('dataUpdated', { isRhombusOnly: true });
      }
      next(i + 1);
    }));
  };
  return next(0);
};
