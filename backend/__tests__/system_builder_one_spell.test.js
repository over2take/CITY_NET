import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'module';
import { makeTestDb, run, get } from './helpers/testDb.js';
import { drain, until } from './helpers/until.js';
import jwt from 'jsonwebtoken';

/**
 * A spell is one line in the book, never more (the user, 2026-12-12: "seems I can have x2 of a spell?"; a book had Veil ×2,
 * by HOW MANY or a gift stacked onto it): every save puts a spell line back to one and drops a second line of the same spell;
 * GIVE ITEM refuses a spell already there, saying so. A line of another type sharing a spell's name is left as it is.
 */

process.env.JWT_SECRET = 'test-secret';
const require_ = createRequire(import.meta.url);
const { oneOfEachSpell } = require_('../systemBuilder/learning');
const runtime = require_('../systemBuilder/runtime');
const { applyDerived } = require_('../sheets/templates');
const socketsFactory = require_('../sockets/index.js');

const GAME = {
  format: 1, name: 'Booked',
  items: {
    types: [
      { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }] },
      { id: 'gear', label: 'GEAR', one: 'Gear', columns: [] },
    ],
    list: [
      { id: 'veil', label: 'Veil', type: 'spells', values: { level: 1 } },
      { id: 'spark', label: 'Spark', type: 'spells', values: { level: 0 } },
      { id: 'rope', label: 'Rope', type: 'gear' },
    ],
  },
};
const row = (name, qty = 1, more = {}) => ({ name, qty, enc: '', bundled: false, carry: 'stowed', location: '', ...more });
const rows = (data) => (typeof data.inventory === 'string' ? JSON.parse(data.inventory) : data.inventory);

describe('one line of one for each spell', () => {
  it('a spell ×2 back to one; Rope ×3 as it is', () => {
    const data = { inventory: JSON.stringify([row('Veil', 2, { type: 'spells' }), row('Rope', 3)]) };
    expect(rows(oneOfEachSpell(GAME, data)).map((r) => [r.name, r.qty])).toEqual([['Veil', 1], ['Rope', 3]]);
  });

  it('a second line of a spell dropped, the first kept as it is (stashed, named in another case)', () => {
    const data = { inventory: [row('veil ', 1, { carry: 'stash' }), row('Spark'), row('Veil', 4)] };
    const out = rows(oneOfEachSpell(GAME, data));
    expect(out).toEqual([row('veil ', 1, { carry: 'stash' }), row('Spark')]);
    // Kept as it came: a list stays a list.
    expect(Array.isArray(oneOfEachSpell(GAME, data).inventory)).toBe(true);
  });

  it('one changed by hand is never dropped: kept over the plain one wherever it is, two of them both (2026-12-15)', () => {
    const own = (level, more = {}) => row('Veil', 1, { values: { level }, ...more });
    const of = (...lines) => rows(oneOfEachSpell(GAME, { inventory: lines }));
    expect(of(row('Veil'), row('Rope'), own(3))).toEqual([row('Rope'), own(3)]);
    expect(of(own(3), row('Veil'))).toEqual([own(3)]);
    expect(of(own(3), own(4, { qty: 2 }), row('VEIL'))).toEqual([own(3), own(4)]);
    // A value that is the item's own is no change: one is dropped as before.
    expect(of(row('Veil'), own(1))).toEqual([row('Veil')]);
  });

  it('a line of another type that shares a spell\'s name is no spell', () => {
    const data = { inventory: JSON.stringify([row('Veil', 2, { type: 'gear' }), row('Veil', 1, { type: 'gear' })]) };
    expect(oneOfEachSpell(GAME, data)).toBe(data);
  });

  it('the same data where nothing changes, or the game has no spells', () => {
    const data = { inventory: JSON.stringify([row('Veil', 1, { type: 'spells' }), row('Rope', 2)]) };
    expect(oneOfEachSpell(GAME, data)).toBe(data);
    const plain = { ...GAME, items: { ...GAME.items, types: [GAME.items.types[1]], list: [GAME.items.list[2]] } };
    const many = { inventory: JSON.stringify([row('Veil', 2)]) };
    expect(oneOfEachSpell(plain, many)).toBe(many);
    expect(oneOfEachSpell(GAME, null)).toBeNull();
  });
});

