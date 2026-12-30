/**
 * What armor takes off a hit (approved mockup docs/mockups/armor.html, all A, 2026-12-29): nothing until a GM says so; then a column of what
 * is worn (a COUNT, a NUMBER or DICE) or a stat or formula, off the whole hit once, the first kind of damage and then the next, before or
 * after its resistances; a COUNT that wears down by itself; one that soaks the whole hit first until it runs out; and a weapon that halves
 * or ignores it. Said in words a table reads: ARMOR STOPS 11, PLATE WEARS DOWN 11 → 10.
 */
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require_ = createRequire(import.meta.url);
const { checkDefinition } = require_('../systemBuilder/definition');
const { armorRuleOf, armorCountsOf, guardOf, spentOn, armorShown } = require_('../systemBuilder/armorTakes');
const { damageTaken, takenWords, seenBy } = require_('../systemBuilder/damageTaken');
const { worksOutOf } = require_('../systemBuilder/damageTypes');
const { resistancesShown } = require_('../systemBuilder/resistancesShown');
const { revealedProblem } = require_('../systemBuilder/resistances');
const { versionChanges } = require_('../systemBuilder/versionDiff');

const SYSTEM = (armor, more = {}) => ({
  format: 1, name: 'Plates', core: { health: { model: 'pool' } },
  stats: [{ id: 'abilities', label: 'ABILITIES', stats: [{ id: 'tough', label: 'Toughness' }] }],
  derived: [{ id: 'grit', label: 'Grit', formula: '@tough + 1' }],
  items: {
    types: [
      { id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] },
      { id: 'armor', label: 'ARMOR', one: 'Armor', columns: [
        { id: 'plate', label: 'PLATE', kind: 'count', button: 'ABLATE' }, { id: 'stops', label: 'STOPS', kind: 'number' }, { id: 'die', label: 'TAKES OFF', kind: 'dice' }, { id: 'notes', label: 'NOTES', kind: 'text' }] },
      { id: 'shield', label: 'SHIELDS', one: 'Shield', columns: [{ id: 'left', label: 'SOAK', kind: 'count', button: 'USE' }] },
    ],
    list: [
      { id: 'rifle', label: 'Rifle', type: 'weapons', values: { damage: '5d6' } },
      { id: 'blade', label: 'Blade', type: 'weapons', values: { damage: '3d6' }, armor_counts: 'half' },
      { id: 'vest', label: 'Vest', type: 'armor', values: { plate: 11, stops: 4, die: '1d6' } },
      { id: 'coat', label: 'Coat', type: 'armor', values: { plate: 5, stops: 2, die: '1d10' } },
      { id: 'panel', label: 'Panel', type: 'shield', values: { left: 15 } },
    ],
  },
  damage: armor ? { armor } : {},
  ...more,
});
const line = (name, more = {}) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '', ...more });
const WEARING = (...ids) => ({
  inventory: JSON.stringify(['Vest', 'Coat', 'Panel'].map((n) => line(n))), tough: 4,
  _worn: Object.fromEntries(ids.map((id) => [id, { worn: true }])),
});
const problemsOf = (armor) => checkDefinition(SYSTEM(armor)).problems.filter((p) => p.where.startsWith('damage')).map((p) => `${p.where}: ${p.message}`);

/** A hit on somebody: its parts, through their armor and what they resist; as the log says it. */
const hit = (armor, data, parts, { resist = null, workOut = true, ...how } = {}) => {
  const system = SYSTEM(armor);
  const list = (Array.isArray(parts) ? parts : [parts]).map((p) => (typeof p === 'number' ? { value: p } : p));
  const guard = guardOf(system, data, { rng: () => 0.4, ...how });
  const taken = damageTaken(list, resist ? { [resist]: { kind: 'resist' } } : {}, { worksOut: worksOutOf(system), workOut }, guard);
  return { system, taken, words: takenWords('Troll', taken), after: spentOn(system, data, taken.spend) };
};
const left = (system, data) => armorShown(system, data);

