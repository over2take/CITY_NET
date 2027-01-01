// A HIT that is one of the game's own rolls, and HOW MUCH IT HIT BY (approved mockup docs/mockups/weapon-rolls.html, all A, 2026-12-29):
// how it is read and kept, what it rolls and says, what decides it at a target, what its damage reads; and that a HIT of typed dice rolls,
// and is said, as it always was.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require_ = createRequire(import.meta.url);
const { skillHitOf, skillHitProblem, skillHitKept, isSkillHit, rollWithPlus, hitSays, wonBy, hitKept, hitBySaid, skillHitSaid } = require_('../systemBuilder/skillHit');
const { rollGear, readGearDice, readGearLines, lineHits, gearSaidWith } = require_('../systemBuilder/gearRolls');
const { marksOf } = require_('../systemBuilder/improveByUse');
const { gearHeard } = require_('../systemBuilder/sheetRoll');
const { judgeHit, criticalFor } = require_('../systemBuilder/criticals');
const { checkDefinition } = require_('../systemBuilder/definition');
const { valueProblem } = require_('../systemBuilder/itemTypes');
const { createHitsWaiting, isToHit } = require_('../tokens/attackAs');
const { previewFormulas } = require_('../systemBuilder/formulaPreview');
const { readItemsFile } = require_('../systemBuilder/itemsImport');
const { trySheet } = require_('../systemBuilder/trySheet');
const citysys = require_('../systemBuilder/citysys');

/** Dice that fall as asked: each a [face, sides]. */
const falls = (...dice) => { let i = 0; return () => { const d = dice[i]; i += 1; if (!d) throw new Error('More dice thrown than asked'); return (d[0] - 0.5) / d[1]; }; };
const d10 = (...faces) => falls(...faces.map((f) => [f, 10]));

const DEF = (change = () => {}) => {
  const def = {
    format: 1, name: 'Skill Hits',
    stats: [
      { id: 'abilities', label: 'Abilities', stats: [{ id: 'ref', label: 'Reflex' }, { id: 'dex', label: 'Dexterity' }] },
      { id: 'skills', label: 'Skills', stats: [{ id: 'handgun', label: 'Handgun', tie: 'ref' }, { id: 'melee', label: 'Melee with a Blade', tie: 'ref' }, { id: 'lore', label: 'Lore' }] },
      { id: 'pools', label: 'Pools', stats: [{ id: 'brawl', label: 'Brawl', tie: 'dex' }] },
    ],
    derived: [{ id: 'sense', label: 'Sense', formula: '@ref + 1' }],
    rolls: [
      { id: 'check', label: 'CHECK', dice: [{ count: '1', sides: 10 }], add: '@this + @tie', against: '15', explode: { on: 10, low: 1, once: true, first: true }, natural: [{ face: 10, label: 'Critical success', critical: 'success' }, { face: 1, label: 'Critical failure', critical: 'failure' }], changes: [{ id: 'aim', label: 'Aimed', add: '-8' }], by: ['handgun', 'melee', 'sense'] },
      { id: 'quick', label: 'QUICK SHOT', dice: [{ count: '2', sides: 6 }], add: '@this', by: ['handgun'] },
      { id: 'pool', label: 'POOL', read: 'count', at: 6, dice: [{ count: '@this + @tie', sides: 10 }], against: '1', by: ['brawl'] },
    ],
    items: {
      types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'luck', label: 'LUCKY', kind: 'dice' }, { id: 'mend', label: 'MEND', kind: 'heal' }] }],
      list: [
        { id: 'pistol', label: 'Heavy Pistol', type: 'weapons', values: { hit: 'roll handgun', damage: '3d6' } },
        { id: 'claws', label: 'Claws', type: 'weapons', values: { hit: 'roll brawl', damage: '2 + @hit_by' } },
        { id: 'club', label: 'Club', type: 'weapons', values: { hit: '2d6 + @dex', damage: '1d6' } },
        { id: 'sword', label: 'Sword', type: 'weapons', values: { hit: '1d20 + @dex', damage: '1d8 + @ref' } },
      ],
    },
    damage: { apply: 'auto' },
  };
  change(def);
  return def;
};
const line = (name, values = {}) => ({ name, qty: 1, ...(Object.keys(values).length ? { type: 'weapons', values } : {}) });
const SHEET = (lines = ['Heavy Pistol', 'Claws', 'Club', 'Sword'], more = {}) => ({ name: 'Kes', ref: 8, dex: 5, handgun: 6, melee: 4, brawl: 4, inventory: lines.map((l) => (typeof l === 'string' ? line(l) : l)), ...more });
const roll = (def, data, index, column, rng, more = {}) => rollGear(def, data, index, column, { rng, who: 'Kes', ...more });

