/**
 * A table to roll at: a game built here being played, Kes (a player) and TROLL (an NPC with a sheet) each with a token at 20 of 20, RAT with none
 * of its own, the GM and Kes signed in. `import` it after vi and the environment are set.
 */
import { createRequire } from 'module';
import jwt from 'jsonwebtoken';
import { makeTestDb, run, get } from './testDb.js';
import { drain, until } from './until.js';

const require_ = createRequire(import.meta.url);
const runtime = require_('../../systemBuilder/runtime');
const templates = require_('../../sheets/templates');
const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
export const KES = 1; export const TROLL = 2; export const RAT = 3;

export const makeTable = async ({ id, system, sheet = {}, settings = {}, rat = {} }) => {
  const socketsFactory = (await import('../../sockets/index.js')).default;
  const db = await makeTestDb();
  await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
    players_history TEXT, seen_by TEXT, timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  const def = JSON.stringify(system);
  await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [id, system.name, def, def]);
  await new Promise((ok) => runtime.load(db, ok));
  for (const [key, value] of Object.entries({ game_system: id, apply_damage: 'auto', ...settings })) await run(db, 'INSERT INTO global_settings (key, value) VALUES (?, ?)', [key, value]);
  const save = async (username, name, npc) => {
    const data = { ...sheet, name };
    templates.applyDerived(id, data);
    return (await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc, npc_label) VALUES (?, ?, ?, ?, ?)', [username, id, JSON.stringify(data), npc, npc ? name : null])).lastID;
  };
  const kesSheet = await save('kes', 'Kes', 0);
  const trollSheet = await save('gm', 'Troll', 1);
  for (const [token, shape, owner, name] of [[KES, 'rhombus', 'kes', 'KES'], [TROLL, 'enemy_rhombus', null, 'TROLL'], [RAT, 'enemy_rhombus', null, 'RAT']]) {
    const at = { hp: 20, ac: 10, ...(token === RAT ? rat : {}) };
    await run(db, "INSERT INTO locations (id, name, x, y, z, shape, owner, melee_ac, ranged_ac, hp_current, hp_max, hp_temp, conditions) VALUES (?, ?, 0, 0, 0, ?, ?, ?, ?, ?, ?, 0, '[]')",
      [token, name, shape, owner, at.ac, at.ac, at.hp, at.hp]);
  }
  await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)', [TROLL, trollSheet]);
  const everyone = []; const shared = [];
  let connection;
  const io = { on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: (event, d) => { shared.push({ event, data: d }); for (const h of everyone) h.push({ event, data: d }); }, to: () => ({ emit: () => {} }), sockets: { sockets: new Map(), adapter: { rooms: new Map() } } };
  socketsFactory(io, db, { elevatedUsers: new Set(), emitUpdate: () => {}, recordAction: () => {} });
  const join = async (who, identity) => {
    const heard = []; const handlers = {};
    everyone.push(heard);
    connection({ id: `${id}-${who}`, on: (e, fn) => { handlers[e] = fn; }, emit: (event, d) => heard.push({ event, data: d }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    handlers.identify(identity);
    await drain(db);
    return { handlers, heard, lines: () => heard.filter((e) => e.event === 'diceRollBroadcast').map((e) => e.data) };
  };
  const gm = await join('gm', { userName: 'gm', isAdmin: true, token: GM });
  const kes = await join('kes', 'kes');
  /** Something asked of the table, waited for until everyone hears `lines` more: the last of them, as the GM and Kes each hear it. */
  const heardAfter = async (does, lines = 1) => {
    const [n, m] = [gm.lines().length, kes.lines().length];
    await does();
    await until(() => gm.lines().length >= n + lines && kes.lines().length >= m + lines, { label: 'heard' });
    return { gm: gm.lines().at(-1), kes: kes.lines().at(-1), all: gm.lines().slice(n).map((l) => l.historyString) };
  };
  const rolls = (payload, by = kes, lines = 1) => heardAfter(() => new Promise((ok) => { by.handlers.requestSheetRoll(payload, ok); if (!payload.gear) ok(); }), lines);
  const sheetNow = async (sheetId = kesSheet) => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE id = ?', [sheetId])).data);
  const tokenNow = (token) => get(db, 'SELECT * FROM locations WHERE id = ?', [token]);
  const hurt = (token, hp) => run(db, 'UPDATE locations SET hp_current = ? WHERE id = ?', [hp, token]);
  const aim = async (by = kes, targetId = RAT) => {
    const before = by.heard.filter((e) => e.event === 'attackPending').length;
    by.handlers.initiateAttack({ targetId, attackType: 'melee' });
    await until(() => by.heard.filter((e) => e.event === 'attackPending').length > before, { label: 'the attack' });
  };
  const close = async () => {
    await drain(db);
    await run(db, 'DELETE FROM custom_systems');
    await new Promise((ok) => runtime.load(db, ok));
  };
  return { db, io, gm, kes, kesSheet, trollSheet, shared, heardAfter, rolls, sheetNow, tokenNow, hurt, aim, close };
};