describe('a version that changes it', () => {
  it('is said by name before it is published, on its own and not as a change to the damage types', () => {
    const [was, now] = [SYSTEM(null), SYSTEM({ is: 'armor.plate', several: 'best', wears: 'through', not: ['poison'], soak: 'shield.left' })];
    const said = { is: 'PLATE', soak: 'SOAK', best: true, not: ['Poison'], least: 0, resistFirst: false, wears: 'through', by: 1 };
    expect(versionChanges(was, now)).toEqual([{ kind: 'armor', change: 'set', id: 'armor', from: null, to: said }]);
    expect(versionChanges(now, was)).toEqual([{ kind: 'armor', change: 'off', id: 'armor', from: said, to: null }]);
    expect(versionChanges(now, now)).toEqual([]);
    expect(versionChanges(was, SYSTEM({ is: 'grit' }))[0].to).toMatchObject({ is: 'Grit', soak: null, not: [] });
    expect(versionChanges(was, SYSTEM({ is: 'tough' }))[0].to).toMatchObject({ is: 'Toughness' });
  });
});
const PLATE = { is: 'armor.plate', several: 'best', wears: 'through', by: 1 };

describe('what armor may be', () => {
  it('is nothing until a GM says so, and every way of saying it is taken', () => {
    expect(armorRuleOf(SYSTEM(null))).toBeNull();
    expect(guardOf(SYSTEM(null), WEARING('vest'))).toBeNull();
    for (const armor of [PLATE, { is: 'armor.stops', not: ['poison'], least: 1, order: 'resist' }, { is: 'armor.die' }, { is: 'tough' }, { is: 'grit' }, { soak: 'shield.left' }, { ...PLATE, wears: 'crit', soak: 'shield.left' }]) {
      expect(problemsOf(armor)).toEqual([]);
    }
  });

  it('says plainly what is wrong with one that can\'t work', () => {
    expect(problemsOf({})).toEqual(['damage, armor: Say what comes off each hit, or what soaks first']);
    expect(problemsOf('plate')).toEqual(['damage, armor: Must say what armor takes off']);
    expect(problemsOf({ is: 'armor.gone' })).toEqual(['damage, armor, is: armor.gone: no column of an item type is called that']);
    expect(problemsOf({ is: 'gone' })).toEqual(['damage, armor, is: gone: no stat or formula is called that']);
    expect(problemsOf({ is: '' })).toEqual(['damage, armor, is: Pick what comes off each hit']);
    expect(problemsOf({ is: 'armor.notes' })).toEqual(['damage, armor, is: NOTES is not a COUNT, a NUMBER or DICE']);
    expect(problemsOf({ is: 'armor.stops', wears: 'through' })).toEqual(['damage, armor, wears: Only a COUNT can wear down, as it has a number left']);
    expect(problemsOf({ ...PLATE, wears: 'often' })).toEqual(['damage, armor, wears: through, crit, or nothing for never']);
    expect(problemsOf({ soak: 'armor.stops' })).toEqual(['damage, armor, soak: STOPS is not a COUNT, so it has no number to run out']);
    expect(problemsOf({ soak: 'shield.gone' })).toEqual(['damage, armor, soak: shield.gone: no column of an item type is called that']);
    expect(problemsOf({ soak: '' })).toEqual(['damage, armor, soak: Pick what soaks first']);
    expect(problemsOf({ is: 'shield.left', soak: 'shield.left' })).toEqual(['damage, armor, soak: The same column can\'t both soak and come off each hit']);
    expect(problemsOf({ ...PLATE, not: ['gone'] })).toEqual(['damage, armor, not: gone is not one of this system\'s damage types']);
    expect(problemsOf({ ...PLATE, not: ['fire', 'fire'] })).toEqual(['damage, armor, not: Each damage type once']);
    expect(problemsOf({ ...PLATE, not: 'fire' })).toEqual(['damage, armor, not: Must be a list of damage types']);
    expect(problemsOf({ ...PLATE, by: 0 })).toEqual(['damage, armor, by: A whole number from 1 to 99']);
    expect(problemsOf({ ...PLATE, least: -1 })).toEqual(['damage, armor, least: A whole number from 0 to 999']);
    expect(problemsOf({ ...PLATE, several: 'all' })).toEqual(['damage, armor, several: best, or nothing to add them up']);
    expect(problemsOf({ ...PLATE, order: 'first' })).toEqual(['damage, armor, order: resist, or nothing for armor first']);
    expect(problemsOf({ ...PLATE, extra: 1 })).toEqual(['damage, armor, extra: Not part of armor']);
  });

  it('is an item\'s own to halve or ignore, and nothing else', () => {
    const at = (armor_counts) => { const s = SYSTEM(PLATE); s.items.list[0].armor_counts = armor_counts; return checkDefinition(s).problems.map((p) => p.message); };
    expect(at('half')).toEqual([]);
    expect(at('none')).toEqual([]);
    expect(at('full')).toEqual(['half, none, or nothing for in full']);
    expect(armorCountsOf(SYSTEM(PLATE), { armor_counts: 'half' })).toBe('half');
    // Nothing comes off, so there is nothing to halve.
    expect(armorCountsOf(SYSTEM({ soak: 'shield.left' }), { armor_counts: 'half' })).toBeNull();
    expect(armorCountsOf(SYSTEM(null), { armor_counts: 'half' })).toBeNull();
  });

  it('has no say in a game with no combat', () => {
    expect(armorRuleOf(SYSTEM(PLATE, { parts: { combat: { on: false } } }))).toBeNull();
  });
});

