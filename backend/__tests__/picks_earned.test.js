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

  it('while being made, every pick is theirs up to what a list allows; a system with no way up keeps picking while a list has room', () => {
    // A second class while being made is past CLASSES' one (fix, 2026-12-05; below).
    expect(pick(UP, making, 'classes', 'warden')).toEqual({ ok: false, error: 'No more Classes while making a character: more come with LEVEL UP' });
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

/**
 * A list that takes more later, while the character is made (fix, 2026-12-05; the user: "the user can select as many classes
 * on creation as they want despite starting at level 1"): only its PICKS, more with LEVEL UP after; the GM can pick past it.
 */
describe('while being made, a list that takes more later holds only its PICKS', () => {
  const fresh = { [CREATING_KEY]: { step: 0 } };
  const ORIGINS = { id: 'origins', one: 'Origin', many: 'Origins', again: true, table: 'd2', players: 'roll', options: [{ id: 'dock', label: 'Dock', roll: '1' }, { id: 'farm', label: 'Farm', roll: '2' }] };
  const TWO = { id: 'paths', one: 'Path', many: 'Paths', again: true, picks: 2, options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }] };
  const MORE = { ...UP, choices: [...LISTS, ORIGINS, TWO] };

  it('one class picked, a second refused, saying LEVEL UP brings more; the GM can pick past it', () => {
    const one = pick(UP, fresh, 'classes', 'soldier');
    expect(picked(one, 'classes')).toEqual(['soldier']);
    expect(pick(UP, one.data, 'classes', 'warden')).toEqual({ ok: false, error: 'No more Classes while making a character: more come with LEVEL UP' });
    expect(picked(pick(UP, one.data, 'classes', 'warden', { gm: true }), 'classes')).toEqual(['soldier', 'warden']);
  });

  it('a list picking two holds two; one with no levels says more come later', () => {
    const two = pick(MORE, pick(MORE, fresh, 'paths', 'a').data, 'paths', 'b');
    expect(picked(two, 'paths')).toEqual(['a', 'b']);
    expect(pick(MORE, two.data, 'paths', 'c')).toEqual({ ok: false, error: 'No more Paths while making a character: more come later' });
  });

  it('one bought with XP takes no room; a list of ANY that takes more later is as before', () => {
    const bought = { [CREATING_KEY]: { step: 0 }, [PICKS_KEY]: { paths: [{ option: 'a', bought: 10 }] } };
    expect(picked(pick({ ...MORE, choices: [...LISTS, { ...TWO, picks: 1 }] }, bought, 'paths', 'b'), 'paths')).toEqual(['a', 'b']);
    const ANY = { ...MORE, choices: [...LISTS, { ...TWO, picks: 'any' }] };
    expect(picked(pick(ANY, pick(ANY, fresh, 'paths', 'a').data, 'paths', 'b'), 'paths')).toEqual(['a', 'b']);
  });

  it('a list of ANY holds its AT START while being made (1: one feat; 0: none); with none, no end; the GM past it', () => {
    const one = { ...MORE, choices: [LISTS[0], { ...LISTS[1], at_start: 1 }, ...LISTS.slice(2)] };
    const first = pick(one, fresh, 'feats', 'tough');
    expect(picked(first, 'feats')).toEqual(['tough']);
    expect(pick(one, first.data, 'feats', 'fireproof')).toEqual({ ok: false, error: 'No more Feats while making a character: more come later' });
    expect(picked(pick(one, first.data, 'feats', 'fireproof', { gm: true }), 'feats')).toEqual(['tough', 'fireproof']);
    const none = { ...MORE, choices: [LISTS[0], { ...LISTS[1], at_start: 0 }, ...LISTS.slice(2)] };
    expect(pick(none, fresh, 'feats', 'tough')).toEqual({ ok: false, error: 'No more Feats while making a character: more come later' });
    // Under a feature that opens one, as Soldier's Bonus Feat, it takes no room.
    const soldierFresh = { ...fresh, [PICKS_KEY]: { classes: [{ option: 'soldier', level: 1 }] } };
    expect(picked(pick(none, soldierFresh, 'feats', 'tough', { from: 'bonus_feat' }), 'feats')).toEqual(['tough']);
    expect(picked(pick(UP, pick(UP, fresh, 'feats', 'tough').data, 'feats', 'fireproof'), 'feats')).toEqual(['tough', 'fireproof']);
  });

  it('ROLL FOR IT the same: one rolled, a second roll refused', () => {
    const rolled = pickAction(MORE, fresh, { kind: 'roll', list: 'origins' }, { rng: () => 0 });
    expect(rolled.ok).toBe(true);
    expect(pickAction(MORE, rolled.data, { kind: 'roll', list: 'origins' }, { rng: () => 0.9 })).toEqual({ ok: false, error: 'No more Origins while making a character: more come later' });
  });

  it('once made, a list that takes more later is LEVEL UP\'s, as before; with no way up, it keeps taking more', () => {
    expect(pick(UP, made, 'classes', 'warden')).toEqual({ ok: false, error: 'A new Class comes with LEVEL UP' });
    expect(picked(pick(NO_WAY_UP, made, 'classes', 'warden'), 'classes')).toEqual(['soldier', 'warden']);
  });
});
