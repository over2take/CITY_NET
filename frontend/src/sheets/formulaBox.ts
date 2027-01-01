// The builder's formula box, as logic (formula box 1; approved mockup docs/mockups/formula-box.html,
// 2026-10-29): what a formula says in words, the line its sample value is told in, the SHAPES that
// write a common one for you, and the names INSERT offers. The server reads the formula itself
// (POST /api/systems/preview-formulas, the game's own parser) and says what it reads; nothing here
// parses. Pure, so the box (hooks/useFormulaBox.tsx) only draws.
//
// Formula box 2 adds a roll's ADD and AGAINST, which read the stat being rolled too (@this,
// @this_mod, @tie, @tie_mod), and a rest's refill amounts, which may hold dice: the sample line says
// what dice decide as a range, the least to the most.
//
// And SPEND XP's cost of raising a stat (7f2b), which reads the stat as it is (@old) and as it will be (@new) too; and
// IMPROVE BY USE's roll, target and gain (7f3a2), dice as a rest's amount, reading @this, the stat improved.

import { damageList } from './damageTypes';
import type { Definition } from './systemsApi';
import { allStats, formulaList, tableList, isCondition, partOf, CONDITION_PARTS, FUNCTIONS, type Formula } from './statsRules';
import { choiceLists, featureList } from './choices';
import { gearTokens } from './encumbrance';
import { gaugeTokens } from './gauges';
import { CAST_MOD_TOKEN, hasCastMod } from './castMod';

/**
 * What a box holds: a modifier's amount, an option's requirement, a feature's uses; a roll's ADD and
 * AGAINST; a rest's amount; a formula of STATS & RULES (formula box 3).
 */
/** `least` (7e1b): a modifier's amount set AT LEAST, read as an amount is, said as "at least". `cost` (7f2b): what raising a stat costs; `price`, what an option costs. `improve` (7f3a2): IMPROVE BY USE's boxes. */
export type FormulaKind = 'amount' | 'least' | 'requires' | 'uses' | 'add' | 'against' | 'refill' | 'formula' | 'cost' | 'price' | 'improve'
  // An item's DAMAGE (8b2a): dice as a rest's amount, with the type of each part after it ("1d8 SLASHING + 2d6 FIRE").
  | 'damage'
  // A condition's modifier counted TIMES, SET TO or AT MOST (8a5e2): a formula, its sample said its way.
  | 'times' | 'set' | 'most'
  // A formula that is added to something (9d6e2a): a condition's ADD, what each level adds. Its sample keeps its sign.
  | 'plus'
  // A class's SAVE DC (9d6e2a): a formula, said as written with its names, its sample a DC.
  | 'dc'
  // A roll's COUNTS AT LEAST and its ONLY IF (2026-12-28): read as the roll's ADD is, @this and all.
  | 'floor' | 'only_if'
  // Dice that ROLL AGAIN showing this or less (2026-12-29; sheets/rollAgain.ts): a number, as a lowest one is; `again_damage`, of no roll, so with no @this.
  | 'again' | 'again_damage'
  // A HIT that is a skill's roll (2026-12-29; sheets/skillHit.ts), read whole.
  | 'hit';
/** The ways a condition's modifier counts, each a kind of box (8a5e2): ADD is `plus` (9d6e2a). */
const WAY_KINDS = new Set<FormulaKind>(['times', 'set', 'most', 'plus']);

/** The kind the server reads a box as: an AT LEAST is an amount, and an option's price (7f2b) or a SAVE DC (9d6e2a) a formula. */
export const serverKind = (kind: FormulaKind): FormulaKind => (kind === 'least' ? 'amount' : kind === 'floor' || kind === 'only_if' || kind === 'again' ? 'add' : kind === 'price' || kind === 'again_damage' || kind === 'dc' || WAY_KINDS.has(kind) ? 'formula' : kind);