describe('what comes off a hit', () => {
  it('is what is left of a COUNT, which goes down by itself when any gets through', () => {
    const { words, after, system } = hit(PLATE, WEARING('vest'), 18);
    expect(words).toBe('TROLL · ARMOR STOPS 11 · TAKES 7 OF 18 · PLATE WEARS DOWN 11 → 10');
    expect(left(system, after)).toEqual({ off: { label: 'PLATE', now: 10, most: 11, text: '10 OF 11' } });
    // Stopped whole, nothing gets through, so nothing wears.
    const stopped = hit(PLATE, WEARING('vest'), 11);
    expect(stopped.words).toBe('TROLL · ARMOR STOPS 11 · TAKES 0 OF 11');
    expect(left(system, stopped.after).off.now).toBe(11);
    expect(hit({ ...PLATE, by: 3 }, WEARING('vest'), 18).words).toContain('PLATE WEARS DOWN 11 → 8');
    expect(hit({ ...PLATE, wears: undefined }, WEARING('vest'), 18).words).toBe('TROLL · ARMOR STOPS 11 · TAKES 7 OF 18');
  });

  it('wears down on a critical where that is what wears it, whether or not any got through', () => {
    const crit = { ...PLATE, wears: 'crit' };
    expect(hit(crit, WEARING('vest'), 18).words).toBe('TROLL · ARMOR STOPS 11 · TAKES 7 OF 18');
    expect(hit(crit, WEARING('vest'), 18, { critical: true }).words).toBe('TROLL · ARMOR STOPS 11 · TAKES 7 OF 18 · PLATE WEARS DOWN 11 → 10');
    expect(hit(crit, WEARING('vest'), 5, { critical: true }).words).toBe('TROLL · ARMOR STOPS 5 (UP TO 11) · TAKES 0 OF 5 · PLATE WEARS DOWN 11 → 10');
  });

  it('never goes below none, and one worn out stops nothing and says nothing', () => {
    const data = { ...WEARING('vest'), inventory: JSON.stringify([line('Vest', { counts: { plate: 1 } })]) };
    const { words, after, system } = hit({ ...PLATE, by: 3 }, data, 18);
    expect(words).toBe('TROLL · ARMOR STOPS 1 · TAKES 17 OF 18 · PLATE WEARS DOWN 1 → 0');
    expect(hit(PLATE, after, 18).words).toBe('TROLL · TAKES 18');
    // It still shows, at none, as it can come back.
    expect(left(system, after)).toEqual({ off: { label: 'PLATE', now: 0, most: 11, text: '0 OF 11' } });
  });

  it('is a NUMBER, DICE rolled for each hit, or a stat or formula with nothing worn', () => {
    expect(hit({ is: 'armor.stops' }, WEARING('vest'), 10).words).toBe('TROLL · ARMOR STOPS 4 · TAKES 6 OF 10');
    expect(hit({ is: 'armor.die' }, WEARING('vest'), 10).words).toBe('TROLL · ARMOR STOPS 3 (1d6 [3]) · TAKES 7 OF 10');
    expect(hit({ is: 'armor.die' }, WEARING('vest'), 10, { rng: () => 0.99 }).words).toBe('TROLL · ARMOR STOPS 6 (1d6 [6]) · TAKES 4 OF 10');
    expect(hit({ is: 'tough' }, { tough: 4 }, 10).words).toBe('TROLL · ARMOR STOPS 4 · TAKES 6 OF 10');
    expect(hit({ is: 'grit' }, { tough: 4, grit: 5 }, 10).words).toBe('TROLL · ARMOR STOPS 5 · TAKES 5 OF 10');
    expect(hit({ is: 'tough' }, { tough: 0 }, 10).words).toBe('TROLL · TAKES 10');
  });

  it('counts only what is worn, or installed, or works while carried', () => {
    expect(hit(PLATE, WEARING(), 18).words).toBe('TROLL · TAKES 18');
    const stashed = { ...WEARING('vest'), inventory: JSON.stringify([line('Vest', { carry: 'stashed' })]) };
    expect(hit(PLATE, stashed, 18).words).toBe('TROLL · TAKES 18');
    const system = SYSTEM(PLATE);
    system.items.list[2].needs = 'carried';
    expect(guardOf(system, WEARING()).off).toBe(11);
    // Not another type's, nor one written by hand.
    expect(hit(PLATE, WEARING('panel'), 18).words).toBe('TROLL · TAKES 18');
    expect(hit(PLATE, { inventory: JSON.stringify([line('Plank', { type: 'armor', values: { plate: 9 } })]) }, 18).words).toBe('TROLL · TAKES 18');
  });

  it('two of the same in the pack are one worn, and count once', () => {
    const two = { ...WEARING('vest'), inventory: JSON.stringify([line('Vest'), line('Vest')]) };
    expect(hit({ is: 'armor.plate', wears: 'through' }, two, 18).words).toBe('TROLL · ARMOR STOPS 11 · TAKES 7 OF 18 · PLATE WEARS DOWN 11 → 10');
  });

  it('DICE rolled for a hit already are not rolled again; a NUMBER never wears down, whatever the rule kept says', () => {
    expect(guardOf(SYSTEM({ is: 'armor.die' }), WEARING('vest'), { rolls: { vest: 6 }, rng: () => 0 })).toMatchObject({ off: 6, rolls: { vest: 6 } });
    expect(armorRuleOf(SYSTEM({ is: 'armor.stops', wears: 'through' })).wears).toBeNull();
  });

  it('is several added up, each worn down and named, or the best one alone', () => {
    const both = hit({ ...PLATE, several: undefined }, WEARING('vest', 'coat'), 18);
    expect(both.words).toBe('TROLL · ARMOR STOPS 16 · TAKES 2 OF 18 · VEST PLATE WEARS DOWN 11 → 10 · COAT PLATE WEARS DOWN 5 → 4');
    expect(left(both.system, both.after).off).toEqual({ label: 'PLATE', now: 14, most: 16, text: '14 OF 16' });
    const best = hit(PLATE, WEARING('vest', 'coat'), 18);
    expect(best.words).toBe('TROLL · ARMOR STOPS 11 · TAKES 7 OF 18 · PLATE WEARS DOWN 11 → 10');
    expect(left(best.system, best.after).off.text).toBe('10 OF 11');
    // The best DICE is what could roll highest, not what did.
    expect(hit({ is: 'armor.die', several: 'best' }, WEARING('vest', 'coat'), 10, { rng: () => 0 }).words).toBe('TROLL · ARMOR STOPS 1 (1d10 [1]) · TAKES 9 OF 10');
    expect(hit({ is: 'armor.die' }, WEARING('vest', 'coat'), 10, { rng: () => 0 }).words).toBe('TROLL · ARMOR STOPS 2 (1d6 + 1d10 [2]) · TAKES 8 OF 10');
  });
});

