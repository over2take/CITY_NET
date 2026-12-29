import { useState } from 'react';
import type { CastAction, PayWay } from '../sheets/casting';

/**
 * CAST on a spell's line (9d3c), on GEAR and ACTIONS alike: free for a cantrip, else PAY WITH opens under it and the way picked pays.
 * Null where it can't be cast from here: not ready (`pay`), or nobody to ask.
 */
export const useCasting = (item: string, pay: { free: boolean; ways: PayWay[] } | null | undefined, onCast: ((action: CastAction) => void) | undefined) => {
  const [paying, setPaying] = useState(false);
  if (!pay || !onCast) return null;
  return {
    free: pay.free, ways: pay.ways, paying,
    press: () => { if (pay.free) onCast({ item }); else setPaying((o) => !o); },
    /** CAST FREE: by a feature, no slot. */
    freely: (feature: string) => { setPaying(false); onCast({ item, free: feature }); },
    payWith: (way: PayWay) => { setPaying(false); onCast(way.action); },
    close: () => setPaying(false),
  };
};
export type Casting = NonNullable<ReturnType<typeof useCasting>>;
