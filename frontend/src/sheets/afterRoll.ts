// Step 6 of a roll, AFTER THE ROLL · WHAT IT MOVES, as logic (2026-12-29; approved mockup docs/mockups/rolls-that-change-things.html, part 4): the
// rows a GM writes, read and written, and what they come to in words. Mirrors backend/systemBuilder/afterRoll.js, which checks and moves them; the
// tests hold the two together. Pure, so the step (components/AfterRollStep.tsx) only draws.

import type { Definition } from './systemsApi';
import type { Roll } from './rolls';
import { gaugeList } from './gauges';
import { statGroups } from './statsRules';
import { rollSeen } from './targetSeen';

export type When = 'failure' | 'success' | 'critical_failure' | 'critical_success' | 'any' | 'band';
export type Way = 'adds' | 'takes';
export interface AfterRoll { when: When; band?: string; way: Way; amount: string; to: string }

/** Mirrors LIMITS in the backend's. */
export const LIMITS = { rows: 10, amount: 40 };
export const WHENS: { id: Exclude<When, 'band'>; label: string; says: string }[] = [
  { id: 'failure', label: 'ON A FAILURE', says: 'fails' },
  { id: 'success', label: 'ON A SUCCESS', says: 'succeeds' },
  { id: 'critical_failure', label: 'ON A CRITICAL FAILURE', says: 'fails critically' },
  { id: 'critical_success', label: 'ON A CRITICAL SUCCESS', says: 'gets a critical success' },
  { id: 'any', label: 'ON ANY ROLL', says: 'rolls it at all' },
];

/** What a roll may move: stress, sanity and the like first, then each stat; a stat kept as a rank is its rank's to say. */
export const movables = (def: Definition): { id: string; label: string }[] => [
  ...gaugeList(def).map((g) => ({ id: g.id, label: (g.name || g.id).toUpperCase() })),
  ...statGroups(def).flatMap((g) => g.stats).filter((s) => !(s as { rank?: string }).rank).map((s) => ({ id: s.id, label: (s.label || s.id).toUpperCase() })),
];

/** A row's WHEN as one value for its select, and back: a result of the roll's own by its words. */
export const whenKey = (m: AfterRoll): string => (m.when === 'band' ? `band:${m.band ?? ''}` : m.when);
export const whenOf = (key: string): Pick<AfterRoll, 'when' | 'band'> => (key.startsWith('band:') ? { when: 'band', band: key.slice('band:'.length) } : { when: key as When });
/** What WHEN offers: the five, then each of the roll's own results by its words, once. */
export const whenChoices = (r: Roll): { key: string; label: string }[] => [
  ...WHENS.map((w) => ({ key: w.id, label: w.label })),
  ...[...new Set((r.bands ?? []).map((b) => b.label))].filter((l) => l.trim()).map((l) => ({ key: `band:${l}`, label: `ON ${l.toUpperCase()}` })),
];

/** A roll with its rows changed; none, the step gone from it. */
const withRows = (def: Definition, id: string, rows: (r: Roll) => AfterRoll[]): Definition => ({
  ...def,
  rolls: (Array.isArray(def.rolls) ? def.rolls as Roll[] : []).map((r) => {
    if (!r || r.id !== id) return r;
    const next: Roll = { ...r, after: rows(r) };
    if (!next.after?.length) delete next.after;
    return next;
  }),
});

/** A row added (1 more of the first there is, on a failure where the roll has a target, else on any), one changed, or one taken away. */
export const withAfterRoll = (def: Definition, id: string, change: { add: true } | { remove: number } | { set: number; patch: Partial<AfterRoll> }): Definition =>
  withRows(def, id, (r) => {
    const rows = r.after ?? [];
    if ('add' in change) {
      const first = movables(def)[0];
      return rows.length >= LIMITS.rows || !first ? rows : [...rows, { when: r.against !== undefined ? 'failure' : 'any', way: 'adds', amount: '1', to: first.id }];
    }
    if ('remove' in change) return rows.filter((_, i) => i !== change.remove);
    return rows.map((m, i) => {
      if (i !== change.set) return m;
      const { band, ...next } = { ...m, ...change.patch };
      return next.when === 'band' ? { ...next, band } : next;
    });
  });

/** The rows after a roll's results changed: one renamed is followed, and what asked for one that is gone goes with it. */
export const afterBands = (after: AfterRoll[] | undefined, was: { label: string }[], now: { label: string }[]): AfterRoll[] | undefined => {
  if (!after) return undefined;
  const renamed = was.length === now.length ? new Map(was.map((b, i) => [b.label, now[i].label])) : new Map<string, string>();
  const left = new Set(now.map((b) => b.label));
  const rows = after.map((m) => (m.when === 'band' && !left.has(m.band ?? '') && renamed.has(m.band ?? '') ? { ...m, band: renamed.get(m.band ?? '') } : m))
    .filter((m) => m.when !== 'band' || left.has(m.band ?? ''));
  return rows.length ? rows : undefined;
};

/** The example under the rows. */
export const afterWords = (def: Definition, r: Roll, who = 'KES'): string => {
  const rows = r.after ?? [];
  if (!rows.length) return 'Nothing: the roll only says what it came to.';
  const names = new Map(movables(def).map((m) => [m.id, m.label]));
  const each = rows.map((m) => {
    const when = m.when === 'band' ? `the roll comes to ${(m.band ?? '').toUpperCase()}` : `${who} ${WHENS.find((w) => w.id === m.when)?.says ?? 'rolls it'}`;
    return `when ${when}, ${names.get(m.to) ?? m.to.toUpperCase()} goes ${m.way === 'takes' ? 'down' : 'up'} by ${m.amount.trim() || '0'}`;
  });
  return `For example: ${each.join('; ')}. The log says so.`;
};

/** What a GM should know of the rows: one that can never happen, and what moving something gives away. */
export const afterNotes = (def: Definition, r: Roll): string[] => {
  const rows = r.after ?? [];
  const asks = (...whens: When[]) => rows.some((m) => whens.includes(m.when));
  const critical = !!(r.natural?.some((n) => n.critical) || r.matches?.some((m) => m.critical));
  return [
    ...(asks('failure', 'success') && r.against === undefined ? ['This roll has no target, so it never succeeds or fails: give it one in step 3.'] : []),
    ...(asks('critical_failure', 'critical_success') && !critical ? ['Nothing makes this roll critical yet: say what does in step 4.'] : []),
    ...(rows.some((m) => m.when !== 'any') && r.against !== undefined && rollSeen(def, r) === 'gm' ? ['Your players aren\'t told whether this roll succeeds, but they see what it moves, which gives it away.'] : []),
  ];
};