/** One name a formula reads, as the server worked it out for the sample. */
export interface FormulaReads { id: string; label: string; value: number }
/** What the server made of a formula (backend systemBuilder/formulaPreview.js). */
export type FormulaRead =
  | {
    ok: true; value: number; reads: FormulaReads[];
    /** With dice (a rest's amount), the most it comes to; `value` is then the least. */
    most?: number;
    /** A roll's box: the stat the sample rolls. */
    rolling?: string;
    /** A DAMAGE that names its types (8b2a): each part's least and most, with its type as written. */
    parts?: { label: string | null; value: number; most: number }[];
    /** A HIT that is a skill's roll (skillHit.ts): its dice and what is added, or how many it throws to count and what counts; and the number to stay under. */
    skill?: { dice: { count: number; sides: number }[]; add: number; pool?: number; at?: number | string; under?: number };
  }
  | { ok: false; problem: string; name?: string; suggest?: string };

/** Whether the server's answer says the formula has a mistake. */
export const isMistake = (read: FormulaRead | null | undefined): read is FormulaRead & { ok: false } => !!read && !read.ok;

const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);
/** The boxes that read dice and the sheet's own numbers, said as written: a rest's amount, IMPROVE BY USE's, an item's DAMAGE. */
const DICE_KINDS = new Set<FormulaKind>(['refill', 'improve', 'damage']);
/** The boxes that read the stat being rolled. */
const ROLL_KINDS = new Set<FormulaKind>(['add', 'against', 'floor', 'only_if', 'again']);
const word = (id: string, reads: FormulaReads[]) => reads.find((r) => r.id === id)?.label ?? id;

/**
 * A formula in words: a few common shapes said plainly (+2 for each level, + half your level,
 * needs Strength 13 or more), anything else by what it is worked out from. Empty for an empty box.
 */
export const wordsOf = (kind: FormulaKind, text: string, reads: FormulaReads[] = []): string => {
  // A condition's TIMES, SET TO or AT MOST (8a5e2) is said as any formula is; its way is beside it.
  if (WAY_KINDS.has(kind)) return wordsOf('formula', text, reads);
  const t = text.trim();
  if (!t) return '';
  let m: RegExpMatchArray | null;
  const named = () => {
    // By label once the server has said; until then, the @names as written.
    const names = [...new Set(reads.length ? reads.map((r) => r.label) : [...t.matchAll(/@([a-z][a-z0-9_]*)/g)].map((x) => x[1]))];
    return names.length ? `worked out from ${names.join(', ')}` : 'a fixed number';
  };
  // AT LEAST (7e1b): as a value is said, unsigned: at least 19, at least your Con.
  if (kind === 'least' || kind === 'floor') return /^-?\d+$/.test(t) ? `at least ${t}` : `at least ${wordsOf('formula', t, reads)}`;
  if (kind === 'again' || kind === 'again_damage') return /^-?\d+$/.test(t) ? `a die showing ${t} or less` : `a die showing as much as ${wordsOf('formula', t, reads)}, or less`;
  // A rest's amount, dice and all, said with names in place of the @ids: 1d8 + CON modifier. A SAVE DC so too: 8 + Wits + 2.
  if (DICE_KINDS.has(kind) || kind === 'dc') return t.replace(/@([a-z][a-z0-9_]*)/g, (_, id: string) => word(id, reads)).replace(/\s+/g, ' ');
  if (kind === 'against') {
    if ((m = t.match(/^(-?\d+)$/))) return `against ${m[1]}`;
    if ((m = t.match(/^@([a-z][a-z0-9_]*)$/))) return `against your ${word(m[1], reads)}`;
    return `against a target ${named()}`;
  }
  if (kind === 'only_if') return wordsOf('requires', t, reads).replace(/^needs/, 'only with');
  if (kind === 'requires') {
    if ((m = t.match(/^@([a-z][a-z0-9_]*)\s*>=\s*(-?\d+)$/))) return `needs ${word(m[1], reads)} ${m[2]} or more`;
    if ((m = t.match(/^@([a-z][a-z0-9_]*)\s*>\s*(-?\d+)$/))) return `needs ${word(m[1], reads)} over ${m[2]}`;
    if ((m = t.match(/^has\(\s*([a-z][a-z0-9_]*)\s*\)$/))) return `needs ${word(`has:${m[1]}`, reads)}`;
    return `needs ${t.replace(/\bhas\(\s*([a-z][a-z0-9_]*)\s*\)/g, (_, id: string) => word(`has:${id}`, reads)).replace(/@([a-z][a-z0-9_]*)/g, (_, id: string) => word(id, reads))}`;
  }
  // A formula of STATS & RULES is a value, not something added: no sign. Nor is a cost or a price (7f2b).
  const costs = kind === 'cost' || kind === 'price';
  const plain = kind === 'uses' || kind === 'formula' || costs;
  const unit = kind === 'uses' ? (n: string) => `${n} use${n === '1' ? '' : 's'}` : kind === 'formula' || costs ? (n: string) => n : (n: string) => signed(Number(n));
  if ((m = t.match(/^(-?\d+)$/))) return `${unit(m[1])}, always`;
  // N * @name, or @name * N.
  const per = t.match(/^(\d+)\s*\*\s*@([a-z][a-z0-9_]*)$/) ?? t.match(/^@([a-z][a-z0-9_]*)\s*\*\s*(\d+)$/);
  if (per) {
    const [n, id] = /^\d+$/.test(per[1]) ? [per[1], per[2]] : [per[2], per[1]];
    return `${plain ? n : signed(Number(n))} for each ${word(id, reads).toLowerCase()}`;
  }
  if ((m = t.match(/^@([a-z][a-z0-9_]*)$/))) return `${kind === 'uses' ? 'as many as your' : kind === 'formula' ? 'your' : costs ? 'the' : '+ your'} ${word(m[1], reads)}`;
  if ((m = t.match(/^floor\(\s*@([a-z][a-z0-9_]*)\s*\/\s*2\s*\)$/))) return `${plain ? 'half' : '+ half'} your ${word(m[1], reads).toLowerCase()}, rounded down`;
  return named();
};

