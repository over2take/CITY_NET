// A player's characters (Phase 9; approved mockup docs/mockups/dead-characters.html, 2026-12-22): up to 20 in each game, one
// being played and the rest put away (characterTables.js says where each is kept). Any game, built in or made here.
//
// One put away takes everything that is theirs: health, armor, injuries, conditions and being down off the token, and their
// money and debt. Back, they have all of it as it was: switching heals nobody and pays nobody. The token stays where it is
// and becomes whoever is played, name, picture and all. What was only the table's moment is let go: their seat in a vehicle,
// and anyone riding in theirs, a rest called for them, this turn's pips.
//
// Not in a fight, unless the GM does it; not with a hit waiting on them, or a roll asked of them, which are that character's.
// When a player may at all is the table's to say, WHO MAKES AND SWITCHES CHARACTERS on the GAME tab: any time (to start), once the
// one they play is dead, or only the GM.
//
// One switch at a time, each in one transaction and holding both sheets' writes, so it happens whole or not at all.

const { mutateSheet, holdSheets } = require('./mutate');
const identity = require('./identity');
const runtime = require('../systemBuilder/runtime');
const { heldUp } = require('./characterFile');
const { OCCUPANCY_FIELDS } = require('./vehicleState');
const { hasVehicles } = require('./vehicleSystems');
const { syncConditionsOnSheet } = require('./conditionsOnSheet');
const { syncSheetDefense } = require('../tokens/sheetDefense');
const { cardWords, beingMade } = require('./characterCard');
const { getLinkedFields } = require('./templates');
const { shownWith } = require('./tokenNumbers');
const { stateOf } = require('../systemBuilder/dying');
const { publicTokenConditions } = require('../tokens/conditions');
const { TOKEN_MAX_KEY, syncTokenMax } = require('../systemBuilder/tokenMax');
const { REST_CALL_KEY } = require('../systemBuilder/recovery');
const { TURN_KEY } = require('../systemBuilder/thisTurn');
const { asksFor } = require('../tokens/turnEffects');
const { FIELDS } = require('../tokens/vitals');
const accounts = require('../bank/accounts');

/** The most characters a player keeps in one game, the one being played among them. */
const MOST = 20;
/** WHO MAKES AND SWITCHES CHARACTERS, for the table rather than the game (the user, 2026-12-22): 'dead', 'gm', or any time. */
const SWITCHING_SETTING = 'character_switching';

const get = (db, sql, args = []) => new Promise((ok, no) => db.get(sql, args, (e, row) => (e ? no(e) : ok(row))));
const all = (db, sql, args = []) => new Promise((ok, no) => db.all(sql, args, (e, rows) => (e ? no(e) : ok(rows || []))));
const run = (db, sql, args = []) => new Promise((ok, no) => db.run(sql, args, function (e) { if (e) no(e); else ok(this); }));
const parse = (text) => { try { const d = JSON.parse(text || '{}'); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; } catch { return {}; } };

const MINE = `shape = 'rhombus' AND owner = ?`;
const COLUMNS = FIELDS.join(', ');
const nameOf = (system, data) => String(data[identity.nameField(system)] ?? '').trim();
const playedBy = (db, username, system) => get(db, 'SELECT id, data, portrait_url, portrait_crop, backdrop_url FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0', [username, system]);
/** Their token, the city's first, as their sheet reads its health. */
const tokenOf = (db, username) => get(db, `SELECT id FROM locations WHERE ${MINE} ORDER BY (battle_map_id IS NULL) DESC, id LIMIT 1`, [username]);

/** The health of one of them: their token's while they are played on the map, else what is kept (characterTables.js); null for none. */
const healthRow = async (db, { id, username, playing }, columns = 'hp_current, hp_max, hp_temp, dying') => {
  const token = playing ? await tokenOf(db, username) : null;
  const row = token ? await get(db, `SELECT ${columns} FROM locations WHERE id = ?`, [token.id])
    : await get(db, `SELECT ${columns} FROM character_health WHERE sheet_id = ?`, [id]);
  return { token: token ? token.id : null, row: row || null };
};

/**
 * A player's characters in a game, the one being played first, the dead last: [{ id, name, portrait, crop, backdrop, playing, words, making,
 * hp_current, hp_max, state }], a name '' till it has one, `state` dying, stable or dead. That one is dead is their player's and the
 * main GM's to know (`knows`); anyone else is told dying.
 */
