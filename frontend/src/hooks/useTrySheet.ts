import { useEffect, useMemo, useRef, useState } from 'react';
import type { Definition, DownKept, systemsApi, TriedMade, TriedPoints, TriedSheet, TrySheetAction, TryRoll } from '../sheets/systemsApi';
import type { PlayerSheetActions } from './usePlayerSheet';
import { rollAction, gearAction, countAction, sheetAction, giveAction, castAction, countAnswerOf, wonAfter, wonFor, healthReadOf, type HitsWon, type TryCondition, type TurnMoment } from '../sheets/trySheet';
import type { PretendToken } from '../sheets/tryIt';
import { sampleCharacter } from '../sheets/tryIt';

/** No conditions on: one list, so the effect working the sheet out isn't started again for a new empty one each draw. */
const NONE: TryCondition[] = [];

/** How long after the last keystroke what was typed is worked out again. */
export const TYPED_DELAY_MS = 400;

type Api = ReturnType<typeof systemsApi>;
/** What ATTACK IT made of a roll: whether it hit, where it was a to-hit it waited for. */
export type MadeAnswer = { hit?: boolean } | void;
/** SHEET.EXE's actions TRY IT can do (8t2a): those of PlayerSheetActions the try route answers. */
export type TrySheetActions = Pick<PlayerSheetActions, 'onRoll' | 'onGearRoll' | 'onGearCount' | 'onChoices' | 'onLevel' | 'onItem' | 'onSpend' | 'onImprove' | 'onCast'>;

/**
 * TRY IT's made-up character played as SHEET.EXE plays a real one (8t2a): every action asked of the server's try route
 * against the draft (sheets/trySheet.ts), the sheet it answers kept here with what it last refused, and its rolls handed on
 * (onRolled) for TRY IT's tray (8t2b).
 * Typing is kept at once and worked out a moment later; a late answer to typing never replaces what was typed since.
 * `conditions` (8t3a), the character's, go with every ask, so its rolls are made under them and the sheet is worked out with
 * them, again whenever they change. Nothing is saved.
 * `conditionModifiers` (8t4c), THE TABLE's CONDITION MODIFIERS: off, every condition a reminder, the sheet worked out again.
 * `onMade` (8t5a), each roll made, what kind and its total, for ATTACK IT; it may answer whether a to-hit hit, for a spell's HIT that
 * missed to stop there (2026-12-16).
 */
