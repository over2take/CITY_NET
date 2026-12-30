/**
 * What a roll moves once it is made (approved mockup docs/mockups/rolls-that-change-things.html, part 4, all A, 2026-12-29): a number up or down on
 * what it came to, at once, its line saying so; held between its ends, its points doing what they are set to; and given back where it is taken again.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'module';
import { until } from './helpers/until.js';
import { makeTable, TROLL } from './helpers/rollTable.js';

process.env.JWT_SECRET = 'test-secret';
process.env.DICE_ANIM_MS = '0';
const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { moveAfter, movesOf } = require_('../systemBuilder/afterRoll');
const { trySheet } = require_('../systemBuilder/trySheet');

const ID = 'sys_00000000000000fd';
// D1s stand for dice whose face is known: against 1 it works, against 9 it doesn't.
const roll = (id, after, more = {}) => ({ id, label: id.toUpperCase(), by: ['might'], dice: [{ count: '1', sides: 2 }], against: '9', after, ...more });
const fails = [{ when: 'failure', way: 'adds', amount: '1', to: 'hunger' }];
const SYSTEM = {
  format: 1, name: 'Moving', core: { health: { model: 'pool' } },
  stats: [{ id: 'main', label: 'MAIN', stats: [{ id: 'might', label: 'Might' }, { id: 'nerve', label: 'Nerve', max: 6 }] }],
  conditions: { shaken: { name: 'Shaken' } },
  gauges: { list: [
    { id: 'hunger', name: 'HUNGER', most: '5', npcs: true, points: [{ at: 2, put: 'shaken', say: 'They are starving.' }, { when: 'changes', at: 3, say: 'All at once.' }] },
    { id: 'will', name: 'WILL', way: 'down', most: '4' }] },
  rolls: [
    roll('rouse', fails),
    roll('works', [{ when: 'success', way: 'takes', amount: '2', to: 'will' }, ...fails], { against: '1' }),
    roll('hard', [{ when: 'any', way: 'adds', amount: '3', to: 'hunger' }]),
    roll('nerves', [{ when: 'any', way: 'takes', amount: '1d2 + 1', to: 'nerve' }]),
    roll('banded', [{ when: 'band', band: 'Miss', way: 'adds', amount: '2', to: 'nerve' }, { when: 'band', band: 'Hit', way: 'adds', amount: '9', to: 'nerve' }], { against: undefined, bands: [{ upTo: 5, label: 'Miss' }, { label: 'Hit' }] }),
    roll('swing', [{ when: 'failure', way: 'adds', amount: '1', to: 'hunger' }], { against: '50', by: ['might'] }),
    roll('keen', [{ when: 'any', way: 'adds', amount: '1', to: 'nerve' }], { against: undefined }),
    roll('secret', fails, { seen: 'gm' }),
  ],
  choices: [{ id: 'paths', one: 'Path', many: 'Paths', options: [{ id: 'bold', label: 'Bold', features: [
    { id: 'again', label: 'Again', uses: { count: '99', refill: 'long_rest' }, changes: [{ roll: 'rouse', offer: 'again' }, { roll: 'keen', offer: 'again', keep: 'better' }] },
    { id: 'surely', label: 'Surely', uses: { count: '9', refill: 'long_rest' }, changes: [{ roll: 'rouse', offer: 'die', add: '1d2 + 50' }] },
    { id: 'gift', label: 'Gift', uses: { count: '9', refill: 'long_rest' }, rolls: ['rouse'] }] }] }],
  items: { types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }] }],
    list: [{ id: 'club', label: 'Club', type: 'weapons', values: { hit: 'roll might' } }] },
};
const copy = (fn = () => {}) => { const s = JSON.parse(JSON.stringify(SYSTEM)); fn(s); return s; };
const SHEET = { might: 3, nerve: 5, inventory: JSON.stringify([{ name: 'Club', qty: 1, carry: 'readied' }]), _choices: { paths: [{ option: 'bold' }] } };

let t;
const setUp = async (how = {}) => { t = await makeTable({ id: ID, system: SYSTEM, sheet: SHEET, ...how }); return t; };
afterEach(async () => { if (t) await t.close(); t = null; });
const rolls = (rollId, more = {}, by = t.kes) => t.rolls({ fieldId: 'might', rollId, ...more }, by);
const kept = async (id = t.kesSheet) => { const s = await t.sheetNow(id); return [s.hunger, s.will, s.nerve]; };

describe('the definition', () => {
  const said = (after, more = {}) => checkDefinition(copy((s) => { s.rolls = [roll('one', after, more)]; s.choices = []; })).problems.map((p) => `${p.where}: ${p.message}`);
  const row = { when: 'failure', way: 'adds', amount: '1', to: 'hunger' };
  it('is taken as it is written, by numbers, dice and formulas', () => {
    expect(checkDefinition(SYSTEM).problems).toEqual([]);
    expect(said([row, { ...row, amount: '1d6 + @might' }, { ...row, to: 'nerve' }])).toEqual([]);
  });
  it.each([
    ['no list', 'x', 'after: A list'], ['not one', [5], 'after 1: Must say'], ['something else', [{ ...row, extra: 1 }], 'after 1, extra: Not part'],
    ['no such time', [{ ...row, when: 'later' }], 'after 1, when: On a failure'], ['another roll\'s result', [{ ...row, when: 'band', band: 'Hit' }], 'after 1, band: Not one'],
    ['a result with another time', [{ ...row, band: 'Hit' }], 'after 1, band: Only'], ['no such way', [{ ...row, way: 'sets' }], 'after 1, way: adds or takes'],
    ['hit points', [{ ...row, to: 'hp' }], 'after 1, to: Pick'], ['nothing said of how much', [{ ...row, amount: ' ' }], 'after 1, amount: How much'],
    ['what can\'t be read', [{ ...row, amount: '@nobody' }], 'after 1, amount: @nobody'], ['too many', Array(11).fill(row), 'after: At most 10'],
  ])('refuses %s', (_, after, words) => { expect(said(after).join('\n')).toContain(words); });
  it('never a stat worked out from its rank', () => {
    const ranked = copy((s) => { s.ranks = [{ id: 'training', label: 'Training', list: [{ name: 'NONE', worth: '0' }, { name: 'SOME', worth: '2' }] }]; s.stats[0].stats.push({ id: 'lore', label: 'Lore', rank: 'training' }); s.rolls[0].after = [{ ...row, to: 'lore' }]; });
    expect(checkDefinition(ranked).problems.map((p) => p.where)).toEqual([expect.stringMatching(/after 1, to$/)]);
  });
  it('keeps what moves stress while it is switched off, moving nothing', () => {
    const off = copy((s) => { s.gauges.on = false; });
    expect(checkDefinition(off).problems).toEqual([]);
    expect(movesOf(off, 'rouse', { success: false })).toEqual([]);
  });
});

describe('which of them a result moves', () => {
  const one = (when, more = {}) => copy((s) => { s.rolls = [roll('one', [{ when, way: 'adds', amount: '1', to: 'nerve', ...more }])]; });
  const fires = (when, result) => movesOf(one(when), 'one', result).length === 1;
  it.each([
    ['failure', { success: false }, { success: true }], ['success', { success: true }, { success: false }],
    ['critical_failure', { success: true, critical: 'failure' }, { success: false, critical: null }], ['critical_success', { success: false, critical: 'success' }, { success: true, critical: 'failure' }],
  ])('ON A %s', (when, yes, no) => { expect([fires(when, yes), fires(when, no)]).toEqual([true, false]); });
  it('with no target neither a failure nor a success; ANY always', () => {
    expect([fires('failure', { success: null }), fires('success', { success: null }), fires('any', { success: null })]).toEqual([false, false, true]);
  });
});

describe('at the table', () => {
  it('moves at once, everyone told on the roll\'s own line; nothing where it came to something else', async () => {
    await setUp();
    const said = await rolls('rouse');
    expect(said.gm.historyString).toMatch(/— vs 9: FAILURE · HUNGER 0 → 1$/);
    expect(await kept()).toEqual([1, 4, 5]);
    expect((await rolls('works')).kes.historyString).toMatch(/SUCCESS · WILL 4 → 2$/);
    expect(await kept()).toEqual([1, 2, 5]);
  });
  it('no further than its ends, said as staying', async () => {
    await setUp({ sheet: { ...SHEET, _gauges: { hunger: 4 } } });
    expect((await rolls('hard')).gm.historyString).toMatch(/HUNGER 4 → 5$/);
    expect((await rolls('hard')).gm.historyString).toMatch(/HUNGER stays 5$/);
  });
  it('a stat, by dice, said with what they came to; never under 0', async () => {
    await setUp({ sheet: { ...SHEET, nerve: 4 } });
    const { gm } = await rolls('nerves');
    const [, to, came] = /NERVE 4 → (\d) \(1d2 \+ 1 = (\d)\)$/.exec(gm.historyString);
    expect(Number(to)).toBe(4 - Number(came));
    await rolls('nerves'); await rolls('nerves');
    expect((await kept())[2]).toBe(0);
  });
  it('one of its results, a stat no further than its highest', async () => {
    await setUp();
    expect((await rolls('banded')).gm.historyString).toMatch(/MISS · NERVE 5 → 6$/);
  });
  it('its points do what they are set to: one it reaches, and one it changes by', async () => {
    await setUp();
    await t.heardAfter(async () => { t.kes.handlers.requestSheetRoll({ fieldId: 'might', rollId: 'hard' }); }, 3);
    const lines = t.kes.lines().map((l) => l.historyString);
    expect(lines).toEqual(expect.arrayContaining([expect.stringMatching(/HUNGER 0 → 3$/), 'Kes is SHAKEN. They are starving.', 'Kes: All at once.']));
    await until(async () => JSON.parse((await t.tokenNow(1)).conditions).some((c) => c.id === 'shaken'), { label: 'the condition' });
  });
  it('an NPC\'s own, only the numbers NPCS HAVE TOO', async () => {
    await setUp();
    expect((await rolls('rouse', { location_id: TROLL }, t.gm)).gm.historyString).toMatch(/HUNGER 0 → 1$/);
    expect((await rolls('works', { location_id: TROLL }, t.gm)).gm.historyString).toMatch(/SUCCESS$/);
    expect(await kept(t.trollSheet)).toEqual([1, 4, 5]);
    expect((await kept())[0]).toBe(0);
  });
  it('players who aren\'t told the result are told what moved', async () => {
    await setUp();
    const { gm, kes } = await rolls('secret');
    expect(gm.historyString).toMatch(/FAILURE.* · HUNGER 0 → 1$/);
    const told = kes.players ? kes.players.historyText : kes.historyString;
    expect(told).toMatch(/\] · HUNGER 0 → 1$/);
    expect(told).not.toContain('FAILURE');
  });
  it('from a button a feature gives', async () => {
    await setUp();
    expect((await rolls('rouse', { given: { feature: 'gift' } })).gm.historyString).toMatch(/8 LEFT.* · HUNGER 0 → 1$/);
    expect((await kept())[0]).toBe(1);
  });
});

describe('a roll taken again', () => {
  const offer = async (feature) => {
    const at = t.kes.lines().map((l) => l.offer).filter(Boolean).at(-1);
    return t.heardAfter(async () => { const a = await new Promise((ok) => t.kes.handlers.takeRollOffer({ id: at.id, feature }, ok)); expect(a).toEqual({ ok: true }); });
  };
  it('failing again, moves once', async () => {
    await setUp();
    await rolls('rouse');
    expect((await offer('again')).gm.historyString).toMatch(/HUNGER stays 1$/);
    expect((await kept())[0]).toBe(1);
  });
  it('made to work by a die added, has it given back', async () => {
    await setUp();
    await rolls('rouse');
    expect((await offer('surely')).gm.historyString).toMatch(/SUCCESS.*HUNGER 1 → 0$/);
    expect((await kept())[0]).toBe(0);
  });
  it('not kept, moves nothing', async () => {
    await setUp();
    // A better one first, a worse one after: one pair in four.
    let said = '';
    for (let i = 0; i < 60 && !/KEPT/.test(said); i += 1) {
      await rolls('keen');
      said = (await offer('again')).gm.historyString;
      if (!/KEPT/.test(said)) expect(said).toMatch(/NERVE stays \d$|NERVE \d → \d$/);
    }
    expect(said).toMatch(/KEPT 2/);
    expect(said).not.toContain('NERVE');
  });
});

describe('a weapon\'s HIT that is a skill\'s roll', () => {
  it('moves by whether it hit where it was aimed', async () => {
    const hits = copy((s) => { s.rolls = [roll('swing', [{ when: 'success', way: 'adds', amount: '1', to: 'hunger' }, { when: 'failure', way: 'takes', amount: '1', to: 'will' }], { against: '50' })]; s.choices = []; });
    await setUp({ system: hits, rat: { hp: 20, ac: 1 } });
    // Aimed at nobody, against the roll's own.
    expect((await t.rolls({ gear: { line: 0, column: 'hit' } })).gm.historyString).toMatch(/WILL 4 → 3$/);
    await t.aim();
    const { gm, kes } = await t.rolls({ gear: { line: 0, column: 'hit' } });
    expect(gm.historyString).toMatch(/→ RAT .*HIT.* · HUNGER 0 → 1$/);
    expect(kes.historyString).toMatch(/→ RAT · HIT.* · HUNGER 0 → 1$/);
  });
});

describe('a HIT its die decides, or that is rolled again', () => {
  const swing = (more) => copy((s) => { s.rolls = [roll('swing', [{ when: 'success', way: 'adds', amount: '1', to: 'hunger' }, { when: 'failure', way: 'takes', amount: '1', to: 'will' }])]; more(s); });
  it('a miss its lowest face makes moves as a miss, whatever it came to', async () => {
    await setUp({ system: swing((s) => { s.damage = { critical: { lowest: 'misses' } }; s.choices = []; }), rat: { hp: 20, ac: 1 } });
    let said = '';
    // One in two of them.
    for (let i = 0; i < 60 && !/MISS/.test(said); i += 1) {
      await t.aim();
      said = (await t.rolls({ gear: { line: 0, column: 'hit' } })).gm.historyString;
      expect(said).toMatch(/MISS/.test(said) ? /WILL 4 → 3$/ : /HUNGER (\d → \d|stays 5)$/);
    }
    expect(said).toMatch(/MISS/);
  });
  it('one rolled again and not kept moves nothing', async () => {
    await setUp({ system: swing((s) => { s.choices[0].options[0].features = [{ id: 'again', label: 'Again', uses: { count: '99', refill: 'long_rest' }, changes: [{ roll: 'swing', offer: 'again', keep: 'better' }] }]; }) });
    let said = '';
    for (let i = 0; i < 60 && !/KEPT/.test(said); i += 1) {
      const { kes } = await t.rolls({ gear: { line: 0, column: 'hit' } });
      said = (await t.heardAfter(() => new Promise((ok) => t.kes.handlers.takeRollOffer({ id: kes.offer.id, feature: 'again' }, ok)))).gm.historyString;
      if (!/KEPT/.test(said)) expect(said).toMatch(/WILL stays \d$/);
    }
    expect(said).toMatch(/KEPT/);
    expect(said).not.toContain('WILL');
  });
});

describe('TRY IT', () => {
  // The sheet worked out first, as TRY IT's is as it opens.
  const tried = (sheet, action, rng = () => 0) => trySheet(SYSTEM, { sheet: trySheet(SYSTEM, { sheet, action: { act: 'typed' } }).sheet, action }, { rng });
  it('moves as the table does, its points with it, and gives back one taken again', () => {
    const first = tried({ name: 'Kes', ...SHEET, _gauges: { hunger: 1 } }, { act: 'roll', fieldId: 'might', rollId: 'rouse' });
    expect(first.rolls.at(-1).historyString).toMatch(/FAILURE · HUNGER 1 → 2$/);
    expect([first.sheet.hunger, first.points.lines]).toEqual([2, ['Kes is SHAKEN. They are starving.']]);
    const again = tried(first.sheet, { act: 'offer', feature: 'again', redo: first.offer.redo });
    expect(again.rolls.at(-1).historyString).toMatch(/HUNGER stays 2$/);
    const surely = tried(again.sheet, { act: 'offer', feature: 'surely', redo: again.offer.redo });
    expect(surely.rolls.at(-1).historyString).toMatch(/SUCCESS.*HUNGER 2 → 1$/);
    expect(surely.sheet.hunger).toBe(1);
  });
  it('one not kept moves nothing', () => {
    const first = tried({ name: 'Kes', ...SHEET }, { act: 'roll', fieldId: 'might', rollId: 'keen' }, () => 0.9);
    const again = tried(first.sheet, { act: 'offer', feature: 'again', redo: first.offer.redo });
    expect([again.sheet.nerve, again.rolls.at(-1).historyString]).toEqual([6, expect.stringMatching(/KEPT 2 · 98 LEFT$/)]);
  });
  it('a feature\'s roll and a HIT too, and one it changes by', () => {
    const given = tried({ name: 'Kes', ...SHEET }, { act: 'roll', rollId: 'rouse', given: { feature: 'gift' } });
    expect([given.sheet.hunger, given.rolls.at(-1).historyString]).toEqual([1, expect.stringMatching(/8 LEFT.*HUNGER 0 → 1$/)]);
    const hit = tried({ name: 'Kes', ...SHEET }, { act: 'gear', line: 0, column: 'hit', against: 1 });
    expect(hit.sheet.hunger).toBe(0);
    expect(tried({ name: 'Kes', ...SHEET }, { act: 'gear', line: 0, column: 'hit', against: 90 }).sheet.hunger).toBe(1);
    expect(tried({ name: 'Kes', ...SHEET }, { act: 'roll', fieldId: 'might', rollId: 'hard' }).points.lines).toContain('Kes: All at once.');
  });
  it('a HIT its die\'s highest face makes is no failure, whatever it came to', () => {
    const sure = copy((s) => { s.damage = { critical: { highest: 'hits' } }; s.rolls[0].dice = [{ count: '1', sides: 20 }]; });
    const swung = (rng) => trySheet(sure, { sheet: { name: 'Kes', ...SHEET }, action: { act: 'gear', line: 0, column: 'hit', against: 90 } }, { rng }).sheet.hunger ?? 0;
    expect([swung(() => 0.999), swung(() => 0.5)]).toEqual([0, 1]);
  });
});

describe('as a file to share', () => {
  it('what a roll moves and a critical from the damage dice come back as they were', () => {
    const citysys = require_('../systemBuilder/citysys');
    const def = copy((s) => { s.damage = { dice_critical: { on: true, many: 3, face: 5, adds: '1d6', armor: 'stops', says: 'Ouch.' } }; });
    expect(checkDefinition(def).problems).toEqual([]);
    const back = citysys.readFile(citysys.fileText(citysys.buildFile({ definition: def, version: 1, origin: 'sys_1' }))).file.definition;
    expect(back.rolls).toEqual(def.rolls);
    expect(back.damage).toEqual(def.damage);
    expect(checkDefinition(back).problems).toEqual([]);
  });
});

describe('its ends', () => {
  const one = (after) => copy((s) => { s.rolls = [roll('one', [{ when: 'any', ...after }])]; });
  it('only what there was is taken, so only that is given back', () => {
    expect(moveAfter(one({ way: 'takes', amount: '3', to: 'hunger' }), { _gauges: { hunger: 1 } }, 'one', {}, { rng: () => 0 }).moved).toEqual([{ id: 'hunger', by: -1 }]);
  });
  it('a stat already past its highest isn\'t pulled back to it', () => {
    expect(moveAfter(one({ way: 'adds', amount: '1', to: 'nerve' }), { nerve: 9 }, 'one', {}, { rng: () => 0 })).toMatchObject({ data: { nerve: 9 }, words: ['NERVE stays 9'] });
  });
});

describe('several at once', () => {
  it('on one number, said once from first to last', () => {
    const two = copy((s) => { s.rolls = [roll('one', [{ when: 'any', way: 'adds', amount: '2', to: 'nerve' }, { when: 'any', way: 'takes', amount: '1', to: 'nerve' }])]; });
    expect(moveAfter(two, { nerve: 1 }, 'one', {}, { rng: () => 0 })).toMatchObject({ data: { nerve: 2 }, words: ['NERVE 1 → 2'], moved: [{ id: 'nerve', by: 2 }, { id: 'nerve', by: -1 }] });
  });
});
