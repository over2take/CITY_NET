// Healing sent to who it heals (approved mockup docs/mockups/healing-spells.html, 2026-12-15, all A). A HEALING roll from a
// sheet (systemBuilder/gearRolls.js) is kept with its line in the log, as a DAMAGE is for SEND TO (sendTo.js): what it rolled and
// whether it heals ONE, EACH in full, or is SPLIT, so what goes out is the server's numbers. Its roller sends it, and the GM: a
// player to any player's character or friendly NPC, the GM to an enemy too. It applies at once, whatever APPLY DAMAGE is, with no
// half and no resistances, as HEAL would (hitOnTarget.js takeOff): never past their maximum, and one down comes back up.
//
// ONE goes to one person, the GM's own send excepted; EACH to each of them once; a SPLIT is shared out until none is left, what's left
// staying on the line for later. Someone dead isn't healed: bringing back the dead is another thing; whoever isn't
// to know they are dead (all but their player and the GM) is told only that it does nothing. Every token of one player is one
// person. Temporary health (2026-12-28) goes on the same way, the higher of theirs and this; a condition a feature PUTS ON (systemBuilder/putsOn.js)
// goes on each it is sent to, with its healing or alone. A send is checked whole before any of it is done, one at a time for a roll, so two at once never hand out more than it has.

const { targetOf, takeOff } = require('./hitOnTarget');
const { putOnToken } = require('./putOn');
const { stateOf } = require('../systemBuilder/dying');
const { HIT_TOTALS_SETTING } = require('../systemBuilder/damageTypes');
const { healsByAmount, healableGear, keptToSend } = require('../systemBuilder/featureHealing');

/** The most people one send heals. */
const MOST_HEALED = 30;

const all = (db, sql, args = []) => new Promise((ok, no) => db.all(sql, args, (e, rows) => (e ? no(e) : ok(rows || []))));
const get = (db, sql, args = []) => new Promise((ok, no) => db.get(sql, args, (e, row) => (e ? no(e) : ok(row))));
const run = (db, sql, args = []) => new Promise((ok, no) => db.run(sql, args, (e) => (e ? no(e) : ok())));

