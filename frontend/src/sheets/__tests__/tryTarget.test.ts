import { describe, it, expect } from 'vitest';
import { targetOf, aimedWith, attackAfter, struckTarget, afterStrike, applyWaiting, dismissWaiting, rowWords, attackBonusOf, withWaitingBack, settleBack, ATTACK_WORDS, TRY_WAITING, MOST_WAITING, type TryTarget } from '../tryTarget';

/**
 * TRY IT's NPC as a target (8t5a; approved mockup try-it-catch-up): a tier made into something to hit, and ATTACK IT taking the
 * sheet's rolls as the map's attack takes them, a to-hit against its DEFENSE, then a HIT's DAMAGE.
 */

const BRUTE: TryTarget = { name: 'Brute', current: 18, max: 18, defense: 11, hand: [], waiting: [] };

describe('the NPC as a target', () => {
  it('made from a tier: full HP, its DEFENSE, no resistances; a box it couldn\'t roll is 0', () => {
    expect(targetOf('Brute', { level: 3, hp: { value: 18, dice: [] }, defense: { value: 11, dice: [] }, values: {} }))
      .toEqual({ name: 'Brute', current: 18, max: 18, defense: 11, hand: [], waiting: [] });
    expect(targetOf(' ', { level: 1, hp: { error: 'x' }, defense: { blank: true }, values: {} })).toEqual({ name: 'THE NPC', current: 0, max: 0, defense: 0, hand: [], waiting: [] });
    expect(targetOf('Brute', { level: 1, hp: { value: '7.6', dice: [] }, defense: { value: -2, dice: [] }, values: {} })).toMatchObject({ current: 8, max: 8, defense: 0 });
  });

  it('struck: what it took off, never below 0, nothing for nothing', () => {
    expect(struckTarget(BRUTE, 5).current).toBe(13);
    expect(struckTarget(BRUTE, 40).current).toBe(0);
    expect(struckTarget(BRUTE, -3).current).toBe(18);
    expect(struckTarget(BRUTE, 2.6)).toEqual({ ...BRUTE, current: 15 });
  });
});

