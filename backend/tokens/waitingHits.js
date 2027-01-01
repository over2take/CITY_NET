// Hits waiting under APPLY DAMAGE CONFIRM (8b6b1; approved mockup docs/mockups/waiting-hits.html, answered 2026-11-25). A hit
// that reaches its target is kept on it, worked out when made (its resistances then, answer 3), with what it would take, until
// someone APPLYs or DISMISSes it, or APPLY ALL takes every one, oldest first (answer 2). Kept in the database through a reload
// or a disconnect; a token deleted takes its own with it (db.js, a trigger). The GM may APPLY or DISMISS on any token, a
// player on their own character and the NPCs they control (tokens/tokenAccess.js mayChangeHealth). The one who made a hit
// sees how many of theirs wait; anyone else nothing. The log says each APPLY and DISMISS (answer 2 A), players reading an
// NPC's as HIT TOTALS ON NPCS allows.

const tokenAccess = require('./tokenAccess');

/** Where a kept hit waits, said in its log line in place of "NOT APPLIED: APPLY DAMAGE IS CONFIRM" (answer 1 A). */
const WAITING = 'WAITING ON ITS HEALTH';

/** A hit's words without its target's name, as its row on HEALTH says them: "RESISTS FIRE: 6 → 3 · WOULD TAKE 7 OF 10". */
const rowWords = (targetName, words) => {
  const head = `${String(targetName).toUpperCase()} · `;
  const said = String(words).startsWith(head) ? String(words).slice(head.length) : String(words);
  return said.split(' · ').filter((w) => w !== WAITING).join(' · ');
};

/**
 * Keeps a hit on its target. `hit`: { location_id, system, target_name, taken, rolled, from_name, what, words, players, totals_hidden,
 * by_user, roll_id?, save?, half_taken? }; `roll_id` the tray's line it was said on (8w1), kept again with it after an APPLY that
 * couldn't be saved; `armor` (2026-12-29) how it was worked out against its target's armor, as JSON, to work it out again when it is applied
 * (hitOnTarget.js hitNow); `save` (9d6c3a) its SAVE's words and `half_taken` what it would take on a made save, for ALL / HALF / NONE.
 */