describe('against a hit of several kinds, and resistances', () => {
  const FIRE = { value: 10, type: 'fire', label: 'FIRE' };

  it('counts once, off the first kind and then the next', () => {
    const { taken, words } = hit(PLATE, WEARING('vest'), [{ value: 8 }, FIRE]);
    expect(taken.parts.map((p) => p.taken)).toEqual([0, 7]);
    expect(words).toBe('TROLL · ARMOR STOPS 11 · TAKES 7 OF 18 · PLATE WEARS DOWN 11 → 10');
  });

  it('does nothing against the kinds it is NOT AGAINST, and doesn\'t wear down for them', () => {
    const not = { ...PLATE, not: ['fire'] };
    expect(hit(not, WEARING('vest'), FIRE).words).toBe('TROLL · TAKES 10');
    expect(hit(not, WEARING('vest'), [FIRE, { value: 8 }]).words).toBe('TROLL · ARMOR STOPS 8 (UP TO 11) · TAKES 10 OF 18');
  });

  it('comes before resistances, or after them', () => {
    const big = { ...FIRE, value: 21 };
    expect(hit(PLATE, WEARING('vest'), big, { resist: 'fire' }).words).toBe('TROLL · ARMOR STOPS 11 · RESISTS FIRE: 10 → 5 · TAKES 5 OF 21 · PLATE WEARS DOWN 11 → 10');
    expect(hit({ ...PLATE, is: 'armor.stops', wears: undefined, order: 'resist' }, WEARING('vest'), big, { resist: 'fire' }).words).toBe('TROLL · RESISTS FIRE: 21 → 10 · ARMOR STOPS 4 · TAKES 6 OF 21');
    // Stopped before it met the resistance: that isn't said.
    expect(hit(PLATE, WEARING('vest'), FIRE, { resist: 'fire' }).words).toBe('TROLL · ARMOR STOPS 10 (UP TO 11) · TAKES 0 OF 10');
  });

  it('lets AT LEAST so much through, and never more than was rolled', () => {
    const least = { ...PLATE, least: 2 };
    expect(hit(least, WEARING('vest'), 6).words).toBe('TROLL · ARMOR STOPS 4 (UP TO 11, AT LEAST 2 GETS THROUGH) · TAKES 2 OF 6 · PLATE WEARS DOWN 11 → 10');
    expect(hit(least, WEARING('vest'), 1).words).toBe('TROLL · ARMOR STOPS 0 (UP TO 11, AT LEAST 2 GETS THROUGH) · TAKES 1 · PLATE WEARS DOWN 11 → 10');
  });

  it('is halved, rounded up, or ignored by a weapon that says so; ignored, it doesn\'t wear down', () => {
    expect(hit(PLATE, WEARING('vest'), 18, { counts: 'half' }).words).toBe('TROLL · ARMOR STOPS 6 (HALF OF 11) · TAKES 12 OF 18 · PLATE WEARS DOWN 11 → 10');
    expect(hit(PLATE, WEARING('vest'), 18, { counts: 'none' }).words).toBe('TROLL · IGNORES ARMOR · TAKES 18');
    // Nothing on them: nothing to ignore.
    expect(hit(PLATE, WEARING(), 18, { counts: 'none' }).words).toBe('TROLL · TAKES 18');
  });

  it('is said and not taken with WORK IT OUT off, and uses nothing up', () => {
    const { words, after, system } = hit({ ...PLATE, soak: 'shield.left' }, WEARING('vest', 'panel'), 18, { workOut: false });
    expect(words).toBe('TROLL · SOAK COULD STOP 15 (TAKEN AS ROLLED) · ARMOR COULD STOP 11 (TAKEN AS ROLLED) · TAKES 18');
    expect(left(system, after)).toEqual({ soak: { label: 'SOAK', now: 15, most: 15 }, off: { label: 'PLATE', now: 11, most: 11, text: '11 OF 11' } });
  });
});

