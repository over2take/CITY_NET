// A player's characters over the socket (Phase 9, 2026-12-22), as players with no sign-in token have only that. Each answers by
// ack, { ok: true, ... } or { ok: false, error } in words (sheets/characterLibrary.js):
//
//   listCharacters  {}       { characters: [{ id, name, portrait, playing }], most }
//   playCharacter   { id }   that one played, the one being played put away
//   newCharacter    {}       a new one begun and played, the one being played put away
//
// On the caller's own, or for the GM any player's, with `username`.

const { MOST, charactersOf, playCharacter, newCharacter } = require('../sheets/characterLibrary');

/** `switched(username)` once another character is played: their bank told, and what their last one had aimed let go. */
const registerCharacterLibraryHandlers = (socket, { io, db, userSockets, isAdminSocket, getGameSystem, switched }) => {
  const on = (event, job) => socket.on(event, (payload, ack) => {
    if (typeof ack !== 'function') return;
    const info = userSockets.get(socket.id);
    if (!info || !info.userName) return ack({ ok: false, error: 'Sign in first' });
    const theirs = payload && typeof payload.username === 'string' && payload.username ? payload.username : info.userName;
    const gm = isAdminSocket(socket);
    if (theirs !== info.userName && !gm) return ack({ ok: false, error: 'Only the GM can do that for another player' });
    getGameSystem((err, system) => {
      if (err) return ack({ ok: false, error: 'Could not read the game' });
      job({ system, username: theirs, gm, id: payload ? payload.id : undefined }).then(ack, (e) => {
        console.error(`[${event}]`, e.message);
        ack({ ok: false, error: 'That did not work. Try again' });
      });
    });
  });
  const then = (who) => (answer) => { if (answer.ok) switched(who.username); return answer; };
  on('listCharacters', async (who) => ({ ok: true, characters: await charactersOf(db, who), most: MOST }));
  on('playCharacter', (who) => playCharacter(db, io, who).then(then(who)));
  on('newCharacter', (who) => newCharacter(db, io, who).then(then(who)));
};

module.exports = { registerCharacterLibraryHandlers };
