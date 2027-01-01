/**
 * The TRY IT page as logic (4c2). Approved mockup builder-try-it (2026-10-08): a throwaway
 * character starting from the sample, formulas worked out from what is typed by the server's own
 * engine, SAVE AS THE SAMPLE CHARACTER and RESET, and a pretend token for health.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import {
  sampleCharacter, withTyped, withCharacterAsData, differsFromSample, withCharacterAsSample,
  startingToken, asLocation, withMax, withTemp, afterRest, hurtToken, SAMPLE_NAME,
} from '../tryIt';
import type { Definition } from '../systemsApi';

const req = createRequire(import.meta.url);
const { checkDefinition } = req('../../../../backend/systemBuilder/definition.js');
const { previewDerived } = req('../../../../backend/systemBuilder/derived.js');
const { tryHealth } = req('../../../../backend/systemBuilder/tryHealth.js');
const { tryRest } = req('../../../../backend/systemBuilder/tryRest.js');

const H: Definition = {
  format: 1,
  name: 'Hearth',
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'level', label: 'Level' }, { id: 'str', label: 'Strength' }] }],
  derived: [{ id: 'save', label: 'Save', formula: '16 - (@level + @str)' }],
  samples: { level: 3, str: 2 },
};
const NUMBER = { id: 'str', type: 'number' as const };
const TEXT = { id: 'name', type: 'text' as const };

describe('the made-up character', () => {
  it('starts from the sample, named', () => {
    expect(sampleCharacter(H)).toEqual({ name: SAMPLE_NAME, level: 3, str: 2 });
    expect(sampleCharacter({ format: 1, name: 'X' })).toEqual({ name: SAMPLE_NAME });
    // A stat with no sample is left out, not written as nothing.
    expect(sampleCharacter({ ...H, samples: { level: 3 } })).toEqual({ name: SAMPLE_NAME, level: 3 });
  });

  it('takes typed numbers as numbers, text as written, blanks as nothing', () => {
    let c = withTyped(sampleCharacter(H), NUMBER, '5');
    c = withTyped(c, TEXT, 'Vex');
    expect(c).toEqual({ name: 'Vex', level: 3, str: 5 });
    expect(withTyped(c, NUMBER, '')).toEqual({ name: 'Vex', level: 3 });
    expect(withTyped(c, NUMBER, 'x')).toEqual({ name: 'Vex', level: 3 });
    expect(withTyped(c, NUMBER, 7)).toMatchObject({ str: 7 });
    expect(withTyped(c, TEXT, '')).toEqual({ level: 3, str: 5 });
    expect(withTyped(c, TEXT, 42)).toMatchObject({ name: '42' });
  });

  it('is worked out by the server\'s engine from what is typed', () => {
    const c = withTyped(withTyped(sampleCharacter(H), NUMBER, '6'), TEXT, 'Vex');
    const data = withCharacterAsData(H, c);
    expect(data.samples).toEqual({ level: 3, str: 6 });
    expect(previewDerived({ lookups: data.lookups, derived: data.derived }, data.samples).values).toEqual({ save: 7 });
    // The draft's own sample is untouched.
    expect(H.samples).toEqual({ level: 3, str: 2 });
  });
});

describe('the sample', () => {
  it('is offered for saving only when the stats differ from it', () => {
    expect(differsFromSample(H, sampleCharacter(H))).toBe(false);
    expect(differsFromSample(H, withTyped(sampleCharacter(H), TEXT, 'Vex'))).toBe(false);
    expect(differsFromSample(H, withTyped(sampleCharacter(H), NUMBER, '9'))).toBe(true);
    expect(differsFromSample(H, withTyped(sampleCharacter(H), NUMBER, ''))).toBe(true);
  });

  it('takes the character\'s stats when saved, and nothing else, as the server accepts', () => {
    let c = withTyped(sampleCharacter(H), NUMBER, '9');
    c = withTyped(c, TEXT, 'Vex');
    c = { ...c, notes: 4 };
    const saved = withCharacterAsSample(H, c);
    expect(saved.samples).toEqual({ level: 3, str: 9 });
    expect(checkDefinition(saved).problems).toEqual([]);
    expect(differsFromSample(saved, c)).toBe(false);
    // A stat left blank clears its sample.
    expect(withCharacterAsSample(H, withTyped(c, NUMBER, '')).samples).toEqual({ level: 3 });
  });
});

describe('a skill held as a rank (2026-12-25)', () => {
  const RANKED: Definition = { ...H, ranks: [{ id: 'prof', label: 'PROF', list: [{ name: 'UNTRAINED', worth: '0' }, { name: 'TRAINED', worth: '3' }, { name: 'EXPERT', worth: '5' }] }],
    stats: [...(H.stats as object[]), { id: 'skills', label: 'SKILLS', stats: [{ id: 'climb', label: 'Climb', rank: 'prof' }, { id: 'swim', label: 'Swim', rank: 'prof' }] }],
    samples: { level: 3, str: 2, climb: 1 } };
  const PICK = { id: 'climb_rank', type: 'select' as const };
  /** As the server hands the sheet back: what each rank is worth beside its step. */
  const worked = { ...sampleCharacter(RANKED), climb: 3, swim: 0 };

  it('starts at the sample\'s rank, in the field a sheet keeps it in', () => {
    expect(sampleCharacter(RANKED)).toEqual({ name: SAMPLE_NAME, level: 3, str: 2, climb_rank: 1 });
    // Its list deleted, it holds a number again.
    expect(sampleCharacter({ ...RANKED, ranks: [] })).toMatchObject({ climb: 1 });
  });

  it('is no different from the sample until another is picked', () => {
    expect(differsFromSample(RANKED, sampleCharacter(RANKED))).toBe(false);
    expect(differsFromSample(RANKED, worked)).toBe(false);
    expect(differsFromSample(RANKED, withTyped(worked, PICK, '2'))).toBe(true);
    // The lowest picked, where the sample has none, is the same.
    expect(differsFromSample(RANKED, withTyped(worked, { ...PICK, id: 'swim_rank' }, '0'))).toBe(false);
  });

  it('is saved as its rank, never as what that is worth', () => {
    expect(withCharacterAsSample(RANKED, worked).samples).toEqual({ level: 3, str: 2, climb: 1 });
    const saved = withCharacterAsSample(RANKED, withTyped(worked, PICK, '2'));
    expect(saved.samples).toEqual({ level: 3, str: 2, climb: 2 });
    expect(checkDefinition(saved).problems).toEqual([]);
    expect(withCharacterAsSample(RANKED, withTyped(worked, PICK, '')).samples).toEqual({ level: 3, str: 2 });
  });

  it('goes to the server as its rank to have its formulas worked out', () => {
    expect(withCharacterAsData(RANKED, worked).samples).toMatchObject({ level: 3, str: 2, climb: 1, swim: 0 });
    expect(withCharacterAsData(RANKED, withTyped(worked, PICK, '2')).samples).toEqual({ level: 3, str: 2, climb: 2, swim: 0 });
    // None picked goes as the lowest.
    expect(withCharacterAsData(RANKED, { level: 3 }).samples).toEqual({ level: 3, climb: 0, swim: 0 });
  });
});

