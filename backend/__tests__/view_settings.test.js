import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { createRequire } from 'module';
import { makeTestDb, get, run } from './helpers/testDb.js';
import { drain } from './helpers/until.js';

/**
 * The city map's SIDEWALKS, SIGNAGE and SIGN_DENSITY are the GM's, for everyone (2026-12-17): they were only told to whoever was online as
 * they changed, so a player signing in later saw the signs the GM had turned off. Kept by the server, told at every sign-in; signs off
 * until a GM turns them on.
 */
process.env.JWT_SECRET = 'test-secret';
const socketsFactory = createRequire(import.meta.url)('../sockets/index.js');
const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin', isTemporary: false }, 'test-secret');
// Made anew each time: signing in takes the token out of what it is given.
const asGm = () => ({ userName: 'gm', isAdmin: true, token: GM });
const DEFAULTS = { renderSignage: false, signageDensity: 1, renderSidewalks: true, renderMeshLines: false, traffic: 'NORMAL', bigBanners: 'SOME', movingSigns: true, groundGlow: true, lightLines: true, streetLights: true, lightDensity: 0.5 };

let db;
beforeEach(async () => { db = await makeTestDb(); vi.spyOn(console, 'log').mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); });

/** A server on this database; `connect` signs someone in and gives what they alone were told, `all` what everyone was. */
const server = () => {
  let connection;
  const all = [];
  socketsFactory({ on: (e, cb) => { if (e === 'connection') connection = cb; }, emit: (event, data) => all.push({ event, data }), to: () => ({ emit: () => {} }), sockets: { adapter: { rooms: new Map() } } },
    db, { elevatedUsers: new Set(), emitUpdate: vi.fn(), recordAction: vi.fn() });
  const views = (list) => list.filter((e) => e.event === 'viewSettingsUpdated').map((e) => e.data);
  const connect = async (who) => {
    const handlers = {}, told = [];
    connection({ id: `view-${Math.random()}`, on: (e, fn) => { handlers[e] = fn; }, emit: (event, data) => told.push({ event, data }), broadcast: { emit: () => {} }, use: () => {}, join: () => {}, disconnect: () => {} });
    handlers.identify(who);
    await drain(db);
    return { handlers, views: () => views(told) };
  };
  return { connect, all: () => views(all) };
};