/** Keeps one: { roll_id, system, what, from_name, by_user, total, how, temp?, puts_on? } (`puts_on` { id, name }). */
const keepHealing = (db, r) => run(db, 'INSERT INTO healing_rolls (roll_id, system, what, from_name, by_user, total, how, temp, puts_on) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  [r.roll_id, r.system, r.what, r.from_name, r.by_user ?? null, r.total, r.how, r.temp ? 1 : 0, r.puts_on ? JSON.stringify(r.puts_on) : null]);
/** The condition a kept roll puts on, { id, name }, or null. */
const putsOnIn = (roll) => { try { return typeof roll.puts_on === 'string' ? JSON.parse(roll.puts_on) : roll.puts_on || null; } catch { return null; } };

/** A kept roll as its roller's tray and the GM's are told it: what is left of it, and who it healed, a person once with all they got. */
const healingShown = (roll, healed = []) => {
  const each = [];
  for (const h of healed) {
    const had = each.find((x) => x.key === h.target_key);
    if (had) had.amount += h.amount; else each.push({ key: h.target_key, name: h.target_name, amount: h.amount });
  }
  return { rollId: roll.roll_id, what: roll.what, from: roll.from_name, total: roll.total, how: roll.how, ...(roll.temp ? { temp: true } : {}), ...(putsOnIn(roll) ? { putsOn: putsOnIn(roll).name } : {}),
    left: roll.how === 'split' ? Math.max(0, roll.total - healed.reduce((n, h) => n + h.amount, 0)) : roll.total,
    healed: each.map(({ name, amount }) => ({ name, amount })) };
};

const healedOf = (db, rollId) => all(db, 'SELECT target_key, target_name, amount FROM roll_heals WHERE roll_id = ? ORDER BY rowid', [rollId]);

/** The kept rolls among `rollIds` that `user` may send (the GM's, every one): a Map of roll id to it, as healingShown gives it. */
const healingsOf = async (db, rollIds, { gm, user }) => {
  const ids = (rollIds || []).filter(Number.isInteger);
  const out = new Map();
  if (!ids.length) return out;
  const rolls = await all(db, `SELECT * FROM healing_rolls WHERE roll_id IN (${ids.map(() => '?').join(', ')})`, ids).catch(() => []);
  for (const r of rolls) if (gm || r.by_user === user) out.set(r.roll_id, healingShown(r, await healedOf(db, r.roll_id)));
  return out;
};

/** One person, whichever of their tokens is picked: every copy of a player's is them. */
const keyOf = (target) => (target.player ? `player:${target.row.owner}` : `token:${target.row.id}`);
const FRIENDS = new Set(['rhombus', 'friendly_rhombus']);
/** Whose token a healing may go to: the GM's to any, a player's to players' and friendly NPCs. */
const mayGoTo = (target, gm) => (target.player || (['friendly_rhombus', 'enemy_rhombus'].includes(target.row.shape) && (gm || FRIENDS.has(target.row.shape))));

const nameOf = (target) => {
  let data = {};
  try { data = target.sheet ? JSON.parse(target.sheet.data || '{}') : {}; } catch { data = {}; }
  const named = target.player && typeof data.name === 'string' ? data.name.trim() : '';
  return String(named || target.row.name || target.row.owner || 'SOMEONE').toUpperCase();
};

/** A target by its token, with what the picker says of them: { target, key, name, current, max, state } (state 'down', 'dead' or null), or null.
 *  `dead` whatever the asker may know; `state` says it only to the GM and their player. */
const personAt = async (db, locationId, system, { gm, user }) => {
  const target = await new Promise((ok) => targetOf(db, locationId, system, ok));
  if (!target) return null;
  const row = await get(db, 'SELECT dying FROM locations WHERE id = ?', [locationId]);
  const st = stateOf(row && row.dying);
  const dead = !!st && st.state === 'dead';
  const knows = gm || (target.player && target.row.owner === user);
  return { target, key: keyOf(target), name: nameOf(target), current: Number(target.row.hp_current) || 0, max: Number(target.row.hp_max) || 0, temp: Number(target.row.hp_temp) || 0,
    dead, state: st ? (dead && knows ? 'dead' : 'down') : null };
};

/** A send's targets checked: each a token once, with its amount where one is said. */
const picksOf = (given) => {
  if (!Array.isArray(given) || !given.length) return { error: 'Pick who it heals' };
  if (given.length > MOST_HEALED) return { error: `At most ${MOST_HEALED} at once` };
  const picks = [];
  for (const t of given) {
    if (!t || typeof t !== 'object' || !Number.isInteger(t.locationId) || t.locationId <= 0) return { error: 'Nobody to heal' };
    picks.push({ locationId: t.locationId, amount: t.amount });
  }
  return { picks };
};

const queues = new Map();
/** One roll's sends one after another. */
const inTurn = (rollId, job) => {
  const mine = (queues.get(rollId) || Promise.resolve()).then(job, job);
  const settled = mine.catch(() => {});
  queues.set(rollId, settled);
  settled.then(() => { if (queues.get(rollId) === settled) queues.delete(rollId); });
  return mine;
};

/** The kept roll a person may send, or { error }. */
const rollFor = async (db, rollId, { system, gm, user }) => {
  const roll = Number.isInteger(rollId) ? await get(db, 'SELECT * FROM healing_rolls WHERE roll_id = ?', [rollId]) : null;
  if (!roll || (!gm && roll.by_user !== user)) return { error: 'That roll can\'t be sent' };
  if (roll.system !== system) return { error: 'That roll was made in another game' };
  return { roll };
};

/**
 * Who it may heal, for the picker: of `ids`, each { locationId, name, current, max, state, healed } (`healed`: it went to them already,
 * and isn't a split), those it may not go to left out. { ok, targets } or { ok: false, error }.
 */
const healPreview = async (db, { system, rollId, ids, gm, user }) => {
  const { roll, error } = await rollFor(db, rollId, { system, gm, user });
  if (error) return { ok: false, error };
  const went = new Set((await healedOf(db, rollId)).map((h) => h.target_key));
  const targets = [];
  for (const id of (Array.isArray(ids) ? ids : []).filter(Number.isInteger).slice(0, 200)) {
    const p = await personAt(db, id, system, { gm, user });
    if (p && mayGoTo(p.target, gm)) targets.push({ locationId: id, name: p.name, current: p.current, max: p.max, ...(roll.temp ? { temp: p.temp } : {}), state: p.state, healed: roll.how !== 'split' && went.has(p.key) });
  }
  return { ok: true, targets };
};

/**
 * A kept roll sent: `targets` [{ locationId, amount? }], the amount a SPLIT's. Gives { ok: true, shown, healed: [{ name, words, players?,
 * owner, putOn }] } (`offered`, the conditions the game has on; `putOn`, one went on them; the log's lines, players told only that an enemy was healed while HIT TOTALS ON NPCS is the GM's), or { ok: false, error }
 * with nothing healed.
 */
const sendHealing = (db, { system, health, rollId, targets: given, gm, user, offered = [] }) => inTurn(rollId, async () => {
  const { roll, error } = await rollFor(db, rollId, { system, gm, user });
  if (error) return { ok: false, error };
  const puts = putsOnIn(roll);
  // Nothing healed: only a condition put on, whatever the health.
  const only = !!puts && roll.total === 0;
  if (!only && !healsByAmount(health)) return { ok: false, error: 'This game heals one harm at a time, on their HEALTH' };
  const read = picksOf(given);
  if (read.error) return { ok: false, error: read.error };
  const before = await healedOf(db, rollId);
  const went = new Set(before.map((h) => h.target_key));
  const split = roll.how === 'split';
  if (roll.how === 'one' && !gm && (went.size || read.picks.length > 1)) return { ok: false, error: went.size ? `It healed ${before[0].target_name} already` : 'It heals one person' };
  const people = [];
  for (const pick of read.picks) {
    const p = await personAt(db, pick.locationId, system, { gm, user });
    if (!p || !mayGoTo(p.target, gm)) return { ok: false, error: p ? 'Only the GM heals an enemy' : 'They are gone' };
    if (people.some((x) => x.key === p.key)) return { ok: false, error: `${p.name} is there twice` };
    if (p.dead) return { ok: false, error: p.state === 'dead' ? `${p.name} is dead: healing won't bring them back` : `The healing has no effect on ${p.name}` };
    if (!split && went.has(p.key)) return { ok: false, error: `It healed ${p.name} already` };
    if (!only && !roll.temp && (!health || !health.model || health.model === 'pool') && p.max <= 0) return { ok: false, error: `${p.name} has no health set` };
    if (split && (!Number.isInteger(pick.amount) || pick.amount < 1)) return { ok: false, error: `How much for ${p.name}?` };
    people.push({ ...p, locationId: pick.locationId, amount: split ? pick.amount : roll.total });
  }
  const left = roll.total - before.reduce((n, h) => n + h.amount, 0);
  if (split && people.reduce((n, p) => n + p.amount, 0) > left) return { ok: false, error: `Only ${left} left to share out` };
  const setting = await get(db, 'SELECT value FROM global_settings WHERE key = ?', [HIT_TOTALS_SETTING]).catch(() => null);
  const hidden = !setting || setting.value !== '0';
  const healed = [];
  for (const p of people) {
    const done = only ? { ok: true, owner: p.target.player ? p.target.row.owner : null } : await new Promise((ok) => takeOff(db, { system, health, target: p.target, amount: p.amount, kind: roll.temp ? 'temp' : 'heal' }, ok));
    if (!done.ok) continue;
    const put = puts ? await putOnToken(db, { id: p.locationId, owner: p.target.player ? p.target.row.owner : null }, puts.id, offered) : null;
    const on = put ? ` · ${put.words}` : '';
    await run(db, 'INSERT INTO roll_heals (roll_id, target_key, target_name, amount) VALUES (?, ?, ?, ?)', [rollId, p.key, p.name, p.amount]);
    const now = await get(db, 'SELECT hp_current, hp_max FROM locations WHERE id = ?', [p.locationId]);
    const to = Number(now && now.hp_current) || 0;
    const lead = `${String(roll.from_name).toUpperCase()} · ${roll.what} → ${p.name}`;
    const up = p.state === 'down' || (p.current <= 0 && to > 0) ? ' · BACK UP' : '';
    const got = only ? '' : roll.temp ? (p.temp > p.amount ? ` · KEEPS THE ${p.temp} TEMPORARY HEALTH THEY HAVE` : ` · ${p.amount} TEMPORARY HEALTH`)
      : ` · HEALS ${Math.max(0, to - p.current)}${up} · ${to} / ${Number(now && now.hp_max) || 0}`;
    const words = `${lead}${got}${on}`;
    healed.push({ name: p.name, words, owner: done.owner || null, putOn: !!put && put.changed, ...(put && put.changed && !p.target.player ? { token: p.locationId } : {}),
      ...(p.target.row.shape === 'enemy_rhombus' && hidden && !only ? { players: `${lead} · ${roll.temp ? 'TEMPORARY HEALTH' : `HEALED${up}`}${on}` } : {}) });
  }
  if (!healed.length) return { ok: false, error: 'Nobody could be healed' };
  return { ok: true, healed, by: roll.by_user, shown: healingShown(roll, await healedOf(db, rollId)) };
});

module.exports = { MOST_HEALED, healsByAmount, healableGear, keptToSend, keepHealing, healingShown, healingsOf, healPreview, sendHealing };