describe('the pretend token', () => {
  it('starts full at 10, or at the wound count where wounds are the token', () => {
    expect(startingToken(H)).toEqual({ current: 10, max: 10, temp: 0 });
    expect(startingToken({ ...H, core: { health: { model: 'wounds', count: 3, penalty: -1 } } })).toEqual({ current: 3, max: 3, temp: 0 });
    expect(startingToken({ ...H, core: { health: { model: 'wounds' } } })).toEqual({ current: 10, max: 10, temp: 0 });
  });

  it('reads as a token to the HEALTH panels', () => {
    expect(asLocation({ current: 4, max: 9, temp: 2 })).toEqual({ id: -1, hp_current: 4, hp_max: 9, hp_temp: 2 });
  });

  it('sets its maximum as the game does: a token at 0 fills, current never above', () => {
    expect(withMax({ current: 8, max: 10, temp: 1 }, 5)).toEqual({ current: 5, max: 5, temp: 1 });
    expect(withMax({ current: 3, max: 10, temp: 0 }, 20)).toEqual({ current: 3, max: 20, temp: 0 });
    expect(withMax({ current: 0, max: 10, temp: 0 }, 12)).toEqual({ current: 12, max: 12, temp: 0 });
    expect(withMax({ current: 4, max: 10, temp: 0 }, -3)).toEqual({ current: 0, max: 0, temp: 0 });
    expect(withMax({ current: 4, max: 10, temp: 0 }, NaN)).toEqual({ current: 0, max: 0, temp: 0 });
  });

  it('sets its temporary health as the route does (8t3c): whole, none below 0, the rest untouched', () => {
    expect(withTemp({ current: 4, max: 10, temp: 0 }, 5)).toEqual({ current: 4, max: 10, temp: 5 });
    expect(withTemp({ current: 4, max: 10, temp: 3 }, 2.7)).toEqual({ current: 4, max: 10, temp: 2 });
    expect(withTemp({ current: 4, max: 10, temp: 3 }, -2)).toEqual({ current: 4, max: 10, temp: 0 });
    expect(withTemp({ current: 4, max: 10, temp: 3 }, NaN)).toEqual({ current: 4, max: 10, temp: 0 });
  });

  it('is what the server tries health on', () => {
    const r = tryHealth(H, { token: startingToken(H), action: { kind: 'damage', amount: 4 } });
    expect(r.token).toEqual({ current: 6, max: 10, temp: 0 });
  });
});

