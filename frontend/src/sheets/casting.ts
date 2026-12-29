// Spells at the table, on the sheet (9d3c; approved mockup docs/mockups/spells-at-the-table.html, 2026-12-09). The casting
// pools come worked out on the sheet (backend choices.js poolsOf, under _worked.pools): each pool's slots or points, what
// is spent, and its refill. This reads them for the CASTING band, and works out which pools can pay for a spell, for the
// PAY WITH buttons CAST opens. The server checks it all again (casting.js castAction): this only offers what it would take.

import { WORKED_KEY } from './choicesShown';
import type { ItemShown, ItemsShown } from './gearItems';
import { isHitColumn, lineColumns } from './gearTypes';
import type { InventoryItem } from './inventory';
import { targetsSaid } from './castHigher';
import { partShown, type WorkedPart } from './gearWorked';

/** One level of a pool BY SPELL LEVEL, as worked out on the character. */
export interface PoolLevel { level: number; max: number; spent: number }
/** A pool's refill: which rests bring it back, and how much. */
export interface PoolRefill { rests: string[]; how: 'all' | 'half' | 'by'; by?: string }
/** One casting pool as the server worked it out (backend castingPools.js poolWorked). */
export interface PoolWorked {
  feature: string; name: string; shape: 'level' | 'one' | 'points'; refill: PoolRefill;
  levels?: PoolLevel[]; max?: number; spent?: number; at?: number;
  /** Its SPELL HIT as typed and SAVE DC worked out (9d6e1a), where the class says them; a DC it can't work out, null. */
  hit?: string; dc?: number | null;
  /** Its SPELL HIT on this character (9d6e3b): its dice and what is added, where it is a plain sum. */
  hit_worked?: Omit<WorkedPart, 'type'>;
  /** Whose it is (9d6e1b2): the class that gave it, by id and name; none for an item's. */
  class?: string; class_name?: string;
  /** A shared pool's (backend sharedSlots.js): each class's part of it, with its own HIT and DC. */
  members?: PoolSays[];
}
/** What a class's spells roll to hit and their saves are against, on a pool of its own or its part of a shared one. */
export interface PoolSays { hit?: string; dc?: number | null; hit_worked?: Omit<WorkedPart, 'type'>; class_name?: string }
/** What CAST asks the server (the castFromPool socket): the spell, and the pool and level paying (none for a cantrip). */
export interface CastAction { item: string; /** The feature casting it with no slot (2026-12-29). */ free?: string; feature?: string; level?: number; /** Nothing cast: its SAVE and DC only said in the log (2026-12-17). */ say?: 'save' }
/** The server's answer to a CAST: done, or why not. */
export type CastAnswer = { ok: true; /** How many levels above its own it was cast (9d6a2), for the DAMAGE after. */ above?: number } | { ok: false; error: string };

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const count = (v: unknown): number => (Number.isInteger(v) && (v as number) >= 0 ? v as number : 0);
const SHAPES = ['level', 'one', 'points'];

const saysOf = (p: Obj): PoolSays => {
  const w = p.hit_worked;
  return { ...(typeof p.hit === 'string' ? { hit: p.hit } : {}), ...(typeof p.dc === 'number' ? { dc: p.dc } : {}),
    ...(isObject(w) && Array.isArray(w.dice) && typeof w.add === 'number' ? { hit_worked: w as unknown as Omit<WorkedPart, 'type'> } : {}) };
};