describe('ATTACK IT', () => {
  it('waiting for the attack: a ROLL or a gear line\'s HIT against its DEFENSE, HIT waiting for the damage, MISS letting go', () => {
    expect(attackAfter('aim', { kind: 'roll', total: 11 }, BRUTE, 'Kes')).toEqual({ stage: 'hit', line: 'KES → BRUTE · 11 VS DEFENSE 11 · HIT' });
    expect(attackAfter('aim', { kind: 'hit', total: 10 }, BRUTE, 'Kes')).toEqual({ stage: null, line: 'KES → BRUTE · 10 VS DEFENSE 11 · MISS' });
    // A DAMAGE or other dice before the attack: it waits on.
    expect(attackAfter('aim', { kind: 'damage', total: 9, parts: [{ value: 9 }] }, BRUTE, 'Kes')).toEqual({ stage: 'aim' });
    expect(attackAfter('aim', { kind: 'dice', total: 30 }, BRUTE, 'Kes')).toEqual({ stage: 'aim' });
  });

  it('a HIT: the next DAMAGE strikes with its parts (its total where it has none); a ROLL meanwhile is no damage', () => {
    expect(attackAfter('hit', { kind: 'damage', total: 7, what: 'Sword', parts: [{ value: 5, type: 'slashing' }, { value: 2 }] }, BRUTE, 'Kes'))
      .toEqual({ stage: null, strike: [{ value: 5, type: 'slashing' }, { value: 2 }], what: 'Sword' });
    expect(attackAfter('hit', { kind: 'damage', total: 7 }, BRUTE, 'Kes')).toEqual({ stage: null, strike: [{ value: 7 }], what: 'DAMAGE' });
    expect(attackAfter('hit', { kind: 'damage', total: 7, parts: [] }, BRUTE, 'Kes')).toEqual({ stage: null, strike: [{ value: 7 }], what: 'DAMAGE' });
    expect(attackAfter('hit', { kind: 'roll', total: 20 }, BRUTE, 'Kes')).toEqual({ stage: 'hit' });
    expect(attackAfter(null, { kind: 'roll', total: 20 }, BRUTE, 'Kes')).toEqual({ stage: null });
  });

  it('as the server judged it (criticals.js), over the total: CRITICAL waiting as one, the face that decided it said', () => {
    const made = (total: number, verdict: { hit: boolean; critical: boolean; because: string | null }) => attackAfter('aim', { kind: 'hit', total, verdict }, BRUTE, 'Kes');
    expect(made(25, { hit: true, critical: true, because: null })).toEqual({ stage: 'critical', line: 'KES → BRUTE · 25 VS DEFENSE 11 · CRITICAL' });
    expect(made(3, { hit: true, critical: false, because: 'HIGHEST FACE' })).toEqual({ stage: 'hit', line: 'KES → BRUTE · 3 VS DEFENSE 11 · HIT · HIGHEST FACE' });
    expect(made(25, { hit: false, critical: false, because: 'LOWEST FACE' })).toEqual({ stage: null, line: 'KES → BRUTE · 25 VS DEFENSE 11 · MISS · LOWEST FACE' });
    // And its condition's, where that made it one.
    expect(attackAfter('aim', { kind: 'hit', total: 25, verdict: { hit: true, critical: true, because: null, by: 'HELD' } }, BRUTE, 'Kes').line).toBe('KES → BRUTE · 25 VS DEFENSE 11 · CRITICAL · HELD');
    expect(attackAfter('critical', { kind: 'damage', total: 7 }, BRUTE, 'Kes')).toEqual({ stage: null, strike: [{ value: 7 }], what: 'DAMAGE' });
    expect(attackAfter('critical', { kind: 'roll', total: 7 }, BRUTE, 'Kes')).toEqual({ stage: 'critical' });
  });

  it('what each roll is sent with: the DEFENSE while it aims, that it was critical after, else nothing', () => {
    expect([aimedWith('aim', BRUTE), aimedWith('critical', BRUTE), aimedWith('hit', BRUTE), aimedWith(null, BRUTE), aimedWith('aim', null)]).toEqual([{ against: 11 }, { critical: true }, {}, {}, {}]);
    expect([aimedWith('aim', { ...BRUTE, on: ['held'] }), aimedWith('aim', { ...BRUTE, on: [] })]).toEqual([{ against: 11, against_on: ['held'] }, { against: 11 }]);
  });

  it('says what it waits for', () => {
    expect(ATTACK_WORDS).toEqual({ aim: 'ROLL THE ATTACK: THE SHEET\'S NEXT ROLL', hit: 'HIT: ROLL ITS DAMAGE FROM ACTIONS', critical: 'CRITICAL: ROLL ITS DAMAGE FROM ACTIONS' });
  });
});