export function useTrySheet(api: Api | undefined, definition: Definition, { gm = false, onRolled, conditions = NONE, conditionModifiers = true, health, onMade, onPoints, rolledWith }: {
  gm?: boolean; onRolled?: (rolls: TryRoll[]) => void; conditions?: TryCondition[]; conditionModifiers?: boolean; onMade?: (made: TriedMade) => MadeAnswer | Promise<MadeAnswer>;
  /** Its pretend token's health (2026-12-29), for what reads hit points: the sheet worked out again as they change. */
  health?: PretendToken;
  /** What a point of stress, sanity or the like did (2026-12-23): its lines, and the conditions as it left them. */
  onPoints?: (points: TriedPoints) => void;
  /** What each ROLL and gear roll is sent with besides, as they are asked: who ATTACK IT aims at (tryTarget.ts aimedWith). */
  rolledWith?: () => Record<string, unknown>;
} = {}) {
  const [sheet, setSheet] = useState<Record<string, unknown>>(() => sampleCharacter(definition));
  const [refused, setRefused] = useState<string | null>(null);
  // The sheet as it stands for the next ask, and how many times it was typed into: read and written in handlers only.
  const current = useRef(sheet);
  const typedTimes = useRef(0);
  // What its last roll offers (sheets/rollOffers.ts), by a number of its own, and how it was made.
  const offered = useRef<{ id: number; redo: Record<string, unknown> | null }>({ id: 0, redo: null });

  // What its last HITs beat their targets by, for a DAMAGE that reads it.
  const won = useRef<HitsWon>({ lines: {}, waiting: null });
  // The line it last rolled from, for one rolled again.
  const lastLine = useRef(-1);

  const keep = (next: Record<string, unknown>) => { current.current = next; setSheet(next); };

  /**
   * One action tried, AS THE GM where the switch says or `asGm` (THE GM'S HAND): the sheet it leaves and its rolls kept; a refusal
   * said, unless `quiet` (one the asker says itself, as the DYING box does); `aimed`, a spell's DAMAGE for who is aimed at.
   */
  const send = async (action: TrySheetAction, asGm = gm, quiet = false, aimed = false): Promise<{ tried: TriedSheet | null; error: string | null; hit?: boolean }> => {
    if (!api) return { tried: null, error: 'No server to try it on' };
    const typedAt = typedTimes.current;
    const sent = rolledWith && (action.act === 'roll' || action.act === 'gear') ? { ...action, ...rolledWith() } : action;
    const r = await api.trySheet(definition, { sheet: current.current, action: sent, gm: asGm, conditions, conditionModifiers, ...(health ? { health } : {}) });
    if (!r.ok) { if (!quiet) setRefused(r.error); return { tried: null, error: r.error }; }
    const tried = r.value;
    if (!tried.ok) return { tried, error: null };
    setRefused(null);
    // Typed into since it was asked: what was typed stands, and is worked out again when typing stops.
    if (!(action.act === 'typed' && typedTimes.current !== typedAt)) keep(tried.sheet);
    if (tried.offer) offered.current = { id: offered.current.id + 1, redo: tried.offer.redo };
    else if (tried.rolls.some((x) => x.quiet !== true)) offered.current = { ...offered.current, redo: null };
    const { offer } = tried;
    if (tried.rolls.length && onRolled) onRolled(offer ? tried.rolls.map((x, i) => (i === tried.rolls.length - 1 ? { ...x, offer: { id: offered.current.id, offers: offer.offers } } : x)) : tried.rolls);
    if (tried.points && onPoints) onPoints(tried.points);
    const took = tried.made && onMade ? await onMade(aimed ? { ...tried.made, aimed } : tried.made) : undefined;
    return { tried, error: null, ...(took && took.hit !== undefined ? { hit: took.hit } : {}) };
  };

  // Worked out at the start, and whenever the draft changes (a house rule switched, the draft edited) or the conditions on it
  // do, a moment later.
  const first = useRef(true);
  const conditionsKey = JSON.stringify(conditions);
  const healthKey = useMemo(() => (health ? healthReadOf(definition, health) : ''), [definition, health]);
  useEffect(() => {
    if (!api) return undefined;
    const timer = setTimeout(() => { void send({ act: 'typed' }); }, first.current ? 0 : TYPED_DELAY_MS);
    first.current = false;
    return () => clearTimeout(timer);
  }, [api, definition, conditionsKey, conditionModifiers, healthKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // What was typed: kept at once, worked out once typing stops.
  const typedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (typedTimer.current) clearTimeout(typedTimer.current); }, []);
  const type = (next: Record<string, unknown>) => {
    typedTimes.current += 1;
    keep(next);
    if (typedTimer.current) clearTimeout(typedTimer.current);
    typedTimer.current = setTimeout(() => { void send({ act: 'typed' }); }, TYPED_DELAY_MS);
  };

  /** Back to the sample character: nothing it did kept, its refusal forgotten. */
  const reset = () => {
    keep(sampleCharacter(definition));
    won.current = { lines: {}, waiting: null };
    setRefused(null);
    void send({ act: 'typed' });
  };

  const actions: TrySheetActions = {
    onRoll: (fieldId, luck, _negateFumble, pick) => { void send(rollAction(fieldId, luck, pick)); },
    onGearRoll: async (line, column, above, aim, changes, luck) => {
      const sheetNow = current.current;
      const { tried, error, hit } = await send({ ...gearAction(line, column, above, changes, luck), ...wonFor(won.current, sheetNow, line) }, gm, false, aim === true);
      lastLine.current = line;
      if (tried?.ok && tried.made) won.current = wonAfter(won.current, sheetNow, line, tried.made, hit);
      return error ? { ok: false, error } : { ok: true, hit: hit ?? null };
    },
    onGearCount: async (line, column, kind, from) => {
      const { tried, error } = await send(countAction(line, column, kind, from));
      return countAnswerOf(tried, error);
    },
    onChoices: (action) => { void send(sheetAction('choices', action)); },
    onLevel: (action) => { void send(sheetAction('level', action)); },
    onItem: (action) => { void send(sheetAction('item', action)); },
    onCast: async (action) => {
      const { tried, error } = await send(castAction(action));
      return tried && tried.ok ? { ok: true, above: tried.above ?? 0 } : { ok: false, error: error ?? 'NOT CAST' };
    },
    onSpend: (action) => { void send(sheetAction('spend', action)); },
    onImprove: (action) => { void send(sheetAction('improve', action)); },
  };

  /** ROLL AGAIN, or a die added, on its last roll, as the table's takeRollOffer answers. */
  const takeOffer = async (id: unknown, feature: unknown) => {
    const { redo } = offered.current;
    if (id !== offered.current.id || !redo) return { ok: false, error: 'That isn\'t offered on this roll any more' };
    const { tried, error, hit } = await send({ act: 'offer', feature, redo }, gm, true);
    if (tried?.ok && tried.made) won.current = wonAfter(won.current, current.current, lastLine.current, tried.made, hit);
    return error ? { ok: false, error } : { ok: true };
  };

  /** THE GM'S HAND's GIVE AN ITEM: one of the draft's items onto the gear, or every one of them with none named; whether it went. */
  const give = async (item: string | null) => (await send(giveAction(item))).error === null;

  /** What THE GM'S HAND does (GIVE XP, GIVE A LEVEL), always as the GM, whichever way the switch is; whether it went. */
  const gmDoes = async (action: TrySheetAction) => (await send(action, true)).error === null;

  /** What a typed hit would take through the character's resistances (8t3b); none when the server says no. */
  const workOut = async (parts: { value: number; type?: string }[], how: { rolls?: Record<string, unknown>; critical?: boolean } = {}) => {
    const { tried } = await send({ act: 'taken', parts, ...how });
    return tried && tried.ok ? tried.hit ?? null : null;
  };

  /**
   * TURNS' BEGIN, NEXT TURN or END OF ROUND (8t4a) on the character and its pretend `token`, EACH TURN rolled unless `effects` is
   * off: the token and conditions it leaves and the log's lines, or the server's refusal.
   */
  const turn = async (moment: TurnMoment, token: PretendToken, effects = true, dying: DownKept | null = null) => {
    const { tried, error } = await send({ act: 'turn', moment, token, effects, dying });
    return tried && tried.ok && tried.turn ? { made: tried.turn, error: null } : { made: null, error: error ?? 'NOT DONE' };
  };

  /**
   * The character down (8t4b): its health just changed ('health'), DEATH SAVE ('save') or A TURN GOES BY ('turn'), with its state as
   * TRY IT keeps it; what the server made of it, or its refusal, said by the DYING box.
   */
  const down = async (ask: { kind: 'health' | 'save' | 'turn'; dying: DownKept | null } & Record<string, unknown>) => {
    const { tried, error } = await send({ act: 'dying', ...ask }, gm, true);
    return tried && tried.ok && tried.down ? { made: tried.down, error: null } : { made: null, error: error ?? 'NOT DONE' };
  };

  /**
   * ATTACK IT's DAMAGE (8t5a) on the NPC to fight, `target` its name and resistances by hand, under THE TABLE's APPLY DAMAGE (8t5b,
   * the draft's where not given): what it takes, or the refusal. `how` what its armor needs to know of the hit (2026-12-29).
   */
  const strike = async (target: { name: string; hand: unknown[]; sheet?: Record<string, unknown> }, parts: { value: number; type?: string }[], apply?: string,
    how: { armor?: string; critical?: boolean; rolls?: Record<string, unknown> } = {}) => {
    const { tried, error } = await send({ act: 'strike', target, parts, ...how, ...(apply ? { apply } : {}) }, gm, true);
    return tried && tried.ok && tried.struck ? { struck: tried.struck, error: null } : { struck: null, error: error ?? 'NOT DONE' };
  };

  /**
   * IT HITS BACK (8t5c): the NPC's typed attack at the character, its rolls to the tray: whether it hit and what it takes, or the
   * refusal, said beside the attack.
   */
  const hitBack = async (attack: Record<string, unknown>) => {
    const { tried, error } = await send({ act: 'hitBack', attack }, gm, true);
    return tried && tried.ok && tried.back ? { back: tried.back, error: null } : { back: null, error: error ?? 'NOT DONE' };
  };

  return { sheet, type, reset, refused, actions, takeOffer, give, gmDoes, workOut, turn, down, strike, hitBack };
}