describe('what soaks first', () => {
  const BOTH = { ...PLATE, soak: 'shield.left' };

  it('takes the whole hit until it runs out, then armor, then resistances', () => {
    const { words, after, system } = hit(BOTH, WEARING('vest', 'panel'), 28);
    expect(words).toBe('TROLL · SOAK STOPS 15: 15 → 0 · ARMOR STOPS 11 · TAKES 2 OF 28 · PLATE WEARS DOWN 11 → 10');
    expect(left(system, after)).toEqual({ soak: { label: 'SOAK', now: 0, most: 15 }, off: { label: 'PLATE', now: 10, most: 11, text: '10 OF 11' } });
    expect(hit(BOTH, after, 18).words).toBe('TROLL · ARMOR STOPS 10 · TAKES 8 OF 18 · PLATE WEARS DOWN 10 → 9');
  });

  it('is out of the way once it has run out: nothing stands before the next hit', () => {
    const used = hit({ soak: 'shield.left' }, WEARING('panel'), 18);
    expect(guardOf(used.system, used.after)).toBeNull();
  });

  it('takes a small hit whole, whatever its kind, and armor never meets it', () => {
    const { words, after, system } = hit({ ...BOTH, not: ['fire'] }, WEARING('vest', 'panel'), { value: 6, type: 'fire', label: 'FIRE' });
    expect(words).toBe('TROLL · SOAK STOPS 6: 15 → 9 · TAKES 0 OF 6');
    expect(left(system, after).soak.now).toBe(9);
    // Alone, with nothing off each hit; and not touched by a weapon that ignores armor.
    expect(hit({ soak: 'shield.left' }, WEARING('panel'), 18, { counts: 'none' }).words).toBe('TROLL · SOAK STOPS 15: 15 → 0 · TAKES 3 OF 18');
  });
});

