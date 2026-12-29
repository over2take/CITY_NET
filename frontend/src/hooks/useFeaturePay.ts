import { useState } from 'react';
import type { FeatureCost, SlotPaid } from '../sheets/featureCost';

/**
 * Pressing something that costs (sheets/featureCost.ts): at once where there is nothing to pick; where it takes a slot, those that could pay
 * offered first (components/FeatureUse.tsx PaySlots), as CAST does. `go` is told which.
 */
export const useFeaturePay = (cost: FeatureCost | null, go: (paid: SlotPaid) => void) => {
  const [picking, setPicking] = useState(false);
  const ways = cost?.ways;
  return {
    ways: ways ?? [], picking: picking && !!ways?.length,
    press: () => { if (ways) setPicking((o) => !o); else go({}); },
    payWith: (paid: SlotPaid) => { setPicking(false); go(paid); },
    close: () => setPicking(false),
  };
};
export type FeaturePay = ReturnType<typeof useFeaturePay>;