describe('shared city view settings', () => {
  it('defaults legacy maps to outlines and preserves mesh lines across older GM updates', async () => {
    const legacy = { renderSignage: true, signageDensity: 2, renderSidewalks: false };
    await run(db, "INSERT INTO global_settings (key, value) VALUES ('map_view', ?)", [JSON.stringify(legacy)]);
    const s = server();
    const gm = await s.connect(asGm());
    expect(gm.views()).toEqual([{ ...DEFAULTS, ...legacy }]);
    gm.handlers.updateViewSettings({ ...legacy, renderMeshLines: true });
    await drain(db);
    gm.handlers.updateViewSettings({ ...legacy, signageDensity: 3 });
    await drain(db);
    expect((await server().connect(asGm())).views()).toEqual([{ ...DEFAULTS, ...legacy, signageDensity: 3, renderMeshLines: true }]);
  });

  it('never set: signs off, sidewalks on, told to whoever signs in', async () => {
    expect((await server().connect('wren')).views()).toEqual([DEFAULTS]);
  });

  it('set by the GM: told to everyone there, to a player and a broadcast signing in later, and after a restart', async () => {
    const s = server();
    const gm = await s.connect(asGm());
    const set = { renderSignage: true, signageDensity: 2.5, renderSidewalks: false, renderMeshLines: true, traffic: 'BUSY', bigBanners: 'ALL', movingSigns: false, groundGlow: false, lightLines: false, streetLights: false, lightDensity: 0.8 };
    gm.handlers.updateViewSettings(set);
    await drain(db);
    expect(s.all()).toEqual([set]);
    expect((await s.connect('wren')).views()).toEqual([set]);
    expect((await s.connect({ spectator: true })).views()).toEqual([set]);
    expect((await server().connect('wren')).views()).toEqual([set]);
    // Off again, off for the next to sign in.
    gm.handlers.updateViewSettings({ ...set, renderSignage: false, renderMeshLines: false });
    await drain(db);
    expect((await s.connect('rook')).views()).toEqual([{ ...set, renderSignage: false, renderMeshLines: false }]);
  });

  it('keeps the TRAFFIC the GM picked, one of the four, across an update that says nothing of it (2026-12-26)', async () => {
    const s = server(), gm = await s.connect(asGm()), { traffic, ...others } = DEFAULTS;
    for (const more of [{ traffic: 'QUIET' }, {}, { traffic: 'RUSH HOUR' }, { traffic: 'OFF' }]) gm.handlers.updateViewSettings({ ...others, ...more });
    await drain(db);
    expect(traffic).toBe('NORMAL');
    expect(s.all().map((v) => v.traffic)).toEqual(['QUIET', undefined, 'NORMAL', 'OFF']);
    expect((await server().connect('wren')).views()).toEqual([{ ...others, traffic: 'OFF' }]);
  });

  it('keeps BIG BANNERS, MOVING SIGNS and GROUND GLOW across an update that says nothing of them (2026-12-26)', async () => {
    const s = server(), gm = await s.connect(asGm()), { bigBanners, movingSigns, groundGlow, lightLines, ...others } = DEFAULTS;
    expect([bigBanners, movingSigns, groundGlow, lightLines]).toEqual(['SOME', true, true, true]);
    for (const more of [{ bigBanners: 'ALL' }, { movingSigns: false }, { groundGlow: false }, { lightLines: false }, {}]) gm.handlers.updateViewSettings({ ...others, ...more });
    await drain(db);
    expect(s.all()).toEqual([{ ...others, bigBanners: 'ALL' }, { ...others, movingSigns: false }, { ...others, groundGlow: false }, { ...others, lightLines: false }, others]);
    expect((await server().connect('wren')).views()).toEqual([{ ...others, bigBanners: 'ALL', movingSigns: false, groundGlow: false, lightLines: false }]);
    gm.handlers.updateViewSettings({ ...others, bigBanners: 'HUGE' });
    await drain(db);
    expect(s.all().at(-1).bigBanners).toBe('SOME');
  });

  it('keeps STREET LIGHTS and LIGHT_DENSITY across an update that says nothing of them, the density held to 0.1 to 1 (2026-12-26)', async () => {
    const s = server(), gm = await s.connect(asGm()), { streetLights, lightDensity, ...others } = DEFAULTS;
    expect([streetLights, lightDensity]).toEqual([true, 0.5]);
    for (const more of [{ streetLights: false }, { lightDensity: 0.7 }, {}]) gm.handlers.updateViewSettings({ ...others, ...more });
    await drain(db);
    expect(s.all()).toEqual([{ ...others, streetLights: false }, { ...others, lightDensity: 0.7 }, others]);
    expect((await server().connect('wren')).views()).toEqual([{ ...others, streetLights: false, lightDensity: 0.7 }]);
    for (const lightDensity of [9, -1, 'many']) gm.handlers.updateViewSettings({ ...others, lightDensity });
    await drain(db);
    expect(s.all().slice(-3).map((v) => v.lightDensity)).toEqual([1, 0.1, 0.5]);
  });

  it('the GM\'s alone to set, the density held to 0.5 to 5', async () => {
    const s = server();
    const wren = await s.connect('wren');
    wren.handlers.updateViewSettings({ renderSignage: true, renderMeshLines: true });
    await drain(db);
    expect(s.all()).toEqual([]);
    expect((await s.connect('rook')).views()).toEqual([DEFAULTS]);
    const gm = await s.connect(asGm());
    gm.handlers.updateViewSettings();
    gm.handlers.updateViewSettings({ renderSignage: true, signageDensity: 99, renderSidewalks: true });
    gm.handlers.updateViewSettings({ renderSignage: true, signageDensity: 0.1, renderSidewalks: true });
    await drain(db);
    expect(s.all().map((v) => v.signageDensity)).toEqual([5, 0.5]);
  });

  it('kept in a shape nobody can read: the defaults', async () => {
    await run(db, "INSERT INTO global_settings (key, value) VALUES ('map_view', '{oops')");
    expect((await server().connect('wren')).views()).toEqual([DEFAULTS]);
    expect((await get(db, "SELECT value FROM global_settings WHERE key = 'map_view'")).value).toBe('{oops');
  });
});