/**
 * What it comes to for the sample: `sample Level 3: +6`, `the sample (Strength 16) meets it`,
 * `sample: 3 uses`, `sample, rolling Strength, rolled stat 16: target 16`, `sample CON modifier 2: 3 to 10`.
 */
export const sampleLine = (kind: FormulaKind, read: FormulaRead & { ok: true }): string => {
  const names = [...new Map(read.reads.map((r) => [r.id, `${r.label} ${r.value}`])).values()].join(', ');
  if (kind === 'requires') return `the sample${names ? ` (${names})` : ''} ${read.value !== 0 ? 'meets it' : 'doesn\'t meet it'}`;
  if (kind === 'only_if') return `${read.rolling ? `sample, rolling ${read.rolling}${names ? ',' : ''}` : 'sample'}${names ? ` ${names}` : ''}: ${read.value !== 0 ? 'counts' : 'doesn\'t count'}`;
  const round = (n: number) => Math.round(n * 100) / 100;
  const v = round(read.value);
  const said = kind === 'uses' ? `${v} use${v === 1 ? '' : 's'}`
    : kind === 'against' ? `target ${v}`
    : DICE_KINDS.has(kind) ? (read.most !== undefined ? `${v} to ${round(read.most)}` : String(v))
      // Each part of a DAMAGE that names its types (8b2a): 1 to 8 SLASHING + 2 to 12 FIRE.
      + (read.parts ? ` · ${read.parts.map((p) => `${p.most !== p.value ? `${round(p.value)} to ${round(p.most)}` : round(p.value)}${p.label ? ` ${p.label}` : ''}`).join(' + ')}` : '')
    : kind === 'least' || kind === 'floor' ? `at least ${v}`
    : kind === 'again' || kind === 'again_damage' ? `${v} or less`
    : kind === 'cost' || kind === 'price' ? `costs ${v}`
    : kind === 'times' ? `×${v}` : kind === 'set' ? `to ${v}` : kind === 'most' ? `at most ${v}`
    : kind === 'dc' ? `DC ${v}`
    // A formula is a value, not something added, as its words say: no sign.
    : kind === 'formula' ? (v < 0 ? signed(v) : String(v))
    : signed(v);
  const sample = read.rolling ? `sample, rolling ${read.rolling}${names ? ',' : ''}` : 'sample';
  return names || read.rolling ? `${sample}${names ? ` ${names}` : ''}: ${said}` : said;
};

