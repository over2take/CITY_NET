import { useState } from 'react';
import { startsWith, type Picked, type Reason } from '../sheets/rollChanges';
import type { CustomFieldRoll } from '../sheets/types';

/**
 * What is picked beside each line's HIT (2026-12-29): what its conditions pick, until the player presses one; theirs then stands for one
 * roll, or until what the conditions say changes. And what the server refused a HIT with, under its line.
 */
export function useHitPicks(changes: CustomFieldRoll['changes'], data: Record<string, unknown>) {
  const [mine, setMine] = useState<{ line: string; says: string; picked: Picked } | null>(null);
  const [refused, setRefused] = useState<{ line: string; text: string } | null>(null);
  return {
    pickedFor: (line: string, reasons: Reason[]): Picked => (mine && mine.line === line && mine.says === JSON.stringify(reasons) ? mine.picked : startsWith(changes, reasons, data)),
    pick: (line: string, reasons: Reason[], picked: Picked) => { setRefused(null); setMine({ line, says: JSON.stringify(reasons), picked }); },
    /** Rolled: back to what the conditions say. */
    rolled: () => { setMine(null); setRefused(null); },
    refusedFor: (line: string) => (refused?.line === line ? refused.text : null),
    refuse: (line: string, text: string) => setRefused({ line, text }),
  };
}
