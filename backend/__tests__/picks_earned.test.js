/**
 * Picks only when earned (8p; the user, 2026-12-02: "only when earned, some levels may not offer a feat"). Once a character is
 * made, in a system with its own way up, a player picks only what is earned: under a feature that opens a list, or a new class
 * through LEVEL UP; anything else is the GM's. While being made every pick is theirs; with no NEW CHARACTER a list's first pick is
 * free, to set the character up; a system with no way up keeps picking while a list has room.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require_ = createRequire(import.meta.url);
const { pickAction } = require_('../systemBuilder/picking');
const { levelAction, OWED_KEY } = require_('../systemBuilder/levelUp');
const { PICKS_KEY } = require_('../systemBuilder/choices');
const { CREATING_KEY } = require_('../systemBuilder/creation');

const LISTS = [
  { id: 'classes', one: 'Class', many: 'Classes', levelled: true, again: true, options: [
    { id: 'soldier', label: 'Soldier', features: [{ id: 'bonus_feat', label: 'Bonus Feat', at: 1, choice: 'feats' }] },
    { id: 'warden', label: 'Warden' },
  ] },
  { id: 'feats', one: 'Feat', many: 'Feats', picks: 'any', picked: 'both', options: [{ id: 'fireproof', label: 'Fireproof' }, { id: 'tough', label: 'Tough' }] },
  { id: 'backgrounds', one: 'Background', many: 'Backgrounds', table: 'd2', options: [{ id: 'scribe', label: 'Scribe', roll: '1' }, { id: 'smith', label: 'Smith', roll: '2' }] },
];
const BASE = { format: 1, name: 'Earned', stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'might', label: 'Might' }] }], choices: LISTS };
const UP = { ...BASE, core: { advancement: ['milestone'] }, creation: { on: true } };
const UP_NO_STEPS = { ...BASE, core: { advancement: ['milestone'] } };
const NO_WAY_UP = { ...BASE, creation: { on: true } };

const soldier = { [PICKS_KEY]: { classes: [{ option: 'soldier', level: 1 }] } };
const made = { ...soldier, [CREATING_KEY]: { done: true } };
const making = { ...soldier, [CREATING_KEY]: { step: 0 } };
const pick = (def, data, list, option, more = {}) => pickAction(def, data, { kind: 'pick', list, option, ...(more.from ? { from: more.from } : {}) }, more);
const picked = (r, list) => (r.ok ? r.data[PICKS_KEY][list].map((p) => p.option) : r.error);

describe('a character made, in a system with its own way up', () => {
  it('a new class only through LEVEL UP; a feat only where a feature opens one; the words say where it comes from', () => {
    expect(pick(UP, made, 'classes', 'warden')).toEqual({ ok: false, error: 'A new Class comes with LEVEL UP' });
    expect(pick(UP, made, 'feats', 'fireproof')).toEqual({ ok: false, error: 'A Feat comes when a feature opens one, or from the GM' });
    // Under the feature that opens one: earned.
    expect(picked(pick(UP, made, 'feats', 'fireproof', { from: 'bonus_feat' }), 'feats')).toEqual(['fireproof']);
    // ROLL FOR IT on a list of its own, the same.
    expect(pickAction(UP, made, { kind: 'roll', list: 'backgrounds' }, { rng: () => 0 })).toEqual({ ok: false, error: 'A Background comes when a feature opens one, or from the GM' });
  });

  it('the GM picks as before; LEVEL UP brings a new class in', () => {
    expect(picked(pick(UP, made, 'classes', 'warden', { gm: true }), 'classes')).toEqual(['soldier', 'warden']);
    expect(picked(pick(UP, made, 'feats', 'tough', { gm: true }), 'feats')).toEqual(['tough']);
    expect(picked(pick(UP, made, 'classes', 'warden', { levelUp: true }), 'classes')).toEqual(['soldier', 'warden']);
    const up = levelAction(UP, { ...made, [OWED_KEY]: 1 }, { kind: 'up', list: 'classes', option: 'warden' });
    expect(up.ok).toBe(true);
    expect(up.data[PICKS_KEY].classes).toEqual([{ option: 'soldier', level: 1 }, { option: 'warden', level: 1 }]);
  });

  it('while being made, every pick is theirs; a system with no way up keeps picking while a list has room', () => {
    expect(picked(pick(UP, making, 'classes', 'warden'), 'classes')).toEqual(['soldier', 'warden']);
    expect(picked(pick(UP, making, 'feats', 'fireproof'), 'feats')).toEqual(['fireproof']);
    expect(picked(pick(NO_WAY_UP, made, 'classes', 'warden'), 'classes')).toEqual(['soldier', 'warden']);
    expect(picked(pick(NO_WAY_UP, made, 'feats', 'tough'), 'feats')).toEqual(['tough']);
  });

  it('no NEW CHARACTER: a list\'s first pick sets the character up; after it, earned only', () => {
    expect(picked(pick(UP_NO_STEPS, {}, 'classes', 'soldier'), 'classes')).toEqual(['soldier']);
    expect(pick(UP_NO_STEPS, soldier, 'classes', 'warden')).toEqual({ ok: false, error: 'A new Class comes with LEVEL UP' });
    expect(picked(pick(UP_NO_STEPS, soldier, 'feats', 'tough'), 'feats')).toEqual(['tough']);
    const oneFeat = { ...soldier, [PICKS_KEY]: { ...soldier[PICKS_KEY], feats: [{ option: 'tough' }] } };
    expect(pick(UP_NO_STEPS, oneFeat, 'feats', 'fireproof')).toEqual({ ok: false, error: 'A Feat comes when a feature opens one, or from the GM' });
    // One picked under a feature doesn't count as the list's own first.
    const underOnly = { ...soldier, [PICKS_KEY]: { ...soldier[PICKS_KEY], feats: [{ option: 'tough', from: 'bonus_feat' }] } };
    expect(picked(pick(UP_NO_STEPS, underOnly, 'feats', 'fireproof'), 'feats')).toEqual(['tough', 'fireproof']);
  });
});