/**
 * What STATS & RULES asks the server to read (formula box 3): each formula's text, or a condition's
 * IF, THEN and ELSE, keyed `id:box` as the page binds its boxes.
 */
export const formulaTexts = (formulas: Formula[]): { key: string; text: string; kind: FormulaKind }[] => formulas.flatMap((f) => (isCondition(f)
  ? CONDITION_PARTS.map((part) => ({ key: `${f.id}:${part}`, text: partOf(f, part), kind: 'formula' as const }))
  : [{ key: `${f.id}:formula`, text: f.formula ?? '', kind: 'formula' as const }]));

/** One list of names INSERT offers, under a title. */
export interface InsertGroup { title: string; items: { token: string; label: string }[] }

/** The level names formulas read: @level (unless a stat or formula has that id), each levelled list's sum, each option's. */
export const levelTokens = (def: Definition): { token: string; label: string }[] => {
  const levelled = choiceLists(def).filter((c) => c.levelled === true);
  if (!levelled.length) return [];
  const taken = new Set([...allStats(def).map((s) => s.id), ...formulaList(def).map((f) => f.id)]);
  return [
    ...(taken.has('level') ? [] : [{ token: '@level', label: 'LEVEL' }]),
    ...levelled.flatMap((c) => [
      { token: `@${c.id}_level`, label: `${(c.many || c.id).toUpperCase()} LEVEL` },
      ...c.options.map((o) => ({ token: `@${o.id}_level`, label: `${(o.label || o.id).toUpperCase()} LEVEL` })),
    ]),
  ];
};

/** What INSERT offers for has() (7b): each option and feature of the system's lists, by what players call it. */
export const hasTokens = (def: Definition): { token: string; label: string }[] => choiceLists(def).flatMap((c) => c.options.flatMap((o) => [
  { token: `has(${o.id})`, label: `HAS ${(o.label || o.id).toUpperCase()}` },
  ...featureList(o).map((f) => ({ token: `has(${f.id})`, label: `HAS ${(f.label || f.id).toUpperCase()}` })),
]));

/** WORKINGS: the functions, with what each does. */
const WORKINGS: Record<string, string> = {
  floor: 'ROUNDED DOWN', ceil: 'ROUNDED UP', round: 'ROUNDED', min: 'THE SMALLER', max: 'THE LARGER', abs: 'WITHOUT ITS SIGN', clamp: 'KEPT BETWEEN', if: 'ONE OR THE OTHER',
};

/** What a roll's box reads of the stat being rolled. */
export const ROLL_TOKENS = [
  { token: '@this', label: 'THE STAT ROLLED' }, { token: '@this_mod', label: 'ITS MODIFIER' },
  { token: '@tie', label: 'ITS TIED STAT' }, { token: '@tie_mod', label: 'THE TIED STAT\'S MODIFIER' },
];

/** What a cost of raising a stat reads of the stat raised (7f2b). */
export const COST_TOKENS = [{ token: '@old', label: 'THE RATING NOW' }, { token: '@new', label: 'THE NEW RATING' }];

/**
 * What INSERT offers a box: the stat being rolled (a roll's), a raised stat's ratings (a cost's), its levels, stats, formulas (never for
 * an amount, which reads the sheet as typed and levels), tables and the workings. A rest's amount
 * reads no tables. Empty groups left out.
 */