describe('every save, and GIVE ITEM', () => {
  it('a save puts Veil ×2 back to one; giving Veil again is refused, saying why; Spark given as any item', async () => {
    const db = await makeTestDb();
    const ID = 'sys_onespellonespell1';
    const def = JSON.stringify(GAME);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', [ID, 'Booked', def, def]);
    await new Promise((resolve) => runtime.load(db, resolve));
    await run(db, 'INSERT INTO global_settings (key, value) VALUES (\'game_system\', ?)', [ID]);
    await run(db, 'INSERT INTO character_sheets (username, system, data, is_npc) VALUES (\'kes\', ?, ?, 0)', [ID, JSON.stringify({ name: 'Kes', inventory: JSON.stringify([row('Rope')]) })]);
    let connection;
    socketsFactory({ on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: () => {}, to: () => ({ emit: () => {} }) },
      db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
    const join = async (who, identity) => {
      const handlers = {};
      const heard = [];
      connection({ id: `one-${who}`, on: (e, fn) => { handlers[e] = fn; }, emit: (event, data) => heard.push({ event, data }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
      handlers.identify(identity);
      await drain(db);
      return { handlers, heard };
    };
    const gm = await join('gm', { userName: 'gm', isAdmin: true, token: jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret') });
    const answer = (event) => until(() => gm.heard.some((e) => e.event === event), { label: event }).then(() => gm.heard.filter((e) => e.event === event).pop().data);
    const sheet = async () => JSON.parse((await get(db, 'SELECT data FROM character_sheets WHERE username = ?', ['kes'])).data);
    const lines = async () => JSON.parse((await sheet()).inventory).map((l) => [l.name, l.qty]);

    // Given Veil once: a line of one.
    gm.handlers.giveItem({ catalogue: 'items', id: 'veil', qty: 1, players: ['kes'] });
    expect((await answer('itemGiven')).recipients.find((r) => r.username === 'kes')).toMatchObject({ given: true });
    expect(await lines()).toEqual([['Rope', 1], ['Veil', 1]]);

    // Again, and the preview too: refused, saying why; nothing changed.
    gm.heard.length = 0;
    gm.handlers.giveItem({ catalogue: 'items', id: 'veil', qty: 1, players: ['kes'], preview: true });
    expect((await answer('itemGiven')).recipients.find((r) => r.username === 'kes')).toMatchObject({ given: false, reason: 'Veil: already in their book' });
    gm.heard.length = 0;
    gm.handlers.giveItem({ catalogue: 'items', id: 'veil', qty: 2, players: ['kes'] });
    expect((await answer('itemGiven')).recipients.find((r) => r.username === 'kes')).toMatchObject({ given: false, reason: 'Veil: already in their book' });
    expect(await lines()).toEqual([['Rope', 1], ['Veil', 1]]);

    // Rope is no spell: given again, it stacks as ever.
    gm.heard.length = 0;
    gm.handlers.giveItem({ catalogue: 'items', id: 'rope', qty: 1, players: ['kes'] });
    expect((await answer('itemGiven')).recipients.find((r) => r.username === 'kes')).toMatchObject({ given: true });
    expect(await lines()).toEqual([['Rope', 2], ['Veil', 1]]);

    // A sheet saved with Veil ×2 (HOW MANY typed, or from before): back to one.
    const data = await sheet();
    data.inventory = JSON.stringify([row('Rope', 2), row('Veil', 2, { type: 'spells' })]);
    applyDerived(ID, data);
    expect(JSON.parse(data.inventory).map((l) => [l.name, l.qty])).toEqual([['Rope', 2], ['Veil', 1]]);
  });
});