describe('what a HIT says it rolls', () => {
  it('is a stat by its id or its name, in any case, with another stat, a roll of its own and a PLUS', () => {
    const read = (text) => { const h = skillHitOf(DEF(), text); return h && (h.error ?? [h.field, h.roll.id, h.withId, h.plus]); };
    expect(read('roll handgun')).toEqual(['handgun', 'check', null, 0]);
    expect(read('ROLL  Handgun')).toEqual(['handgun', 'check', null, 0]);
    expect(read('roll @handgun + 2')).toEqual(['handgun', 'check', null, 2]);
    expect(read('roll handgun-1')).toEqual(['handgun', 'check', null, -1]);
    expect(read('roll Handgun as Quick Shot')).toEqual(['handgun', 'quick', null, 0]);
    expect(read('roll Handgun with Dexterity + 1')).toEqual(['handgun', 'check', 'dex', 1]);
    // A name with "with" in it is itself.
    expect(read('ROLL Melee with a Blade')).toEqual(['melee', 'check', null, 0]);
    expect(read('ROLL Melee with a Blade with Dexterity')).toEqual(['melee', 'check', 'dex', 0]);
    expect(read('roll sense')).toEqual(['sense', 'check', null, 0]);
    expect(read('1d10 + @handgun')).toBe(null);
    expect(read('rolling 1d10')).toBe(null);
    expect(read(4)).toBe(null);
  });

  it('says in words what is wrong with one', () => {
    const wrong = (text) => skillHitProblem(DEF(), text);
    expect(wrong('roll handgnu')).toBe('No stat is called handgnu');
    expect(wrong('roll handgnu + 2')).toBe('No stat is called handgnu');
    expect(wrong('roll lore')).toBe('Lore has no roll of its own');
    expect(wrong('roll handgun as slow')).toBe('Handgun has no roll called slow');
    expect(wrong('roll handgun with luck')).toBe('WITH luck: no stat is called that');
    expect(wrong('roll handgun as quick with dex')).toBe('Handgun\'s roll reads no other stat, so WITH changes nothing');
    expect(wrong('roll handgun + 101')).toBe('PLUS at most 100');
    expect(wrong('roll handgun + 100')).toBe(null);
    expect(wrong('1d6')).toBe(null);
  });

  it('is kept the same however it was typed', () => {
    const kept = (text) => skillHitKept(DEF(), text);
    expect(kept(' ROLL Handgun as quick shot -  2')).toBe('roll handgun as quick - 2');
    expect(kept('Roll HANDGUN as check with Dexterity+1')).toBe('roll handgun with dex + 1');
    expect(kept(kept('Roll HANDGUN with Dexterity+1'))).toBe('roll handgun with dex + 1');
    expect([kept('roll nobody'), kept('1d6')]).toEqual([null, null]);
    expect([isSkillHit('roll x'), isSkillHit('roll'), isSkillHit(null)]).toEqual([true, false, false]);
  });

  it('is a HIT\'s alone, checked with the system: a DAMAGE, a HEALING or another DICE column\'s stays dice', () => {
    expect(checkDefinition(DEF()).problems ?? checkDefinition(DEF())).toEqual([]);
    const said = (id, column, text) => {
      const r = checkDefinition(DEF((d) => { d.items.list.find((i) => i.id === id).values[column] = text; }));
      return (r.problems ?? r).map((p) => p.message).join('|');
    };
    expect(said('pistol', 'hit', 'roll handgnu')).toMatch(/No stat is called handgnu/);
    expect(said('pistol', 'luck', 'roll handgun')).toMatch(/Only a HIT is a skill's roll/);
    expect(said('pistol', 'damage', 'roll handgun')).not.toBe('');
    // HOW MUCH IT HIT BY is a DAMAGE's to read.
    expect(said('pistol', 'damage', '3d6 + @hit_by')).toBe('');
    expect(said('pistol', 'damage', '3d6 + @hit_by FIRE')).toBe('');
    expect(said('pistol', 'hit', '1d10 + @hit_by')).toMatch(/hit_by/);
    expect(said('pistol', 'mend', '1d10 + @hit_by')).toMatch(/hit_by/);
    // Told no game, its shape is enough.
    expect(valueProblem({ id: 'hit', label: 'HIT', kind: 'dice' }, 'roll anything', { known: () => true, refused: (n) => n })).toBe(null);
  });
});

describe('a skill\'s roll as a HIT', () => {
  it('rolls as the skill does, its dice that roll again and its critical with it, and names the weapon', () => {
    const made = roll(DEF(), SHEET(), 0, 'hit', d10(10, 2));
    expect(made).toMatchObject({ ok: true, line: 'Heavy Pistol', label: 'HIT', kind: 'dice', value: 26, toHit: true, field: 'handgun', luck: 0 });
    expect(made.history).toBe('Kes rolled Heavy Pistol HIT (HANDGUN) [(10, 2) | 12 + 14 = 26] — vs 15: SUCCESS · CRITICAL SUCCESS');
    expect(gearHeard(made)).toMatchObject({ total: 26, historyString: made.history, results: { 10: [10, 2] }, modifiers: [14], board: { label: 'HEAVY PISTOL HIT' } });
    expect(isToHit(made)).toBe(true);
  });

  it('aimed at somebody, says nothing of what it was against, to anybody', () => {
    const made = roll(DEF(), SHEET(), 0, 'hit', d10(4), { against: 20 });
    expect(made.history).toBe('Kes rolled Heavy Pistol HIT (HANDGUN) [4 + 14 = 18]');
    expect(made.players).toBe(null);
    expect(made.skill.result).toMatchObject({ target: 20, success: false });
  });

  it('aimed at nobody, keeps its target from players as its roll does', () => {
    const made = roll(DEF((d) => { d.target_seen = 'gm'; }), SHEET(), 0, 'hit', d10(4));
    expect(made.history).toBe('Kes rolled Heavy Pistol HIT (HANDGUN) [4 + 14 = 18] — vs 15: SUCCESS · HIDDEN FROM PLAYERS');
    expect(made.players.historyText).toBe('Kes rolled Heavy Pistol HIT (HANDGUN) [4 + 14 = 18]');
    const more = gearSaidWith(made, ['1 LUCKY', null]);
    expect([more.history.slice(-10), more.players.historyText.slice(-20)]).toEqual([' · 1 LUCKY', '+ 14 = 18] · 1 LUCKY']);
  });

  it('WITH another stat, AS another roll and PLUS a number', () => {
    const with_ = (text, rng, more) => roll(DEF(), SHEET([line('Blade', { hit: text })]), 0, 'hit', rng, more);
    expect(with_('roll melee with dex + 1', d10(5)).history).toBe('Kes rolled Blade HIT (MELEE WITH A BLADE WITH DEXTERITY) [5 + 10 = 15] — vs 15: SUCCESS');
    expect(with_('roll handgun as quick - 2', falls([3, 6], [4, 6])).history).toBe('Kes rolled Blade HIT (HANDGUN, QUICK SHOT) [(3, 4) | 7 + 4 = 11]');
    expect(with_('roll handgun', d10(5), { changes: ['aim'] })).toMatchObject({ value: 11 });
    // For an NPC, whose it is.
    expect(with_('roll handgun', d10(5), { forName: 'Guard' }).history).toContain('Blade HIT (HANDGUN) for Guard [');
    expect(with_('roll handgun', d10(5), { conditions: [{ id: 'hurt', name: 'Hurt', modifiers: [{ target: 'all_rolls', amount: -3 }] }] }).value).toBe(16);
  });

  it('counts dice in a game that does, and PLUS is that many more', () => {
    const made = roll(DEF(), SHEET(), 1, 'hit', d10(6, 7, 1, 2, 3, 10, 5, 9, 4), { against: 2 });
    expect(made).toMatchObject({ value: 4, toHit: true });
    const more = roll(DEF(), SHEET([line('Knife', { hit: 'roll brawl + 2' })]), 0, 'hit', d10(6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6));
    expect(more.value).toBe(11);
    expect(roll(DEF(), SHEET([line('Knife', { hit: 'roll brawl - 20' })]), 0, 'hit', d10()).value).toBe(0);
  });

  it('PLUS always helps, whichever way a roll is read', () => {
    const plus = (r) => rollWithPlus({ roll: { dice: [{ count: '1', sides: 20 }], ...r }, plus: 2 });
    expect(plus({ add: '@x' })).toMatchObject({ add: '(@x) + 2', dice: [{ count: '1' }] });
    expect(plus({})).toMatchObject({ add: '2' });
    expect(plus({ under: true, against: '@x' })).toMatchObject({ against: '(@x) + 2' });
    expect(plus({ read: 'highest' }).dice[0].count).toBe('max(0, (1) + 2)');
    expect(plus({ read: 'highest', add: '@x' })).toMatchObject({ add: '(@x) + 2' });
    expect(plus({ read: 'lowest' })).toMatchObject({ add: '2' });
    expect(plus({ read: 'symbols' }).dice[0].count).toBe('max(0, (1) + 2)');
  });

  it('takes luck set aside for it, and refuses what there isn\'t', () => {
    const lucky = DEF((d) => { d.parts = { luck: { on: true } }; d.luck = { name: 'LUCK', most: '3', each: 'plus', on: ['check'], refills: [] }; });
    const made = roll(lucky, SHEET(), 0, 'hit', d10(5), { luck: 2 });
    expect([made.ok, made.value, made.luck]).toEqual([true, 21, 2]);
    expect(made.history).toContain('(LUCK)');
    expect(roll(lucky, SHEET(), 0, 'hit', d10(5), { luck: 4 }).ok).toBe(false);
  });

  it('says why one that can\'t be made isn\'t', () => {
    // A line's own that names no stat isn't used: its item's is, as dice that name none.
    const mine = roll(DEF(), SHEET([{ ...line('Heavy Pistol'), type: 'weapons', values: { hit: 'roll nobody' } }]), 0, 'hit', d10(5));
    expect(mine).toMatchObject({ ok: true, value: 19 });
    expect(readGearDice(DEF(), SHEET(), 'roll nobody')).toMatchObject({ ok: false, error: 'No stat is called nobody' });
  });
});

describe('at a target', () => {
  const rule = (critical) => criticalFor(DEF((d) => { d.damage.critical = critical; }), SHEET());
  const judge = (made, against, critical = null) => {
    const { die, says, won } = hitSays(made);
    return judgeHit(critical && rule(critical), { total: made.value, against, ...die, says, won, ...(won === null ? {} : { by: wonBy(made, against) }) });
  };

  it('a critical success on the skill\'s roll is a critical hit, where the game has them, and only when it hits', () => {
    const ten = roll(DEF(), SHEET(), 0, 'hit', d10(10, 2), { against: 15 });
    expect(judge(ten, 15, { is: 'face', at: '20', does: 'twice' })).toMatchObject({ hit: true, critical: true });
    expect(judge(ten, 15, { is: 'beaten', by: '99', does: 'twice' })).toMatchObject({ critical: true });
    expect(judge(ten, 15)).toMatchObject({ hit: true, critical: false });
    expect(judge(ten, 15, { highest: 'hits' })).toMatchObject({ hit: true, critical: false });
    expect(judge(ten, 30, { is: 'face', at: '20', does: 'twice' })).toMatchObject({ hit: false, critical: false });
    // Its own say, not the game's face: a 9 is none, though 9 or higher would be.
    expect(judge(roll(DEF(), SHEET(), 0, 'hit', d10(9), { against: 15 }), 15, { is: 'face', at: '9', does: 'twice' })).toMatchObject({ hit: true, critical: false });
  });

  it('a roll that says nothing of criticals goes by the game\'s own rule', () => {
    const quiet = DEF((d) => { delete d.rolls[0].natural; });
    expect(judge(roll(quiet, SHEET(), 0, 'hit', d10(9), { against: 15 }), 15, { is: 'face', at: '9', does: 'twice' })).toMatchObject({ critical: true });
    // Dice counted have no face of their own.
    const pool = roll(DEF(), SHEET(['Claws'], { brawl: 0, dex: 1 }), 0, 'hit', d10(10), { against: 1 });
    expect(hitSays(pool).die).toEqual({});
    expect(judge(pool, 1, { is: 'beaten', by: '0', does: 'twice' })).toMatchObject({ hit: true, critical: true });
  });

  it('one to stay under is decided by its own number, never the defense', () => {
    const under = DEF((d) => { d.rolls.push({ id: 'pct', label: 'PERCENT', dice: [{ count: '1', sides: 100 }], under: true, against: '@this', by: ['lore'] }); d.items.list[0].values.hit = 'roll lore + 5'; });
    const at = (n, against = 99) => roll(under, SHEET(undefined, { lore: 45 }), 0, 'hit', falls([n, 100]), { against });
    const made = at(30);
    expect(made.history).toBe('Kes rolled Heavy Pistol HIT (LORE) [30] — vs 50: SUCCESS');
    expect(judge(made, 99)).toMatchObject({ hit: true });
    expect([wonBy(made, 99), wonBy(at(60), 99)]).toEqual([20, 0]);
    expect(judge(at(51), 1)).toMatchObject({ hit: false });
    expect(judge(made, 99, { is: 'beaten', by: '20', does: 'twice' })).toMatchObject({ critical: true });
    expect(judge(made, 99, { is: 'beaten', by: '21', does: 'twice' })).toMatchObject({ critical: false });
    expect(judge(made, 99, { is: 'face', at: '20', does: 'twice', highest: 'hits' })).toMatchObject({ critical: false });
  });
});

describe('how much it hit by', () => {
  it('is what it beat its target by, else its roll\'s own number, 0 on a miss or with none', () => {
    const made = roll(DEF(), SHEET(), 0, 'hit', d10(4));
    expect(hitKept(made, { hit: true, against: 13 })).toEqual({ by: 5, why: 'target' });
    expect(hitKept(made, { hit: false, against: 23 })).toEqual({ by: 0, why: 'missed' });
    // One that misses whatever its total, as a lowest face may, beat nothing.
    expect(hitKept(made, { hit: false, against: 13 })).toEqual({ by: 0, why: 'missed' });
    // A critical that hits past its total still beat it by none.
    expect(hitKept(made, { hit: true, against: 23 })).toEqual({ by: 0, why: 'target' });
    expect(hitKept(made)).toEqual({ by: 3, why: 'own' });
    expect(hitKept(roll(DEF(), SHEET(), 0, 'hit', d10(1, 3)))).toEqual({ by: 0, why: 'missed' });
    // Typed dice have no number of their own.
    const typed = roll(DEF(), SHEET(), 2, 'hit', falls([3, 6], [4, 6]));
    expect(hitKept(typed)).toEqual({ by: 0, why: null });
    expect(hitKept(typed, { hit: true, against: 10 })).toEqual({ by: 2, why: 'target' });
    expect(['target', 'own', 'missed', null].map((why) => hitBySaid({ by: 3, why }))).toEqual(['HIT BY 3', 'ROLL WON BY 3', 'IT MISSED: HIT BY 0', 'NO HIT TO GO BY: HIT BY 0']);
  });

  it('is read by a DAMAGE, whatever its HIT, and said', () => {
    const at = (won) => roll(DEF(), SHEET(), 1, 'damage', d10(), { hitBy: won });
    expect(at({ by: 3, why: 'target' })).toMatchObject({ value: 5, history: 'Kes rolled Claws DAMAGE (HIT BY 3) 5 [0 + 5 = 5]' });
    expect(at(undefined)).toMatchObject({ value: 2, history: 'Kes rolled Claws DAMAGE (NO HIT TO GO BY: HIT BY 0) 2 [0 + 2 = 2]' });
    const fire = roll(DEF(), SHEET([line('Torch', { damage: '1d6 + @hit_by FIRE' })]), 0, 'damage', falls([4, 6]), { hitBy: { by: 2, why: 'own' } });
    expect(fire).toMatchObject({ value: 6, history: 'Kes rolled Torch DAMAGE (ROLL WON BY 2) 1d6 + 2 FIRE [4 + 2] = 6 FIRE DMG' });
    // One that doesn't read it says nothing of it.
    expect(roll(DEF(), SHEET(), 3, 'damage', falls([5, 8]), { hitBy: { by: 9, why: 'target' } }).history).toBe('Kes rolled Sword DAMAGE 1d8 + 8 [5 + 8 = 13]');
  });

  it('is nothing another column\'s dice may read', () => {
    const odd = [line('Odd', { hit: '1d20 + @hit_by', mend: '@hit_by' })];
    expect(['hit', 'mend'].map((c) => roll(DEF(), SHEET(odd), 0, c, falls([10, 20])).ok)).toEqual([false, false]);
  });

  it('leaves a stat of the game\'s own called hit_by to the game', () => {
    const own = DEF((d) => { d.stats[0].stats.push({ id: 'hit_by', label: 'Hit by' }); });
    const made = roll(own, SHEET(undefined, { hit_by: 7 }), 1, 'damage', d10(), { hitBy: { by: 3, why: 'target' } });
    expect(made).toMatchObject({ value: 9, history: 'Kes rolled Claws DAMAGE 9 [0 + 9 = 9]' });
    expect(lineHits(own, SHEET(), 1).reads).toBe(false);
  });

  it('is the waiting hit\'s, else the last HIT\'s made with that line', () => {
    const hits = createHitsWaiting();
    expect(hits.wonWith('kes', 'self', '0:Claws')).toBe(undefined);
    hits.remember('kes', 'self', '0:Claws', { by: 2, why: 'own' });
    expect(hits.wonWith('kes', 'self', '0:Claws')).toEqual({ by: 2, why: 'own' });
    expect([hits.wonWith('kes', 'self', '1:Club'), hits.wonWith('kes', 'npc:4', '0:Claws'), hits.wonWith('mo', 'self', '0:Claws')]).toEqual([undefined, undefined, undefined]);
    hits.set('kes', 'self', { targetId: 1, until: 100, won: { by: 6, why: 'target' } });
    expect(hits.wonWith('kes', 'self', '1:Club', 50)).toEqual({ by: 6, why: 'target' });
    expect(hits.wonWith('kes', 'self', '0:Claws', 101)).toEqual({ by: 2, why: 'own' });
    hits.drop('kes');
    expect(hits.wonWith('kes', 'self', '0:Claws', 50)).toBe(undefined);
    expect([lineHits(DEF(), SHEET(), 1), lineHits(DEF(), SHEET(), 0)]).toEqual([{ key: '1:Claws', reads: true }, { key: '0:Heavy Pistol', reads: false }]);
  });
});

describe('on the sheet', () => {
  it('a skill\'s roll reads as its dice and what is added, or how many dice it counts', () => {
    const [ten, pool, quick] = readGearLines(DEF(), SHEET(), ['roll handgun + 1', 'ROLL Brawl with Reflex', 'roll handgun as quick']).reads;
    expect(ten).toMatchObject({ ok: true, worked: [{ dice: [{ count: 1, sides: 10 }], add: 15, type: null }], skill: { field: 'handgun', roll: 'check', label: 'Handgun' }, low: 16, high: 25 });
    expect(pool).toMatchObject({ ok: true, worked: [{ dice: [], add: 0, pool: 12 }], skill: { field: 'brawl', roll: 'pool', label: 'Brawl', with: 'Reflex' } });
    expect(quick.worked[0]).toMatchObject({ dice: [{ count: 2, sides: 6 }], add: 6 });
  });

  it('a DAMAGE that reads how much it hit by keeps that apart, until there is a hit', () => {
    const read = (text) => readGearDice(DEF(), SHEET(), text);
    expect(read('1d6 + @hit_by + 2')).toMatchObject({ ok: true, worked: [{ dice: [{ count: 1, sides: 6 }], add: 2, by: 1 }], used: [{ token: '@hit_by', label: 'How much it hit by', value: null }] });
    expect(read('1d6 + 2 * @hit_by').worked[0]).toMatchObject({ by: 2 });
    expect(read('1d6 FIRE + @hit_by').worked).toMatchObject([{ add: 0, type: 'FIRE' }, { by: 1 }]);
    // One that is more than so much for each has no plain sum.
    expect([read('1d6 * @hit_by').worked, read('max(3, @hit_by)').worked, read('1d6 + max(3, @hit_by)').worked]).toEqual([null, null, null]);
    expect(read('1d6 + 2').worked[0]).toEqual({ dice: [{ count: 1, sides: 6 }], add: 2, type: null });
  });
});

describe('typed dice, as they were', () => {
  it('roll and are said the same, with luck, a condition and a target or without', () => {
    const plain = { ok: true, line: 'Sword', label: 'HIT', kind: 'dice', text: '1d20 + @dex', value: 17, dice: [{ count: 1, sides: 20, rolls: [12] }], add: 5, history: 'Kes rolled Sword HIT 1d20 + 5 [12 + 5 = 17]', toHit: true };
    expect(roll(DEF(), SHEET(), 3, 'hit', falls([12, 20]))).toEqual(plain);
    expect(roll(DEF(), SHEET(), 3, 'hit', falls([12, 20]), { luck: 3, against: 10, conditions: [{ id: 'hurt', name: 'Hurt', modifiers: [{ target: 'all_rolls', amount: -3 }] }], hitBy: { by: 4, why: 'target' } })).toEqual(plain);
    expect(gearHeard(plain)).toEqual({ results: [12], diceSides: [20], modifiers: [5], total: 17, historyString: plain.history });
  });

  it('answer an attack whatever dice they are, going by one die\'s face only where there is one', () => {
    const club = roll(DEF(), SHEET(), 2, 'hit', falls([6, 6], [6, 6]));
    expect([isToHit(club), club.history]).toEqual([true, 'Kes rolled Club HIT 2d6 + 5 [(6, 6) + 5 = 17]']);
    expect(hitSays(club)).toEqual({ die: {}, says: null, won: null });
    expect(hitSays(roll(DEF(), SHEET(), 3, 'hit', falls([12, 20]))).die).toEqual({ face: 12, sides: 20 });
    const bonus = roll(DEF(), SHEET([line('Bow', { hit: '1d4 + 1d20' })]), 0, 'hit', falls([4, 4], [19, 20]));
    expect(hitSays(bonus).die).toEqual({ face: 19, sides: 20 });
    // Another DICE column's, no HIT, is one only as it was; a HIT that throws nothing is none.
    expect(isToHit(roll(DEF(), SHEET([line('Bow', { luck: '2d6' })]), 0, 'luck', falls([4, 6], [2, 6])))).toBe(false);
    expect(isToHit(roll(DEF(), SHEET([line('Bow', { luck: '1d20' })]), 0, 'luck', falls([4, 20])))).toBe(true);
    expect(isToHit(roll(DEF(), SHEET([line('Bow', { hit: '7' })]), 0, 'hit', falls()))).toBe(false);
  });
});

describe('as the builder shows it', () => {
  const SAMPLED = (change) => ({ ...DEF(change), samples: { ref: 8, dex: 6, handgun: 6, brawl: 3 } });
  const read = (text, more = {}, change = undefined) => previewFormulas(SAMPLED(change), [{ text, kind: 'hit', ...more }])[0];
  it('what it rolls on the sample, and what that is worked out from', () => {
    expect(read('roll handgun')).toEqual({ ok: true, value: 15, most: 24, reads: [{ id: 'handgun', label: 'Handgun', value: 6 }, { id: 'ref', label: 'Reflex', value: 8 }], skill: { dice: [{ count: 1, sides: 10 }], add: 14 } });
    expect(read('roll handgun with dex + 1')).toMatchObject({ value: 14, reads: [{ id: 'handgun' }, { id: 'dex', value: 6 }], skill: { add: 13 } });
    // One that reads no other stat says none.
    expect(read('roll handgun as quick').reads.map((r) => r.id)).toEqual(['handgun']);
    expect(read('roll brawl + 1')).toMatchObject({ skill: { pool: 10, at: 6, add: 0 } });
    const under = (d) => { d.rolls[0] = { id: 'check', label: 'CHECK', dice: [{ count: '1', sides: 100 }], under: true, against: '@this * 5', by: ['handgun'] }; };
    expect(read('roll handgun + 10', {}, under).skill).toEqual({ dice: [{ count: 1, sides: 100 }], add: 0, under: 40 });
  });
  it('or what is wrong with it', () => {
    expect(read('roll swords')).toEqual({ ok: false, problem: 'No stat is called swords' });
    expect(read('1d20')).toEqual({ ok: false, problem: 'A skill\'s roll, like ROLL HANDGUN' });
  });
  it('how much it hit by is a DAMAGE\'s to read, a part of one too, and nothing else\'s; a stat of the game\'s own by that name stays its own', () => {
    const all = (def, ...asked) => previewFormulas(def, asked);
    const [whole, part, dice] = all(SAMPLED(), { text: '1d6 + @hit_by', kind: 'damage' }, { text: '@hit_by + 2', kind: 'refill', won: true }, { text: '@hit_by', kind: 'refill' });
    expect(whole).toMatchObject({ ok: true, value: 4, most: 9, reads: [{ id: 'hit_by', label: 'How much it hit by', value: 3 }] });
    expect(part).toMatchObject({ ok: true, value: 5 });
    expect(dice.ok).toBe(false);
    const own = SAMPLED((d) => { d.stats[0].stats.push({ id: 'hit_by', label: 'Swagger' }); });
    expect(all({ ...own, samples: { hit_by: 9 } }, { text: '@hit_by', kind: 'damage' })[0]).toMatchObject({ value: 9, reads: [{ label: 'Swagger' }] });
  });
});

describe('on its way out and in', () => {
  it('is shown by the names it has, or by ids where two share one', () => {
    expect(['roll handgun with dex + 1', 'roll handgun as quick', 'roll brawl - 2'].map((t) => skillHitSaid(DEF(), t))).toEqual(['ROLL HANDGUN WITH DEXTERITY + 1', 'ROLL HANDGUN AS QUICK SHOT', 'ROLL BRAWL - 2']);
    const twins = DEF((d) => { d.stats[2].stats[0].label = 'Handgun'; });
    expect([skillHitSaid(twins, 'roll handgun'), skillHitSaid(twins, 'roll brawl')]).toEqual(['ROLL HANDGUN', 'roll brawl']);
  });
  it('goes whole in a system\'s file, and comes back unchanged with nothing to say of it', () => {
    const def = DEF((d) => { d.items.list[0].values = { hit: 'roll handgun as quick - 1', damage: '3d6 + @hit_by' }; });
    const back = citysys.readFile(citysys.fileText(citysys.buildFile({ definition: def, version: 1, origin: 'sys_1' }))).file.definition;
    expect(back.items).toEqual(def.items);
    expect(checkDefinition(back).problems).toEqual([]);
  });
});

describe('from a file', () => {
  const file = (rows) => `[weapons]\nname,hit,damage\n${rows}`;
  it('a HIT said by name is kept by id, dice as they are; a name nobody has skips its row and says so', () => {
    const read = readItemsFile(DEF(), file('Laser,ROLL HANDGUN WITH DEXTERITY + 1,3d6\nBat,2d6 + @dex,@hit_by + 2\nOdd,ROLL SWORDS,1d6'));
    expect(read.items.list.slice(-2).map((i) => i.values)).toEqual([{ hit: 'roll handgun with dex + 1', damage: '3d6' }, { hit: '2d6 + @dex', damage: '@hit_by + 2' }]);
    expect(read.skipped).toEqual([{ line: 5, message: 'Odd: HIT: No stat is called SWORDS' }]);
    expect(checkDefinition({ ...DEF(), items: read.items }).problems).toEqual([]);
  });
});

describe('in TRY IT', () => {
  const tried = (action, rng, def = DEF()) => trySheet(def, { sheet: SHEET(), action: { act: 'gear', ...action } }, { rng });
  it('a HIT against the NPC\'s DEFENSE answers what it hit by, and the DAMAGE sent with it reads it', () => {
    const made = tried({ line: 0, column: 'hit', against: 15 }, d10(4)).made;
    expect(made).toMatchObject({ kind: 'hit', total: 18, verdict: { hit: true }, won: { by: 3, why: 'target' } });
    const claws = tried({ line: 1, column: 'damage', won: made.won }, falls());
    expect([claws.made.total, claws.rolls[0].historyString]).toEqual([5, expect.stringContaining('DAMAGE (HIT BY 3)')]);
    // Sent nothing, or nonsense, there is no hit to go by.
    for (const won of [undefined, 'lots', { by: '9' }]) expect(tried({ line: 1, column: 'damage', won }, falls()).made.total).toBe(2);
  });
  it('luck set aside is spent, and the skill marked for IMPROVE BY USE, as its own roll does', () => {
    const def = DEF((d) => { d.luck = { name: 'LUCK', most: '5', each: 'plus', on: 'all', refills: ['long_rest'] }; d.core = { advancement: ['use'] }; d.improve = { stats: 'skills', marked: 'success' }; });
    const hit = (against) => tried({ line: 0, column: 'hit', luck: 2, against }, d10(4), def);
    expect([hit(15).made.total, hit(15).sheet._luck]).toEqual([20, 3]);
    // By whether it hit who it was aimed at, not by its roll's own number.
    expect([marksOf(def, hit(20).sheet), marksOf(def, hit(21).sheet)]).toEqual([['handgun'], []]);
  });
  it('one to stay under is against its own number, said so', () => {
    const under = DEF((d) => { d.rolls[0] = { id: 'check', label: 'CHECK', dice: [{ count: '1', sides: 100 }], under: true, against: '@this * 5', by: ['handgun'] }; });
    expect(tried({ line: 0, column: 'hit', against: 99 }, falls([12, 100]), under).made).toMatchObject({ verdict: { hit: true, own: true }, won: { by: 18, why: 'target' } });
  });
});