describe('after a rest (4f6c)', () => {
  const TRACKS: Definition = {
    format: 1, name: 'T',
    stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'level', label: 'Level' }, { id: 'fatigue', label: 'Fatigue' }] }],
    derived: [{ id: 'ward', label: 'Ward', formula: '@fatigue + 10' }],
    core: { health: { model: 'tracks', tracks: [{ id: 'physical', label: 'PHYSICAL' }, { id: 'stun', label: 'STUN' }] } },
    rests: { long_rest: { refills: [{ what: 'health', how: 'full' }, { what: 'fatigue', how: 'by', amount: '-1' }] } },
  };

  it('puts refilled numbers back into the character, the health model\'s own into the health sheet, formulas left out', () => {
    const character = { name: 'Sample character', level: 2, fatigue: 3 };
    const healthSheet = { stun: 4, stun_max: 6 };
    const tried = tryRest(TRACKS, { rest: 'long_rest', sheet: { ...character, ...healthSheet }, token: { current: 3, max: 9 } });
    const after = afterRest(TRACKS, character, healthSheet, tried);
    expect(after.character).toEqual({ name: 'Sample character', level: 2, fatigue: 2 });
    expect(after.healthSheet).toEqual({ stun: 0, stun_max: 6 });
    expect(after.token).toEqual({ current: 9, max: 9, temp: 0 });
  });

  it('fills a number the character never typed, and keeps no token where there was none', () => {
    const SET: Definition = { ...TRACKS, rests: { long_rest: { refills: [{ what: 'fatigue', how: 'to', amount: '@level' }] } } };
    const tried = tryRest(SET, { rest: 'long_rest', sheet: { level: 2 } });
    const after = afterRest(SET, { level: 2 }, {}, tried);
    expect(after.character).toEqual({ level: 2, fatigue: 2 });
    // Nothing moved (fatigue already none), nothing put back.
    expect(afterRest(TRACKS, { level: 2 }, {}, tryRest(TRACKS, { rest: 'long_rest', sheet: { level: 2 } })).character).toEqual({ level: 2 });
    expect(after.healthSheet).toEqual({});
    expect(after.token).toBeNull();
  });

  it('shows a rest on a token hurt to half, so "to full" has something to show', () => {
    expect(hurtToken({ format: 1, name: 'P' })).toEqual({ current: 5, max: 10, temp: 0 });
    expect(hurtToken({ format: 1, name: 'W', core: { health: { model: 'wounds', count: 3 } } })).toEqual({ current: 1, max: 3, temp: 0 });
  });
});
