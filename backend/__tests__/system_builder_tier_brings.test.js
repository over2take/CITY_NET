/**
 * What an NPC tier brings (approved mockup features-and-dice, 2026-12-28): items of the game's and things of its own onto the gear of
 * one made with GENERATE_SHEET, put on where they work worn, and what it resists. A tier with neither is as it was.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'module';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { makeTestDb, run, get } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';

process.env.JWT_SECRET = 'test-secret';
const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const runtime = require_('../systemBuilder/runtime');
const { tierDataOf, LIMITS } = require_('../systemBuilder/tierBrings');
const { linesOf, lineColumns } = require_('../systemBuilder/itemTypes');
const { itemsOf } = require_('../systemBuilder/items');
const { linePlays } = require_('../systemBuilder/gearRolls');
const { trySheet } = require_('../systemBuilder/trySheet');
const citysys = require_('../systemBuilder/citysys');
const systemsRoute = require_('../routes/systems.js');
const socketsFactory = (await import('../sockets/index.js')).default;

const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
const ID = 'sys_00000000000000e7';
const BITE = { name: 'Bite', type: 'weapons', qty: 2, values: { hit: '1d20 + @might', damage: '1d6 + 4 PIERCING' } };
const game = (tier = {}, more = {}) => ({
  format: 1, name: 'Fangs', core: { health: { model: 'pool' } },
  stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'might', label: 'Might' }, { id: 'strain', label: 'Strain' }] }],
  derived: [{ id: 'guard', label: 'Guard', formula: '10 + @might' }],
  damage: { defense: { is: 'guard' } },
  items: {
    slots: [{ id: 'bond', label: 'BOND', count: 1 }],
    installs: [{ id: 'graft', label: 'GRAFT', against: 'strain', way: 'adds', limit: '5' }],
    types: [
      { id: 'weapons', label: 'WEAPONS', one: 'WEAPON', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] },
      { id: 'worn', label: 'WORN', one: 'WORN', columns: [] },
    ],
    list: [
      { id: 'mail', label: 'Mail', type: 'worn', features: [{ id: 'mail_guard', label: 'Mail', modifiers: [{ target: 'guard', amount: '5' }] }] },
      { id: 'ring', label: 'Ring', type: 'worn', needs: 'bond', features: [{ id: 'ring_guard', label: 'Ring', modifiers: [{ target: 'guard', amount: '1' }] }] },
      { id: 'crown', label: 'Crown', type: 'worn', needs: 'bond', features: [{ id: 'crown_guard', label: 'Crown', modifiers: [{ target: 'guard', amount: '20' }] }] },
      { id: 'eye', label: 'Eye', type: 'worn', needs: 'graft', cost: 1, features: [{ id: 'eye_guard', label: 'Eye', modifiers: [{ target: 'guard', amount: '2' }] }] },
      { id: 'draught', label: 'Draught', type: 'worn', needs: 'carried' },
    ],
  },
  npc: { tiers: [{ id: 'troll', label: 'TROLL', hp: 84, defense: 3, values: { might: 4 }, ...tier }] },
  ...more,
});
const problems = (tier) => checkDefinition(game(tier)).problems;
const madeOf = (def, tier = 'troll') => runtime.tiersFor(def, runtime.metaOf(def).recompute).build(tier, 1);

describe('checking it', () => {
  it('takes items, things of its own and resistances, and a tier with none', () => {
    expect(problems({})).toEqual([]);
    expect(problems({ brings: [BITE, { item: 'draught', qty: 2 }, { name: 'Club' }], resistances: [{ kind: 'immune', type: 'fire' }] })).toEqual([]);
  });

  it('says what is wrong, and where', () => {
    const said = (tier) => problems(tier).map((p) => `${p.where}: ${p.message}`);
    expect(said({ brings: 'x' })).toEqual(['npc tier troll, brings: Must be a list of what it brings']);
    expect(said({ brings: ['x'] })).toEqual(['npc tier troll, brings 1: Must be an item, or a thing of its own']);
    expect(said({ brings: [{ item: 'gone' }] })).toEqual(['npc tier troll, brings 1: Not one of this system\'s items']);
    expect(said({ brings: [{ item: 'mail', name: 'My mail' }] })).toEqual(['npc tier troll, brings 1: An item is as it is in ITEMS: only how many']);
    expect(said({ brings: [{ name: ' ' }] })).toEqual(['npc tier troll, brings 1, name: Required']);
    expect(said({ brings: [{ name: 'x'.repeat(LIMITS.name + 1) }] })).toEqual([`npc tier troll, brings 1, name: Longer than ${LIMITS.name} characters`]);
    expect(said({ brings: [{ name: 'A', wild: 1 }] })).toEqual(['npc tier troll, brings 1, wild: Not part of what a tier brings']);
    expect(said({ brings: [{ name: 'A', attacks: 'thrown', animation: 'sparkle' }] })).toEqual(['npc tier troll, brings 1, attacks: melee or ranged, or nothing', expect.stringMatching(/^npc tier troll, brings 1, animation: One of slash, /)]);
    expect(said({ brings: [{ item: 'mail', attacks: 'ranged' }] })).toEqual(['npc tier troll, brings 1: An item is as it is in ITEMS: only how many']);
    for (const qty of [0, 1.5, LIMITS.qty + 1]) expect(said({ brings: [{ name: 'A', qty }] })).toEqual([`npc tier troll, brings 1, qty: How many: 1 to ${LIMITS.qty}`]);
    expect(said({ brings: [{ name: 'A', type: 'spells' }] })).toEqual(['npc tier troll, brings 1, type: No item type is called spells']);
    expect(said({ brings: [{ name: 'A', type: 'weapons', values: { reach: '5' } }] })).toEqual(['npc tier troll, brings 1, values, reach: WEAPON has no column called reach']);
    expect(said({ brings: [{ name: 'A', type: 'weapons', values: { hit: '1d20 + @luck' } }] })).toEqual(['npc tier troll, brings 1, values, hit: @luck: no stat or formula is called that']);
    expect(said({ brings: Array.from({ length: LIMITS.brings + 1 }, (_, i) => ({ name: `T${i}` })) })).toEqual([`npc tier troll, brings: At most ${LIMITS.brings} things`]);
    expect(said({ resistances: [{ kind: 'immune', type: 'socks' }] })[0]).toMatch(/^npc tier troll, resistance 1/);
  });
});

describe('an NPC made from it', () => {
  it('has its attacks in hand, each with its columns', () => {
    const def = game({ brings: [BITE, { name: ' Club ' }] });
    const { data } = madeOf(def);
    const [bite, club] = linesOf(data);
    expect(bite).toMatchObject({ name: 'Bite', qty: 2, carry: 'readied', type: 'weapons', values: BITE.values });
    expect(club).toMatchObject({ name: 'Club', qty: 1, carry: 'readied', type: 'weapons' });
    expect(club.values).toBeUndefined();
    expect(lineColumns(def, bite, itemsOf(def), { known: () => true, refused: (n) => n }).values).toEqual(BITE.values);
  });

  it('attacks as it says itself, over an item of its name and its type (2026-12-29)', () => {
    const held = { damage: { critical: { is: 'face', at: '20', does: 'twice' } }, conditions: { held: { name: 'Held', ends: 'removed', critical: 'melee' } } };
    const def = game({ brings: [BITE, { ...BITE, name: 'Rock', attacks: 'ranged' }, { ...BITE, name: 'Spit', attacks: 'ranged', animation: 'water' }, { ...BITE, name: 'Lash', animation: 'fire' }, { ...BITE, name: 'Bow' }, { ...BITE, name: 'Bow', attacks: 'melee' }, { ...BITE, name: 'Bow', animation: 'beam' }] }, held);
    def.items.list.push({ id: 'bow', label: 'Bow', type: 'weapons', attacks: 'ranged', animation: 'arrow' });
    expect(checkDefinition(def).problems).toEqual([]);
    const sheet = madeOf(def).data;
    const plays = linesOf(sheet).map((l, i) => { const p = linePlays(def, sheet, i); return [l.name, p.attackType, p.animation]; });
    expect(plays).toEqual([['Bite', 'melee', 'slash'], ['Rock', 'ranged', 'shot'], ['Spit', 'ranged', 'water'], ['Lash', 'melee', 'fire'], ['Bow', 'ranged', 'arrow'], ['Bow', 'melee', 'slash'], ['Bow', 'ranged', 'beam']]);
    // Its bite is critical on someone HELD, for a MELEE hit; its rock isn't.
    const critical = (line) => trySheet(def, { sheet, action: { act: 'gear', line, column: 'hit', against: 5, against_on: ['held'] } }, { rng: () => 0.5 }).made.verdict.critical;
    expect([critical(0), critical(1)]).toEqual([true, false]);
    // One a sheet holds wrong is as its item, or its type.
    const odd = { ...sheet, inventory: JSON.stringify([0, 4].map((i) => ({ ...linesOf(sheet)[i], attacks: 'thrown', animation: 'sparkle' }))) };
    expect(linePlays(def, odd, 0)).toMatchObject({ attackType: 'melee', animation: 'slash' });
    expect(linePlays(def, odd, 1)).toMatchObject({ attackType: 'ranged', animation: 'arrow' });
    // One that says nothing makes a line as it was, and the file carries what is said.
    expect(Object.keys(linesOf(sheet)[0])).not.toEqual(expect.arrayContaining(['attacks']));
    const back = citysys.readFile(citysys.fileText(citysys.buildFile({ definition: def, version: 1, origin: 'sys_abcdefabcdefabcd' }))).file.definition;
    expect(back.npc).toEqual(def.npc);
  });

  it('wears what works worn, and its defense counts it', () => {
    expect(madeOf(game()).dv).toEqual({ melee: 14, ranged: 14 });
    const { data, dv } = madeOf(game({ brings: [{ item: 'mail' }, { item: 'draught', qty: 3 }] }));
    expect(dv).toEqual({ melee: 19, ranged: 19 });
    expect(data.guard).toBe(19);
    expect(linesOf(data).map((l) => [l.name, l.qty, l.type])).toEqual([['Mail', 1, 'worn'], ['Draught', 3, 'worn']]);
  });

  it('has what takes a slot in it, the GM\'s to overfill', () => {
    expect(madeOf(game({ brings: [{ item: 'ring' }] })).data.guard).toBe(15);
    expect(madeOf(game({ brings: [{ item: 'ring' }, { item: 'crown' }] })).data.guard).toBe(35);
  });

  it('has what is installed installed', () => {
    expect(madeOf(game({ brings: [{ item: 'eye' }] })).data.guard).toBe(16);
  });

  it('resists what its tier says, as the GM\'s own by hand', () => {
    expect(madeOf(game({ resistances: [{ kind: 'vulnerable', type: 'fire' }] })).data._resistances).toEqual([{ kind: 'vulnerable', type: 'fire' }]);
  });

  it('is as it was where its tier brings nothing', () => {
    const { data } = madeOf(game());
    expect(data).not.toHaveProperty('inventory');
    expect(data).not.toHaveProperty('_resistances');
    expect(madeOf(game({ brings: [], resistances: [] })).data).toEqual(data);
  });

  it('leaves out an item that is gone, and what isn\'t there to bring', () => {
    const def = game({ brings: [{ item: 'gone' }, null, { name: '' }, BITE] });
    const rolled = { values: { might: { value: 4 } } };
    expect(linesOf(tierDataOf(def, def.npc.tiers[0], rolled, () => {})).map((l) => l.name)).toEqual(['Bite']);
  });

  it('brings plain lines in a game with no types of its own', () => {
    const def = { format: 1, name: 'Plain', npc: { tiers: [{ id: 'troll', label: 'TROLL', brings: [{ name: 'Club' }] }] } };
    expect(checkDefinition(def).problems).toEqual([]);
    const [club] = linesOf(madeOf(def).data);
    expect(club).toMatchObject({ name: 'Club', qty: 1 });
    expect(club).not.toHaveProperty('type');
  });
});

describe('through the file', () => {
  it('is exported and read back unchanged', () => {
    const def = game({ brings: [BITE, { item: 'mail' }], resistances: [{ kind: 'immune', type: 'poison' }] });
    const back = JSON.parse(citysys.fileText(citysys.buildFile({ definition: def, appVersion: '2.0.0' })));
    expect(back.definition.npc).toEqual(def.npc);
  });
});

describe('at the table', () => {
  let db;
  beforeEach(async () => {
    db = await makeTestDb();
    const def = JSON.stringify(game({ brings: [BITE, { item: 'mail' }] }));
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Fangs', def, def]);
    await new Promise((ok) => runtime.load(db, ok));
    await run(db, "INSERT INTO global_settings (key, value) VALUES ('game_system', ?)", [ID]);
    await run(db, "INSERT INTO locations (id, name, x, y, z, shape, hp_current, hp_max) VALUES (2, 'T2', 0, 0, 0, 'enemy_rhombus', 1, 1)");
  });
  afterEach(async () => { await run(db, 'DELETE FROM custom_systems'); await new Promise((ok) => runtime.load(db, ok)); });

  it('GENERATE_SHEET writes them on the sheet, its token with the defense they come to', async () => {
    let connection;
    const io = { on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: () => {}, to: () => ({ emit: () => {} }), sockets: { sockets: new Map(), adapter: { rooms: new Map() } } };
    socketsFactory(io, db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
    const handlers = {};
    connection({ id: 's-gm', on: (e, fn) => { handlers[e] = fn; }, emit: () => {}, broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {}, handshake: { headers: {}, address: '1' } });
    handlers.identify({ userName: 'gm', isAdmin: true, token: GM });
    await drain(db);
    handlers.generateNpcSheet({ location_id: 2, tier: 'troll', level: 1 });
    const made = () => get(db, 'SELECT data FROM character_sheets WHERE is_npc = 1');
    await until(async () => !!(await made()), { label: 'the sheet made' });
    // The tier's own numbers are on the token first, both 19. Its sheet's follow just after the sheet is made: none for ranged, as it is melee's.
    const token = async () => { const loc = await get(db, 'SELECT * FROM locations WHERE id = 2'); return [loc.hp_max, loc.melee_ac, loc.ranged_ac]; };
    await expect.poll(token, { timeout: 5000 }).toEqual([84, 19, null]);
    const data = JSON.parse((await made()).data);
    expect(linesOf(data).map((l) => l.name)).toEqual(['Bite', 'Mail']);
  });

  it('TRY IT\'s defense counts what it wears', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/systems', systemsRoute(db));
    const res = await request(app).post('/api/systems/try-tier').set({ Authorization: `Bearer ${GM}` }).send({ definition: game({ brings: [{ item: 'mail' }] }), tier: 'troll', level: 1 });
    expect(res.body.defense).toEqual({ value: 19, dice: [] });
  });
});
