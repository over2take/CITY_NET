import { describe, it, expect } from 'vitest';
import { targetOf, attackAfter, struckTarget, ATTACK_WORDS, type TryTarget } from '../tryTarget';

/**
 * TRY IT's NPC as a target (8t5a; approved mockup try-it-catch-up): a tier made into something to hit, and ATTACK IT taking the
 * sheet's rolls as the map's attack takes them, a to-hit against its DEFENSE, then a HIT's DAMAGE.
 */

const BRUTE: TryTarget = { name: 'Brute', current: 18, max: 18, defense: 11, hand: [] };

describe('the NPC as a target', () => {
  it('made from a tier: full HP, its DEFENSE, no resistances; a box it couldn\'t roll is 0', () => {
    expect(targetOf('Brute', { level: 3, hp: { value: 18, dice: [] }, defense: { value: 11, dice: [] }, values: {} }))
      .toEqual({ name: 'Brute', current: 18, max: 18, defense: 11, hand: [] });
    expect(targetOf(' ', { level: 1, hp: { error: 'x' }, defense: { blank: true }, values: {} })).toEqual({ name: 'THE NPC', current: 0, max: 0, defense: 0, hand: [] });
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
    expect(attackAfter('hit', { kind: 'damage', total: 7, parts: [{ value: 5, type: 'slashing' }, { value: 2 }] }, BRUTE, 'Kes'))
      .toEqual({ stage: null, strike: [{ value: 5, type: 'slashing' }, { value: 2 }] });
    expect(attackAfter('hit', { kind: 'damage', total: 7 }, BRUTE, 'Kes')).toEqual({ stage: null, strike: [{ value: 7 }] });
    expect(attackAfter('hit', { kind: 'damage', total: 7, parts: [] }, BRUTE, 'Kes')).toEqual({ stage: null, strike: [{ value: 7 }] });
    expect(attackAfter('hit', { kind: 'roll', total: 20 }, BRUTE, 'Kes')).toEqual({ stage: 'hit' });
    expect(attackAfter(null, { kind: 'roll', total: 20 }, BRUTE, 'Kes')).toEqual({ stage: null });
  });

  it('says what it waits for', () => {
    expect(ATTACK_WORDS).toEqual({ aim: 'ROLL THE ATTACK: THE SHEET\'S NEXT ROLL', hit: 'HIT: ROLL ITS DAMAGE FROM THE GEAR' });
  });
});