describe('APPLY DAMAGE (8t5b)', () => {
  const from = { who: 'Kes', what: 'Sword' };
  const struck = (apply: 'auto' | 'confirm' | 'off', taken = 5) => ({ rolled: 10, taken, apply, words: apply === 'confirm' ? `BRUTE · RESISTS SLASHING: 10 → 5 · ${TRY_WAITING} · WOULD TAKE 5 OF 10` : 'BRUTE · TAKES 5 OF 10' });

  it('AUTO taken off; OFF only said; CONFIRM kept waiting in its row\'s words', () => {
    expect(afterStrike(BRUTE, struck('auto'), from).current).toBe(13);
    expect(afterStrike(BRUTE, struck('off'), from)).toBe(BRUTE);
    const kept = afterStrike(BRUTE, struck('confirm'), from);
    expect(kept.current).toBe(18);
    expect(kept.waiting).toEqual([{ taken: 5, rolled: 10, from: 'Kes', what: 'Sword', row: 'RESISTS SLASHING: 10 → 5 · WOULD TAKE 5 OF 10' }]);
    expect(rowWords('Brute', 'OGRE · TAKES 3')).toBe('OGRE · TAKES 3');
  });

  it('APPLY: taken off, the table\'s words; DISMISS: let go; the rest kept, the most kept at once', () => {
    let t = afterStrike(BRUTE, struck('confirm'), from);
    t = afterStrike(t, struck('confirm', 4), { who: 'Kes', what: 'Club' });
    const applied = applyWaiting(t, 0)!;
    expect(applied.line).toBe('APPLIED BY GM · BRUTE TAKES 5 OF 10 (from KES · Sword)');
    expect(applied.target.current).toBe(13);
    expect(applied.target.waiting.map((h) => h.what)).toEqual(['Club']);
    const dismissed = dismissWaiting(applied.target, 0)!;
    expect(dismissed.line).toBe('DISMISSED BY GM · Club on BRUTE');
    expect(dismissed.target).toEqual({ ...applied.target, waiting: [] });
    expect(applyWaiting(BRUTE, 0)).toBeNull();
    expect(dismissWaiting(BRUTE, 3)).toBeNull();
    // All of it: no OF.
    expect(applyWaiting(afterStrike(BRUTE, { rolled: 6, taken: 6, apply: 'confirm', words: 'BRUTE · WOULD TAKE 6' }, from), 0)!.line).toBe('APPLIED BY GM · BRUTE TAKES 6 (from KES · Sword)');
    let full = BRUTE;
    for (let i = 0; i < MOST_WAITING + 2; i += 1) full = afterStrike(full, { ...struck('confirm'), taken: i }, from);
    expect(full.waiting).toHaveLength(MOST_WAITING);
    expect(full.waiting[0].taken).toBe(2);
  });
});

describe('IT HITS BACK (8t5c)', () => {
  const npc = (values: Record<string, unknown>) => ({ level: 3, hp: { value: 18, dice: [] }, defense: { value: 11, dice: [] }, values } as never);
  const fields = [{ id: 'might', label: 'Might' }, { id: 'atk', label: ' Attack ' }];

  it('its TO HIT from a value the tier calls Attack, by name or id, whole; 0 where it has none', () => {
    expect(attackBonusOf(npc({ atk: { value: 5.4, dice: [] } }), fields)).toBe(5);
    expect(attackBonusOf(npc({ attack: { value: -2, dice: [] } }), [{ id: 'attack', label: 'To hit' }])).toBe(-2);
    expect(attackBonusOf(npc({ atk: { blank: true } }), fields)).toBe(0);
    expect(attackBonusOf(npc({ atk: { value: 'x', dice: [] } }), fields)).toBe(0);
    expect(attackBonusOf(npc({ might: { value: 9, dice: [] } }), [{ id: 'might', label: 'Might' }])).toBe(0);
  });

  it('kept on the character under CONFIRM; APPLY says it and gives what it takes, DISMISS lets it go', () => {
    const back = { rolled: 7, taken: 3, apply: 'confirm' as const, words: `KES · RESISTS FIRE: 7 → 3 · ${TRY_WAITING} · WOULD TAKE 3 OF 7` };
    const list = withWaitingBack([], back, 'Kes', 'Brute');
    expect(list).toEqual([{ taken: 3, rolled: 7, from: 'Brute', what: 'ATTACK', row: 'RESISTS FIRE: 7 → 3 · WOULD TAKE 3 OF 7' }]);
    expect(settleBack(list, 0, 'Kes', true)).toEqual({ list: [], taken: 3, line: 'APPLIED BY GM · KES TAKES 3 OF 7 (from BRUTE · ATTACK)' });
    expect(settleBack(list, 0, 'Kes', false)).toEqual({ list: [], taken: 0, line: 'DISMISSED BY GM · ATTACK on KES' });
    expect(settleBack(withWaitingBack([], { ...back, taken: 7 }, 'Kes', 'Brute'), 0, 'Kes', true)!.line).toBe('APPLIED BY GM · KES TAKES 7 (from BRUTE · ATTACK)');
    expect(settleBack(list, 1, 'Kes', true)).toBeNull();
    let full: ReturnType<typeof withWaitingBack> = [];
    for (let i = 0; i < MOST_WAITING + 1; i += 1) full = withWaitingBack(full, { ...back, taken: i }, 'Kes', 'Brute');
    expect(full).toHaveLength(MOST_WAITING);
    expect(full[0].taken).toBe(1);
  });
});