export const insertGroups = (def: Definition, kind: FormulaKind, number = false, slot = false, cast = false, spent = false, won = false): InsertGroup[] => [
  // A DAMAGE alone (2026-12-29): how much its hit beat the target by.
  { title: 'ITS HIT', items: won || kind === 'damage' ? [{ token: '@hit_by', label: 'HOW MUCH IT HIT BY' }] : [] },
  // An item's dice (2026-12-28), in a game whose classes say their MODIFIER.
  { title: 'WHO CASTS IT', items: (cast || kind === 'damage') && hasCastMod(def) ? [{ token: CAST_MOD_TOKEN, label: 'THEIR CLASS\'S MODIFIER' }] : [] },
  // A feature that spends a slot (2026-12-28): its level, as @slot.
  { title: 'THE SLOT SPENT', items: slot ? [{ token: '@slot', label: 'ITS LEVEL' }] : [] },
  { title: 'WHAT THEY SPEND', items: spent ? [{ token: '@spent', label: 'HOW MANY THEY PICK' }] : [] },
  // A condition with a number's modifier (8d2a): its number, as @value.
  { title: 'ITS NUMBER', items: number ? [{ token: '@value', label: 'ITS NUMBER' }] : [] },
  { title: 'THIS ROLL', items: ROLL_KINDS.has(kind) ? ROLL_TOKENS : [] },
  { title: 'THE STAT RAISED', items: kind === 'cost' ? COST_TOKENS : kind === 'improve' ? [{ token: '@this', label: 'THE STAT IMPROVED' }] : [] },
  { title: 'LEVELS', items: levelTokens(def) },
  { title: 'STATS', items: allStats(def).map((s) => ({ token: `@${s.id}`, label: (s.label || s.id).toUpperCase() })) },
  { title: 'FORMULAS', items: kind === 'amount' || kind === 'least' ? [] : formulaList(def).map((f) => ({ token: `@${f.id}`, label: (f.label || f.id).toUpperCase() })) },
  // Stress, sanity and the like (2026-12-23): where each is now.
  { title: 'STRESS AND THE LIKE', items: gaugeTokens(def) },
  { title: 'TABLES', items: DICE_KINDS.has(kind) ? [] : tableList(def).map((t) => ({ token: `${t.id}()`, label: 'A TABLE' })) },
  // What is carried, CAN CARRY and what is worn by column (8a5c): read wherever the sheet is read with its gear; an
  // amount reads stats as typed, and a rest's refill the sheet's own numbers, so neither offers them.
  { title: 'GEAR', items: kind === 'amount' || kind === 'least' || kind === 'refill' || kind === 'damage' ? [] : gearTokens(def) },
  { title: 'CHOICES', items: hasTokens(def) },
  // A DAMAGE names its types after its dice (8b2b): the game's, to put in where it is written as one box.
  { title: 'DAMAGE TYPES', items: kind === 'damage' ? damageList(def).filter((t) => t.on).map((t) => ({ token: t.name.trim().toUpperCase(), label: t.description.toUpperCase() })) : [] },
  { title: 'WORKINGS', items: FUNCTIONS.filter((fn) => fn !== 'has').map((fn) => ({ token: `${fn}()`, label: WORKINGS[fn] ?? '' })) },
].filter((g) => g.items.length);

/** A SHAPE: a common formula written for you from a number, and a name where it needs one. */
export interface Shape {
  id: string; label: string;
  /** What it asks before writing: a number, a number and which level or stat, or nothing. */
  asks: 'number' | 'none' | 'number-and-level' | 'number-and-stat' | 'dice' | 'dice-and-stat';
  /** Why it can't be used yet, when it can't. */
  needs?: string;
}