const charactersOf = async (db, { system, username, knows = true }) => {
  const played = await playedBy(db, username, system);
  const away = await all(db, 'SELECT id, data, portrait_url, portrait_crop, backdrop_url FROM put_away_characters WHERE username = ? AND system = ? ORDER BY id', [username, system]);
  const out = [];
  for (const c of [...(played ? [{ ...played, playing: true }] : []), ...away]) {
    const data = parse(c.data);
    const { row } = await healthRow(db, { ...c, username });
    const down = row && stateOf(row.dying);
    out.push({
      id: c.id, name: nameOf(system, data), portrait: c.portrait_url || null, crop: c.portrait_crop || null, backdrop: c.backdrop_url || null, playing: !!c.playing,
      words: cardWords(system, data), making: beingMade(system, data), hp_current: row ? row.hp_current : null, hp_max: row ? row.hp_max : null,
      state: !down ? null : down.state === 'dead' && !knows ? 'dying' : down.state,
    });
  }
  return out.sort((a, b) => (b.playing - a.playing) || ((a.state === 'dead') - (b.state === 'dead')));
};

/** One switch at a time, whoever's: the database has one connection, and so one transaction. */
let turn = Promise.resolve();
const inTurn = (job) => { const mine = turn.then(job); turn = mine.catch(() => {}); return mine; };

/** The transaction begun, waiting out another's (a shop's stock, a big delete), which are a few ms each. */
const begin = async (db) => {
  for (let i = 0; ; i += 1) {
    try { return await run(db, 'BEGIN IMMEDIATE'); } catch (e) {
      if (i === 40 || !/within a transaction/.test(e.message)) throw e;
      await new Promise((ok) => setTimeout(ok, 25));
    }
  }
};

/** Their money taken out of the bank to go with them, in every currency. */
const takeMoney = async (db, username, system) => {
  const who = [username, system];
  const account = await get(db, 'SELECT balance, debt, first_pay_done, high_roller_done FROM bank_accounts WHERE username = ? AND system = ?', who);
  const balances = await all(db, 'SELECT currency, balance, debt FROM bank_balances WHERE username = ? AND system = ?', who);
  await run(db, 'DELETE FROM bank_accounts WHERE username = ? AND system = ?', who);
  await run(db, 'DELETE FROM bank_balances WHERE username = ? AND system = ?', who);
  return { ...(account ? { account } : {}), ...(balances.length ? { balances } : {}) };
};
const giveMoney = async (db, username, system, { account, balances = [] }) => {
  if (account) {
    await run(db, 'INSERT INTO bank_accounts (username, system, balance, debt, first_pay_done, high_roller_done) VALUES (?, ?, ?, ?, ?, ?)',
      [username, system, account.balance, account.debt, account.first_pay_done, account.high_roller_done]);
  }
  for (const b of balances) {
    await run(db, 'INSERT INTO bank_balances (username, system, currency, balance, debt) VALUES (?, ?, ?, ?, ?)', [username, system, b.currency, b.balance, b.debt]);
  }
};

/** A sheet as it is put away: without what was only the table's moment. */
const LET_GO = [...OCCUPANCY_FIELDS, REST_CALL_KEY, TURN_KEY];
const putAwayData = (data) => Object.fromEntries(Object.entries(data).filter(([k]) => !LET_GO.includes(k)));
/** What their features added to a maximum kept with them, said of the token it is on now, so it isn't added again (tokenMax.js). */
const onToken = (data, token, max) => {
  const { [TOKEN_MAX_KEY]: added, ...rest } = data;
  return added && max !== null ? { ...rest, [TOKEN_MAX_KEY]: { ...added, token } } : rest;
};