/** The pools the last save worked out, those well formed enough to draw. */
export const poolsWorkedOn = (data: Obj | null | undefined): PoolWorked[] => {
  const w = isObject(data) && isObject(data[WORKED_KEY]) ? data[WORKED_KEY] as Obj : {};
  if (!Array.isArray(w.pools)) return [];
  return (w.pools as unknown[]).flatMap((p): PoolWorked[] => {
    if (!isObject(p) || typeof p.feature !== 'string' || typeof p.name !== 'string' || !SHAPES.includes(p.shape as string)) return [];
    const r = isObject(p.refill) ? p.refill : {};
    const refill: PoolRefill = {
      rests: Array.isArray(r.rests) ? r.rests.filter((x): x is string => typeof x === 'string') : [],
      how: r.how === 'half' || r.how === 'by' ? r.how : 'all',
      ...(r.how === 'by' && typeof r.by === 'string' ? { by: r.by } : {}),
    };
    const base = { feature: p.feature, name: p.name, shape: p.shape as PoolWorked['shape'], refill, ...saysOf(p),
      ...(Array.isArray(p.members) ? { members: p.members.filter(isObject).map((m) => ({ ...saysOf(m), ...(typeof m.class_name === 'string' ? { class_name: m.class_name } : {}) })) } : {}) };
    if (p.shape === 'level') {
      const levels = Array.isArray(p.levels) ? (p.levels as unknown[]).filter(isObject).map((l) => ({ level: count(l.level), max: count(l.max), spent: count(l.spent) })) : [];
      return [{ ...base, levels }];
    }
    return [{ ...base, max: count(p.max), spent: count(p.spent), ...(p.shape === 'one' ? { at: Math.max(1, count(p.at)) } : {}) }];
  });
};

