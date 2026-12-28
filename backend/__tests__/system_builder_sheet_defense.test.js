/**
 * What an attack must beat, FROM THE SHEET (systemBuilder/sheetDefense.js, tokens/sheetDefense.js; approved mockup
 * docs/mockups/hits-and-defense.html, section 2, all A, 2026-12-28): what a definition may say, what a sheet comes to, what the GM types over
 * it, and that every token with a sheet has it and follows it, whatever changed the sheet. Typed on the token, nothing here does anything.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createRequire } from 'module';
import { makeTestDb, get, run } from './helpers/testDb.js';
import locationsRouteFactory from '../routes/locations.js';
import sheetsRouteFactory from '../routes/sheets.js';

process.env.JWT_SECRET = 'test-secret';
const require_ = createRequire(import.meta.url);
const runtime = require_('../systemBuilder/runtime');
const templates = require_('../sheets/templates');
const { checkDefinition } = require_('../systemBuilder/definition');
const { versionChanges } = require_('../systemBuilder/versionDiff');
const { defenseRuleOf, sheetDefense, tokenDefense, withTyped, adjustOn, MINE } = require_('../systemBuilder/sheetDefense');
const { sheetDefenseHook, syncAllDefense, syncTokenDefense, syncSheetDefense, typeDefense } = require_('../tokens/sheetDefense');
const { mutateSheetAsync, setAfterWrite } = require_('../sheets/mutate');
const { buildFile, readFile } = require_('../systemBuilder/citysys');

const GAME = 'sys_00000000000000d1';
const TYPED = 'sys_00000000000000d2';
const definition = (defense, more = {}) => ({
  format: 1, name: 'Guarded', core: { health: { model: 'pool' } },
  stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'agility', label: 'Agility' }, { id: 'reflex', label: 'Reflex' }] }],
  derived: [{ id: 'guard', label: 'Guard', formula: '10 + @agility' }, { id: 'half', label: 'Half', formula: '@agility / 2' }],
  ...(defense ? { damage: { defense } } : {}),
  sheet: { tabs: ['A'], header: { nameField: 'name' }, sections: [{ id: 's', label: 'S', layout: 'list', tab: 'A', fields: [
    { id: 'name', label: 'Name', type: 'text' }, { id: 'agility', label: 'Agility', type: 'number' }, { id: 'reflex', label: 'Reflex', type: 'number' }, { id: 'guard', label: 'Guard', type: 'number' },
    { id: 'armor', label: 'Armor', type: 'number', source: 'token_ac' },
  ] }] },
  npc: { tiers: [{ id: 'mook', label: 'MOOK', hp: 5, defense: 3, values: { agility: 4 } }] },
  ...more,
});
const problems = (def) => checkDefinition(def).problems.filter((p) => /defense/.test(p.where));

describe('the rule', () => {
  it('is checked: a stat or formula of the game, never the box that shows the token\'s own', () => {
    expect(checkDefinition(definition({ is: 'guard', ranged: 'reflex' })).problems).toEqual([]);
    expect(problems(definition('guard'))).toEqual([{ where: 'damage, defense', message: 'Must say which stat or formula it is' }]);
    expect(problems(definition({}))).toEqual([{ where: 'damage, defense, is', message: 'Pick the stat or formula a token\'s defense is' }]);
    expect(problems(definition({ is: 'nothing' }))).toEqual([{ where: 'damage, defense, is', message: 'nothing: no stat or formula is called that' }]);
    expect(problems(definition({ is: 'guard', ranged: 'nothing' }))).toEqual([{ where: 'damage, defense, ranged', message: 'nothing: no stat or formula is called that' }]);
    expect(problems(definition({ is: 'guard', ranged: 4 }))).toEqual([{ where: 'damage, defense, ranged', message: 'That: no stat or formula is called that' }]);
    expect(problems(definition({ is: 'guard', always: 1 }))).toEqual([{ where: 'damage, defense, always', message: 'Not part of a defense' }]);
    const circular = definition({ is: 'agility' });
    circular.sheet.sections[0].fields[1].source = 'token_ac';
    expect(problems(circular)).toEqual([{ where: 'damage, defense, is', message: 'agility is read off the token itself: pick one the sheet works out' }]);
  });
  it('is checked, and critical hits with it, in a game with no lists and no items', () => {
    const bare = (damage) => checkDefinition({ format: 1, name: 'Bare', core: { health: { model: 'pool' } }, damage }).problems.map((p) => p.where);
    expect(bare({ defense: {} })).toEqual(['damage, defense, is']);
    expect(bare({ critical: { is: 'sometimes' } })).toEqual(['damage, critical, is']);
    expect(bare({ apply: 'auto' })).toEqual([]);
  });
  it('is none where it is typed on the token, or the game has no combat', () => {
    expect(defenseRuleOf(definition())).toBeNull();
    expect(defenseRuleOf(null)).toBeNull();
    expect(defenseRuleOf(definition({ is: 'guard' }))).toEqual({ is: 'guard', ranged: null });
    expect(defenseRuleOf(definition({ is: 'guard', ranged: 'reflex' }))).toEqual({ is: 'guard', ranged: 'reflex' });
    expect(defenseRuleOf(definition({ is: 'guard' }, { parts: { combat: { on: false } } }))).toBeNull();
  });
  it('goes through a system file and back unchanged', () => {
    const def = definition({ is: 'guard', ranged: 'reflex' });
    const file = buildFile({ definition: def, version: 1, origin: 'sys_abcdefabcdefabcd' });
    const read = readFile(typeof file === 'string' ? file : JSON.stringify(file));
    expect(read.problems ?? []).toEqual([]);
    expect(read.file.definition.damage).toEqual({ defense: { is: 'guard', ranged: 'reflex' } });
  });
  it('is said before it is published, on its own and not as DAMAGE TYPES', () => {
    const [was, now] = [definition(), definition({ is: 'guard', ranged: 'reflex' })];
    expect(versionChanges(was, now)).toEqual([{ kind: 'defense', change: 'sheet', id: 'defense', from: null, to: { is: 'Guard', ranged: 'Reflex' } }]);
    expect(versionChanges(now, was)).toEqual([{ kind: 'defense', change: 'token', id: 'defense', from: { is: 'Guard', ranged: 'Reflex' }, to: null }]);
    expect(versionChanges(now, now)).toEqual([]);
    // Something else of the damage types changed too: that is said as it was.
    expect(versionChanges(was, { ...now, damage: { ...now.damage, apply: 'auto' } }).map((c) => c.id)).toEqual(['defense', 'damage']);
  });
});

describe('what a sheet comes to', () => {
  const def = definition({ is: 'guard', ranged: 'reflex' });
  const sheet = (agility, reflex) => ({ agility, reflex, guard: 10 + agility });
  it('is each worked out, whole and from 0 to 99, ranged said only where it differs', () => {
    expect(sheetDefense(def, sheet(4, 12))).toEqual({ melee: 14, ranged: 12 });
    expect(tokenDefense(def, sheet(4, 12), MINE)).toEqual({ melee: 14, ranged: 12 });
    expect(tokenDefense(def, sheet(4, 14), MINE)).toEqual({ melee: 14, ranged: null });
    expect(sheetDefense(definition({ is: 'guard' }), sheet(4, 12))).toEqual({ melee: 14, ranged: 14 });
    expect(sheetDefense(definition({ is: 'half' }), { half: 2.5 })).toEqual({ melee: 2, ranged: 2 });
    expect(sheetDefense(def, { guard: -3, reflex: 140 })).toEqual({ melee: 0, ranged: 99 });
    expect(sheetDefense(definition(), sheet(4, 12))).toBeNull();
    expect(tokenDefense(definition(), sheet(4, 12), MINE)).toBeNull();
  });
  it('keeps what the GM types over it as a difference, by token, which moves with it', () => {
    const typed = withTyped(def, sheet(4, 12), MINE, { melee: 16, ranged: 12 });
    expect(typed._defense_adjust).toEqual({ mine: { melee: 2, ranged: 0 } });
    expect(tokenDefense(def, { ...typed, guard: 11 }, MINE)).toEqual({ melee: 13, ranged: 12 });
    // One number for both: ranged is that too.
    expect(withTyped(def, sheet(4, 12), MINE, { melee: 16, ranged: null })._defense_adjust).toEqual({ mine: { melee: 2, ranged: 4 } });
    // A second token's own beside it; the first back to the sheet's leaves the second's.
    const two = withTyped(def, typed, '7', { melee: 10, ranged: 12 });
    expect(adjustOn(two, '7')).toEqual({ melee: -4, ranged: 0 });
    expect(withTyped(def, two, MINE, null)._defense_adjust).toEqual({ 7: { melee: -4, ranged: 0 } });
    // The sheet's own number typed is no difference.
    expect(withTyped(def, typed, MINE, { melee: 14, ranged: 12 })).not.toHaveProperty('_defense_adjust');
    expect(withTyped(definition(), typed, MINE, null)).toBe(typed);
  });
  it('reads nothing from a difference that isn\'t one', () => {
    for (const bad of [null, 'x', [], { mine: 3 }, { mine: { melee: 1.5, ranged: '2' } }]) expect(adjustOn({ _defense_adjust: bad }, MINE)).toEqual({ melee: 0, ranged: 0 });
    expect(adjustOn({ _defense_adjust: {} }, 'constructor')).toEqual({ melee: 0, ranged: 0 });
  });
});

const sign = (payload) => jwt.sign(payload, 'test-secret');
const GM = sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false });
const VEX = sign({ username: 'vex', role: 'player' });

describe('at the table', () => {
  let db;
  let app;
  let emitted;
  const io = { emit: (event, payload) => emitted.push({ event, payload }) };
  const load = () => new Promise((ok, no) => { runtime.load(db, (err) => (err ? no(err) : ok())); });
  const publish = async (id, def) => {
    await run(db, 'DELETE FROM custom_systems WHERE id = ?', [id]);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [id, id, JSON.stringify(def), JSON.stringify(def)]);
    await load();
  };
  const play = (id) => run(db, "INSERT OR REPLACE INTO global_settings (key, value) VALUES ('game_system', ?)", [id]);
  const token = async (id) => { const r = await get(db, 'SELECT melee_ac, ranged_ac FROM locations WHERE id = ?', [id]); return [r.melee_ac, r.ranged_ac]; };
  // The token follows just after the sheet's own write, so it is waited for.
  const follows = (id, to) => expect.poll(() => token(id)).toEqual(to);
  const dataOf = async (id) => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE id = ?', [id])).data);
  const workedOut = (system, data) => { templates.applyDerived(system, data); return data; };
  const change = (id, patch, system = GAME) => mutateSheetAsync(db, id, (d) => workedOut(system, { ...d, ...patch }));
  const put = (path, body, who = GM) => request(app).put(path).set('Authorization', `Bearer ${who}`).send(body);

  beforeEach(async () => {
    process.env.SECURE_MODE = 'true';
    db = await makeTestDb();
    emitted = [];
    await publish(TYPED, definition());
    await publish(GAME, definition({ is: 'guard' }));
    await play(GAME);
    // vex's two tokens, ash's with no sheet, an NPC's sheet on two tokens, one with none, and a building.
    for (const [id, shape, owner] of [[1, 'rhombus', 'vex'], [2, 'rhombus', 'vex'], [3, 'rhombus', 'ash'], [4, 'enemy_rhombus', 'gm'], [5, 'friendly_rhombus', 'gm'], [6, 'enemy_rhombus', 'gm'], [7, 'box', null]]) {
      await run(db, 'INSERT INTO locations (id, name, x, y, z, shape, owner, melee_ac, ranged_ac) VALUES (?, ?, 0, 0, 0, ?, ?, 12, 15)', [id, `T${id}`, shape, owner]);
    }
    await run(db, 'INSERT INTO character_sheets (id, username, system, data, is_npc) VALUES (10, ?, ?, ?, 0)', ['vex', GAME, JSON.stringify(workedOut(GAME, { name: 'Vex', agility: 4 }))]);
    await run(db, 'INSERT INTO character_sheets (id, username, system, data, is_npc, npc_label) VALUES (20, ?, ?, ?, 1, ?)', ['gm', GAME, JSON.stringify(workedOut(GAME, { name: 'Ogre', agility: 1 })), 'Ogre']);
    for (const id of [4, 5]) await run(db, 'INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, 20)', [id]);
    setAfterWrite(sheetDefenseHook({ io, runtime }));
    app = express();
    app.use(express.json());
    app.use('/api/locations', locationsRouteFactory(db, io, { emitUpdate: (x) => io.emit('dataUpdated', x), recordAction: () => {}, upload: { array: () => (req, res, next) => next(), single: () => (req, res, next) => next() } }));
    app.use('/api/sheets', sheetsRouteFactory(db, io));
  });
  afterEach(async () => {
    delete process.env.SECURE_MODE;
    setAfterWrite();
    await run(db, 'DELETE FROM custom_systems');
    await load();
  });

  it('every token with a sheet takes its number, one with none keeps what was typed, and the map hears once', async () => {
    expect(await syncAllDefense(db, { io, runtime })).toBe(true);
    for (const id of [1, 2]) expect(await token(id)).toEqual([14, null]);
    for (const id of [4, 5]) expect(await token(id)).toEqual([11, null]);
    for (const id of [3, 6, 7]) expect(await token(id)).toEqual([12, 15]);
    expect(emitted.filter((e) => e.event === 'dataUpdated')).toHaveLength(1);
    expect(emitted.filter((e) => e.event === 'sheetUpdated')).toEqual([{ event: 'sheetUpdated', payload: { username: 'vex', system: GAME } }]);
    // Nothing moved: nothing said, nor for a game that isn't the one played.
    emitted.length = 0;
    expect(await syncAllDefense(db, { io, runtime })).toBe(false);
    expect(emitted).toEqual([]);
    await change(10, { agility: 5 });
    expect(await syncAllDefense(db, { io, runtime, system: TYPED })).toBe(false);
  });
  it('follows every write to a sheet, a player\'s on every token of theirs', async () => {
    await change(10, { agility: 6 });
    await follows(1, [16, null]);
    await follows(2, [16, null]);
    expect(await token(4)).toEqual([12, 15]);
    await change(20, { agility: 3 });
    await follows(4, [13, null]);
    await follows(5, [13, null]);
    expect((await dataOf(10))._worked.defense).toEqual({ melee: 16, ranged: 16 });
  });
  it('changes nothing where it is typed on the token, whatever is written', async () => {
    await play(TYPED);
    await run(db, 'UPDATE character_sheets SET system = ?', [TYPED]);
    await change(10, { agility: 6 }, TYPED);
    expect(await syncAllDefense(db, { io, runtime })).toBe(false);
    expect(await syncTokenDefense(db, { io, runtime, tokenId: 1 })).toBe(false);
    expect(await token(1)).toEqual([12, 15]);
    expect((await dataOf(10))._worked?.defense).toBeUndefined();
    const res = await put('/api/locations/1/defense', { melee: 9 }, VEX);
    expect(res.body).toEqual({ melee: 9, ranged: null });
    expect((await put('/api/locations/1/defense', { sheet: true })).status).toBe(409);
    // A whole token sent sets it, as ever.
    await put('/api/locations/4', { name: 'Ogre', x: 1, y: 0, z: 1, shape: 'enemy_rhombus', melee_ac: 17, ranged_ac: null });
    expect(await token(4)).toEqual([17, null]);
  });
  it('a sheet of another game than the one played moves no token', async () => {
    await play(TYPED);
    await change(10, { agility: 6 });
    expect(await token(1)).toEqual([12, 15]);
    // This game played, the player's and the Ogre's sheets being another's: theirs are typed on the token.
    await play(GAME);
    await run(db, 'UPDATE character_sheets SET system = ? WHERE id IN (10, 20)', [TYPED]);
    for (const sheetId of [10, 20]) expect(await syncSheetDefense(db, { io, runtime, sheetId })).toBe(false);
    for (const tokenId of [1, 4]) {
      expect(await syncTokenDefense(db, { io, runtime, tokenId })).toBe(false);
      expect(await typeDefense(db, { io, runtime, tokenId, to: { melee: 9, ranged: null } })).toBeNull();
      expect(await token(tokenId)).toEqual([12, 15]);
    }
  });
  it('the GM types over it: kept as the difference, still moving, and back to the sheet\'s', async () => {
    await syncAllDefense(db, { runtime });
    const res = await put('/api/locations/1/defense', { melee: 16, ranged: '' });
    expect(res.body).toEqual({ melee: 16, ranged: null });
    expect(await token(2)).toEqual([16, null]);
    expect((await dataOf(10))._defense_adjust).toEqual({ mine: { melee: 2, ranged: 2 } });
    await change(10, { agility: 5 });
    await follows(1, [17, null]);
    const shown = await request(app).get('/api/locations/1/defense').set('Authorization', `Bearer ${GM}`);
    expect(shown.body).toEqual({ sheet: { melee: 15, ranged: 15 }, by: { melee: 2, ranged: 2 } });
    expect((await put('/api/locations/1/defense', { sheet: true })).body).toEqual({ melee: 15, ranged: null });
    expect(await dataOf(10)).not.toHaveProperty('_defense_adjust');
  });
  it('an NPC\'s is one token\'s own, the other on the same sheet still the sheet\'s', async () => {
    await put('/api/locations/4/defense', { melee: 9, ranged: 12 });
    expect(await token(4)).toEqual([9, 12]);
    expect(await token(5)).toEqual([11, null]);
    await change(20, { agility: 2 });
    await follows(4, [10, 13]);
    await follows(5, [12, null]);
  });
  it('only the GM may, and a token with no sheet is typed as ever', async () => {
    const no = await put('/api/locations/1/defense', { melee: 30 }, VEX);
    expect([no.status, no.body.error]).toEqual([403, 'Only the GM sets this']);
    expect((await put('/api/locations/6/defense', { melee: 8 })).body).toEqual({ melee: 8, ranged: null });
    expect(await token(6)).toEqual([8, null]);
    expect((await request(app).get('/api/locations/6/defense').set('Authorization', `Bearer ${GM}`)).body).toEqual({});
    expect((await request(app).get('/api/locations/1/defense')).status).toBe(401);
    expect(templates.playerMayEdit(GAME, 'armor')).toBe(false);
    expect(templates.playerMayEdit(TYPED, 'armor')).toBe(true);
  });
  it('a player is refused with no box linked to it on the sheet', async () => {
    const plain = definition({ is: 'guard' });
    plain.sheet.sections[0].fields.pop();
    await publish(GAME, plain);
    expect((await put('/api/locations/1/defense', { melee: 30 }, VEX)).body.error).toBe('Only the GM sets this');
  });
  it('a whole token sent, moved or renamed, never sets it', async () => {
    await syncAllDefense(db, { runtime });
    const res = await put('/api/locations/4', { name: 'Ogre', x: 5, y: 0, z: 5, shape: 'enemy_rhombus', melee_ac: 30, ranged_ac: 2 });
    expect(res.status).toBe(200);
    expect(await token(4)).toEqual([11, null]);
    expect(await dataOf(20)).not.toHaveProperty('_defense_adjust');
  });
  it('typed in its box on a sheet by the GM, the player\'s and the NPC\'s', async () => {
    await put('/api/sheets/user/vex', { fields: { armor: 18 } });
    expect(await token(1)).toEqual([18, null]);
    expect((await dataOf(10))._defense_adjust).toEqual({ mine: { melee: 4, ranged: 4 } });
    await put('/api/sheets/npcs/20?location_id=5', { fields: { armor: 8 } });
    expect(await token(5)).toEqual([8, null]);
    expect((await dataOf(20))._defense_adjust).toEqual({ 5: { melee: -3, ranged: -3 } });
  });
  it('an NPC\'s token takes it as it is given its sheet', async () => {
    const res = await request(app).post('/api/sheets/npcs/20/link').set('Authorization', `Bearer ${GM}`).send({ location_id: 6 });
    expect(res.status).toBe(200);
    expect(await token(6)).toEqual([11, null]);
  });
  it('and every token does as its game starts being played', async () => {
    await play(TYPED);
    await put('/api/sheets/system', { system: GAME });
    expect(await token(1)).toEqual([14, null]);
    expect(await token(4)).toEqual([11, null]);
  });
  it('a player\'s new token takes it as it is placed', async () => {
    const res = await request(app).post('/api/locations').set('Authorization', `Bearer ${GM}`).send({ name: 'Vex', x: 1, y: 0, z: 1, width: 1, height: 1, depth: 1, shape: 'rhombus', owner: 'vex' });
    expect(res.status).toBe(200);
    const made = await get(db, "SELECT id FROM locations WHERE owner = 'vex' ORDER BY id DESC LIMIT 1");
    expect(made.id).toBeGreaterThan(7);
    expect(await token(made.id)).toEqual([14, null]);
  });
  it('a generated NPC\'s token starts with it, whatever its tier\'s DEFENSE has', () => {
    const made = runtime.tiers(GAME).build('mook', 1);
    expect(made.dv).toEqual({ melee: 14, ranged: 14 });
    expect(runtime.tiers(TYPED).build('mook', 1).dv).toEqual({ melee: 3, ranged: 3 });
  });
  it('one gone, or a sheet that can\'t be read, is left alone', async () => {
    expect(await syncSheetDefense(db, { io, runtime, sheetId: 999 })).toBe(false);
    expect(await syncTokenDefense(db, { io, runtime, tokenId: 999 })).toBe(false);
    expect(await typeDefense(db, { io, runtime, tokenId: 7, to: { melee: 5, ranged: null } })).toBeNull();
    await run(db, "UPDATE character_sheets SET data = '{' WHERE id = 10");
    await syncAllDefense(db, { io, runtime });
    expect(await token(4)).toEqual([11, null]);
  });
  it('typed on the token again, what the GM typed over it goes at the next write', async () => {
    await put('/api/locations/1/defense', { melee: 16 });
    await publish(GAME, definition());
    await change(10, { agility: 5 });
    expect(await dataOf(10)).not.toHaveProperty('_defense_adjust');
    expect(await token(1)).toEqual([16, null]);
  });
});
