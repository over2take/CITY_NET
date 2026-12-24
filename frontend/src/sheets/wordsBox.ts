// The builder's WORDS boxes, as logic (2026-12-22): a {formula} in a description, helped along where it is written. What INSERT and the
// ready-made formulas put in at the cursor, braces and all; what the sample character reads; and each formula with a slip in it, with its
// fix. The server reads the formulas (previewFormulas, kind 'formula'); a slip never stops a publish, the words only show as typed. Pure.

import type { Definition } from './systemsApi';
import type { FormulaRead } from './formulaBox';
import { levelTokens } from './formulaBox';
import { insertToken } from './statsRules';
import { readWords } from './wordFormulas';

/** The longest formula worked out in words (backend wordFormulas.js LIMITS.length). */
const LONGEST = 1000;

/** The different formulas between braces in `text`, trimmed, in order, as the server finds them; empty braces are only braces. */
export const formulasIn = (text: string): string[] => [...new Set([...text.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1].trim()).filter((f) => f && f.length <= LONGEST))];

/** Whether the cursor at `at` is inside a formula's braces. */
const insideBraces = (text: string, at: number) => { const before = text.slice(0, at); return before.lastIndexOf('{') > before.lastIndexOf('}'); };

/** `text` with `token` put in at the cursor, between braces of its own unless it is inside some already, and where the cursor goes. */
export const insertInWords = (text: string, at: number, token: string): { text: string; cursor: number } => {
  const p = Math.max(0, Math.min(at, text.length));
  if (insideBraces(text, p)) return insertToken(text, p, token);
  // After the braces; a table or function still wants its inside filled in, so there the cursor stays in its ( ).
  const call = token.endsWith('()');
  return { text: `${text.slice(0, p)}{${token}}${text.slice(p)}`, cursor: p + token.length + (call ? 0 : 2) };
};

/** Formulas ready to put in and change: none in a game without levels, as they all read one. */
export const wordShapes = (def: Definition): { label: string; formula: string }[] => (levelTokens(def).length ? [
  { label: 'MORE FROM A LEVEL', formula: 'if(@level >= 5, 2, 1)' },
  { label: 'PER LEVEL', formula: '2 * @level' },
  { label: 'HALF LEVEL', formula: 'floor(@level / 2)' },
] : []);

/** One formula that can't be worked out: what is wrong, and the nearest real name where one is close. */
export interface WordsMistake { formula: string; problem: string; name?: string; suggest?: string }

/** What the words come to for the sample: `reads` them with its numbers (null while none is known), `of` the values behind them. */
export const sampleWords = (text: string, answers: Record<string, FormulaRead | null>): { reads: string | null; of: string; mistakes: WordsMistake[] } => {
  const numbers: Record<string, number> = {};
  const of = new Map<string, string>();
  const mistakes: WordsMistake[] = [];
  for (const formula of formulasIn(text)) {
    const read = answers[formula];
    if (!read) continue;
    if (!read.ok) { mistakes.push({ formula, problem: read.problem, name: read.name, suggest: read.suggest }); continue; }
    if (!Number.isFinite(read.value)) continue;
    numbers[formula] = Math.round(read.value * 100) / 100;
    for (const r of read.reads) of.set(r.id, `${r.label} ${r.value}`);
  }
  return { reads: Object.keys(numbers).length ? readWords(text, numbers) : null, of: [...of.values()].join(', '), mistakes };
};

/** `text` with the misspelt name put right in that one formula, wherever the words hold it. */
export const fixWords = (text: string, m: WordsMistake): string => (!m.name || !m.suggest ? text
  : text.replace(/\{([^{}]*)\}/g, (raw, f: string) => (f.trim() === m.formula ? raw.replace(new RegExp(`@${m.name}(?![a-z0-9_])`, 'g'), `@${m.suggest}`) : raw)));