/** The one played put away and `to` (a put-away id, or null for a new one) in their place. Resolves to the id played now. */
const swap = async (db, { system, username, now, to }) => {
  await begin(db);
  try {
    const token = await tokenOf(db, username);
    if (now) {
      if (token) await run(db, `INSERT OR REPLACE INTO character_health (sheet_id, ${COLUMNS}) SELECT ?, ${COLUMNS} FROM locations WHERE id = ?`, [now, token.id]);
      const was = await get(db, 'SELECT data, portrait_url, portrait_crop, token_ring, backdrop_url, updated_at FROM character_sheets WHERE id = ?', [now]);
      await run(db, 'INSERT INTO put_away_characters (id, username, system, data, portrait_url, portrait_crop, token_ring, backdrop_url, bank, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [now, username, system, JSON.stringify(putAwayData(parse(was.data))), was.portrait_url, was.portrait_crop, was.token_ring, was.backdrop_url, JSON.stringify(await takeMoney(db, username, system)), was.updated_at]);
      await run(db, 'DELETE FROM character_sheets WHERE id = ?', [now]);
    }
    const next = to ? await get(db, 'SELECT * FROM put_away_characters WHERE id = ?', [to]) : { id: null, data: '{}', portrait_url: null, portrait_crop: null, token_ring: null, backdrop_url: null, bank: '{}' };
    const health = to ? await get(db, 'SELECT hp_max FROM character_health WHERE sheet_id = ?', [to]) : null;
    const data = token ? onToken(parse(next.data), token.id, health ? health.hp_max : null) : parse(next.data);
    const { lastID: id } = await run(db, 'INSERT INTO character_sheets (id, username, system, data, portrait_url, portrait_crop, token_ring, backdrop_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [next.id, username, system, JSON.stringify(data), next.portrait_url, next.portrait_crop, next.token_ring, next.backdrop_url]);
    await run(db, 'DELETE FROM put_away_characters WHERE id = ?', [id]);
    await giveMoney(db, username, system, parse(next.bank));
    // A new one has none yet: blanks, as a token has in a game it was never in, and never the last character's.
    await run(db, 'INSERT OR IGNORE INTO character_health (sheet_id) VALUES (?)', [id]);
    if (token) {
      await run(db, `UPDATE locations SET (${COLUMNS}) = (SELECT ${COLUMNS} FROM character_health WHERE sheet_id = ?) WHERE ${MINE}`, [id, username]);
      await run(db, 'DELETE FROM character_health WHERE sheet_id = ?', [id]);
    }
    await run(db, 'COMMIT');
    return id;
  } catch (e) {
    await run(db, 'ROLLBACK').catch(() => {});
    throw e;
  }
};

/** Whoever rode with the character put away gets out: the seat was in that character's vehicle. */
const emptyVehicles = async (db, username, system) => {
  for (const s of await all(db, 'SELECT id, data FROM character_sheets WHERE system = ? AND is_npc = 0', [system])) {
    if (parse(s.data).ride_owner !== username) continue;
    await mutateSheet(db, s.id, (d) => Object.fromEntries(Object.entries(d).filter(([k]) => !OCCUPANCY_FIELDS.includes(k))), () => {});
  }
};

/** The token in step with the sheet it now stands for: its maximum, its conditions on the sheet, its name and description. */
const settle = async (db, io, { system, username }) => {
  await new Promise((ok) => syncTokenMax(db, system, username, ok));
  await syncConditionsOnSheet(db, { username, io, runtime });
  const row = await playedBy(db, username, system);
  if (row) await syncSheetDefense(db, { io, runtime, sheetId: row.id });
  // A token always has a name: the player's, till the character has one.
  if (row && !nameOf(system, parse(row.data))) await run(db, `UPDATE locations SET name = ?, description = NULL WHERE ${MINE}`, [username, username]);
  await new Promise((ok) => identity.syncToken(db, system, username, ok));
};

/** Why `username` can't play another just now, in words, or null: the table's rule, a fight, or something waiting on the one they play. */
const heldBack = async (db, { system, username, gm = false }) => {
  if (!gm) {
    const rule = await get(db, 'SELECT value FROM global_settings WHERE key = ?', [SWITCHING_SETTING]);
    if (rule && rule.value === 'gm') return 'At this table your GM makes and switches characters';
    const now = rule && rule.value === 'dead' ? await playedBy(db, username, system) : null;
    if (now && stateOf(((await healthRow(db, { id: now.id, username, playing: true })).row || {}).dying)?.state !== 'dead') return 'At this table, once the one you play is dead';
  }
  const refused = await heldUp(db, { system, username, gm });
  return refused || ((await asksFor(db, { runtime, system, username })).length ? 'A roll is waiting on them. Make it first' : null);
};
/** Why `username` can't DELETE one put away, or null: only where the GM alone makes and switches characters. */
const noDelete = async (db, { gm = false }) => {
  const rule = gm ? null : await get(db, 'SELECT value FROM global_settings WHERE key = ?', [SWITCHING_SETTING]);
  return rule && rule.value === 'gm' ? 'At this table only your GM deletes characters' : null;
};
/** Why they can't begin a new one: heldBack, one new already, or no room; null where they can. */
const noNew = async (db, who) => {
  const now = await playedBy(db, who.username, who.system);
  if (now && !Object.keys(parse(now.data)).length) return 'The one being played is new already. Open the sheet to make them';
  if ((await charactersOf(db, who)).length >= MOST) return `That is ${MOST} characters, the most a player keeps in one game`;
  return heldBack(db, who);
};

/** A put-away character's sheet to look at: their own health, armor and money in the fields that show them; null for none such. */
const readPutAway = async (db, { system, id, username = null }) => {
  const row = await get(db, `SELECT * FROM put_away_characters WHERE id = ? AND system = ?${username === null ? '' : ' AND username = ?'}`, [Number(id), system, ...(username === null ? [] : [username])]);
  if (!row) return null;
  const { row: health } = await healthRow(db, row, 'hp_current, hp_max, hp_temp, dying, melee_ac, ranged_ac, conditions');
  const [linked, bank] = [getLinkedFields(system), parse(row.bank)];
  const data = shownWith(require('../systemBuilder/runtime'), system, parse(row.data), health);
  for (const [field, source] of Object.entries(linked)) if (source === 'bank_balance') data[field] = bank.account ? bank.account.balance : 0;
  return { id: row.id, username: row.username, system, data, portrait_url: row.portrait_url, portrait_crop: row.portrait_crop, conditions: health ? publicTokenConditions(health.conditions) : null };
};

const switchTo = (db, io, { system, username, id = null, gm = false }) => inTurn(async () => {
  const now = await playedBy(db, username, system);
  if (id !== null && now && now.id === id) return { ok: false, error: 'They are being played already' };
  if (id !== null && !await get(db, 'SELECT id FROM put_away_characters WHERE id = ? AND username = ? AND system = ?', [id, username, system])) return { ok: false, error: 'No such character' };
  const refused = await (id === null ? noNew : heldBack)(db, { system, username, gm });
  if (refused) return { ok: false, error: refused };

  // The banks opened (bank/accounts.js), before any money moves.
  await new Promise((ok, no) => accounts.get(db, username, system, (e) => (e ? no(e) : ok())));
  const played = await holdSheets([now && now.id, id], () => swap(db, { system, username, now: now && now.id, to: id }));
  if (hasVehicles(system)) await emptyVehicles(db, username, system);
  await settle(db, io, { system, username });
  io.emit('dataUpdated', { isRhombusOnly: true });
  io.emit('sheetUpdated', { username, system });
  return { ok: true, id: played };
});

/** The put-away character `id` played, and the one being played put away. { ok, id } or { ok: false, error }. */
const playCharacter = (db, io, { id, ...who }) => (Number.isInteger(id) ? switchTo(db, io, { ...who, id }) : Promise.resolve({ ok: false, error: 'Which character?' }));
/** A new character, blank, begun and played, and the one being played put away. */
const newCharacter = (db, io, { system, username, gm }) => switchTo(db, io, { system, username, gm });

/**
 * A player's token just put on the map given the health kept with the character they play, when it is their only one:
 * whatever their browser last knew may be another character's. Resolves to whether there was any; never rejects.
 */
const claimHealth = (db, io, { system, username, tokenId }) => inTurn(async () => {
  const sheet = await playedBy(db, username, system);
  const kept = sheet && await get(db, 'SELECT hp_max FROM character_health WHERE sheet_id = ?', [sheet.id]);
  if (!kept || await get(db, `SELECT id FROM locations WHERE ${MINE} AND id <> ?`, [username, tokenId])) return false;
  await run(db, `UPDATE locations SET (${COLUMNS}) = (SELECT ${COLUMNS} FROM character_health WHERE sheet_id = ?) WHERE id = ?`, [sheet.id, tokenId]);
  await run(db, 'DELETE FROM character_health WHERE sheet_id = ?', [sheet.id]);
  await mutateSheet(db, sheet.id, (d) => (d[TOKEN_MAX_KEY] ? onToken(d, tokenId, kept.hp_max) : undefined));
  await settle(db, io, { system, username });
  return true;
}).catch((e) => { console.error('[characters] health not given back:', e.message); return false; });

/**
 * Whether a change made on the sheet `sheet` (its id, as it was sent to them) is still for the character played: one typed just
 * before a switch is let go, not written on the next one. A change that doesn't say is taken as before. cb(still).
 */
const stillPlayed = (db, { system, username, sheet }, cb) => {
  if (sheet === undefined) return cb(true);
  return db.get('SELECT id FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0', [username, system], (e, row) => cb(!e && !!row && row.id === sheet));
};

module.exports = { MOST, SWITCHING_SETTING, charactersOf, healthRow, heldBack, noNew, noDelete, readPutAway, playCharacter, newCharacter, claimHealth, stillPlayed, inTurn, tokenOf, nameOf, parse };