describe('who is told', () => {
  const FIRE = { value: 21, type: 'fire', label: 'FIRE' };
  const known = { fire: { kind: 'resist' } };

  it('is nobody but the GM about an NPC\'s until it is revealed, its resistances\' numbers with it', () => {
    const { taken } = hit(PLATE, WEARING('vest'), FIRE, { resist: 'fire' });
    const hidden = seenBy(taken, known);
    expect(takenWords('Troll', hidden.taken, { total: hidden.total })).toBe('TROLL');
    expect(hidden.taken.spend).toBeUndefined();
    const shown = seenBy(taken, known, true);
    expect(takenWords('Troll', shown.taken, { total: shown.total })).toBe('TROLL · ARMOR STOPS 11 · RESISTS FIRE: 10 → 5 · TAKES 5 OF 21 · PLATE WEARS DOWN 11 → 10');
    // Armor that did nothing keeps nothing from them.
    expect(seenBy(hit({ ...PLATE, not: ['fire'] }, WEARING('vest'), FIRE, { resist: 'fire' }).taken, known).total).toBe(true);
  });

  it('is everybody about their own: with their resistances, an NPC\'s only once revealed', () => {
    const system = SYSTEM(PLATE);
    const off = { off: { label: 'PLATE', now: 11, most: 11, text: '11 OF 11' } };
    const shown = (look, data = WEARING('vest')) => resistancesShown(system, data, [], look === 'full' ? null : 'kes', { look, npc: true }).armor;
    expect(shown('full')).toEqual(off);
    expect(shown('watch')).toEqual(off);
    expect(shown('revealed')).toBeUndefined();
    expect(shown('revealed', { ...WEARING('vest'), _revealed: ['_armor'] })).toEqual(off);
    expect(revealedProblem(system, ['_armor', 'fire'])).toBeNull();
    expect(resistancesShown(SYSTEM(null), WEARING('vest'), [], null).armor).toBeUndefined();
    // A NUMBER, DICE and a stat say what they are.
    const said = (armor) => armorShown(SYSTEM(armor), WEARING('vest', 'coat')).off;
    expect(said({ is: 'armor.stops' })).toEqual({ label: 'STOPS', text: '6' });
    expect(said({ is: 'armor.die' })).toEqual({ label: 'TAKES OFF', text: '1d6 + 1d10' });
    expect(said({ is: 'tough' })).toEqual({ label: 'TOUGHNESS', text: '4' });
    expect(armorShown(SYSTEM(PLATE), WEARING())).toBeNull();
  });
});
