import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { countsDice, firstSkillHit, isSkillHit, plusWords, readsTie, rolledOnes, rollOf, skillHitOf, skillHitSaid, skillHitText, skillHitWords } from '../skillHit';
import { cellShown } from '../gearWorked';
import { afterHit, diceWords, namesFor, type GearDiceRead } from '../gearDice';
import { attackAfter } from '../tryTarget';
import { exampleItemsFile, itemsListFile } from '../itemsImport';
import { wonAfter, wonFor, gearAction, type HitsWon } from '../trySheet';
import type { Definition, TriedMade } from '../systemsApi';
import type { FormulaRead } from '../formulaBox';
import type { Roll } from '../rolls';

const require_ = createRequire(import.meta.url);
const server = require_('../../../../backend/systemBuilder/skillHit.js');
const { previewFormulas } = require_('../../../../backend/systemBuilder/formulaPreview.js');
const { readItemsFile } = require_('../../../../backend/systemBuilder/itemsImport.js');
const { readGearDice } = require_('../../../../backend/systemBuilder/gearRolls.js');

/**
 * A weapon's HIT that is one of the game's own rolls, and HOW MUCH IT HIT BY (approved mockup docs/mockups/weapon-rolls.html, 2026-12-29): read,
 * written and said, held to the server's own reading of it; and there and back through a file.
 */
const DEF = {
  format: 1, name: 'Skill Hits', samples: { ref: 8, dex: 6, handgun: 6, brawl: 3 },
  stats: [
    { id: 'abilities', label: 'Abilities', stats: [{ id: 'ref', label: 'Reflex' }, { id: 'dex', label: 'Dexterity' }] },
    { id: 'skills', label: 'Skills', stats: [{ id: 'handgun', label: 'Handgun', tie: 'ref' }, { id: 'melee', label: 'Melee with a Blade', tie: 'ref' }, { id: 'brawl', label: 'Brawl', tie: 'dex' }, { id: 'lore', label: 'Lore' }] },
  ],
  derived: [{ id: 'sense', label: 'Sense', formula: '@ref + 1' }],
  rolls: [
    { id: 'check', label: 'Check', dice: [{ count: '1', sides: 10 }], add: '@this + @tie', against: '15', explode: { on: 10 }, natural: [{ face: 10, label: 'Great', critical: 'success' }], by: ['handgun', 'melee', 'sense'] },
    { id: 'quick', label: 'Quick Shot', dice: [{ count: '2', sides: 6 }], add: '@this', by: ['handgun'] },
    { id: 'pool', label: 'Pool', read: 'count', at: 6, dice: [{ count: '@this + @tie', sides: 10 }], against: '1', by: ['brawl'] },
    { id: 'low', label: 'Low', dice: [{ count: '1', sides: 100 }], under: true, against: '@this * 5', by: ['lore'] },
  ],
  items: {
    types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }] }],
    list: [
      { id: 'pistol', label: 'Pistol', type: 'weapons', values: { hit: 'roll handgun as quick - 1', damage: '3d6' } },
      { id: 'blade', label: 'Blade', type: 'weapons', values: { hit: 'roll melee with dex + 1', damage: '@hit_by + 2' } },
      { id: 'club', label: 'Club', type: 'weapons', values: { hit: '2d6 + @dex', damage: '1d6' } },
    ],
  },
} as unknown as Definition;
const roll = (id: string) => (DEF.rolls as Roll[]).find((r) => r.id === id)!;

describe('what a HIT says', () => {
  it('a skill\'s roll or dice, read and written back as the server keeps it', () => {
    const kept = ['roll handgun', 'roll handgun as quick', 'roll handgun with dex', 'roll handgun with dex + 1', 'roll handgun as quick - 12', 'roll brawl with ref + 2', 'roll lore + 5', 'roll sense'];
    for (const text of kept) {
      expect(skillHitText(DEF, skillHitOf(DEF, text)!)).toBe(text);
      expect(server.skillHitKept(DEF, text)).toBe(text);
    }
    expect(skillHitOf(DEF, 'ROLL Handgun as Quick Shot + 1')).toEqual({ field: 'handgun', roll: 'quick', plus: 1 });
    expect(['roll handgun', ' Roll x', '1d20 + 4', 'rolling', '', undefined, 4].map(isSkillHit)).toEqual([true, true, false, false, false, false, false]);
    expect([skillHitOf(DEF, '1d20'), skillHitOf(DEF, 'roll swords')]).toEqual([null, null]);
  });
  it('writes nothing the skill always does, no WITH its roll wouldn\'t read, and a PLUS kept whole and within its most', () => {
    expect(skillHitText(DEF, { field: 'handgun', roll: 'check', with: 'ref', plus: 0 })).toBe('roll handgun');
    expect(skillHitText(DEF, { field: 'handgun', roll: 'quick', with: 'dex', plus: 0 })).toBe('roll handgun as quick');
    expect(skillHitText(DEF, { field: 'handgun', plus: 400 })).toBe('roll handgun + 100');
    expect(skillHitText(DEF, { field: 'handgun', plus: -1.7 })).toBe('roll handgun - 1');
  });
  it('said by name, as the server reads it back; by ids where the name has a word of its own in it', () => {
    expect(skillHitSaid(DEF, 'roll handgun as quick - 1')).toBe('ROLL HANDGUN AS QUICK SHOT - 1');
    expect(skillHitSaid(DEF, 'roll handgun with dex + 1')).toBe('ROLL HANDGUN WITH DEXTERITY + 1');
    for (const text of ['roll handgun as quick - 1', 'roll handgun with dex + 1', 'roll melee with dex', 'roll brawl']) expect(server.skillHitKept(DEF, skillHitSaid(DEF, text))).toBe(text);
    expect(skillHitSaid(DEF, 'roll swords')).toBe('roll swords');
    // Two of a name: the one its name doesn't find is said by id.
    const twins = { ...DEF, stats: [...(DEF.stats as object[]), { id: 'more', label: 'More', stats: [{ id: 'second', label: 'Handgun' }] }], rolls: [...(DEF.rolls as object[]), { id: 'other', label: 'Other', dice: [{ count: '1', sides: 6 }], by: ['second'] }] } as unknown as Definition;
    expect([skillHitSaid(twins, 'roll handgun'), skillHitSaid(twins, 'roll second')]).toEqual(['ROLL HANDGUN', 'roll second']);
  });
});

