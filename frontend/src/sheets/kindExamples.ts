import type { Definition } from './systemsApi';
import { choiceLists } from './choices';

// What A TURN on KINDS OF ACTION can say (the user, 2026-12-17: "add some of these as examples in the builder to show how complex it can be"),
// written with the game's own names: its first class, its levels. Shown under the kinds; each is typed or pasted into A TURN. Pure.

/** One example: the formula, and what it does in words. */
export interface KindCountExample { formula: string; says: string }

export const kindCountExamples = (def: Definition): KindCountExample[] => {
  const levelled = choiceLists(def).filter((c) => c.levelled === true);
  const cls = levelled.flatMap((c) => c.options)[0];
  const name = (s: string, id: string) => (s.trim() || id).toUpperCase();
  return [
    { formula: '2', says: 'Two for everyone.' },
    ...(levelled.length ? [{ formula: 'if(@level >= 5, 2, 1)', says: 'One, and a second from level 5.' }] : []),
    ...(cls ? [{ formula: `if(@${cls.id}_level >= 2, 2, 1)`, says: `A second for a ${name(cls.label, cls.id)} from their level 2; everyone else one. Each kind is its own box, so the rest stay as they are.` }] : []),
    { formula: '1 + @extra_bonus', says: 'One, and one more for each point of a stat EXTRA_BONUS (make it on STATS, starting at 0): a feature, a feat or a worn item adds to it, and it goes when they do.' },
    { formula: '0', says: 'A tag alone, never counted: FREE, or 1 MINUTE.' },
  ];
};
