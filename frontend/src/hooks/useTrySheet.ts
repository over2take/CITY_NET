import { useEffect, useRef, useState } from 'react';
import type { Definition, systemsApi, TriedSheet, TrySheetAction, TryRoll } from '../sheets/systemsApi';
import type { PlayerSheetActions } from './usePlayerSheet';
import { rollAction, gearAction, countAction, sheetAction, giveAction, countAnswerOf, withRolls } from '../sheets/trySheet';
import { sampleCharacter } from '../sheets/tryIt';

/** How long after the last keystroke what was typed is worked out again. */
export const TYPED_DELAY_MS = 400;

type Api = ReturnType<typeof systemsApi>;
/** SHEET.EXE's actions TRY IT can do (8t2a): those of PlayerSheetActions the try route answers. */
export type TrySheetActions = Pick<PlayerSheetActions, 'onRoll' | 'onGearRoll' | 'onGearCount' | 'onChoices' | 'onLevel' | 'onItem' | 'onSpend' | 'onImprove'>;

/**
 * TRY IT's made-up character played as SHEET.EXE plays a real one (8t2a): every action asked of the server's try route
 * against the draft (sheets/trySheet.ts), the sheet it answers kept here, with the rolls it made and what it last refused.
 * Typing is kept at once and worked out a moment later; a late answer to typing never replaces what was typed since.
 * Nothing is saved.
 */
export function useTrySheet(api: Api | undefined, definition: Definition, { gm = false, onRolled }: { gm?: boolean; onRolled?: (rolls: TryRoll[]) => void } = {}) {
  const [sheet, setSheet] = useState<Record<string, unknown>>(() => sampleCharacter(definition));
  const [refused, setRefused] = useState<string | null>(null);
  const [rolls, setRolls] = useState<TryRoll[]>([]);
  // The sheet as it stands for the next ask, and how many times it was typed into: read and written in handlers only.
  const current = useRef(sheet);
  const typedTimes = useRef(0);

  const keep = (next: Record<string, unknown>) => { current.current = next; setSheet(next); };

  /** One action tried: the sheet it leaves and its rolls kept; a refusal said; null when nothing came back. */
  const send = async (action: TrySheetAction): Promise<{ tried: TriedSheet | null; error: string | null }> => {
    if (!api) return { tried: null, error: 'No server to try it on' };
    const typedAt = typedTimes.current;
    const r = await api.trySheet(definition, { sheet: current.current, action, gm });
    if (!r.ok) { setRefused(r.error); return { tried: null, error: r.error }; }
    const tried = r.value;
    if (!tried.ok) return { tried, error: null };
    setRefused(null);
    // Typed into since it was asked: what was typed stands, and is worked out again when typing stops.
    if (!(action.act === 'typed' && typedTimes.current !== typedAt)) keep(tried.sheet);
    setRolls((kept) => withRolls(kept, tried.rolls));
    if (tried.rolls.length && onRolled) onRolled(tried.rolls);
    return { tried, error: null };
  };

  // Worked out at the start, and whenever the draft changes (a house rule switched, the draft edited), a moment later.
  const first = useRef(true);
  useEffect(() => {
    if (!api) return undefined;
    const timer = setTimeout(() => { void send({ act: 'typed' }); }, first.current ? 0 : TYPED_DELAY_MS);
    first.current = false;
    return () => clearTimeout(timer);
  }, [api, definition]); // eslint-disable-line react-hooks/exhaustive-deps

  // What was typed: kept at once, worked out once typing stops.
  const typedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (typedTimer.current) clearTimeout(typedTimer.current); }, []);
  const type = (next: Record<string, unknown>) => {
    typedTimes.current += 1;
    keep(next);
    if (typedTimer.current) clearTimeout(typedTimer.current);
    typedTimer.current = setTimeout(() => { void send({ act: 'typed' }); }, TYPED_DELAY_MS);
  };

  /** Back to the sample character: nothing it did kept, its rolls forgotten. */
  const reset = () => {
    keep(sampleCharacter(definition));
    setRolls([]);
    setRefused(null);
    void send({ act: 'typed' });
  };

  const actions: TrySheetActions = {
    onRoll: (fieldId, luck, _negateFumble, pick) => { void send(rollAction(fieldId, luck, pick)); },
    onGearRoll: (line, column) => { void send(gearAction(line, column)); },
    onGearCount: async (line, column, kind, from) => {
      const { tried, error } = await send(countAction(line, column, kind, from));
      return countAnswerOf(tried, error);
    },
    onChoices: (action) => { void send(sheetAction('choices', action)); },
    onLevel: (action) => { void send(sheetAction('level', action)); },
    onItem: (action) => { void send(sheetAction('item', action)); },
    onSpend: (action) => { void send(sheetAction('spend', action)); },
    onImprove: (action) => { void send(sheetAction('improve', action)); },
  };

  /** THE GM'S HAND's GIVE AN ITEM: one of the draft's items onto the gear, or every one of them with none named. */
  const give = (item: string | null) => { void send(giveAction(item)); };

  return { sheet, type, reset, refused, rolls, actions, give };
}
