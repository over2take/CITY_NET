/**
 * An INCREASE that leaves stats out (BUT NOT) and trains what is tied to the stat it raises (ALSO TRAINS), and its points spent, or taken back, while
 * the character is being made (approved mockup docs/mockups/spells-attacks-rerolls.html, part 6, 2026-12-29).
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { levelAction } = require_('../systemBuilder/levelUp');
const { choicesShown, workedOf } = require_('../systemBuilder/choices');
const { trySheet } = require_('../systemBuilder/trySheet');

const { trainsOf } = require_('../systemBuilder/increaseTrains');

const RANKS = [{ id: 'training', label: 'Training', list: [{ name: 'UNTRAINED', worth: '0' }, { name: 'PROFICIENT', worth: '2' }, { name: 'EXPERT', worth: '4' }] }];
const GAME = (inc = {}, change = () => {}) => {
  const def = {
    format: 1, name: 'Trainfall', core: { advancement: ['milestone'], health: { model: 'pool' } }, ranks: RANKS,
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'wits', label: 'Wits' }, { id: 'nerve', label: 'Nerve' }, { id: 'charm', label: 'Charm' }] },
      { id: 'saves', label: 'SAVES', stats: [{ id: 'wits_save', label: 'Wits Save', rank: 'training', tie: 'wits' }, { id: 'nerve_save', label: 'Nerve Save', rank: 'training', tie: 'nerve' }] }],
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', levelled: true, options: [{ id: 'fighter', label: 'Fighter' }] },
      { id: 'bloods', one: 'Blood', many: 'Bloods', options: [{ id: 'clever', label: 'Clever', features: [{ id: 'clever_blood', label: 'Clever Blood', increase: { points: 1, stats: 'abilities', ...inc } }] }] }],
    creation: { on: true },
  };
  change(def);
  return def;
};
const WREN = { name: 'Wren', wits: 10, nerve: 10, charm: 10, wits_save_rank: '0', nerve_save_rank: '0', _choices: { bloods: [{ option: 'clever' }], classes: [{ option: 'fighter', level: 1 }] } };
const problems = (inc) => checkDefinition(GAME(inc)).problems.map((p) => `${p.where.split(', ').pop()}: ${p.message}`);
const spend = (inc, spread, data = WREN) => levelAction(GAME(inc), data, { kind: 'spendIncrease', feature: 'clever_blood', spread });
const shown = (inc) => choicesShown(GAME(inc))[1].options[0].features[0].increase;

describe('BUT NOT', () => {
  it('stats it is from, each once, and never all of them', () => {
    expect(problems({ not: ['charm'] })).toEqual([]);
    expect(problems({ not: [] })).toEqual(['not: One or more of the stats it is from, or nothing']);
    expect(problems({ not: ['charm', 'charm'] })).toEqual(['not: A stat named twice']);
    expect(problems({ not: ['wits_save'] })).toEqual(['not: Not one of the stats it is from']);
    expect(problems({ not: ['wits', 'nerve', 'charm'] })).toEqual(['not: Leaves no stat to raise']);
  });
  it('isn\'t offered, nor taken', () => {
    expect(shown({ not: ['charm'] }).stats.map((s) => s.id)).toEqual(['wits', 'nerve']);
    expect(spend({ not: ['charm'] }, { charm: 1 }).ok).toBe(false);
    expect(spend({ not: ['charm'] }, { wits: 1 }).ok).toBe(true);
    expect(spend({}, { charm: 1 }).ok).toBe(true);
  });
});

describe('ALSO TRAINS', () => {
  const TRAINS = { trains: { group: 'saves', step: 1 } };
  /** The sheet as the server keeps it once the points are spent. */
  const after = (spread, data = WREN, inc = TRAINS) => {
    const done = spend(inc, spread, data);
    return { done, worked: workedOf(GAME(inc), done.data) };
  };
  it('a group held as a rank and tied to another stat, to a rank above its lowest', () => {
    expect(problems(TRAINS)).toEqual([]);
    expect(problems({ trains: true })).toEqual(['trains: Must say which stats, and to what rank']);
    expect(problems({ trains: { group: 'abilities', step: 1 } })).toEqual(['group: A group with stats held as a rank and tied to another stat']);
    for (const step of [0, 3, '1']) expect(problems({ trains: { group: 'saves', step } }), String(step)).toEqual(['step: One of their ranks, above the lowest']);
  });
  it('all that is tied to it, where there is more than one', () => {
    const def = GAME(TRAINS, (d) => { d.stats[1].stats.push({ id: 'hunch', label: 'Hunch', rank: 'training', tie: 'wits' }); });
    expect(trainsOf(def, TRAINS)).toEqual({ step: 1, by: { wits: ['wits_save', 'hunch'], nerve: ['nerve_save'] }, group: 'SAVES', rank: 'PROFICIENT' });
  });
  it('holds what is tied to the stat raised at that rank, and nothing else', () => {
    const { worked } = after({ nerve: 1 });
    expect(worked.from.nerve_save_rank ?? worked.from.nerve_save).toEqual([expect.objectContaining({ least: true })]);
    expect(worked.from.wits_save_rank ?? worked.from.wits_save).toBeUndefined();
  });
  it('is said on the sheet by name; unsaid where there is none', () => {
    expect(shown(TRAINS).trains).toEqual({ group: 'SAVES', rank: 'PROFICIENT' });
    expect(shown({})).not.toHaveProperty('trains');
  });
});

