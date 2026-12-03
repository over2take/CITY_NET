import type { TriedMade, TriedTier } from './systemsApi';
import type { Resistance } from './resistances';

// TRY IT's NPC as a target (8t5a; approved mockup docs/mockups/try-it-catch-up.html, 2026-12-02): AN NPC TO FIGHT's tier made
// into something to hit, and ATTACK IT, as the map's attack takes its rolls (backend sockets/index.js settleAttack): the sheet's
// next roll (a ROLL, or a gear line's one-d20 HIT) against its DEFENSE, HIT or MISS; a HIT waits for the character's next
// DAMAGE, worked out through the NPC's resistances on the server (the try route's 'strike') and taken off its HP. Pure, so the
// page only draws it.

/** The NPC to fight as a target: its name, HP left of its most, DEFENSE, and the resistances given it by hand. */
export interface TryTarget { name: string; current: number; max: number; defense: number; hand: Resistance[] }
/** Where ATTACK IT stands: waiting for the to-hit, then (a HIT) for the damage. */
export type AttackStage = 'aim' | 'hit';

/** What the panel says while it waits. */
export const ATTACK_WORDS: Record<AttackStage, string> = {
  aim: 'ROLL THE ATTACK: THE SHEET\'S NEXT ROLL',
  hit: 'HIT: ROLL ITS DAMAGE FROM THE GEAR',
};

const whole = (b: TriedTier['hp']): number => {
  const n = 'value' in b ? Number(b.value) : NaN;
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
};

/** A tier made (TRY IT's MAKE AN NPC) as a target: full HP, its DEFENSE, no resistances yet; `name` its tier's. */
export const targetOf = (name: string, npc: TriedTier): TryTarget => {
  const hp = whole(npc.hp);
  return { name: name.trim() || 'THE NPC', current: hp, max: hp, defense: whole(npc.defense), hand: [] };
};

/**
 * A roll made on the sheet, taken by ATTACK IT where it waits for one: the to-hit (a ROLL or a gear line's HIT) against the
 * target's DEFENSE, said as the map says it; a HIT then waits for a DAMAGE, whose parts are to `strike` the target. Any other
 * roll leaves it waiting. `who` the character, as the log names it.
 */
export const attackAfter = (stage: AttackStage | null, made: TriedMade, target: TryTarget, who: string): { stage: AttackStage | null; line?: string; strike?: { value: number; type?: string }[] } => {
  if (stage === 'aim' && (made.kind === 'roll' || made.kind === 'hit')) {
    const hit = made.total >= target.defense;
    return { stage: hit ? 'hit' : null, line: `${who.toUpperCase()} → ${target.name.toUpperCase()} · ${made.total} VS DEFENSE ${target.defense} · ${hit ? 'HIT' : 'MISS'}` };
  }
  if (stage === 'hit' && made.kind === 'damage') return { stage: null, strike: made.parts?.length ? made.parts : [{ value: made.total }] };
  return { stage };
};

/** The target after a hit took `taken` off it: never below 0. */
export const struckTarget = (target: TryTarget, taken: number): TryTarget => ({ ...target, current: Math.max(0, target.current - Math.max(0, Math.round(taken))) });