const keepHit = (db, hit, cb) => db.run(
  `INSERT INTO waiting_hits (location_id, system, target_name, taken, rolled, from_name, what, words, players, totals_hidden, by_user, roll_id, save, half_taken, armor)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  [hit.location_id, hit.system, hit.target_name, hit.taken, hit.rolled, hit.from_name, hit.what, hit.words, hit.players ?? null, hit.totals_hidden ? 1 : 0, hit.by_user ?? null, hit.roll_id ?? null,
    hit.save ?? null, Number.isInteger(hit.half_taken) ? hit.half_taken : null, hit.armor ?? null],
  function kept(err) { cb(err || null, err ? null : this.lastID); },
);

/**
 * The hits waiting on a token, oldest first: a player's character's on any copy of their token (each battle map's), as its
 * health is one; an NPC's on that token alone. Only those of the game being played.
 */
const hitsOn = (db, row, system, cb) => {
  const player = row.shape === 'rhombus' && !!row.owner;
  const [sql, params] = player
    ? [`SELECT w.* FROM waiting_hits w JOIN locations l ON l.id = w.location_id
        WHERE l.shape = 'rhombus' AND l.owner = ? AND w.system = ? ORDER BY w.id`, [row.owner, system]]
    : ['SELECT * FROM waiting_hits WHERE location_id = ? AND system = ? ORDER BY id', [row.id, system]];
  db.all(sql, params, (err, rows) => cb(err ? [] : rows || []));
};

/** Whether `caller` ({ editor, player }) may APPLY or DISMISS a token's waiting hits. Never anyone unnamed, whatever the mode. */
const mayApply = (row, caller) => !!caller.editor || (!!caller.player && tokenAccess.mayChangeHealth(row, caller, true));

/**
 * A token's hits as one viewer may see them. To whoever may apply them: each, oldest first, with who made it, with what, and
 * what it would take, the players' words where they were told less (the GM's to the GM). To the one who made some of them,
 * how many of theirs wait. To anyone else, nothing.
 */
const shownTo = (hits, { may, editor, user }) => (may
  ? {
    may: true,
    // The players' words wherever they were told less, even none at all (an NPC's numbers kept to the GM): never the GM's.
    // What it would take, for APPLY's button (8b6b2): to the GM, and to a player where its numbers aren't kept from them.
    // A SAVE's (9d6c3a): its words, and what HALF would take where APPLY's number is shown.
    hits: hits.map((h) => ({ id: h.id, from: h.from_name, what: h.what, words: editor || h.players === null || h.players === undefined ? h.words : h.players, taken: editor || !h.totals_hidden ? h.taken : null, at: h.created_at,
      ...(typeof h.save === 'string' ? { save: h.save, halfTaken: (editor || !h.totals_hidden) && Number.isInteger(h.half_taken) ? h.half_taken : null } : {}) })),
  }
  : { may: false, hits: [], mine: user ? hits.filter((h) => h.by_user === user).length : 0 });

/**
 * The log's line for an APPLY: "APPLIED BY GM · BOG GHOUL TAKES 7 OF 10 (from KES · Flame Tongue)"; players without the numbers where
 * they were kept from them. `used` what the target's armor lost to it, said after what it took, to the players where they know its armor
 * (`known`). `half` (9d6c3a): the SAVE made, "APPLIED BY GM · SAVED: HALF · JACK TAKES 3 OF 13 (from BEN · Ember Fan)".
 */
const appliedWords = (hit, who, { half = false, used = [], known = true } = {}) => {
  const target = String(hit.target_name).toUpperCase();
  const from = `(from ${String(hit.from_name).toUpperCase()} · ${hit.what})`;
  const amount = half ? hit.half_taken : hit.taken;
  const took = `${target} TAKES ${amount}${amount !== hit.rolled ? ` OF ${hit.rolled}` : ''}`;
  const lead = `APPLIED BY ${String(who).toUpperCase()} · ${half ? 'SAVED: HALF · ' : ''}`;
  const lost = used.map((w) => ` · ${w}`).join('');
  const words = `${lead}${took}${lost} ${from}`;
  if (hit.totals_hidden) return { words, players: `${lead}${target} ${from}` };
  return lost && !known ? { words, players: `${lead}${took} ${from}` } : { words };
};

/** The log's line for a DISMISS: "DISMISSED BY MIRA · Claws on MIRA"; a SAVE's NONE (9d6c3a) "SAVED: NONE BY GM · Ember Fan on JACK". */
const dismissedWords = (hit, who) => ({ words: `${typeof hit.save === 'string' ? 'SAVED: NONE' : 'DISMISSED'} BY ${String(who).toUpperCase()} · ${hit.what} on ${String(hit.target_name).toUpperCase()}` });

/** Ties a kept hit to the tray's line it was said on (8w1), once that line is kept. cb() always. */
const onLine = (db, hitId, rollId, cb = () => {}) => {
  if (!Number.isInteger(hitId) || !Number.isInteger(rollId)) return cb();
  db.run('UPDATE waiting_hits SET roll_id = ? WHERE id = ?', [rollId, hitId], () => cb());
};

/** The most lines one ask may name (the tray shows a few dozen). */
const MOST_LINES = 100;

/**
 * The tray's lines (8w1; approved mockup waiting-hits-quicker, answer 1 A) whose hit still waits in `system` and `caller` may
 * apply: [{ rollId, hitId, locationId }]. `rollIds` from the asker, checked; anything else is left out. A hit with a SAVE
 * `now` works a kept hit out as its target is now (hitOnTarget.js hitNow), only asked where armor stands before it. A hit with a SAVE
 * (9d6c3b) adds its words and, where its numbers are shown, what ALL and HALF would take: { save, taken, halfTaken }.
 */
const waitingOnLines = (db, rollIds, system, caller, cb, now = (hit, done) => done(hit)) => {
  const ids = [...new Set((Array.isArray(rollIds) ? rollIds : []).filter((n) => Number.isInteger(n) && n > 0))].slice(0, MOST_LINES);
  // None: nothing asked (an empty IN () is no SQL).
  if (!ids.length) return cb([]);
  db.all(
    `SELECT w.id AS hit_id, w.roll_id, w.location_id, w.target_name, w.save, w.taken, w.half_taken, w.totals_hidden, w.armor, l.id, l.shape, l.owner, l.controllers FROM waiting_hits w JOIN locations l ON l.id = w.location_id
     WHERE w.system = ? AND w.roll_id IN (${ids.map(() => '?').join(', ')}) ORDER BY w.id`,
    [system, ...ids],
    // A line has one hit under it at most (a map attack's damage, or one SEND TO target's line).
    async (err, rows) => cb((await Promise.all((err ? [] : rows || []).filter((r) => mayApply(r, caller))
      .map((r) => (r.armor && typeof r.save === 'string' ? new Promise((done) => { now(r, done); }) : r)))).map((r) => {
      const shown = !!caller.editor || !r.totals_hidden;
      return { rollId: r.roll_id, hitId: r.hit_id, locationId: r.location_id,
        ...(typeof r.save === 'string' ? { save: r.save, taken: shown ? r.taken : null, halfTaken: shown && Number.isInteger(r.half_taken) ? r.half_taken : null } : {}) };
    })),
  );
};

/**
 * The tokens with a hit waiting in `system` that `caller` may apply (8w2; approved mockup waiting-hits-quicker, answers 2 A and
 * 3 A): the map's ! goes on each. A player's character's on every copy of their token (each battle map's), as its health and
 * its waiting hits are one; an NPC's on that token alone. Calls back token ids, each once.
 */
const waitingTokens = (db, system, caller, cb) => {
  db.all(
    `SELECT DISTINCT l.id, l.shape, l.owner, l.controllers FROM waiting_hits w JOIN locations l ON l.id = w.location_id WHERE w.system = ?`,
    [system],
    (err, rows) => {
      const hit = (err ? [] : rows || []).filter((r) => mayApply(r, caller));
      const owners = [...new Set(hit.filter((r) => r.shape === 'rhombus' && r.owner).map((r) => r.owner))];
      const ids = new Set(hit.map((r) => r.id));
      if (!owners.length) return cb([...ids]);
      db.all(`SELECT id FROM locations WHERE shape = 'rhombus' AND owner IN (${owners.map(() => '?').join(', ')})`, owners, (e, copies) => {
        for (const c of e ? [] : copies || []) ids.add(c.id);
        cb([...ids]);
      });
    },
  );
};

module.exports = { WAITING, rowWords, keepHit, hitsOn, mayApply, shownTo, appliedWords, dismissedWords, onLine, waitingOnLines, waitingTokens, MOST_LINES };