describe('what the card offers', () => {
  it('everything that has a roll, with its rolls and what it is tied to; the first to start with', () => {
    expect(rolledOnes(DEF).map((o) => [o.id, o.label, o.tie, o.rolls.map((r) => r.id)])).toEqual([
      ['handgun', 'HANDGUN', 'ref', ['check', 'quick']], ['melee', 'MELEE WITH A BLADE', 'ref', ['check']], ['brawl', 'BRAWL', 'dex', ['pool']], ['lore', 'LORE', undefined, ['low']], ['sense', 'SENSE', undefined, ['check']]]);
    expect([firstSkillHit(DEF), firstSkillHit({ format: 1, name: 'None' } as unknown as Definition)]).toEqual(['roll handgun', '']);
    expect([rollOf(DEF, { field: 'handgun', plus: 0 })!.id, rollOf(DEF, { field: 'handgun', roll: 'quick', plus: 0 })!.id]).toEqual(['check', 'quick']);
  });
  it('WITH only where the roll reads it, and what a PLUS does by how the roll is read', () => {
    expect(['check', 'quick', 'pool', 'low'].map((r) => readsTie(roll(r)))).toEqual([true, false, true, false]);
    expect(['check', 'pool', 'low'].map((r) => plusWords(roll(r)))).toEqual(['added to the total', 'that many more dice', 'raises the number to stay under']);
    expect([countsDice({ ...roll('check'), read: 'highest' }), countsDice({ ...roll('quick'), read: 'highest', add: undefined })]).toEqual([false, true]);
  });
  it('an example in words, from what the server worked out', () => {
    const said = (text: string) => skillHitWords(DEF, skillHitOf(DEF, text), previewFormulas(DEF, [{ text, kind: 'hit' }])[0]);
    expect(said('roll handgun')).toEqual({ bad: false, words: 'For example, a character with HANDGUN 6 and REFLEX 8 rolls 1d10 + 14 to hit. Everything else is as HANDGUN\'s own ROLL does it: dice that roll again and its special numbers.' });
    expect(said('roll brawl + 1').words).toBe('For example, a character with BRAWL 3 and DEXTERITY 6 throws 10 dice, each 6 or more counting to hit. Everything else is as BRAWL\'s own ROLL does it: the same dice, read the same way.');
    expect(said('roll lore + 40').words).toContain('rolls 1d100, 40 or less to hit.');
    expect(skillHitWords(DEF, null, null)).toEqual({ bad: true, words: 'Pick what it rolls.' });
    expect(skillHitWords(DEF, { field: 'handgun', plus: 0 }, null)).toEqual({ bad: false, words: '' });
    expect(skillHitWords(DEF, { field: 'handgun', plus: 0 }, { ok: false, problem: 'No stat is called that' } as FormulaRead)).toEqual({ bad: true, words: 'No stat is called that.' });
  });
});

