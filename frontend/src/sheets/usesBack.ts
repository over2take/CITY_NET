// GIVES BACK, on a feature's uses (2026-12-29; backend usesBack.js), in the files a list and the items download: a `back` column after
// `refill`, only where something has it, so the files of a game without any stay as they were. A file may name it either way.
import type { Uses } from './choices';

type WithUses = { uses?: Uses | null };

/** The column's head, where one of these features gives back only some. */
export const backHeads = (features: WithUses[]): string[] => (features.some((f) => !!f.uses?.back) ? ['back'] : []);

/** The file's note on it. */
export const backNote = (features: WithUses[]): string[] => (backHeads(features).length
  ? ['# back is how many uses that rest gives back, a number or a roll: 1d6 + 1. Empty leaves it as it is, all of them to start; - clears it.'] : []);
