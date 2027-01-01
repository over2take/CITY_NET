// What the GM's windows ask of the server on a sheet that isn't the asker's own: a player's (`username`), or an NPC's by its sheet
// (`npc_id`) and, for what is rolled, by its token (`location_id`). One place (2026-12-15), so a player's sheet in the GM's view, an
// NPC's, and an NPC the GM gave a player all do the same things the same way; a player's own sheet is hooks/usePlayerSheet.ts.
// The server decides who may do what (backend sockets/choices.js withCaller, sockets/index.js rollSheetOf).

import type { RollPick } from './types';
import { pickSent } from './featureRolls';
import type { CastAction, CastAnswer, GearRollAnswer } from './casting';
import type { ChoicesAction } from './choicesShown';
import type { GearDiceRead } from './gearDice';
import type { ItemAction } from './gearItems';
import type { CountAnswer, CountKind } from './gearTypes';
import type { ImproveAction } from './improveShown';
import type { SpendAction } from './spendShown';

/** Whose sheet: the player named, or the NPC by its sheet. */
export type Whose = { username: string } | { npc_id: number };
/** Who rolls: the same, or an NPC by its token on the map. */
export type RollsAs = Whose | { location_id: number };

/** What is asked of the socket here. */
interface Socket { emit: (event: string, ...args: unknown[]) => void }

/** How long an answer is waited for; past it, none. */
export const ANSWER_MS = 5000;
const asked = <T>(socket: Socket, event: string, payload: object): Promise<T | null> => new Promise((resolve) => {
  const timer = setTimeout(() => resolve(null), ANSWER_MS);
  socket.emit(event, payload, (answer: T) => { clearTimeout(timer); resolve(answer ?? null); });
});

/** Rolls from the sheet, and its gear's worked-out numbers: a stat's roll, a line's HIT or DAMAGE, one box read, or every line. */
export const rollsOn = (socket: Socket, as: RollsAs) => ({
  onRoll: (fieldId: string, luck?: number, luckNegate?: boolean, pick?: RollPick) => socket.emit('requestSheetRoll',
    { fieldId, ...as, ...(luck ? { luck } : {}), ...(luckNegate ? { luckNegate } : {}), ...pickSent(pick) }),
  // Answered (9d6c2): rolled, and whether it settled a waiting attack; `aim` (9d6c3b), a save spell's DAMAGE at one; `changes`, what is
  // picked beside a HIT (2026-12-29).
  onGearRoll: (line: number, column: string, above?: number, aim?: boolean, changes?: string[], luck?: number) =>
    asked<GearRollAnswer>(socket, 'requestSheetRoll', { gear: { line, column, ...(above ? { above } : {}), ...(aim ? { aim } : {}), ...(changes?.length ? { changes } : {}), ...(luck ? { luck } : {}) }, ...as }),
  onReadGearDice: (text: string) => asked<GearDiceRead>(socket, 'readGearDice', { text, ...as }),
  onReadGearLines: async (texts: string[]) => {
    const answer = await asked<{ ok: boolean; reads?: GearDiceRead[] }>(socket, 'readGearLines', { texts, ...as });
    return answer?.ok ? answer.reads ?? null : null;
  },
});

/** What only the GM does on another's sheet: the level record put right, purchases settled, IMPROVE BY USE's marks. */
export const gmActsOn = (socket: Socket, whose: Whose) => ({
  onLevel: (action: Record<string, unknown>) => socket.emit('levelAction', { ...action, ...whose }),
  onSpend: (action: SpendAction) => socket.emit('spendAction', { ...action, ...whose }),
  onImprove: (action: ImproveAction) => socket.emit('improveAction', { ...action, ...whose }),
});

/** Which tokens, asked: for the rest named, or (none) for recovery dice, which heal one. */
export interface Which<T> { rest?: string; tokens: T[]; again: (ids: number[]) => void }
/**
 * Resting and recovery dice on it. A player's heal their tokens; an NPC's the token its sheet was opened from (`at`), or, opened
 * from the library on several, the ones `ask` finds out (backend sheets/rests.js takeNpcRest, sheets/recover.js).
 */
export const restsOn = <T,>(socket: Socket, whose: Whose, at: number | undefined, ask: (which: Which<T>) => void) => {
  const send = (event: string, payload: { rest?: string }, named: (ids: number[]) => object) => {
    if (!('npc_id' in whose)) { socket.emit(event, { ...payload, ...whose }); return; }
    const go = (ids: number[] | null) => socket.emit(event, { ...payload, ...whose, ...(ids ? named(ids) : {}) },
      (answer?: { ask?: T[] }) => { if (answer?.ask?.length) ask({ ...(payload.rest ? { rest: payload.rest } : {}), tokens: answer.ask, again: go }); });
    go(at === undefined ? null : [at]);
  };
  return {
    onRestTake: (rest: string) => send('restTake', { rest }, (ids) => ({ at: ids })),
    onRecoverySpend: (pool: string, count: number) => send('recoverySpend', { pool, count } as { rest?: string }, (ids) => ({ at: ids[0] })),
  };
};

/**
 * What is done on the sheet: picks and uses, WEAR, ATTUNE and PREPARE, FIRE and RELOAD, CAST. `locationId` the token an NPC's sheet was
 * opened from: what its conditions stop is read off that one, as a sheet can be on several (2026-12-22).
 */
export const actsOn = (socket: Socket, whose: Whose, locationId?: number) => ({
  onChoices: (action: ChoicesAction) => socket.emit('choicesAction', { ...action, ...whose, ...(action.kind === 'turnUse' && locationId !== undefined ? { location_id: locationId } : {}) }),
  onItem: (action: ItemAction) => socket.emit('itemAction', { ...action, ...whose }),
  onGearCount: (line: number, column: string, kind: CountKind, from?: number) =>
    asked<CountAnswer>(socket, 'countAction', { kind, line, column, ...whose, ...(from !== undefined ? { from } : {}) }),
  onCast: (action: CastAction) => asked<CastAnswer>(socket, 'castFromPool', { ...action, ...whose }),
});