describe('on the sheet, as the server reads it', () => {
  const read = (text: string): GearDiceRead => readGearDice(DEF, { ref: 8, dex: 5, handgun: 6, brawl: 4 }, text);
  const parts = (text: string) => { const c = cellShown(text, read(text)); return c.kind === 'roll' ? [c.parts.map((p) => p.text).join(' + '), c.hint] : [c.kind, 'hint' in c ? c.hint : '']; };
  it('its button says its dice and what is added, or how many it throws; typed dice as ever', () => {
    expect(parts('ROLL HANDGUN')).toEqual(['1d10+14', 'ROLL HANDGUN = 1d10 + 14 (15 to 24)']);
    expect(parts('ROLL BRAWL')).toEqual(['9 DICE', 'ROLL BRAWL = 9 dice (0 to 9)']);
    expect(parts('1d20 + @ref')).toEqual(['+8', '1d20 + @ref · on this character 1d20 + Reflex (8) = 1d20 + 8 (9 to 28)']);
    expect(parts('2d6')).toEqual(['2d6', '2d6 = 2d6 (2 to 12)']);
  });
  it('a DAMAGE that reads how much it hit by says so where its number will be, with no range till there is one', () => {
    expect(parts('@hit_by + 2')).toEqual(['2 + HIT BY', '@hit_by + 2 · on this character how much it hit by + 2 = 2 + HIT BY']);
    expect(parts('1d6 - @hit_by')[0]).toBe('1d6 − HIT BY');
    expect(parts('2 * @hit_by')[0]).toBe('2×HIT BY');
    expect(parts('max(3, @hit_by)')).toEqual(['as typed', 'max(3, @hit_by) · on this character max(3, how much it hit by)']);
    expect(diceWords('@hit_by + 2', read('@hit_by + 2'), 'DAMAGE').words).toBe('ON THIS CHARACTER: how much it hit by + 2: 2 + HIT BY');
    expect(diceWords('ROLL HANDGUN', read('ROLL HANDGUN'), 'HIT')).toEqual({ words: 'ON THIS CHARACTER: ROLL HANDGUN: 1d10 + 14', bad: false });
    expect([afterHit([{ token: '@hit_by', label: 'x', value: null }]), afterHit([{ token: '@ref', label: 'x', value: 0 }])]).toEqual([true, false]);
  });
  it('is offered by eˣ to a DAMAGE alone', () => {
    const names = [{ token: '@ref', label: 'REFLEX' }, { token: '@hit_by', label: 'HOW MUCH IT HIT BY' }];
    expect([namesFor(names, true).length, namesFor(names, false).map((n) => n.token)]).toEqual([2, ['@ref']]);
  });
});

describe('through the ITEMS file', () => {
  it('says each HIT by name, and read back changes nothing', () => {
    const file = itemsListFile(DEF);
    expect(file).toContain('ROLL HANDGUN AS QUICK SHOT - 1');
    expect(file).toContain('# A HIT may be a skill\'s own roll instead of dice: ROLL HANDGUN.');
    expect(readItemsFile(DEF, file)).toMatchObject({ ok: true, changes: 0, skipped: [] });
    expect(readItemsFile(DEF, exampleItemsFile(DEF)).skipped).toEqual([]);
  });
  it('a game with no roll of its own is told nothing of them', () => {
    expect(itemsListFile({ ...DEF, rolls: [] } as unknown as Definition)).not.toContain('skill\'s own roll');
  });
});

describe('TRY IT keeping what a hit hit by', () => {
  const sheet = { inventory: JSON.stringify([{ name: 'Pistol', qty: 1 }, { name: 'Blade', qty: 1 }]) };
  const none: HitsWon = { lines: {}, waiting: null };
  const hit = (by: number, why: string) => ({ kind: 'hit', total: 1, won: { by, why } }) as TriedMade;
  const damage = { kind: 'damage', total: 1 } as TriedMade;
  it('a hit on who was aimed at is any DAMAGE\'s next, once; else each line\'s own last', () => {
    const own = wonAfter(none, sheet, 0, hit(4, 'own'));
    expect([wonFor(own, sheet, 0), wonFor(own, sheet, 1)]).toEqual([{ won: { by: 4, why: 'own' } }, {}]);
    const aimed = wonAfter(own, sheet, 1, hit(2, 'target'), true);
    expect(wonFor(aimed, sheet, 0)).toEqual({ won: { by: 2, why: 'target' } });
    const after = wonAfter(aimed, sheet, 0, damage);
    expect([wonFor(after, sheet, 0), wonFor(after, sheet, 1)]).toEqual([{ won: { by: 4, why: 'own' } }, { won: { by: 2, why: 'target' } }]);
    // A miss leaves none waiting; a roll that is neither changes nothing.
    expect(wonAfter(aimed, sheet, 0, hit(0, 'missed'), false).waiting).toBeNull();
    expect(wonAfter(aimed, sheet, 0, { kind: 'dice', total: 1 } as TriedMade)).toBe(aimed);
  });
  it('luck sent with a HIT, as the table is', () => {
    expect(gearAction(0, 'hit', undefined, ['aim'], 2)).toEqual({ act: 'gear', line: 0, column: 'hit', changes: ['aim'], luck: 2 });
    expect(gearAction(0, 'hit')).toEqual({ act: 'gear', line: 0, column: 'hit' });
  });
  it('one to stay under its own number is said against no DEFENSE', () => {
    const target = { name: 'Rat', current: 5, max: 5, defense: 15, hand: [], waiting: [] };
    const say = (own?: boolean) => attackAfter('aim', { kind: 'hit', total: 12, verdict: { hit: true, critical: false, because: null, ...(own ? { own } : {}) } }, target, 'Kes').line;
    expect([say(true), say()]).toEqual(['KES → RAT · 12 · HIT', 'KES → RAT · 12 VS DEFENSE 15 · HIT']);
  });
});
