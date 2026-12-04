/**
 * A condition's number lowered (8d1b2; approved mockup docs/mockups/condition-number.html): by a rest it names, or one that
 * counts as it, once; at the end of the bearer's turn; off at 0, said in the rest's line or the log.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { createRequire } from 'module';
import { makeTestDb, get, all, run } from './helpers/testDb.js';

const require_ = createRequire(import.meta.url);
const { lowerNumbers } = require_('../tokens/conditions');
const { conditionsOf, onTurns } = require_('../systemBuilder/conditions');
const { restOn, restLine } = require_('../systemBuilder/resting');
const { numberTurnStep, fireTurnMoments } = require_('../tokens/turnEffects');
const runtime = require_('../systemBuilder/runtime');

const DEF = {
  format: 1, name: 'Weary', core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }],
  rests: { short_rest: { refills: [] }, long_rest: { counts_as: ['short_rest'], refills: [] } },
  conditions: {
    exhaustion: { name: 'Exhaustion', ends: 'number', number: { start: 1, most: 6, rest: { at: ['short_rest', 'long_rest'], by: 1 } } },
    frightened: { name: 'Frightened', ends: 'number', number: { start: 2, most: 4, again: 'higher', turn: { by: 1 } } },
    drained: { name: 'Drained', ends: 'number', number: { most: 4, rest: { at: ['long_rest'], by: 2 } } },
    dazed: { name: 'Dazed', ends: 'number', number: { most: 6, turn: { by: 2 } } },
    poisoned: { ends: 'rest', at: ['long_rest'] },
  },
};
const OFFERED = conditionsOf(DEF);

describe('a number lowered, the rules', () => {
  it('each it lowers down by its BY, off at 0; the others kept as they are', () => {
    const byTwo = (n) => (n.most === 4 ? 2 : 0);
    expect(lowerNumbers([{ id: 'exhaustion', value: 3 }, { id: 'frightened', value: 3 }, { id: 'drained', value: 2 }, { id: 'poisoned' }], OFFERED, byTwo)).toEqual({
      list: [{ id: 'exhaustion', value: 3 }, { id: 'frightened', value: 1 }, { id: 'poisoned' }],
      moved: [{ id: 'frightened', name: 'Frightened', from: 3, to: 1 }, { id: 'drained', name: 'Drained', from: 2, to: 0 }],
    });
    // Kept with no number: counted from its PUT ON AT. What it keeps besides its number stays.
    expect(lowerNumbers([{ id: 'frightened', started: true }], OFFERED, () => 1)).toEqual({ list: [{ id: 'frightened', started: true, value: 1 }], moved: [{ id: 'frightened', name: 'Frightened', from: 2, to: 1 }] });
    // One with no number is never lowered, whatever is asked.
    expect(lowerNumbers([{ id: 'poisoned' }], OFFERED, () => 1)).toEqual({ list: [{ id: 'poisoned' }], moved: [] });
    // Lowered past 0: off, said as 0. One no longer in the game: kept.
    expect(lowerNumbers([{ id: 'frightened', value: 1 }], OFFERED, () => 3).moved).toEqual([{ id: 'frightened', name: 'Frightened', from: 1, to: 0 }]);
    expect(lowerNumbers([{ id: 'gone', value: 2 }], OFFERED, () => 1)).toEqual({ list: [{ id: 'gone', value: 2 }], moved: [] });
  });

  it('at the end of its turn only, by its turn\'s BY; a turn makes the tracker count turns', () => {
    const on = [{ id: 'frightened', value: 3 }, { id: 'exhaustion', value: 2 }];
    expect(numberTurnStep('turn_end', on, OFFERED)).toEqual({ list: [{ id: 'frightened', value: 2 }, { id: 'exhaustion', value: 2 }], moved: [{ id: 'frightened', name: 'Frightened', from: 3, to: 2 }] });
    for (const when of ['turn_start', 'round_end', 'round_start']) expect(numberTurnStep(when, on, OFFERED)).toEqual({ list: on, moved: [] });
    expect(onTurns(OFFERED)).toBe(true);
    expect(onTurns(OFFERED.filter((c) => c.id !== 'frightened' && c.id !== 'dazed'))).toBe(false);
  });
});

describe('a number lowered at a rest', () => {
  const rest = (restId, conditions) => restOn({ definition: DEF, restId, conditions, rng: () => 0.5 });

  it('by a rest it names, or one that counts as it, once; off at 0 as one that wore off; in the rest\'s line', () => {
    const conditions = [{ id: 'exhaustion', value: 3 }, { id: 'drained', value: 2 }, { id: 'frightened', value: 3 }, { id: 'poisoned' }];
    const short = rest('short_rest', conditions);
    expect(short.conditions).toEqual([{ id: 'exhaustion', value: 2 }, { id: 'drained', value: 2 }, { id: 'frightened', value: 3 }, { id: 'poisoned' }]);
    expect(short.changes).toEqual([{ what: 'condition:exhaustion', label: 'Exhaustion', from: 3, to: 2 }]);
    expect(short.gone).toEqual([]);
    // The long rest counts as the short one too, and lowers Exhaustion still by 1.
    const long = rest('long_rest', conditions);
    expect(long.conditions).toEqual([{ id: 'exhaustion', value: 2 }, { id: 'frightened', value: 3 }]);
    expect(long.gone).toEqual(['poisoned', 'drained']);
    expect(restLine(DEF, 'Long rest', 'Mira', long)).toBe('LONG REST · Mira: Exhaustion 3 → 2; Poisoned, Drained wore off');
    // A preview lowers it just the same: no dice decide it.
    expect(restOn({ definition: DEF, restId: 'short_rest', conditions }).changes).toEqual(short.changes);
  });
});

describe('a number lowered at the end of a turn, at the table', () => {
  let db;
  let emitted;
  const io = { emit: (event, data) => emitted.push({ event, data }) };
  beforeEach(async () => {
    db = await makeTestDb();
    emitted = [];
    // The log and the tracker's scenes, as the turn tests make them (condition_turn_effects.test.js).
    await run(db, `CREATE TABLE IF NOT EXISTS initiative_scene (scene_key TEXT PRIMARY KEY, combat_id INTEGER NOT NULL, combatants TEXT NOT NULL DEFAULT '[]',
      sides TEXT NOT NULL DEFAULT '[]', turn_index INTEGER DEFAULT 0, turn_counter INTEGER DEFAULT 1, pass_counter INTEGER DEFAULT 1, begun INTEGER DEFAULT 0, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)`);
    await run(db, `CREATE TABLE IF NOT EXISTS dice_rolls (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, total INTEGER, results TEXT, color TEXT, historyString TEXT,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP)`);
    const text = JSON.stringify(DEF);
    await run(db, 'INSERT INTO custom_systems (id, name, draft, published, version) VALUES (?, ?, ?, ?, 1)', ['sys_wearywearyweary01', 'Weary', text, text]);
    await new Promise((resolve) => runtime.load(db, resolve));
  });
  const token = async (name, shape, owner, conditions) => (await run(db, 'INSERT INTO locations (name, x, y, z, shape, owner, hp_current, hp_max, conditions) VALUES (?, 0, 0, 0, ?, ?, 10, 10, ?)', [name, shape, owner, JSON.stringify(conditions)])).lastID;
  const stored = async (id) => JSON.parse((await get(db, 'SELECT conditions FROM locations WHERE id = ?', [id])).conditions);
  const lines = async () => (await all(db, 'SELECT historyString FROM dice_rolls ORDER BY id')).map((r) => r.historyString);
  const fire = (moments) => fireTurnMoments(db, { io, runtime, system: 'sys_wearywearyweary01', moments });

  it('down by its BY on every copy of a player\'s token, said; off at 0, said; the start of its turn leaves it', async () => {
    const mira = await token('MIRA', 'rhombus', 'mira', [{ id: 'frightened', value: 2 }, { id: 'exhaustion', value: 2 }]);
    const miraAgain = await token('MIRA', 'rhombus', 'mira', [{ id: 'frightened', value: 2 }, { id: 'exhaustion', value: 2 }]);
    await fire([{ when: 'turn_start', ids: ['player:mira'] }]);
    expect(await stored(mira)).toEqual([{ id: 'frightened', value: 2 }, { id: 'exhaustion', value: 2 }]);
    await fire([{ when: 'turn_end', ids: ['player:mira'] }]);
    expect(await stored(miraAgain)).toEqual([{ id: 'frightened', value: 1 }, { id: 'exhaustion', value: 2 }]);
    await fire([{ when: 'turn_end', ids: ['player:mira'] }]);
    expect(await stored(miraAgain)).toEqual([{ id: 'exhaustion', value: 2 }]);
    expect(await lines()).toEqual(['MIRA · FRIGHTENED: 2 → 1 (the end of its turn)', 'MIRA · FRIGHTENED: ENDED, its number reached 0 (the end of its turn)']);
  });

  it('an NPC\'s, by its own token, each by its own BY', async () => {
    const ogre = await token('OGRE', 'enemy_rhombus', 'gm', [{ id: 'frightened', value: 4 }, { id: 'dazed', value: 5 }]);
    await fire([{ when: 'turn_end', ids: [`npc:${ogre}`] }]);
    expect(await stored(ogre)).toEqual([{ id: 'frightened', value: 3 }, { id: 'dazed', value: 3 }]);
    expect(await lines()).toEqual(['OGRE (NPC) · FRIGHTENED: 4 → 3 (the end of its turn)', 'OGRE (NPC) · DAZED: 5 → 3 (the end of its turn)']);
  });
});
