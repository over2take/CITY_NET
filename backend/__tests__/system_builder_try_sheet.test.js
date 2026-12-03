/**
 * TRY IT's sheet (8t1a). Approved mockup try-it-catch-up (2026-12-02): what a player or the GM does on SHEET.EXE, done
 * to a made-up character on the draft by the very actions the sockets run, the draft's improvements included; a roll
 * given back as the tray hears it. Nothing read or written.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createRequire } from 'module';
import { makeTestDb } from './helpers/testDb.js';

process.env.JWT_SECRET = 'test-secret';
const require_ = createRequire(import.meta.url);
const { trySheet, ACTS, TRY_COLOR } = require_('../systemBuilder/trySheet');
const { PICKS_KEY, INCREASES_KEY, WORKED_KEY } = require_('../systemBuilder/choices');
const { OWED_KEY } = require_('../systemBuilder/levelUp');
const { XP_KEY } = require_('../systemBuilder/levels');
const { WORN_KEY } = require_('../systemBuilder/items');
const { SPENT_KEY } = require_('../systemBuilder/spendXp');
const { MARKS_KEY } = require_('../systemBuilder/improveByUse');
const { RECOVERY_KEY } = require_('../systemBuilder/recovery');
const { elevatedUsers } = require_('../middleware/auth');
const systemsRoute = require_('../routes/systems.js');

// The draft as written: its improvements not yet features (8L1's withImprovements makes them, as the game holds it).
const ASI = { id: 'asi', label: 'Ability Score Improvement', increase: { points: 2, most: 2, stats: 'abilities', cap: 20, instead: 'feats' } };
const IMPROVED = {
  format: 1, name: 'Improved', core: { advancement: ['milestone'] },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }, { id: 'wits', label: 'Wits' }] }],
  levels: { improvements: [ASI] },
  choices: [
    { id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, options: [{ id: 'fighter', label: 'Fighter', improvements: { asi: [4, 8] } }] },
    { id: 'feats', one: 'Feat', many: 'Feats', picks: 'any', picked: 'features', options: [{ id: 'tough', label: 'Tough' }, { id: 'alert', label: 'Alert', requires: '@might >= 15' }] },
  ],
};
const fighter = (level, more = {}) => ({ name: 'Wren', might: 12, wits: 10, [PICKS_KEY]: { classes: [{ option: 'fighter', level }] }, ...more });

describe('the draft as the game would run it', () => {
  it('LEVEL UP meets the draft\'s improvements: asked for at their level, spent, and the sheet worked out with them', () => {
    const before = fighter(7, { [INCREASES_KEY]: { 'asi@fighter@4': { might: 2 } }, [OWED_KEY]: 1 });
    expect(trySheet(IMPROVED, { sheet: before, action: { act: 'level', kind: 'up', list: 'classes', option: 'fighter' } }))
      .toEqual({ ok: false, error: 'Spend Ability Score Improvement\'s points, or pick a Feat, first' });
    const up = trySheet(IMPROVED, { sheet: before, action: { act: 'level', kind: 'up', list: 'classes', option: 'fighter', increases: { 'asi@fighter@8': { wits: 2 } } } });
    expect(up.ok).toBe(true);
    expect(up.rolls).toEqual([]);
    expect(up.sheet[PICKS_KEY].classes).toEqual([{ option: 'fighter', level: 8 }]);
    expect(up.sheet[INCREASES_KEY]).toEqual({ 'asi@fighter@4': { might: 2 }, 'asi@fighter@8': { wits: 2 } });
    // Worked out as a save is: what the sheet shows of the picks, written beside the values.
    expect(up.sheet[WORKED_KEY].from.wits).toEqual([{ feature: 'Ability Score Improvement', amount: 2 }]);
    // The sheet sent is left as it came.
    expect(before[PICKS_KEY].classes).toEqual([{ option: 'fighter', level: 7 }]);
  });

  it('a feat in place of an improvement\'s points, from its opening; past a requirement only AS THE GM', () => {
    const at4 = fighter(4);
    const picked = trySheet(IMPROVED, { sheet: at4, action: { act: 'choices', kind: 'pick', list: 'feats', option: 'tough', from: 'asi@fighter@4' } });
    expect(picked.ok).toBe(true);
    expect(picked.sheet[PICKS_KEY].feats).toEqual([{ option: 'tough', from: 'asi@fighter@4' }]);
    const alert = { act: 'choices', kind: 'pick', list: 'feats', option: 'alert', from: 'asi@fighter@4' };
    expect(trySheet(IMPROVED, { sheet: at4, action: alert })).toEqual({ ok: false, error: 'Alert needs MIGHT >= 15' });
    expect(trySheet(IMPROVED, { sheet: at4, action: alert, gm: true }).sheet[PICKS_KEY].feats).toEqual([{ option: 'alert', from: 'asi@fighter@4' }]);
  });

  it('the sheet is worked out before the action reads it, as a stored one is: a requirement on a formula', () => {
    const WARDED = {
      format: 1, name: 'Warded', stats: [{ id: 'a', label: 'A', stats: [{ id: 'might', label: 'Might' }] }],
      derived: [{ id: 'ward', label: 'Ward', formula: '@might + 2' }],
      choices: [{ id: 'feats', one: 'Feat', many: 'Feats', picks: 'any', options: [{ id: 'alert', label: 'Alert', requires: '@ward >= 14' }] }],
    };
    // Ward not sent: worked out from Might, 14.
    const done = trySheet(WARDED, { sheet: { might: 12 }, action: { act: 'choices', kind: 'pick', list: 'feats', option: 'alert' } });
    expect(done.ok).toBe(true);
    expect(done.sheet.ward).toBe(14);
    expect(trySheet(IMPROVED, { sheet: fighter(4), action: { act: 'improve', kind: 'mark', stat: 'might', on: true } }))
      .toEqual({ ok: false, error: 'Stats don\'t improve by use in this game' });
  });
});

describe('a roll on the sheet, as the tray hears it', () => {
  const BGS = { id: 'bgs', one: 'Background', many: 'Backgrounds', table: 'd6', players: 'roll', options: [
    { id: 'dock', label: 'Dockhand', roll: '1-3' }, { id: 'scribe', label: 'Scribe', roll: '4-6' },
  ] };
  const HEARTH = { format: 1, name: 'Hearth', choices: [BGS] };

  it('ROLL FOR IT: the game\'s line, the dice, the board, thrown in TRY IT\'s own color and nobody\'s account', () => {
    const done = trySheet(HEARTH, { sheet: { name: 'Wren' }, action: { act: 'choices', kind: 'roll', list: 'bgs' } }, { rng: () => 4.5 / 6 });
    expect(done.ok).toBe(true);
    expect(done.sheet[PICKS_KEY].bgs).toMatchObject([{ option: 'scribe', roll: 5 }]);
    expect(done.rolls).toHaveLength(1);
    expect(done.rolls[0]).toMatchObject({
      userName: 'Wren', account: 'try-it', results: { 6: [5] }, modifiers: [], color: TRY_COLOR, total: 5,
      historyString: 'Wren rolled Background (d6) [5 = 5] — SCRIBE', board: { label: 'BACKGROUND' },
    });
    expect(done.rolls[0].throw).toBeTruthy();
    expect(typeof done.rolls[0].group).toBe('string');
    expect(TRY_COLOR).toBe('#00ff00');
  });

  it('a nameless character rolls as Sample', () => {
    const done = trySheet(HEARTH, { sheet: { name: '  ' }, action: { act: 'choices', kind: 'roll', list: 'bgs' } }, { rng: () => 0 });
    expect(done.rolls[0].historyString).toBe('Sample rolled Background (d6) [1 = 1] — DOCKHAND');
  });

  it('a level\'s health rolled, on the board as HEALTH', () => {
    const HALE = {
      format: 1, name: 'Hale', core: { advancement: ['levels'] },
      stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'con', label: 'Constitution' }] }],
      choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'fighter', label: 'Fighter', die: 10 }] }],
      levels: { health: { how: 'level', gain: 'roll' }, top: 10 },
    };
    const ready = { name: 'Wren', con: 14, [XP_KEY]: 9e9, [PICKS_KEY]: { classes: [{ option: 'fighter', level: 1 }] } };
    const done = trySheet(HALE, { sheet: ready, action: { act: 'level', kind: 'healthRoll', list: 'classes', option: 'fighter' } }, { rng: () => 0.61 });
    expect(done.ok).toBe(true);
    expect(done.rolls).toHaveLength(1);
    expect(done.rolls[0]).toMatchObject({ total: 7, results: { 10: [7] }, board: { label: 'HEALTH' } });
    expect(done.rolls[0].historyString).toMatch(/^Wren /);
    // Before the character is ready to go up: AS THE GM only.
    const early = { ...ready, [XP_KEY]: 0 };
    const roll = { act: 'level', kind: 'healthRoll', list: 'classes', option: 'fighter' };
    expect(trySheet(HALE, { sheet: early, action: roll }).error).toMatch(/^Not yet/);
    expect(trySheet(HALE, { sheet: early, action: roll, gm: true }, { rng: () => 0.2 }).ok).toBe(true);
  });
});

describe('the rest of the sheet', () => {
  it('ATTUNE an item, the player\'s own', () => {
    const WORN = {
      format: 1, name: 'Worn', core: { health: { model: 'pool' } },
      stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'con', label: 'Con' }] }],
      items: {
        slots: [{ id: 'attuned', label: 'ATTUNED', count: 1 }],
        list: [{ id: 'ring', label: 'Ring', needs: 'attuned', features: [{ id: 'hardy', label: 'Hardy', modifiers: [{ target: 'con', amount: '2' }] }] }],
      },
    };
    const carrying = { con: 12, inventory: JSON.stringify([{ name: 'Ring', qty: 1, carry: 'readied' }]) };
    const worn = trySheet(WORN, { sheet: carrying, action: { act: 'item', kind: 'wear', item: 'ring' } });
    expect(worn.ok).toBe(true);
    const done = trySheet(WORN, { sheet: worn.sheet, action: { act: 'item', kind: 'attune', item: 'ring' } });
    expect(done.ok).toBe(true);
    expect(done.sheet[WORN_KEY]).toEqual({ ring: { worn: true, attuned: true } });
    expect(done.sheet[WORKED_KEY].from.con).toEqual([{ feature: 'Ring', amount: 2 }]);
    const slots = { act: 'item', kind: 'slots', slot: 'attuned', count: 2 };
    expect(trySheet(WORN, { sheet: carrying, action: slots })).toEqual({ ok: false, error: 'That is the GM\'s to do' });
    expect(trySheet(WORN, { sheet: carrying, action: slots, gm: true }).ok).toBe(true);
  });

  it('INSTALL against a limit read on the character as it is', () => {
    const WIRED = {
      format: 1, name: 'Wired', core: { health: { model: 'pool' } },
      stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }, { id: 'strain', label: 'Strain' }] }],
      items: {
        installs: [{ id: 'cyberware', label: 'CYBERWARE', against: 'strain', way: 'adds', limit: '@might' }],
        list: [{ id: 'jack', label: 'Cranial Jack', needs: 'cyberware', cost: 1, features: [] }, { id: 'booster', label: 'Reflex Booster', needs: 'cyberware', cost: 2, features: [] }],
      },
    };
    const inventory = JSON.stringify(['Cranial Jack', 'Reflex Booster'].map((name) => ({ name, qty: 1, enc: '', bundled: false, carry: 'stowed', location: '' })));
    const install = (sheet, item) => trySheet(WIRED, { sheet, action: { act: 'item', kind: 'install', item } });
    const jacked = install({ might: 2, inventory }, 'jack');
    expect(jacked.ok).toBe(true);
    expect(install(jacked.sheet, 'booster')).toEqual({ ok: false, error: 'Reflex Booster would take CYBERWARE past its limit: only your GM can install it' });
    expect(install({ ...jacked.sheet, might: 3 }, 'booster').ok).toBe(true);
  });

  describe('FIRE and RELOAD', () => {
    const GUNS = {
      format: 1, name: 'Guns', core: { health: { model: 'pool' } },
      items: {
        types: [
          { id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'ammo', label: 'Ammo', kind: 'count', button: 'Fire', reload: ['rounds', 'ap'] }] },
          { id: 'gear', label: 'GEAR', columns: [] },
        ],
        list: [
          { id: 'pistol', label: 'Pistol', type: 'weapons', values: { ammo: 6 } },
          { id: 'rounds', label: 'Pistol Rounds', type: 'gear' }, { id: 'ap', label: 'AP Rounds', type: 'gear' },
        ],
      },
    };
    const line = (r) => ({ qty: 1, enc: '', bundled: false, carry: 'readied', location: '', ...r });
    const gear = (...rows) => ({ name: 'Kes', inventory: JSON.stringify(rows.map(line)) });

    it('FIRE spends one, with what is left and the most', () => {
      const done = trySheet(GUNS, { sheet: gear({ name: 'Pistol' }), action: { act: 'count', kind: 'spend', line: 0, column: 'ammo' } });
      expect(done).toMatchObject({ ok: true, now: 5, most: 6, rolls: [] });
      expect(JSON.parse(done.sheet.inventory)[0].counts).toEqual({ ammo: 5 });
    });

    it('RELOAD with two lines to fill from asks which; named, it fills', () => {
      const empty = gear({ name: 'Pistol', counts: { ammo: 0 } }, { name: 'Pistol Rounds', qty: 1 }, { name: 'AP Rounds', qty: 1 });
      const asked = trySheet(GUNS, { sheet: empty, action: { act: 'count', kind: 'reload', line: 0, column: 'ammo' } });
      expect(asked.ok).toBe(false);
      expect(asked.ask.length).toBe(2);
      const done = trySheet(GUNS, { sheet: empty, action: { act: 'count', kind: 'reload', line: 0, column: 'ammo', from: 2 } });
      expect(done).toMatchObject({ ok: true, now: 1, most: 6 });
    });

    it('nothing else is counted', () => {
      expect(trySheet(GUNS, { sheet: gear({ name: 'Pistol' }), action: { act: 'count', kind: 'empty', line: 0, column: 'ammo' } }))
        .toEqual({ ok: false, error: 'Not something the sheet does' });
    });
  });

  it('SPEND XP: the player\'s purchase waits for the GM; the GM\'s doesn\'t', () => {
    const SPENDER = {
      format: 1, name: 'Spender', core: { health: { model: 'pool' }, advancement: ['spend'] },
      stats: [{ id: 'attrs', label: 'ATTRIBUTES', stats: [{ id: 'body', label: 'Body' }] }],
      spend: { buys: [{ id: 'attrs_up', what: 'stat', stats: 'attrs', cost: '@new * 5' }], wait: true },
    };
    const sheet = { body: 1, [XP_KEY]: 100 };
    const buy = { act: 'spend', kind: 'buy', buy: 'attrs_up', target: 'body' };
    const mine = trySheet(SPENDER, { sheet, action: buy }, { now: 1000 });
    expect(mine.ok).toBe(true);
    expect(mine.sheet[SPENT_KEY]).toHaveLength(1);
    expect(mine.sheet[SPENT_KEY][0]).toMatchObject({ buy: 'attrs_up', target: 'body', state: 'pending' });
    expect(trySheet(SPENDER, { sheet, action: buy, gm: true }, { now: 1000 }).sheet[SPENT_KEY][0].state).not.toBe('pending');
  });

  it('IMPROVE BY USE\'s mark ticked', () => {
    const USED = {
      format: 1, name: 'Used', core: { health: { model: 'pool' }, advancement: ['use'] },
      stats: [{ id: 'skills', label: 'SKILLS', stats: [{ id: 'lore', label: 'Lore' }] }],
      rests: { long_rest: { counts_as: ['end_of_session'] } },
      improve: { stats: 'skills', marked: 'success', at: 'end_of_session', roll: 'd100', over: '@this', gain: '1d10', most: 99 },
    };
    const done = trySheet(USED, { sheet: { lore: 40 }, action: { act: 'improve', kind: 'mark', stat: 'lore', on: true } });
    expect(done.ok).toBe(true);
    expect(done.sheet[MARKS_KEY]).toEqual({ lore: true });
  });

  it('recovery dice the GM keeps closed: refused as the player until opened; the GM spends them anyway', () => {
    const FORGE = {
      format: 1, name: 'Forge',
      stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'con', label: 'Constitution' }] }],
      choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'fighter', label: 'Fighter', die: 10 }] }],
      resting: { recovery: { name: 'Hit Dice', spent_at: 'any', spend: 'gm' } },
    };
    const sheet = { con: 14, [PICKS_KEY]: { classes: [{ option: 'fighter', level: 3 }] } };
    const spend = { act: 'choices', kind: 'recovery', pool: 'fighter', spent: 2 };
    expect(trySheet(FORGE, { sheet, action: spend, recoveryOpen: false })).toEqual({ ok: false, error: 'The GM hasn\'t opened spending recovery dice' });
    expect(trySheet(FORGE, { sheet, action: spend }).sheet[RECOVERY_KEY]).toEqual({ fighter: 2 });
    expect(trySheet(FORGE, { sheet, action: spend, gm: true, recoveryOpen: false }).sheet[RECOVERY_KEY]).toEqual({ fighter: 2 });
  });

  it('nothing but the sheet\'s own actions', () => {
    expect(ACTS).toEqual(['choices', 'level', 'item', 'count', 'spend', 'improve']);
    for (const action of [null, 'level', { kind: 'up' }, { act: 'rest' }, { act: 'toString' }]) {
      expect(trySheet(IMPROVED, { sheet: {}, action }), JSON.stringify(action)).toEqual({ ok: false, error: 'Not something the sheet does' });
    }
  });
});

describe('the route', () => {
  const GM = jwt.sign({ id: 1, username: 'gm', role: 'admin' }, 'test-secret');
  const PLAYER = jwt.sign({ id: 2, username: 'pat', role: 'player' }, 'test-secret');
  let db;
  let app;
  beforeEach(async () => {
    db = await makeTestDb();
    elevatedUsers.clear();
    app = express();
    app.use(express.json());
    app.use('/api/systems', systemsRoute(db));
  });
  afterEach(() => new Promise((resolve) => db.close(resolve)));
  const post = (body, token = GM) => request(app).post('/api/systems/try-sheet').set({ Authorization: `Bearer ${token}` }).send(body);

  it('tries one thing on the sheet, AS THE GM only when asked', async () => {
    const body = { definition: IMPROVED, sheet: fighter(4), action: { act: 'choices', kind: 'pick', list: 'feats', option: 'alert', from: 'asi@fighter@4' } };
    const asPlayer = await post(body);
    expect(asPlayer.status).toBe(400);
    expect(asPlayer.body).toEqual({ error: 'Alert needs MIGHT >= 15' });
    expect((await post({ ...body, gm: 'yes' })).status).toBe(400);
    const asGm = await post({ ...body, gm: true });
    expect(asGm.status).toBe(200);
    expect(asGm.body.ok).toBe(true);
    expect(asGm.body.sheet[PICKS_KEY].feats).toEqual([{ option: 'alert', from: 'asi@fighter@4' }]);
    expect(asGm.body.rolls).toEqual([]);
  });

  it('recovery dice open unless said closed', async () => {
    const FORGE = {
      format: 1, name: 'Forge',
      choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'fighter', label: 'Fighter', die: 10 }] }],
      resting: { recovery: { name: 'Hit Dice', spent_at: 'any', spend: 'gm' } },
    };
    const body = { definition: FORGE, sheet: { [PICKS_KEY]: { classes: [{ option: 'fighter', level: 3 }] } }, action: { act: 'choices', kind: 'recovery', pool: 'fighter', spent: 1 } };
    expect((await post(body)).status).toBe(200);
    expect((await post({ ...body, recoveryOpen: false })).body).toEqual({ error: 'The GM hasn\'t opened spending recovery dice' });
  });

  it('a RELOAD asking which comes back as an answer, not a refusal', async () => {
    const GUNS = {
      format: 1, name: 'Guns', core: { health: { model: 'pool' } },
      items: {
        types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'ammo', label: 'Ammo', kind: 'count', reload: ['rounds', 'ap'] }] }, { id: 'gear', label: 'GEAR', columns: [] }],
        list: [{ id: 'pistol', label: 'Pistol', type: 'weapons', values: { ammo: 6 } }, { id: 'rounds', label: 'Pistol Rounds', type: 'gear' }, { id: 'ap', label: 'AP Rounds', type: 'gear' }],
      },
    };
    const rows = [{ name: 'Pistol', counts: { ammo: 0 } }, { name: 'Pistol Rounds' }, { name: 'AP Rounds' }].map((r) => ({ qty: 1, enc: '', bundled: false, carry: 'readied', location: '', ...r }));
    const res = await post({ definition: GUNS, sheet: { inventory: JSON.stringify(rows) }, action: { act: 'count', kind: 'reload', line: 0, column: 'ammo' } });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(false);
    expect(res.body.ask.length).toBe(2);
  });

  it('a draft it cannot read, a player, nobody', async () => {
    expect((await post({ definition: 'nope', action: { act: 'level' } })).status).toBe(400);
    expect((await post({ definition: IMPROVED, sheet: {}, action: { act: 'level', kind: 'up' } }, PLAYER)).status).toBe(403);
    expect((await request(app).post('/api/systems/try-sheet').send({ definition: IMPROVED })).status).toBe(401);
  });
});