/**
 * The shapes a box offers. Amounts and uses: A NUMBER, PER LEVEL, PER CLASS LEVEL, HALF LEVEL;
 * requirements: AT LEAST (a stat) and LEVEL AT LEAST; a roll's ADD: A NUMBER, THE STAT ROLLED, ITS
 * MODIFIER, PER LEVEL; its AGAINST: A NUMBER, THE STAT ROLLED; a rest's amount: A NUMBER, DICE, DICE
 * AND A STAT. A shape needing levels or stats says so when the system has none.
 */
export const shapesOf = (def: Definition, kind: FormulaKind): Shape[] => {
  const levels = levelTokens(def).length ? undefined : 'No levels yet: make a list levelled on CHOICES';
  const stats = allStats(def).length ? undefined : 'No stats yet: make them on STATS & RULES';
  // When a lowest number counts: only where the stat rolled has something in it, as a skill trained in.
  if (kind === 'only_if') return [{ id: 'rolled_any', label: 'THE STAT ROLLED OVER 0', asks: 'none' }];
  if (kind === 'add' || kind === 'against' || kind === 'floor') {
    return [
      { id: 'number', label: 'A NUMBER', asks: 'number' },
      { id: 'rolled', label: 'THE STAT ROLLED', asks: 'none' },
      ...(kind === 'add' ? [
        { id: 'rolled_mod', label: 'ITS MODIFIER', asks: 'none' as const },
        { id: 'per_level', label: 'PER LEVEL', asks: 'number' as const, needs: levels },
      ] : []),
    ];
  }
  if (kind === 'again' || kind === 'again_damage') return [{ id: 'number', label: 'A NUMBER', asks: 'number' }];
  if (DICE_KINDS.has(kind)) {
    return [
      { id: 'number', label: 'A NUMBER', asks: 'number' },
      { id: 'dice', label: 'DICE', asks: 'dice' },
      { id: 'dice_and_stat', label: 'DICE AND A STAT', asks: 'dice-and-stat', needs: stats },
    ];
  }
  // A cost of raising a stat (7f2b): a number, or so much for each point of the new rating.
  if (kind === 'cost') {
    return [
      { id: 'number', label: 'A NUMBER', asks: 'number' },
      { id: 'per_new', label: 'NEW RATING TIMES', asks: 'number' },
    ];
  }
  if (kind === 'price') return [{ id: 'number', label: 'A NUMBER', asks: 'number' }];
  if (kind === 'requires') {
    return [
      { id: 'at_least', label: 'AT LEAST', asks: 'number-and-stat', needs: stats },
      { id: 'level_at_least', label: 'LEVEL AT LEAST', asks: 'number-and-level', needs: levels },
    ];
  }
  return [
    { id: 'number', label: 'A NUMBER', asks: 'number' },
    { id: 'per_level', label: 'PER LEVEL', asks: 'number', needs: levels },
    { id: 'per_class_level', label: 'PER CLASS LEVEL', asks: 'number-and-level', needs: levels },
    { id: 'half_level', label: 'HALF LEVEL', asks: 'none', needs: levels },
  ];
};

/** The dice a shape offers. */
export const DIE_SIDES = [4, 6, 8, 10, 12, 20];

/** The text a shape writes, from its number, the name picked (a level or a stat, `@id` form) and a die's sides. */
export const writeShape = (shape: string, n: number, name = '@level', sides = 8): string => {
  const k = Number.isFinite(n) ? Math.trunc(n) : 0;
  switch (shape) {
    case 'rolled': return '@this';
    case 'rolled_any': return '@this > 0';
    case 'rolled_mod': return '@this_mod';
    case 'dice': return `${Math.max(1, k)}d${sides}`;
    case 'dice_and_stat': return `${Math.max(1, k)}d${sides} + ${name}`;
    case 'number': return String(k);
    case 'per_level': return `${k} * @level`;
    case 'per_new': return `@new * ${k}`;
    case 'per_class_level': return `${k} * ${name}`;
    case 'half_level': return 'floor(@level / 2)';
    case 'at_least': return `${name} >= ${k}`;
    case 'level_at_least': return `${name} >= ${k}`;
    default: return '';
  }
};
