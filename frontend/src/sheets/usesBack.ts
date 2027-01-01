// GIVES BACK, on a feature's uses (2026-12-29; backend usesBack.js), in the files a list and the items download: a `back` column after
// `refill`, only where something has it, so the files of a game without any stay as they were. A file may name it either way. ALSO AT (2026-12-29), the
// other rest, the same way: `also` and `also back`.
import type { Uses } from './choices';

type WithUses = { uses?: Uses | null };

const someBack = (features: WithUses[]) => features.some((f) => !!f.uses?.back);
const someAlso = (features: WithUses[]) => features.some((f) => !!f.uses?.also);

/** The columns' heads, where one of these features gives back only some, or has another rest. */
export const backHeads = (features: WithUses[]): string[] => [...(someBack(features) ? ['back'] : []), ...(someAlso(features) ? ['also', 'also back'] : [])];

/** One feature's cells under them; `restName` a rest by name. */
export const backCells = (features: WithUses[], f: WithUses, restName: (id: string) => string): string[] => [
  ...(someBack(features) ? [f.uses?.back ?? ''] : []), ...(someAlso(features) ? [f.uses?.also ? restName(f.uses.also.rest) : '', f.uses?.also?.back ?? ''] : [])];

/** The file's notes on them. */
export const backNote = (features: WithUses[]): string[] => [
  ...(someBack(features) ? ['# back is how many uses that rest gives back, a number or a roll: 1d6 + 1. Empty leaves it as it is, all of them to start; - clears it.'] : []),
  ...(someAlso(features) ? ['# also is another rest that gives some back too, and also back how many, as back is: empty, all of them. - clears it.'] : []),
];
