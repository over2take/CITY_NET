/**
 * TRY IT's sheet (8t1a; its rolls 8t1b). Approved mockup try-it-catch-up (2026-12-02): what a player or the GM does on SHEET.EXE, done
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
const { trySheet, ACTS, TRY_COLOR, NO_SUCH_ITEM, TRY_WAITING } = require_('../systemBuilder/trySheet');
const { PICKS_KEY, INCREASES_KEY, WORKED_KEY, CONDITIONS_KEY, CONDITION_VALUES_KEY } = require_('../systemBuilder/choices');
const { OWED_KEY } = require_('../systemBuilder/levelUp');
const { XP_KEY } = require_('../systemBuilder/levels');
const { WORN_KEY } = require_('../systemBuilder/items');
const { SPENT_KEY } = require_('../systemBuilder/spendXp');
const { MARKS_KEY } = require_('../systemBuilder/improveByUse');
const { RECOVERY_KEY } = require_('../systemBuilder/recovery');
const { LUCK_KEY } = require_('../systemBuilder/luck');
const { NO_LUCK, luckSpent } = require_('../systemBuilder/sheetRoll');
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

  it('what was typed, only worked out (8t2a): the formulas and what the sheet shows of its picks', () => {
    const done = trySheet(IMPROVED, { sheet: fighter(4, { [INCREASES_KEY]: { 'asi@fighter@4': { might: 2 } } }), action: { act: 'typed' } });
    expect(done.ok).toBe(true);
    expect(done.rolls).toEqual([]);
    expect(done.sheet.might).toBe(12);
    expect(done.sheet[WORKED_KEY].from.might).toEqual([{ feature: 'Ability Score Improvement', amount: 2 }]);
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
    expect(ACTS).toEqual(['choices', 'level', 'item', 'count', 'spend', 'improve', 'roll', 'gear', 'typed', 'give', 'xp', 'resistances', 'taken', 'turn', 'dying', 'strike', 'hitBack', 'cast', 'refill', 'offer']);
    for (const action of [null, 'level', { kind: 'up' }, { act: 'rest' }, { act: 'toString' }]) {
      expect(trySheet(IMPROVED, { sheet: {}, action }), JSON.stringify(action)).toEqual({ ok: false, error: 'Not something the sheet does' });
    }
  });
});

// A roll with a change that costs, luck on it, a condition with a number on ALL ROLLS, IMPROVE BY USE, and a gear line's DAMAGE.
const ROLLER = {
  format: 1, name: 'Roller', core: { health: { model: 'pool' }, advancement: ['use'] },
  stats: [
    { id: 'abilities', label: 'ABILITIES', stats: [{ id: 'aim', label: 'Aim' }, { id: 'luck', label: 'Luck' }, { id: 'stress', label: 'Stress' }] },
    { id: 'skills', label: 'SKILLS', stats: [{ id: 'lore', label: 'Lore' }] },
  ],
  rolls: [
    { id: 'shoot', label: 'Shoot', dice: [{ count: '2', sides: 6 }], add: '@this', by: ['aim'],
      changes: [{ id: 'push', label: 'Push', add: '2', cost: { from: 'stress', amount: 2 } }] },
    { id: 'check', label: 'Check', dice: [{ count: '1', sides: 100 }], against: '@this', by: ['lore'] },
    { id: 'steady', label: 'Steady', dice: [{ count: '1', sides: 6 }], add: '@this', by: ['aim'] },
  ],
  luck: { name: 'Luck', most: '@luck', each: 'plus', on: ['shoot'] },
  conditions: { exhausted: { name: 'Exhausted', short: 'EXH', ends: 'number', number: { start: 2, most: 6 }, modifiers: [{ target: 'all_rolls', amount: '-2 * @value' }] } },
  rests: { long_rest: { counts_as: ['end_of_session'] } },
  improve: { stats: 'skills', marked: 'success', at: 'end_of_session', roll: 'd100', over: '@this', gain: '1d10', most: 99 },
  items: {
    types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'note', label: 'NOTE', kind: 'text' }] }],
    list: [{ id: 'pistol', label: 'Pistol', type: 'weapons', values: { damage: '1d6+1' } }, { id: 'knife', label: 'Knife', type: 'weapons', values: { damage: '1d4' } }],
  },
};
const KES = { name: 'Kes', aim: 3, luck: 3, stress: 4, lore: 40, inventory: JSON.stringify(['Pistol', 'Knife'].map((name) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '' }))) };

describe('ROLL and the gear\'s dice (8t1b), as the table rolls them', () => {
  it('ROLL with a change, luck set aside, under a condition at its number: the tray\'s roll, and what it leaves on the sheet', () => {
    const done = trySheet(ROLLER, {
      sheet: KES, action: { act: 'roll', fieldId: 'aim', changes: ['push'], luck: 2 },
      conditions: [{ id: 'exhausted', value: 3 }, null, { id: 5 }, 'exhausted'],
    }, { rng: () => 0.5 });
    expect(done.ok).toBe(true);
    expect(done.rolls).toHaveLength(1);
    expect(done.rolls[0]).toMatchObject({
      userName: 'Kes', account: 'try-it', color: TRY_COLOR, results: { 6: [4, 4] }, modifiers: [5, -6, 2], total: 9,
      historyString: 'Kes rolled Shoot (Aim) (Push: −2 STRESS) [(4, 4) | 8 + 5 - 6 (EXH) + 2 (LUCK) = 9]', board: { label: 'AIM' }, players: null,
    });
    expect(done.rolls[0].throw).toBeTruthy();
    // Two of three luck spent; Push's 2 STRESS paid.
    expect(done.sheet[LUCK_KEY]).toBe(1);
    expect(done.sheet.stress).toBe(2);
  });

  it('a condition with no number sent rolls at its start; none, none at all', () => {
    const at = (conditions) => trySheet(ROLLER, { sheet: KES, action: { act: 'roll', fieldId: 'aim' }, conditions }, { rng: () => 0.5 }).rolls[0].historyString;
    expect(at([{ id: 'exhausted' }])).toBe('Kes rolled Shoot (Aim) [(4, 4) | 8 + 3 - 4 (EXH) = 7]');
    expect(at(undefined)).toBe('Kes rolled Shoot (Aim) [(4, 4) | 8 + 3 = 11]');
    expect(at(Array.from({ length: 61 }, (_, i) => (i === 60 ? { id: 'exhausted' } : { id: `x${i}` })))).toBe('Kes rolled Shoot (Aim) [(4, 4) | 8 + 3 = 11]');
  });

  it('more luck than there is, or on a roll it isn\'t on, is refused, as the strip never offers it', () => {
    expect(trySheet(ROLLER, { sheet: KES, action: { act: 'roll', fieldId: 'aim', luck: 4 } })).toEqual({ ok: false, error: NO_LUCK });
    expect(trySheet(ROLLER, { sheet: KES, action: { act: 'roll', fieldId: 'lore', luck: 1 } })).toEqual({ ok: false, error: NO_LUCK });
    // Aim's second roll, which luck isn't on; its first is.
    expect(trySheet(ROLLER, { sheet: KES, action: { act: 'roll', fieldId: 'aim', rollId: 'steady', luck: 1 } })).toEqual({ ok: false, error: NO_LUCK });
    expect(trySheet(ROLLER, { sheet: KES, action: { act: 'roll', fieldId: 'aim', rollId: 'shoot', luck: 1 } }).ok).toBe(true);
    expect(NO_LUCK).toBe('Not that much luck to spend on this roll');
    expect(trySheet(ROLLER, { sheet: KES, action: { act: 'roll', fieldId: 'nope' } })).toEqual({ ok: false, error: 'That field has no such roll' });
  });

  it('never more luck spent at once than the most a roll takes, 20; never below none', () => {
    const lucky = { ...KES, luck: 50 };
    const done = trySheet(ROLLER, { sheet: lucky, action: { act: 'roll', fieldId: 'aim', luck: 30 } }, { rng: () => 0.5 });
    expect(done.rolls[0].historyString).toMatch(/ \+ 20 \(LUCK\) = /);
    expect(done.sheet[LUCK_KEY]).toBe(30);
    // The socket spends it off the sheet as it is by then, which may hold less.
    expect(luckSpent(ROLLER, { luck: 3, [LUCK_KEY]: 1 }, 2)[LUCK_KEY]).toBe(0);
  });

  it('IMPROVE BY USE: a success marks the stat; a failure doesn\'t', () => {
    const hit = trySheet(ROLLER, { sheet: KES, action: { act: 'roll', fieldId: 'lore' } }, { rng: () => 0.9 });
    expect(hit.rolls[0].historyString).toBe('Kes rolled Check (Lore) [91] — vs 40: SUCCESS');
    expect(hit.sheet[MARKS_KEY]).toEqual({ lore: true });
    const miss = trySheet(ROLLER, { sheet: KES, action: { act: 'roll', fieldId: 'lore' } }, { rng: () => 0.1 });
    expect(miss.sheet[MARKS_KEY]).toBeUndefined();
    expect(miss.sheet[LUCK_KEY]).toBeUndefined();
    expect(miss.sheet.stress).toBe(4);
  });

  it('a gear line\'s DAMAGE: rolled as the tray hears it, the sheet left as it was', () => {
    const done = trySheet(ROLLER, { sheet: KES, action: { act: 'gear', line: 0, column: 'damage' } }, { rng: () => 0.5 });
    expect(done.ok).toBe(true);
    expect(done.rolls[0]).toMatchObject({
      userName: 'Kes', account: 'try-it', color: TRY_COLOR, results: [4], diceSides: [6], modifiers: [1], total: 5,
      historyString: 'Kes rolled Pistol DAMAGE 1d6 + 1 [4 + 1 = 5]',
    });
    expect(done.rolls[0].throw).toBeTruthy();
    expect(done.sheet.inventory).toBe(KES.inventory);
    expect(trySheet(ROLLER, { sheet: KES, action: { act: 'gear', line: 0, column: 'note' } })).toEqual({ ok: false, error: 'Not a DAMAGE, HEALING or DICE column' });
    // Nothing added: no modifier.
    expect(trySheet(ROLLER, { sheet: KES, action: { act: 'gear', line: 1, column: 'damage' } }, { rng: () => 0.5 }).rolls[0]).toMatchObject({ modifiers: [], total: 3 });
  });
});

describe('GIVE AN ITEM and ADD EVERY ITEM (8t2a), as a shop lands one', () => {
  const ARMORY = {
    format: 1, name: 'Armory', core: { health: { model: 'pool' } },
    items: {
      types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'ammo', label: 'Ammo', kind: 'count', button: 'Fire' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] },
        { id: 'gear', label: 'GEAR', columns: [] }],
      list: [{ id: 'pistol', label: 'Pistol', type: 'weapons', values: { ammo: 6, damage: '1d6' } }, { id: 'rope', label: 'Rope', type: 'gear' }],
    },
  };
  const lines = (sheet) => JSON.parse(sheet.inventory);
  const inHand = { qty: 1, enc: '', bundled: false, carry: 'readied', location: '' };

  it('one: a line of its type with its own values, stacked when given again; FIRE works on it', () => {
    const one = trySheet(ARMORY, { sheet: { name: 'Kes' }, action: { act: 'give', item: 'pistol' } });
    expect(one.ok).toBe(true);
    expect(lines(one.sheet)).toEqual([{ ...inHand, name: 'Pistol', type: 'weapons', values: { ammo: 6, damage: '1d6' } }]);
    expect(lines(trySheet(ARMORY, { sheet: one.sheet, action: { act: 'give', item: 'pistol' } }).sheet)[0].qty).toBe(2);
    expect(trySheet(ARMORY, { sheet: one.sheet, action: { act: 'count', kind: 'spend', line: 0, column: 'ammo' } })).toMatchObject({ ok: true, now: 5, most: 6 });
  });

  it('ADD EVERY ITEM: one of each, in the list\'s order', () => {
    const all = trySheet(ARMORY, { sheet: {}, action: { act: 'give', every: true } });
    // In hand, to be tried at once (2026-12-16).
    expect(new Set(lines(all.sheet).map((l) => l.carry))).toEqual(new Set(['readied']));
    expect(lines(all.sheet).map((l) => [l.name, l.type])).toEqual([['Pistol', 'weapons'], ['Rope', 'gear']]);
    // One of the name already in the stash stays there.
    const kept = [{ ...inHand, name: 'Rope', type: 'gear', carry: 'stash', location: 'home' }];
    expect(lines(trySheet(ARMORY, { sheet: { inventory: JSON.stringify(kept) }, action: { act: 'give', every: true } }).sheet).find((l) => l.location === 'home').carry).toBe('stash');
    // every: true only, not anything that reads as true.
    expect(trySheet(ARMORY, { sheet: {}, action: { act: 'give', every: 'yes' } })).toEqual({ ok: false, error: NO_SUCH_ITEM });
  });

  it('in a game with no types of its own, a plain line, worn as at the table', () => {
    const WORN = { format: 1, name: 'Worn', core: { health: { model: 'pool' } }, items: { list: [{ id: 'ring', label: 'Ring', needs: 'worn', type: 'gear' }] } };
    const given = trySheet(WORN, { sheet: {}, action: { act: 'give', item: 'ring' } });
    expect(lines(given.sheet)).toEqual([{ ...inHand, name: 'Ring' }]);
    expect(trySheet(WORN, { sheet: given.sheet, action: { act: 'item', kind: 'wear', item: 'ring' } }).sheet[WORN_KEY]).toEqual({ ring: { worn: true } });
  });

  it('an item the draft doesn\'t have, or none at all', () => {
    expect(NO_SUCH_ITEM).toBe('Not one of this draft\'s items');
    expect(trySheet(ARMORY, { sheet: {}, action: { act: 'give', item: 'sword' } })).toEqual({ ok: false, error: NO_SUCH_ITEM });
    expect(trySheet({ format: 1, name: 'Bare' }, { sheet: {}, action: { act: 'give', every: true } })).toEqual({ ok: false, error: NO_SUCH_ITEM });
  });
});

describe('THE GM\'S HAND\'s XP and conditions (8t3a)', () => {
  const CONDITIONED = {
    format: 1, name: 'Conditioned', core: { advancement: ['levels'] }, levels: { top: 5, first: 100, ranges: [{ to: 5, x: 2 }] },
    stats: [{ id: 'a', label: 'A', stats: [{ id: 'might', label: 'Might' }, { id: 'wits', label: 'Wits' }] }],
    derived: [{ id: 'guard', label: 'Guard', formula: '10 + @might' }],
    conditions: {
      weak: { name: 'Weak', short: 'WEAK', applied: true, modifiers: [{ target: 'might', amount: -2 }] },
      exhausted: { name: 'Exhausted', short: 'EXH', applied: true, ends: 'number', number: { start: 1, most: 6 }, modifiers: [{ target: 'wits', amount: '-1 * @value' }] },
      shaken: { name: 'Shaken', short: 'SHK', modifiers: [{ target: 'wits', amount: -1 }] },
    },
  };

  it('the conditions sent written onto the sheet as the table writes them, sorted, each number kept, and worked out with it', () => {
    const done = trySheet(CONDITIONED, { sheet: { might: 3, wits: 4 }, action: { act: 'typed' }, conditions: [{ id: 'weak' }, { id: 'exhausted', value: 3 }, { id: 'shaken' }, { id: 'nope' }, null] });
    expect(done.ok).toBe(true);
    expect(done.sheet._conditions_applied).toEqual(['exhausted', 'shaken', 'weak']);
    // Only those with a number: no SHAKEN or WEAK key at all.
    expect(done.sheet._condition_values).toStrictEqual({ exhausted: 3 });
    // WEAK's −2 Might reaches Guard; EXHAUSTED at 3 is −3 Wits; SHAKEN only reminds (not APPLIED).
    expect(done.sheet.guard).toBe(11);
    expect(done.sheet[WORKED_KEY].from).toEqual({ might: [{ feature: 'Weak', amount: -2, condition: true }], wits: [{ feature: 'Exhausted', amount: -3, condition: true }] });
  });

  it('none sent, none written; an empty list sent, none on', () => {
    expect(trySheet(CONDITIONED, { sheet: { might: 3 }, action: { act: 'typed' } }).sheet._conditions_applied).toBeUndefined();
    const cleared = trySheet(CONDITIONED, { sheet: { might: 3, _conditions_applied: ['weak'], _condition_values: { exhausted: 2 } }, action: { act: 'typed' }, conditions: [] });
    expect(cleared.sheet._conditions_applied).toEqual([]);
    expect(cleared.sheet._condition_values).toEqual({});
    expect(cleared.sheet.guard).toBe(13);
  });

  it('THE TABLE\'s CONDITION MODIFIERS off (8t4c): every condition a reminder, none written, as APPLY CONDITION MODIFIERS off; a turn the same', () => {
    const off = trySheet(CONDITIONED, { sheet: { might: 3, wits: 4 }, action: { act: 'typed' }, conditions: [{ id: 'weak' }, { id: 'exhausted', value: 3 }], modifiers: false });
    expect(off.sheet._conditions_applied).toEqual([]);
    expect(off.sheet._condition_values).toEqual({});
    expect(off.sheet.guard).toBe(13);
    const turned = trySheet(CONDITIONED, { sheet: { might: 3 }, action: { act: 'turn', moment: 'next', token: { current: 5, max: 10 } }, conditions: [{ id: 'weak' }], modifiers: false });
    expect(turned.sheet._conditions_applied).toEqual([]);
    expect(turned.sheet.guard).toBe(13);
    const on = trySheet(CONDITIONED, { sheet: { might: 3 }, action: { act: 'turn', moment: 'next', token: { current: 5, max: 10 } }, conditions: [{ id: 'weak' }] });
    expect(on.sheet.guard).toBe(11);
  });

  it('GIVE XP as AWARD_EXPERIENCE gives it: added, never below none, refused as it refuses', () => {
    expect(trySheet(CONDITIONED, { sheet: { might: 3 }, action: { act: 'xp', amount: 250 } }).sheet[XP_KEY]).toBe(250);
    expect(trySheet(CONDITIONED, { sheet: { [XP_KEY]: 100 }, action: { act: 'xp', amount: 50 } }).sheet[XP_KEY]).toBe(150);
    expect(trySheet(CONDITIONED, { sheet: { [XP_KEY]: 10 }, action: { act: 'xp', amount: -50 } }).sheet[XP_KEY]).toBe(0);
    expect(trySheet(CONDITIONED, { sheet: {}, action: { act: 'xp', amount: 0 } })).toEqual({ ok: false, error: 'Amount must not be zero.' });
    expect(trySheet(CONDITIONED, { sheet: {}, action: { act: 'xp', amount: 1.5 } })).toEqual({ ok: false, error: 'Experience is whole points.' });
    expect(trySheet({ format: 1, name: 'Flat' }, { sheet: {}, action: { act: 'xp', amount: 5 } })).toEqual({ ok: false, error: 'This system does not track experience.' });
  });
});

describe('resistances by hand and a typed hit (8t3b)', () => {
  const BURN = {
    format: 1, name: 'Burn', core: { health: { model: 'pool' } },
    damage: { types: { fire: { on: true }, slashing: { on: true }, cold: { on: true } }, resist: { works_out: 'half' }, vulnerable: { works_out: 'double' } },
    conditions: { scorched: { name: 'Scorched', short: 'SCR', resistances: [{ kind: 'vulnerable', type: 'slashing' }] } },
    choices: [{ id: 'feats', one: 'Feat', many: 'Feats', picks: 'any', options: [{ id: 'icy', label: 'Icy', features: [{ id: 'cold_skin', label: 'Cold Skin', resistances: [{ kind: 'immune', type: 'cold' }] }] }] }],
  };

  it('THE GM\'S HAND\'s rows kept on the sheet as the GM\'s, checked as the HEALTH window checks them; none, and the list goes', () => {
    const set = trySheet(BURN, { sheet: { name: 'Kes' }, action: { act: 'resistances', rows: [{ kind: 'resist', type: 'fire' }] } });
    expect(set.ok).toBe(true);
    expect(set.sheet._resistances).toStrictEqual([{ kind: 'resist', type: 'fire' }]);
    expect(trySheet(BURN, { sheet: {}, action: { act: 'resistances', rows: [{ kind: 'resist', type: 'nope' }] } }))
      .toEqual({ ok: false, error: 'resistance 1, type: Not one of this system\'s damage types, or all' });
    const cleared = trySheet(BURN, { sheet: set.sheet, action: { act: 'resistances', rows: [] } });
    expect(cleared.ok).toBe(true);
    expect('_resistances' in cleared.sheet).toBe(false);
  });

  it('a hit worked out through every source: by hand, a condition on, a feature picked; the sheet left as it was', () => {
    const sheet = { name: 'Kes', _resistances: [{ kind: 'resist', type: 'fire' }], _choices: { feats: [{ option: 'icy' }] } };
    const done = trySheet(BURN, {
      sheet, conditions: [{ id: 'scorched' }],
      action: { act: 'taken', parts: [{ value: 9, type: 'fire' }, { value: 4, type: 'slashing' }, { value: 6, type: 'cold' }] },
    }, { rng: () => 0.5 });
    expect(done.ok).toBe(true);
    expect(done.hit).toEqual({ rolled: 19, taken: 12, words: 'KES · RESISTS FIRE: 9 → 4 · VULNERABLE TO SLASHING: 4 → 8 · IMMUNE TO COLD: 6 → 0 · TAKES 12 OF 19' });
    expect(done.sheet._resistances).toEqual(sheet._resistances);
    expect(done.rolls).toEqual([]);
  });

  it('a part with no type, or one the draft hasn\'t, taken as rolled; WORK IT OUT off, every part as rolled', () => {
    expect(trySheet(BURN, { sheet: {}, action: { act: 'taken', parts: [{ value: 5 }, { value: 3, type: 'acid' }] } }).hit)
      .toEqual({ rolled: 8, taken: 8, words: 'SAMPLE · TAKES 8' });
    const off = { ...BURN, damage: { ...BURN.damage, work_out: false } };
    expect(trySheet(off, { sheet: { _resistances: [{ kind: 'resist', type: 'fire' }] }, action: { act: 'taken', parts: [{ value: 9, type: 'fire' }] } }).hit)
      .toEqual({ rolled: 9, taken: 9, words: 'SAMPLE · RESISTS FIRE (TAKEN AS ROLLED) · TAKES 9' });
    // A type the draft renamed, in its own name.
    const flame = { ...BURN, damage: { ...BURN.damage, types: { fire: { on: true, name: 'Flame' } } } };
    expect(trySheet(flame, { sheet: { _resistances: [{ kind: 'resist', type: 'fire' }] }, action: { act: 'taken', parts: [{ value: 9, type: 'fire' }] } }).hit.words)
      .toBe('SAMPLE · RESISTS FLAME: 9 → 4 · TAKES 4 OF 9');
    // At most ten parts read.
    const many = Array.from({ length: 12 }, () => ({ value: 1 }));
    expect(trySheet(BURN, { sheet: {}, action: { act: 'taken', parts: many } }).hit.rolled).toBe(10);
    // Any other action answers no hit.
    expect(trySheet(BURN, { sheet: {}, action: { act: 'typed' } }).hit).toBeUndefined();
  });
});

describe('TURNS (8t4a), as the tracker runs a turn on a token', () => {
  const TURNY = {
    format: 1, name: 'Turny', core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'con', label: 'Con' }] }],
    conditions: {
      burning: { name: 'Burning', each_turn: [{ when: 'turn_start', does: 'damage', roll: '2' }] },
      regenerating: { name: 'Regenerating', each_turn: [{ when: 'round_start', does: 'heal', roll: '3' }] },
      cursed: { name: 'Cursed', each_turn: [{ when: 'turn_end', does: 'roll_to_end', roll: '@con', ends_on: 3, rolled_by: 'player' }] },
      doomed: { name: 'Doomed', each_turn: [{ when: 'round_end', does: 'just_roll', roll: '1d6' }] },
      hexed: { name: 'Hexed', each_turn: [{ when: 'turn_start', does: 'just_roll', roll: '@nope' }] },
      shaken: { name: 'Shaken', each_turn: [{ when: 'turn_end', does: 'roll_to_end', roll: '5', ends_on: 1 }, { when: 'turn_end', does: 'just_roll', roll: '1' }] },
      dazed: { name: 'Dazed', ends: 'next_turn' },
      poisoned: { name: 'Poisoned', ends: 'rounds', rounds: 2 },
      bleeding: { name: 'Bleeding', ends: 'number', number: { start: 2, most: 5, turn: { by: 1 } } },
    },
  };
  const turn = (moment, conditions, more = {}) => trySheet(TURNY, {
    sheet: { name: 'Kes', con: 4 }, conditions, gm: more.gm, action: { act: 'turn', moment, token: { current: 5, max: 10, temp: 0 }, ...more.action },
  }, { rng: () => 0.5 });

  it('BEGIN: START OF ROUND, then START OF ITS TURN, each roll as the tray hears it and the HP it changes', () => {
    const done = turn('begin', [{ id: 'regenerating' }, { id: 'burning' }, { id: 'dazed' }]);
    expect(done.ok).toBe(true);
    expect(done.rolls.map((r) => r.historyString)).toEqual([
      'KES · REGENERATING, START OF ROUND · rolled by the table: 3 → 3 HEALED · HP 5 → 8',
      'KES · BURNING, START OF ITS TURN · rolled by the table: 2 → 2 DAMAGE · HP 8 → 6',
    ]);
    expect(done.rolls[0]).toMatchObject({ account: 'try-it', color: TRY_COLOR, total: 3, userName: 'Kes' });
    expect(done.turn.token).toEqual({ current: 6, max: 10, temp: 0 });
    // DAZED ends at the end of its next turn: marked started now its turn has begun.
    expect(done.turn.conditions).toStrictEqual([{ id: 'regenerating' }, { id: 'burning' }, { id: 'dazed', started: true }]);
    expect(done.turn.lines).toEqual([]);
  });

  it('NEXT TURN: the end of its turn (a save asked of the player rolled by them, the next turn\'s ending, a number lowered), then the start of the next', () => {
    const done = turn('next', [{ id: 'cursed' }, { id: 'dazed', started: true }, { id: 'bleeding', value: 2 }, { id: 'burning' }, { id: 'regenerating' }]);
    expect(done.rolls.map((r) => r.historyString)).toEqual([
      'KES · CURSED SAVE, END OF ITS TURN · rolled by KES: @con → 4 vs 3 · CURSED OFF',
      'KES · BURNING, START OF ITS TURN · rolled by the table: 2 → 2 DAMAGE · HP 5 → 3',
    ]);
    expect(done.turn.lines).toEqual(['KES · DAZED: ENDED (the end of its next turn)', 'KES · BLEEDING: 2 → 1 (the end of its turn)']);
    expect(done.turn.conditions).toStrictEqual([{ id: 'bleeding', value: 1 }, { id: 'burning' }, { id: 'regenerating' }]);
    // The round goes on: no START OF ROUND, and the conditions left written onto the sheet as the table writes a token's.
    expect(done.sheet[CONDITIONS_KEY]).toEqual(['bleeding', 'burning', 'regenerating']);
    expect(done.sheet[CONDITION_VALUES_KEY]).toEqual({ bleeding: 1 });
    // AS THE GM, the GM rolls what is asked of the player.
    expect(turn('next', [{ id: 'cursed' }], { gm: true }).rolls[0].historyString).toBe('KES · CURSED SAVE, END OF ITS TURN · rolled by the GM: @con → 4 vs 3 · CURSED OFF');
  });

  it('END OF ROUND: the round\'s end, its rounds counted down between, the new round\'s start; a number at 0 comes off', () => {
    const once = turn('round', [{ id: 'poisoned', left: 2 }, { id: 'doomed' }, { id: 'bleeding', value: 1 }]);
    expect(once.rolls.map((r) => r.historyString)).toEqual(['KES · DOOMED, END OF ROUND · rolled by the table: 1d6 → 4']);
    expect(once.rolls[0].board).toBeTruthy();
    expect(once.turn.lines).toEqual(['KES · BLEEDING: ENDED, its number reached 0 (the end of its turn)']);
    expect(once.turn.conditions).toStrictEqual([{ id: 'poisoned', left: 1 }, { id: 'doomed' }]);
    const twice = turn('round', once.turn.conditions);
    expect(twice.turn.lines).toEqual(['KES · POISONED: ENDED, its rounds ran out']);
    // NEXT TURN never counts the rounds down, nor BEGIN's START OF ROUND, the round's first.
    expect(turn('next', [{ id: 'poisoned', left: 1 }]).turn.conditions).toStrictEqual([{ id: 'poisoned', left: 1 }]);
    expect(turn('begin', [{ id: 'poisoned', left: 2 }]).turn.conditions).toStrictEqual([{ id: 'poisoned', left: 2 }]);
  });

  it('with CONDITION TURN EFFECTS off nothing rolls, and the endings still go on', () => {
    const done = turn('next', [{ id: 'burning' }, { id: 'dazed', started: true }, { id: 'bleeding', value: 2 }], { action: { effects: false } });
    expect(done.rolls).toEqual([]);
    expect(done.turn.token).toEqual({ current: 5, max: 10, temp: 0 });
    expect(done.turn.lines).toEqual(['KES · DAZED: ENDED (the end of its next turn)', 'KES · BLEEDING: 2 → 1 (the end of its turn)']);
  });

  it('a roll it can\'t read said, where the table says nothing; HP left for HEALTH where there is no pool of it', () => {
    expect(turn('begin', [{ id: 'hexed' }]).turn.lines).toEqual(['KES · HEXED: NOT ROLLED, @nope isn\'t one of this system\'s names']);
    const pooless = trySheet({ ...TURNY, parts: { token_health: { on: false } } }, {
      sheet: { name: 'Kes' }, conditions: [{ id: 'burning' }], action: { act: 'turn', moment: 'begin', token: { current: 5, max: 10 } },
    }, { rng: () => 0.5 });
    expect(pooless.rolls[0].historyString).toBe('KES · BURNING, START OF ITS TURN · rolled by the table: 2 → 2 DAMAGE · NOT APPLIED, this game\'s health changes in HEALTH');
    expect(pooless.turn.token).toEqual({ current: 5, max: 10, temp: 0 });
  });

  it('a condition its own save took off does nothing more that turn, as at the table; TEMP never below none', () => {
    expect(turn('next', [{ id: 'shaken' }]).rolls.map((r) => r.historyString)).toEqual(['KES · SHAKEN SAVE, END OF ITS TURN · rolled by the table: 5 → 5 vs 1 · SHAKEN OFF']);
    expect(turn('next', [], { action: { token: { current: 5, max: 10, temp: -3 } } }).turn.token).toEqual({ current: 5, max: 10, temp: 0 });
  });

  it('only the draft\'s conditions, each once; a moment it doesn\'t know refused', () => {
    expect(turn('next', [{ id: 'nope' }, { id: 'poisoned', left: 2 }, { id: 'poisoned' }, 'x']).turn.conditions).toStrictEqual([{ id: 'poisoned', left: 2 }]);
    expect(turn('later', [])).toEqual({ ok: false, error: 'Not a turn' });
  });
});

describe('the character down (8t4b), as the table runs a player\'s token', () => {
  const DOWNY = {
    format: 1, name: 'Downy', core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'con', label: 'Con' }] }],
    dying: { way: 'count', save: { dice: '1d20', way: 'at_least', target: '10' }, to_live: 3, to_die: 3, hurt: 'failure', naturals: [{ face: 20, then: 'back_up' }], stabilize: { field: 'con', gets: 'frail', again: true } },
    conditions: { burning: { name: 'Burning', each_turn: [{ when: 'turn_start', does: 'damage', roll: '2' }] }, frail: { name: 'Frail' } },
  };
  const DOWN = { state: 'dying', saves: 0, fails: 0, made: 0, turns: 0, due: false };
  const ask = (action, more = {}) => trySheet(more.draft || DOWNY, {
    sheet: { name: 'Kes', con: 4 }, conditions: more.conditions, gm: more.gm, action: { act: 'dying', ...action },
  }, { rng: more.rng || (() => 0.5) });
  const at = (current) => ({ current, max: 10, temp: 0 });

  it('its health changed: down at 0, hurt while down a failure, back up when healed; nothing said otherwise', () => {
    expect(ask({ kind: 'health', token: at(0), hurt: true }).down).toEqual({ dying: DOWN, line: 'KES · DYING', heal: 0 });
    expect(ask({ kind: 'health', dying: DOWN, token: at(0), hurt: true }).down)
      .toEqual({ dying: { ...DOWN, fails: 1 }, line: 'KES · HURT WHILE DOWN · A FAILURE · 0 OF 3 SAVES · 1 OF 3 FAILS', heal: 0 });
    // Not hurt (TEMP, MAX) while down: nothing more.
    expect(ask({ kind: 'health', dying: DOWN, token: at(0), hurt: false }).down).toEqual({ dying: DOWN, line: null, heal: 0 });
    expect(ask({ kind: 'health', dying: JSON.stringify(DOWN), token: at(3) }).down).toEqual({ dying: null, line: 'KES · BACK UP', heal: 0 });
    expect(ask({ kind: 'health', token: at(3), hurt: true }).down).toEqual({ dying: null, line: null, heal: 0 });
    // STABILIZE's condition on, where it kills them down again.
    expect(ask({ kind: 'health', token: at(0), hurt: true }, { conditions: [{ id: 'frail' }] }).down.line).toBe('KES · DOWN AGAIN · DEAD');
    // A draft with DEATH SAVES off: never down.
    expect(ask({ kind: 'health', token: at(0), hurt: true }, { draft: { ...DOWNY, parts: { death: { on: false } } } }).down).toEqual({ dying: null, line: null, heal: 0 });
    // One kept from before the rule went off is let go, as the table lets it go.
    expect(ask({ kind: 'health', dying: DOWN, token: at(0), hurt: true }, { draft: { ...DOWNY, parts: { death: { on: false } } } }).down.dying).toBeNull();
  });

  it('DEATH SAVE: rolled into the tray with the character\'s numbers, waiting for its turn in a fight unless AS THE GM', () => {
    const made = ask({ kind: 'save', dying: DOWN });
    expect(made.rolls).toHaveLength(1);
    expect(made.rolls[0]).toMatchObject({ userName: 'Kes', account: 'try-it', color: TRY_COLOR, total: 11, results: { 20: [11] },
      historyString: 'KES: KES · DEATH SAVE 1d20 [11 = 11] · 10 OR MORE · SUCCESS · 1 OF 3 SAVES · 0 OF 3 FAILS' });
    // Out of a fight each save is a turn.
    expect(made.down).toEqual({ dying: { ...DOWN, saves: 1, turns: 1 }, line: null, heal: 0 });
    expect(ask({ kind: 'save', dying: DOWN, inFight: true })).toEqual({ ok: false, error: 'A death save waits for their turn' });
    const byGm = ask({ kind: 'save', dying: DOWN, inFight: true }, { gm: true });
    expect(byGm.rolls[0]).toMatchObject({ userName: 'GM', historyString: expect.stringMatching(/^GM: KES · DEATH SAVE/) });
    // In a fight the tracker has counted the turn.
    expect(ask({ kind: 'save', dying: { ...DOWN, due: true }, inFight: true }).down.dying).toEqual({ ...DOWN, saves: 1 });
    // A natural 20 brings them back with 1 HP, for TRY IT to heal.
    expect(ask({ kind: 'save', dying: DOWN }, { rng: () => 0.99 }).down.heal).toBe(1);
    expect(ask({ kind: 'save' })).toEqual({ ok: false, error: 'Not dying' });
    // The target read with the character's own numbers.
    const conned = ask({ kind: 'save', dying: DOWN }, { draft: { ...DOWNY, dying: { ...DOWNY.dying, save: { dice: '1d20', way: 'at_least', target: '@con + 10' } } } });
    expect(conned.rolls[0].historyString).toContain('· 14 OR MORE · FAILURE');
    expect(ask({ kind: 'save', dying: { ...DOWN, state: 'dead' } })).toEqual({ ok: false, error: 'Already dead' });
  });

  it('A TURN GOES BY out of a fight, its save never lit by it; refused in one; anything else refused', () => {
    expect(ask({ kind: 'turn', dying: DOWN }).down).toEqual({ dying: { ...DOWN, turns: 1 }, line: 'KES IS DYING: DEATH SAVE', heal: 0 });
    expect(ask({ kind: 'turn', dying: DOWN, inFight: true })).toEqual({ ok: false, error: 'In a fight the tracker counts their turns' });
    expect(ask({ kind: 'turn' })).toEqual({ ok: false, error: 'Not down' });
    expect(ask({ kind: 'turn', dying: DOWN }, { draft: { ...DOWNY, dying: undefined } })).toEqual({ ok: false, error: 'This game has no dying rule for them' });
    expect(ask({ kind: 'later', dying: DOWN })).toEqual({ ok: false, error: 'Not something the DYING box does' });
  });

  it('TURNS: an EACH TURN burn takes them down, then its turn makes a save due; burned again while down, a failure', () => {
    const turn = (moment, token, dying) => trySheet(DOWNY, {
      sheet: { name: 'Kes' }, conditions: [{ id: 'burning' }], action: { act: 'turn', moment, token, dying },
    }, { rng: () => 0.5 });
    const begun = turn('begin', at(2));
    expect(begun.turn.token).toEqual(at(0));
    expect(begun.turn.lines).toEqual(['KES · DYING', 'KES IS DYING: DEATH SAVE']);
    expect(begun.turn.dying).toEqual({ ...DOWN, turns: 1, due: true });
    const next = turn('next', at(0), begun.turn.dying);
    expect(next.turn.lines).toEqual(['KES · HURT WHILE DOWN · A FAILURE · 0 OF 3 SAVES · 1 OF 3 FAILS', 'KES IS DYING: DEATH SAVE']);
    expect(next.turn.dying).toEqual({ ...DOWN, fails: 1, turns: 2, due: true });
    // Healed above 0 by its turn: back up. Up all along: nothing.
    const up = trySheet({ ...DOWNY, conditions: { mending: { name: 'Mending', each_turn: [{ when: 'turn_start', does: 'heal', roll: '3' }] } } }, {
      sheet: { name: 'Kes' }, conditions: [{ id: 'mending' }], action: { act: 'turn', moment: 'next', token: at(0), dying: DOWN },
    }, { rng: () => 0.5 });
    expect(up.turn.lines).toEqual(['KES · BACK UP']);
    expect(up.turn.dying).toBeNull();
    expect(turn('next', at(9)).turn).toMatchObject({ lines: [], dying: null });
  });
});

describe('ATTACK IT (8t5a), as the map\'s attack takes its rolls and a hit reaches an NPC', () => {
  const STRIKER = {
    format: 1, name: 'Striker', core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'aim', label: 'Aim' }] }],
    rolls: [{ id: 'shoot', label: 'Shoot', dice: [{ count: '1', sides: 20 }], add: '@this', by: ['aim'] }],
    damage: { types: { slashing: { on: true }, fire: { on: true } }, resist: { works_out: 'half' } },
    items: {
      types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [
        { id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'spray', label: 'SPRAY', kind: 'dice' },
      ] }],
      list: [
        { id: 'sword', label: 'Sword', type: 'weapons', values: { hit: '1d20+4', damage: '1d8+2 slashing', spray: '2d6' } },
        { id: 'club', label: 'Club', type: 'weapons', values: { damage: '1d6' } },
      ],
    },
  };
  const LINES = JSON.stringify(['Sword', 'Club'].map((name) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '' })));
  const run = (action, more = {}) => trySheet(STRIKER, { sheet: { name: 'Kes', aim: 3, inventory: LINES }, action, ...more }, { rng: () => 0.5 });

  it('each roll says what kind it was and its total: a field\'s ROLL, a gear line\'s one-d20 HIT, its DAMAGE with its parts, other dice', () => {
    expect(run({ act: 'roll', fieldId: 'aim' }).made).toEqual({ kind: 'roll', total: 14 });
    expect(run({ act: 'gear', line: 0, column: 'hit' }).made).toEqual({ kind: 'hit', total: 15, what: 'Sword', won: { by: 0, why: null } });
    expect(run({ act: 'gear', line: 0, column: 'spray' }).made).toEqual({ kind: 'dice', total: 8, what: 'Sword' });
    const sword = run({ act: 'gear', line: 0, column: 'damage' }).made;
    expect(sword).toEqual({ kind: 'damage', total: 7, what: 'Sword', parts: [{ value: 7, type: 'slashing' }] });
    expect(run({ act: 'gear', line: 1, column: 'damage' }).made).toEqual({ kind: 'damage', total: 4, what: 'Club', parts: [{ value: 4 }] });
    // Nothing rolled, nothing made.
    expect(run({ act: 'typed' })).not.toHaveProperty('made');
  });

  it('its DAMAGE on the NPC, through the resistances it was given by hand, in the table\'s words; the sheet left as it was', () => {
    const struck = run({ act: 'strike', apply: 'auto', target: { name: 'Brute', hand: [{ kind: 'resist', type: 'slashing' }] }, parts: [{ value: 5, type: 'slashing' }, { value: 2, type: 'nope' }] });
    expect(struck.ok).toBe(true);
    expect(struck.struck).toEqual({ rolled: 7, taken: 4, apply: 'auto', words: 'BRUTE · RESISTS SLASHING: 5 → 2 · TAKES 4 OF 7' });
    expect(struck.sheet.inventory).toBe(LINES);
    expect(struck.rolls).toEqual([]);
    expect(run({ act: 'strike', apply: 'auto', target: {}, parts: [{ value: 3 }] }).struck).toEqual({ rolled: 3, taken: 3, apply: 'auto', words: 'THE NPC · TAKES 3' });
    expect(run({ act: 'strike', target: { name: 'Brute', hand: [{ kind: 'resist', type: 'nope' }] }, parts: [{ value: 3 }] }))
      .toEqual({ ok: false, error: 'resistance 1, type: Not one of this system\'s damage types, or all' });
    // The character's own resistances never reach the NPC.
    expect(trySheet(STRIKER, { sheet: { _resistances: [{ kind: 'resist', type: 'fire' }] }, action: { act: 'strike', target: { name: 'Brute' }, parts: [{ value: 4, type: 'fire' }] } }).struck.taken).toBe(4);
  });

  it('THE TABLE\'s APPLY DAMAGE (8t5b): CONFIRM kept waiting, OFF only said, each in the table\'s words; the draft\'s own where not sent', () => {
    const strike = (apply, draft = STRIKER) => trySheet(draft, { sheet: {}, action: { act: 'strike', apply, target: { name: 'Brute' }, parts: [{ value: 6 }] } }).struck;
    expect(strike('confirm')).toEqual({ rolled: 6, taken: 6, apply: 'confirm', words: `BRUTE · ${TRY_WAITING} · WOULD TAKE 6` });
    expect(strike('off')).toEqual({ rolled: 6, taken: 6, apply: 'off', words: 'BRUTE · NOT APPLIED: APPLY DAMAGE IS OFF · WOULD TAKE 6' });
    // Not sent, or not one of the three: the draft's, CONFIRM where it says nothing.
    expect(strike(undefined).apply).toBe('confirm');
    expect(strike('later').apply).toBe('confirm');
    expect(strike(undefined, { ...STRIKER, damage: { ...STRIKER.damage, apply: 'auto' } }).apply).toBe('auto');
    expect(strike('off', { ...STRIKER, damage: { ...STRIKER.damage, apply: 'auto' } }).apply).toBe('off');
    expect(TRY_WAITING).toBe('WAITING: APPLY OR DISMISS');
  });
});

describe('IT HITS BACK (8t5c), the NPC\'s typed attack at the character', () => {
  const BACKED = {
    format: 1, name: 'Backed', core: { health: { model: 'pool' } },
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'grit', label: 'Grit' }] }],
    damage: { types: { fire: { on: true } }, resist: { works_out: 'half' }, vulnerable: { works_out: 'double' } },
    conditions: { scorched: { name: 'Scorched', resistances: [{ kind: 'vulnerable', type: 'fire' }] } },
  };
  const attack = (more = {}) => ({ name: 'Brute', toHit: 4, damage: '1d8 + 2', type: 'fire', guard: 12, guardWord: 'Guard', ...more });
  const back = (a, more = {}) => trySheet(BACKED, { sheet: { name: 'Kes', ...(more.sheet || {}) }, conditions: more.conditions, action: { act: 'hitBack', attack: a } }, { rng: () => 0.5 });

  it('a HIT: 1d20 and the bonus against its AC, then the damage through its resistances, each into the tray as the NPC\'s roll', () => {
    const done = back(attack({ apply: 'auto' }), { sheet: { _resistances: [{ kind: 'resist', type: 'fire' }] } });
    expect(done.ok).toBe(true);
    expect(done.rolls.map((r) => r.historyString)).toEqual([
      'BRUTE rolled TO HIT 1d20 + 4 [11 + 4 = 15] → KES · VS GUARD 12 · HIT',
      'BRUTE rolled DAMAGE 1d8 + 2 FIRE [5 + 2 = 7] → KES · RESISTS FIRE: 7 → 3 · TAKES 3 OF 7',
    ]);
    expect(done.rolls[0]).toMatchObject({ userName: 'Brute', account: 'try-it', color: TRY_COLOR, total: 15, results: { 20: [11] } });
    expect(done.rolls[1]).toMatchObject({ userName: 'Brute', total: 7, results: { 8: [5] } });
    expect(done.back).toEqual({ hit: true, taken: 3, rolled: 7, apply: 'auto', words: 'KES · RESISTS FIRE: 7 → 3 · TAKES 3 OF 7' });
    // A condition on it counts: SCORCHED, vulnerable to fire.
    expect(back(attack({ apply: 'auto' }), { conditions: [{ id: 'scorched' }] }).back.taken).toBe(14);
  });

  it('under APPLY DAMAGE, the draft\'s where not sent: CONFIRM kept waiting, OFF only said', () => {
    expect(back(attack()).back).toEqual({ hit: true, taken: 7, rolled: 7, apply: 'confirm', words: `KES · ${TRY_WAITING} · WOULD TAKE 7` });
    expect(back(attack({ apply: 'off' })).back.words).toBe('KES · NOT APPLIED: APPLY DAMAGE IS OFF · WOULD TAKE 7');
  });

  it('a MISS: one roll, nothing taken; no bonus, none said; no type, none; the AC as 10 and AC where not given', () => {
    const missed = back(attack({ guard: 20 }));
    expect(missed.rolls.map((r) => r.historyString)).toEqual(['BRUTE rolled TO HIT 1d20 + 4 [11 + 4 = 15] → KES · VS GUARD 20 · MISS']);
    expect(missed.back).toEqual({ hit: false });
    const unnamed = back(attack({ toHit: 0, type: 'nope', guard: undefined, guardWord: '', name: ' ', apply: 'auto' }));
    expect(unnamed.rolls.map((r) => r.userName)).toEqual(['The NPC', 'The NPC']);
    expect(unnamed.rolls.map((r) => r.historyString)).toEqual([
      'THE NPC rolled TO HIT 1d20 [11 = 11] → KES · VS AC 10 · HIT',
      'THE NPC rolled DAMAGE 1d8 + 2 [5 + 2 = 7] → KES · TAKES 7',
    ]);
    expect(back(attack({ toHit: -3, guard: 8 })).rolls[0].historyString).toBe('BRUTE rolled TO HIT 1d20 - 3 [11 - 3 = 8] → KES · VS GUARD 8 · HIT');
  });

  it('refused before anything is rolled: a TO HIT not a whole bonus, a DAMAGE it can\'t read', () => {
    const TO_HIT = 'TO HIT: a whole number from -50 to +50, as +4';
    for (const toHit of ['x', 2.5, 51, -51, null]) expect(back(attack({ toHit }))).toEqual({ ok: false, error: TO_HIT });
    expect(back(attack({ toHit: '3' })).ok).toBe(true);
    expect(back(attack({ damage: ' ' }))).toEqual({ ok: false, error: 'DAMAGE: dice to roll, as 1d8 + 2' });
    expect(back(attack({ damage: 'x'.repeat(61) }))).toEqual({ ok: false, error: 'DAMAGE: dice to roll, as 1d8 + 2' });
    expect(back(attack({ damage: '1d6 + @grit' }))).toEqual({ ok: false, error: 'DAMAGE: @grit: numbers and dice only' });
    expect(back(null)).toEqual({ ok: false, error: TO_HIT });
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

  it('CONDITION MODIFIERS off when said, on otherwise (8t4c)', async () => {
    const DRAFT = { format: 1, name: 'Weakly', stats: [{ id: 'a', label: 'A', stats: [{ id: 'might', label: 'Might' }] }], derived: [{ id: 'guard', label: 'Guard', formula: '10 + @might' }],
      conditions: { weak: { name: 'Weak', applied: true, modifiers: [{ target: 'might', amount: -2 }] } } };
    const body = { definition: DRAFT, sheet: { might: 3 }, action: { act: 'typed' }, conditions: [{ id: 'weak' }] };
    expect((await post(body)).body.sheet.guard).toBe(11);
    expect((await post({ ...body, conditionModifiers: 'no' })).body.sheet.guard).toBe(11);
    expect((await post({ ...body, conditionModifiers: false })).body.sheet.guard).toBe(13);
  });

  it('rolls under the conditions sent', async () => {
    const res = await post({ definition: ROLLER, sheet: KES, action: { act: 'roll', fieldId: 'aim' }, conditions: [{ id: 'exhausted', value: 1 }] });
    expect(res.status).toBe(200);
    expect(res.body.rolls[0].historyString).toMatch(/ \+ 3 - 2 \(EXH\) = /);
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

  it('the draft\'s render copy, as the players\' sheet is drawn, its improvements as features (8t2a)', async () => {
    const res = await request(app).post('/api/systems/preview-render').set({ Authorization: `Bearer ${GM}` }).send({ definition: IMPROVED });
    expect(res.status).toBe(200);
    expect(res.body.render.id).toBe('sys_0000000000000000');
    expect(res.body.render.name).toBe('Improved');
    const fighterShown = res.body.render.choices.find((l) => l.id === 'classes').options.find((o) => o.id === 'fighter');
    expect(fighterShown.features.filter((x) => x.improvement === 'asi').map((x) => x.id)).toEqual(['asi@fighter@4', 'asi@fighter@8']);
    expect((await request(app).post('/api/systems/preview-render').set({ Authorization: `Bearer ${GM}` }).send({ definition: 'nope' })).status).toBe(400);
    expect((await request(app).post('/api/systems/preview-render').set({ Authorization: `Bearer ${PLAYER}` }).send({ definition: IMPROVED })).status).toBe(403);
  });

  it('a turn on the character, its token and conditions answered (8t4a)', async () => {
    const DAZE = { format: 1, name: 'Daze', core: { health: { model: 'pool' } }, conditions: { dazed: { name: 'Dazed', ends: 'next_turn' } } };
    const res = await post({ definition: DAZE, sheet: { name: 'Kes' }, conditions: [{ id: 'dazed', started: true }], action: { act: 'turn', moment: 'next', token: { current: 4, max: 9 } } });
    expect(res.status).toBe(200);
    expect(res.body.turn).toEqual({ token: { current: 4, max: 9, temp: 0 }, conditions: [], dying: null, lines: ['KES · DAZED: ENDED (the end of its next turn)'] });
  });

  it('the character down, answered; a refusal in the words the table uses (8t4b)', async () => {
    const DIE = { format: 1, name: 'Die', core: { health: { model: 'pool' } }, dying: { way: 'once' } };
    const res = await post({ definition: DIE, sheet: { name: 'Kes' }, action: { act: 'dying', kind: 'health', token: { current: 0, max: 9 }, hurt: true } });
    expect(res.status).toBe(200);
    expect(res.body.down).toEqual({ dying: { state: 'dying', saves: 0, fails: 0, made: 0, turns: 0, due: false }, line: 'KES · DYING', heal: 0 });
    const refused = await post({ definition: DIE, sheet: { name: 'Kes' }, action: { act: 'dying', kind: 'save' } });
    expect(refused.status).toBe(400);
    expect(refused.body).toEqual({ error: 'Not dying' });
  });

  it('a draft it cannot read, a player, nobody', async () => {
    expect((await post({ definition: 'nope', action: { act: 'level' } })).status).toBe(400);
    expect((await post({ definition: IMPROVED, sheet: {}, action: { act: 'level', kind: 'up' } }, PLAYER)).status).toBe(403);
    expect((await request(app).post('/api/systems/try-sheet').send({ definition: IMPROVED })).status).toBe(401);
  });
});
