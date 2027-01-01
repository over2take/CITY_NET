import type { HitAgain, TriedMade, TriedStruck, TriedTier } from './systemsApi';
import type { ArmorShown } from './armorTakes';
import type { Resistance } from './resistances';

// TRY IT's NPC as a target (8t5a; approved mockup docs/mockups/try-it-catch-up.html, 2026-12-02): AN NPC TO FIGHT's tier made
// into something to hit, and ATTACK IT, as the map's attack takes its rolls (backend sockets/index.js settleAttack): the sheet's
// next roll (a ROLL, or a gear line's HIT) against its DEFENSE, HIT or MISS; a HIT waits for the character's next
// DAMAGE, worked out through the NPC's resistances on the server (the try route's 'strike') and taken off its HP. Pure, so the
// page only draws it.

/** A hit kept on the NPC under APPLY DAMAGE's CONFIRM (8t5b), until APPLY or DISMISS: what it takes, of what, from what, in its words. */
export interface WaitingHit { taken: number; rolled: number; from: string; what: string; row: string; /** Where armor stood in its way: worked out again when applied. */ again?: HitAgain }
/**
 * The NPC to fight as a target: its name, HP left of its most, DEFENSE, the resistances given it by hand, and the hits waiting on it
 * (8t5b).
 */
export interface TryTarget { name: string; current: number; max: number; defense: number; hand: Resistance[]; waiting: WaitingHit[];
  /** The conditions given it that make a hit on it critical (2026-12-29), by id. */ on?: string[];
  /** Its sheet and what its armor stops, as its hits left them (2026-12-29). */ sheet?: Record<string, unknown>; armor?: ArmorShown | null }
/** Where a kept hit waits, as the try route says it (backend trySheet.js TRY_WAITING). */
export const TRY_WAITING = 'WAITING: APPLY OR DISMISS';
/** The most hits kept waiting on it, the oldest let go past it. */
export const MOST_WAITING = 10;
/** Where ATTACK IT stands: waiting for the to-hit, then (a HIT, or a CRITICAL one) for the damage. */
export type AttackStage = 'aim' | 'hit' | 'critical';

/** What the panel says while it waits. */
export const ATTACK_WORDS: Record<AttackStage, string> = {
  aim: 'ROLL THE ATTACK: THE SHEET\'S NEXT ROLL',
  hit: 'HIT: ROLL ITS DAMAGE FROM ACTIONS',
  critical: 'CRITICAL: ROLL ITS DAMAGE FROM ACTIONS',
};

const whole = (b: TriedTier['hp']): number => {
  const n = 'value' in b ? Number(b.value) : NaN;
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
};

/** A tier made (TRY IT's MAKE AN NPC) as a target: full HP, its DEFENSE, no resistances yet; `name` its tier's. */
export const targetOf = (name: string, npc: TriedTier): TryTarget => {
  const hp = whole(npc.hp);
  return { name: name.trim() || 'THE NPC', current: hp, max: hp, defense: whole(npc.defense), hand: [], waiting: [], ...(npc.sheet ? { sheet: npc.sheet, armor: npc.armor ?? null } : {}) };
};

/** What a roll is sent with while ATTACK IT waits: the DEFENSE its to-hit is against, or that its DAMAGE follows a critical. */
export const aimedWith = (stage: AttackStage | null, target: TryTarget | null): Record<string, unknown> =>
  (!target ? {} : stage === 'aim' ? { against: target.defense, ...(target.on?.length ? { against_on: target.on } : {}) } : stage === 'critical' ? { critical: true } : {});

/**
 * A roll made on the sheet, taken by ATTACK IT where it waits for one: the to-hit (a ROLL or a gear line's HIT) against the
 * target's DEFENSE, said as the map says it; a HIT then waits for a DAMAGE, whose parts are to `strike` the target. Any other
 * roll leaves it waiting. `who` the character, as the log names it.
 */
export const attackAfter = (stage: AttackStage | null, made: TriedMade, target: TryTarget, who: string): { stage: AttackStage | null; line?: string; strike?: { value: number; type?: string }[]; what?: string } => {
  if (stage === 'aim' && (made.kind === 'roll' || made.kind === 'hit')) {
    const { hit, critical, because, by, own }: NonNullable<TriedMade['verdict']> = made.verdict ?? { hit: made.total >= target.defense, critical: false, because: null };
    const verdict = `${critical ? 'CRITICAL' : hit ? 'HIT' : 'MISS'}${because ? ` · ${because}` : ''}${by ? ` · ${by}` : ''}`;
    return { stage: critical ? 'critical' : hit ? 'hit' : null, line: `${who.toUpperCase()} → ${target.name.toUpperCase()} · ${made.total}${own ? '' : ` VS DEFENSE ${target.defense}`} · ${verdict}` };
  }
  // A spell with no HIT (2026-12-16): its DAMAGE goes to who was aimed at, as at the table.
  if ((stage === 'hit' || stage === 'critical' || (stage === 'aim' && made.aimed)) && made.kind === 'damage') return { stage: null, strike: made.parts?.length ? made.parts : [{ value: made.total }], what: made.what || 'DAMAGE' };
  return { stage };
};

