// A player's characters over the socket (Phase 9, 2026-12-22), as players with no sign-in token have only that: MY_CHARACTERS.EXE's.
// Each answers by ack, { ok: true, ... } or { ok: false, error } in words (sheets/characterLibrary.js):
//
//   listCharacters  {}       { characters, most, hp, held, noNew }: who they have, the game's word for health, and why another can't be played, or begun, just now
//   playCharacter   { id }   that one played, the one being played put away
//   newCharacter    {}       a new one begun and played, the one being played put away
//   readCharacter   { id }   { sheet }: one put away, to look at
//
// On the caller's own, or for the GM any player's, with `username`. That one is dead is told their player and the main GM alone.

const runtime = require('../systemBuilder/runtime');
const { healthWord } = require('../systemBuilder/characterFile');
const { MOST, charactersOf, playCharacter, newCharacter, heldBack, noNew, readPutAway } = require('../sheets/characterLibrary');

/** `switched(username)` once another character is played: their bank told, and what their last one had aimed let go. */
const hpOf = (system) => { const definition = runtime.definitionOf(system); return definition ? healthWord(definition) : 'HP'; };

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
      job({ system, username: theirs, gm, id: payload ? payload.id : undefined, knows: theirs === info.userName || !!info.isAdmin }).then(ack, (e) => {
        console.error(`[${event}]`, e.message);
        ack({ ok: false, error: 'That did not work. Try again' });
      });
    });
  });
  const then = (who) => (answer) => { if (answer.ok) switched(who.username); return answer; };
  on('listCharacters', async (who) => ({ ok: true, characters: await charactersOf(db, who), most: MOST, hp: hpOf(who.system), held: await heldBack(db, who), noNew: await noNew(db, who) }));
  on('playCharacter', ({ knows, ...who }) => playCharacter(db, io, who).then(then(who)));
  on('newCharacter', ({ knows, ...who }) => newCharacter(db, io, who).then(then(who)));
  on('readCharacter', async ({ system, username, id }) => {
    const sheet = Number.isInteger(id) ? await readPutAway(db, { system, username, id }) : null;
    return sheet ? { ok: true, sheet } : { ok: false, error: 'They are not put away any more' };
  });
};

module.exports = { registerCharacterLibraryHandlers };
