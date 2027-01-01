import { useState } from 'react';
import type { FeatureCost, SlotPaid } from '../sheets/featureCost';

/**
 * Pressing something that costs (sheets/featureCost.ts): at once where there is nothing to pick; where it takes a slot, those that could pay
 * offered first (components/FeatureUse.tsx PaySlots), as CAST does; where they pick how many, that many (PayCount). `go` is told which.
 */
export const useFeaturePay = (cost: FeatureCost | null, go: (paid: SlotPaid) => void) => {
  const [picking, setPicking] = useState(false);
  const ways = cost?.ways;
  // How many, where they pick: from the fewest, held to what is left as it is spent.
  const [asked, setAsked] = useState(1);
  const pick = cost?.pick;
  const n = pick ? Math.max(pick.least, Math.min(pick.most, asked)) : 0;
  return {
    pick: pick ? { ...pick, n, by: (step: 1 | -1) => setAsked(n + step) } : null,
    ways: ways ?? [], picking: picking && !!ways?.length,
    press: () => { if (ways) setPicking((o) => !o); else go(pick ? { spent: n } : {}); },
    payWith: (paid: SlotPaid) => { setPicking(false); go(paid); },
    close: () => setPicking(false),
  };
};
export type FeaturePay = ReturnType<typeof useFeaturePay>;