/** A hit's words without its target's name or where it waits, as its row says them (backend tokens/waitingHits.js rowWords). */
export const rowWords = (name: string, words: string): string => {
  const head = `${name.toUpperCase()} · `;
  const said = words.startsWith(head) ? words.slice(head.length) : words;
  return said.split(' · ').filter((w) => w !== TRY_WAITING).join(' · ');
};

/**
 * A hit's DAMAGE worked out on the NPC (8t5b), as APPLY DAMAGE says: AUTO taken off its HP, CONFIRM kept waiting on it, OFF only
 * said. `from` who made it and with what, for an APPLY's words.
 */
export const afterStrike = (target: TryTarget, struck: TriedStruck, from: { who: string; what: string }): TryTarget => {
  if (struck.apply === 'auto') return struckTarget(wornAfter(target, struck), struck.taken);
  if (struck.apply !== 'confirm') return target;
  // The server's taken is whole and never below none (backend damageTaken.js); struckTarget holds it so again when applied.
  const hit = { taken: struck.taken, rolled: struck.rolled, from: from.who, what: from.what, row: rowWords(target.name, struck.words), ...(struck.again ? { again: struck.again } : {}) };
  return { ...target, waiting: [...target.waiting, hit].slice(-MOST_WAITING) };
};

/** What a hit taken used up, as the log says it after what it took: "SHIELD STOPS 15: 15 → 0", "PLATE WEARS DOWN 11 → 10". */
const usedWords = (words = ''): string => words.split(' · ').filter((w) => / \d+ → \d+$/.test(w)).map((w) => ` · ${w}`).join('');
/** The target's armor as a hit taken left it. */
const wornAfter = (target: TryTarget, struck: TriedStruck): TryTarget => (struck.sheet ? { ...target, sheet: struck.sheet, armor: struck.armor ?? null } : target);

/** APPLY on a waiting hit, by the GM, as the table says it: taken off, and the log's line. `now` it worked out again, where armor stood in its way. */
export const applyWaiting = (target: TryTarget, index: number, now?: TriedStruck): { target: TryTarget; line: string } | null => {
  const kept = target.waiting[index];
  if (!kept) return null;
  const hit = { ...kept, ...(now ? { taken: now.taken } : {}) };
  const name = target.name.toUpperCase();
  const took = `${name} TAKES ${hit.taken}${hit.taken !== hit.rolled ? ` OF ${hit.rolled}` : ''}`;
  const rest = { ...target, waiting: target.waiting.filter((_, i) => i !== index) };
  return { target: struckTarget(now ? wornAfter(rest, now) : rest, hit.taken), line: `APPLIED BY GM · ${took}${usedWords(now?.words)} (from ${hit.from.toUpperCase()} · ${hit.what})` };
};

/** DISMISS on a waiting hit, by the GM, as the table says it: let go, nothing taken. */
export const dismissWaiting = (target: TryTarget, index: number): { target: TryTarget; line: string } | null => {
  const hit = target.waiting[index];
  if (!hit) return null;
  return { target: { ...target, waiting: target.waiting.filter((_, i) => i !== index) }, line: `DISMISSED BY GM · ${hit.what} on ${target.name.toUpperCase()}` };
};

/**
 * IT HITS BACK's TO HIT to start (8t5c; the mockup: "TO HIT starts from a value the tier has called Attack, if it has one"): the
 * NPC's value of a field called Attack, whole; 0 where it has none.
 */
export const attackBonusOf = (npc: TriedTier, fields: { id: string; label: string }[]): number => {
  const f = fields.find((x) => x.id.toLowerCase() === 'attack' || x.label.trim().toLowerCase() === 'attack');
  const box = f ? npc.values[f.id] : undefined;
  const n = box && 'value' in box ? Number(box.value) : NaN;
  return Number.isFinite(n) ? Math.round(n) : 0;
};

/** A hit back kept on the character under CONFIRM (8t5c), as one is kept on the NPC: `who` its name, `from` the NPC's. */
export const withWaitingBack = (list: WaitingHit[], back: TriedStruck, who: string, from: string): WaitingHit[] =>
  [...list, { taken: back.taken, rolled: back.rolled, from, what: 'ATTACK', row: rowWords(who, back.words), ...(back.again ? { again: back.again } : {}) }].slice(-MOST_WAITING);

/** APPLY or DISMISS on a hit kept on the character (8t5c): what it takes (none, dismissed) and the log's line, as the table says it. */
export const settleBack = (list: WaitingHit[], index: number, who: string, apply: boolean, now?: { taken: number; words: string }): { list: WaitingHit[]; taken: number; line: string } | null => {
  const kept = list[index];
  if (!kept) return null;
  const hit = { ...kept, ...(now ? { taken: now.taken } : {}) };
  const rest = list.filter((_, i) => i !== index);
  const name = who.toUpperCase();
  if (!apply) return { list: rest, taken: 0, line: `DISMISSED BY GM · ${hit.what} on ${name}` };
  const took = `${name} TAKES ${hit.taken}${hit.taken !== hit.rolled ? ` OF ${hit.rolled}` : ''}`;
  return { list: rest, taken: hit.taken, line: `APPLIED BY GM · ${took}${usedWords(now?.words)} (from ${hit.from.toUpperCase()} · ${hit.what})` };
};

/** The target after a hit took `taken` off it: never below 0. */
export const struckTarget = (target: TryTarget, taken: number): TryTarget => ({ ...target, current: Math.max(0, target.current - Math.max(0, Math.round(taken))) });