describe('spent while making the character', () => {
  const MAKING = { ...WREN, _creating: { at: 'bloods' } };
  const clear = (data, gm = false) => levelAction(GAME(), data, { kind: 'clearIncrease', feature: 'clever_blood' }, { gm });
  it('spent there, and taken back by the player while still making them; after, only by the GM', () => {
    const spent = spend({}, { wits: 1 }, MAKING);
    expect(spent.data._increases).toEqual({ clever_blood: { wits: 1 } });
    expect(clear(spent.data)).toMatchObject({ ok: true });
    expect(clear(spent.data).data._increases).toBeUndefined();
    const made = { ...spent.data, _creating: { done: true } };
    expect(clear(made)).toEqual({ ok: false, error: 'That is the GM\'s to do' });
    expect(clear(made, true).ok).toBe(true);
    expect(levelAction(GAME(), spent.data, { kind: 'clearLevel', level: 1 })).toEqual({ ok: false, error: 'That is the GM\'s to do' });
  });
  it('in a game where nobody goes up a level too, which has nothing else of LEVEL UP', () => {
    const flat = GAME({}, (d) => { delete d.core.advancement; d.choices = [d.choices[1]]; d.creation = undefined; });
    expect(checkDefinition(flat).problems).toEqual([]);
    const sheet = { ...WREN, _choices: { bloods: [{ option: 'clever' }] } };
    expect(workedOf(flat, sheet).increasesOpen).toEqual(['clever_blood']);
    const done = levelAction(flat, sheet, { kind: 'spendIncrease', feature: 'clever_blood', spread: { nerve: 1 } });
    expect(done.data._increases).toEqual({ clever_blood: { nerve: 1 } });
    expect(levelAction(flat, done.data, { kind: 'spendIncrease', feature: 'clever_blood', spread: { nerve: 1 } }).error).toBe('Already spent: your GM can clear it');
    expect(levelAction(flat, done.data, { kind: 'clearIncrease', feature: 'clever_blood' }).error).toBe('That is the GM\'s to do');
    expect(levelAction(flat, done.data, { kind: 'clearIncrease', feature: 'clever_blood' }, { gm: true }).ok).toBe(true);
    expect(levelAction(flat, sheet, { kind: 'give' }, { gm: true }).error).toBe('Levels here are typed in');
    const tried = trySheet(flat, { sheet, action: { act: 'level', kind: 'spendIncrease', feature: 'clever_blood', spread: { wits: 1 } } });
    expect([tried.sheet._worked.adds?.wits ?? tried.sheet._worked.from.wits, tried.sheet._worked.increasesOpen]).toEqual([expect.anything(), undefined]);
  });
  it('told as open until they are', () => {
    expect(workedOf(GAME(), MAKING).increasesOpen).toEqual(['clever_blood']);
    expect(workedOf(GAME(), spend({}, { wits: 1 }, MAKING).data).increasesOpen).toBeUndefined();
  });
});
