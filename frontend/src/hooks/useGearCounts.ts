import { useState } from 'react';
import type { CountAnswer, CountKind } from '../sheets/gearTypes';

/**
 * A COUNT's button (FIRE, USE) and its RELOAD, done by the server (8a4b), on GEAR and ACTIONS alike: which carried line RELOAD asks to
 * take from, what the server said no with, each on the line that asked; and `busy` while waiting on it, the buttons held, so a quick
 * second FIRE never spends from an answer not yet back.
 */
export const useGearCounts = (onCount?: (index: number, column: string, kind: CountKind, from?: number) => Promise<CountAnswer | null>) => {
  const [asked, setAsked] = useState<{ index: number; column: string; label: string; from: { line: number; name: string; qty: number }[] } | null>(null);
  const [said, setSaid] = useState<{ index: number; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const count = (index: number, column: string, label: string, kind: CountKind, from?: number) => {
    if (!onCount) return;
    setBusy(true);
    setAsked(null);
    setSaid(null);
    void onCount(index, column, kind, from).then((answer) => {
      setBusy(false);
      if (!answer) setSaid({ index, text: 'No answer from the server: try again' });
      else if ('ask' in answer) setAsked({ index, column, label, from: answer.ask });
      else if (!answer.ok) setSaid({ index, text: answer.error });
    });
  };
  return { asked, said, busy, count, cancel: () => setAsked(null), /** Lines have moved: what was asked or said of one is no longer where it was. */ clear: () => { setAsked(null); setSaid(null); } };
};
export type GearCounts = ReturnType<typeof useGearCounts>;