/** A spell level as the sheet says it: CANTRIP, 1ST, 2ND, 3RD, 4TH, 11TH, 21ST. */
export const levelWord = (n: number): string => {
  if (n === 0) return 'CANTRIP';
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? 'TH' : ['TH', 'ST', 'ND', 'RD'][n % 10] || 'TH'}`;
};

/** The most a pool of points shows as pips: past it, numbers. */
export const MOST_PIPS = 12;

/** One part of a pool's line on the CASTING band: a level's slots, or the pool's own. */
export interface PoolPart { label: string; left: number; max: number; pips: boolean; spent: number; /** BY SPELL LEVEL: its level, for the server. */ level?: number }
/** A pool's line on the CASTING band: its name, its parts, and when it comes back. */
export interface PoolLine { feature: string; name: string; parts: PoolPart[]; refill: string; /** Its HIT and DC (9d6e3b): HIT +5 · DC 13, with the formula behind the HIT. */ says?: { text: string; title?: string } }

/** When a pool comes back, by its rests' names: LONG REST, HALF ON A SHORT OR LONG REST. Nothing where no rest refills it. */
export const refillWords = (refill: PoolRefill, rests: { id: string; name: string }[]): string => {
  const names = refill.rests.map((id) => rests.find((r) => r.id === id)?.name.trim().toUpperCase()).filter((n): n is string => !!n);
  if (!names.length) return '';
  const when = names.join(' OR ');
  if (refill.how === 'half') return `HALF ON ${when}`;
  if (refill.how === 'by') return `${(refill.by ?? 'SOME').toUpperCase()} ON ${when}`;
  return when;
};

/** A class's HIT and DC as the band says them: HIT +5 · DC 13, by the class's name on a shared pool. */
const saidBy = (p: PoolSays, named: boolean): string => {
  const says = [p.hit ? `HIT ${p.hit_worked ? partShown({ ...p.hit_worked, type: null }, true) : p.hit}` : '', typeof p.dc === 'number' ? `DC ${p.dc}` : ''].filter(Boolean).join(' · ');
  return says && named && p.class_name ? `${p.class_name.toUpperCase()} ${says}` : says;
};

/** The CASTING band's lines (the mockup's): SPELL SLOTS 1ST ●●●○ 2ND ●●○, PACT MAGIC ●○ at 1ST, MANA 7 OF 10. */
export const poolLines = (pools: PoolWorked[], rests: { id: string; name: string }[] = []): PoolLine[] => pools.map((p) => {
  const parts: PoolPart[] = p.shape === 'level'
    ? (p.levels ?? []).map((l) => ({ label: levelWord(l.level), left: l.max - l.spent, max: l.max, pips: true, spent: l.spent, level: l.level }))
    : [{ label: p.shape === 'one' ? `AT ${levelWord(p.at ?? 1)}` : '', left: (p.max ?? 0) - (p.spent ?? 0), max: p.max ?? 0, pips: p.shape === 'one' || (p.max ?? 0) <= MOST_PIPS, spent: p.spent ?? 0 }];
  const from: PoolSays[] = p.members ?? [p];
  const says = from.map((m) => saidBy(m, !!p.members)).filter(Boolean).join(' / ');
  const title = from.filter((m) => m.hit).map((m) => `${p.members && m.class_name ? `${m.class_name}, to hit` : 'To hit'}: ${m.hit}`).join('\n');
  return { feature: p.feature, name: p.name.toUpperCase(), parts, refill: refillWords(p.refill, rests),
    ...(says ? { says: { text: says, ...(title ? { title } : {}) } } : {}) };
});

/**
 * A pool's spent count set by hand (2026-12-09: "click it to reset it if used on accident"), as the server's pool action takes it:
 * a pip clicked spends up to it, or, clicked again on one spent, puts back to before it (as a feature's uses); a pool of
 * points one more or one less spent, never below none or past all.
 */
export const poolAsked = (line: PoolLine, part: PoolPart, spent: number) =>
  ({ kind: 'pool' as const, feature: line.feature, ...(part.level === undefined ? {} : { level: part.level }), spent: Math.max(0, Math.min(part.max, spent)) });

/** A spell's LEVEL and COST, from its item's values (the SPELL preset's columns): a level it doesn't say is 1. */
export const spellOfItem = (item: ItemShown): { level: number; cost: number | null } => {
  const v = item.values ?? {};
  const level = typeof v.level === 'number' && Number.isInteger(v.level) && v.level >= 0 ? v.level : 1;
  const cost = typeof v.cost === 'number' && Number.isFinite(v.cost) && v.cost >= 0 ? v.cost : null;
  return { level, cost };
};

/** One way to pay for a spell, as PAY WITH offers it. */
export interface PayWay { action: CastAction; label: string }

/**
 * The ways this character can pay for a spell (the mockup's 4A: any pool that can): a slot of its level or higher, a pool
 * of one level at or above it, or its COST in points. A cantrip is free: `free`, and nothing to pick.
 */
export const waysToPay = (item: ItemShown, pools: PoolWorked[]): { free: boolean; ways: PayWay[] } => {
  const { level, cost } = spellOfItem(item);
  if (level === 0) return { free: true, ways: [] };
  const ways: PayWay[] = [];
  // How many it is cast on there, for one that reaches more cast higher.
  const on = (at: number) => (item.targets?.more ? ` · ${targetsSaid(item.targets, at - level)}` : '');
  for (const p of pools) {
    const name = p.name.toUpperCase();
    if (p.shape === 'level') {
      for (const l of p.levels ?? []) {
        const left = l.max - l.spent;
        if (l.level >= level && left > 0) ways.push({ action: { item: item.id, feature: p.feature, level: l.level }, label: `${name} · ${levelWord(l.level)} (${left} LEFT)${on(l.level)}` });
      }
    } else {
      const left = (p.max ?? 0) - (p.spent ?? 0);
      if (p.shape === 'one' && (p.at ?? 1) >= level && left > 0) ways.push({ action: { item: item.id, feature: p.feature }, label: `${name} · AT ${levelWord(p.at ?? 1)} (${left} LEFT)${on(p.at ?? 1)}` });
      if (p.shape === 'points' && cost !== null && cost <= left) ways.push({ action: { item: item.id, feature: p.feature }, label: `${cost} ${name} (${left} LEFT)` });
    }
  }
  return { free: false, ways };
};

/** The words when nothing can pay. */
export const NOTHING_PAYS = 'NOTHING LEFT THAT CAN PAY: REST, OR ASK THE GM';
/** The words when nothing could, full (9d3d): a rest won't help. */
export const TOO_HIGH = 'NO SLOT THAT HIGH YET: ASK THE GM';

/** What a gear roll answers (9d6c2): rolled, and whether it settled a waiting attack (null where none waited); or why not. */
export type GearRollAnswer = { ok: true; hit: boolean | null } | { ok: false; error?: string };

/** A cast spell's HIT (9d6c2): its DICE column called HIT, by its id or its name, with something in it, its own or (9d6e3a) its class's; or none. */
export const castHitColumn = (shown: ItemsShown | undefined, line: InventoryItem): string | null => {
  const columns = lineColumns(shown, line);
  const cell = columns?.cells.find((c) => isHitColumn(c.column) && c.value !== undefined && String(c.value).trim() !== '');
  return cell ? cell.column.id : null;
};

const firstOf = (kind: 'damage' | 'heal') => (shown: ItemsShown | undefined, line: InventoryItem): string | null => {
  const columns = lineColumns(shown, line);
  const cell = columns?.cells.find((c) => c.column.kind === kind && c.value !== undefined && String(c.value).trim() !== '');
  return cell ? cell.column.id : null;
};
/** The column a cast spell's line rolls after it (its first DAMAGE with something in it), or none. */
export const castDamageColumn = firstOf('damage');
/** The HEALING a cast, or a USE of a potion, rolls after it (2026-12-15): its first with something in it, or none. */
export const healColumn = firstOf('heal');

/** USE on a potion (2026-12-15; mockup healing-spells): one spent, then its HEALING rolled, to send from the tray. On GEAR and ACTIONS alike. */
export const spendThenHeal = (
  onGearCount: import('./gearTypes').GearCount | undefined, onGearRoll: ((line: number, column: string) => unknown) | undefined, shown: ItemsShown | undefined, items: InventoryItem[],
): import('./gearTypes').GearCount | undefined => onGearCount && (async (i, column, kind, from) => {
  const answer = await onGearCount(i, column, kind, from);
  const heals = kind === 'spend' && answer && 'now' in answer ? healColumn(shown, items[i]) : null;
  if (heals && onGearRoll) void onGearRoll(i, heals);
  return answer;
});

/**
 * CAST on a spell's line, then its HIT and its DAMAGE, each once the server has the one before in the log (the mockup's: one line, then
 * the dice). A HIT that missed a waiting attack, the caster's own or the NPC's the GM attacks as, stops there (9d6c2; mockup
 * spell-details, answer 3A); not aimed, both roll. Cast higher (9d6c1), the DAMAGE adds its AT HIGHER LEVELS for each level above, as
 * the server answered; with no HIT (9d6c3b; mockup save-spell-target), aimed: a waiting attack takes it to its target, as a HIT would.
 * Its HEALING (2026-12-15), as many levels higher, after its DAMAGE where it has both; sent on from the tray.
 */
export const castThenRoll = (
  onCast: (action: CastAction) => Promise<CastAnswer | null>,
  onGearRoll: ((line: number, column: string, above?: number, aim?: boolean) => Promise<GearRollAnswer | null> | void) | undefined,
  shown: ItemsShown | undefined, line: InventoryItem, i: number,
) => async (action: CastAction): Promise<void> => {
  const answer = await onCast(action);
  if (!answer?.ok || !onGearRoll) return;
  const hit = castHitColumn(shown, line);
  if (hit) {
    const rolled = await onGearRoll(i, hit);
    if (rolled && rolled.ok && rolled.hit === false) return;
  }
  const column = castDamageColumn(shown, line);
  const heals = healColumn(shown, line);
  const damaged = column ? onGearRoll(i, column, answer.above, hit ? undefined : true) : null;
  if (heals) { await damaged; void onGearRoll(i, heals, answer.above); }
};
