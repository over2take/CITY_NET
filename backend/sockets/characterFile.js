// EXPORT and IMPORT of a whole character over the socket (Phase 9, 2026-12-22), as players with no sign-in token have only that.
// Each answers by ack, { ok, ... } or { ok: false, error } in words (sheets/characterFile.js):
//
//   exportCharacter   { id? }    { file, filename, name, is, rows }, what EXPORT.EXE compares and saves; `id`, one put away
//   previewCharacter  { file }   who is in the file and who they'd replace, nothing done yet
//   importCharacter   { file }   brought in over the character being played
//
// On the caller's own character, or for the GM any player's, with `username`.

const { exportCharacter, previewCharacter, importCharacter } = require('../sheets/characterFile');
const { newCharacter, noNew } = require('../sheets/characterLibrary');

/** `switched(username)` once another character is played, as sockets/characterLibrary.js's. */
const registerCharacterFileHandlers = (socket, { io, db, userSockets, isAdminSocket, getGameSystem, switched = () => {} }) => {
  const on = (event, job) => socket.on(event, (payload, ack) => {
    if (typeof ack !== 'function') return;
    const info = userSockets.get(socket.id);
    if (!info || !info.userName) return ack({ ok: false, error: 'Sign in first' });
    const theirs = payload && typeof payload.username === 'string' && payload.username ? payload.username : info.userName;
    const gm = isAdminSocket(socket);
    if (theirs !== info.userName && !gm) return ack({ ok: false, error: 'Only the GM can do that for another player' });
    getGameSystem((err, system) => {
      if (err) return ack({ ok: false, error: 'Could not read the game' });
      job({ system, username: theirs, gm, by: theirs === info.userName ? null : info.userName, file: payload?.file, id: payload?.id ?? undefined, asNew: payload?.asNew === true }).then(ack, (e) => {
        console.error(`[${event}]`, e.message);
        ack({ ok: false, error: 'That did not work. Try again' });
      });
    });
  });
  on('exportCharacter', (who) => exportCharacter(db, who));
  // Both ways in: over the one being played, or as a new one, each with why not just now.
  on('previewCharacter', async (who) => {
    const shown = await previewCharacter(db, who);
    const no = shown.ok ? await noNew(db, who) : null;
    return no ? { ...shown, noNew: no } : shown;
  });
  on('importCharacter', async (who) => {
    if (!who.asNew) return importCharacter(db, io, who);
    // Read first, so a file that can't be brought in puts nobody away.
    const read = await previewCharacter(db, who);
    if (!read.ok) return read;
    const begun = await newCharacter(db, io, who);
    if (!begun.ok) return begun;
    switched(who.username);
    return importCharacter(db, io, who);
  });
};

module.exports = { registerCharacterFileHandlers };
