// What the GM's windows ask of the server on a sheet that isn't the asker's own: a player's (`username`), or an NPC's by its sheet
// (`npc_id`) and, for what is rolled, by its token (`location_id`). One place (2026-12-15), so a player's sheet in the GM's view, an
// NPC's, and an NPC the GM gave a player all do the same things the same way; a player's own sheet is hooks/usePlayerSheet.ts.
// The server decides who may do what (backend sockets/choices.js withCaller, sockets/index.js rollSheetOf).

import type { RollPick } from './types';
import type { CastAction, CastAnswer, GearRollAnswer } from './casting';
import type { ChoicesAction } from './choicesShown';
import type { GearDiceRead } from './gearDice';
import type { ItemAction } from './gearItems';
import type { CountAnswer, CountKind } from './gearTypes';

/** Whose sheet: the player named, or the NPC by its sheet. */
export type Whose = { username: string } | { npc_id: number };
/** Who rolls: the same, or an NPC by its token on the map. */
export type RollsAs = Whose | { location_id: number };

/** What is asked of the socket here. */
interface Socket { emit: (event: string, ...args: unknown[]) => void }

/** How long an answer is waited for; past it, none. */
export const ANSWER_MS = 5000;
const ask = <T>(socket: Socket, event: string, payload: object): Promise<T | null> => new Promise((resolve) => {
  const timer = setTimeout(() => resolve(null), ANSWER_MS);
  socket.emit(event, payload, (answer: T) => { clearTimeout(timer); resolve(answer ?? null); });
});

/** Rolls from the sheet, and its gear's worked-out numbers: a stat's roll, a line's HIT or DAMAGE, one box read, or every line. */
export const rollsOn = (socket: Socket, as: RollsAs) => ({
  onRoll: (fieldId: string, luck?: number, luckNegate?: boolean, pick?: RollPick) => socket.emit('requestSheetRoll',
    { fieldId, ...as, ...(luck ? { luck } : {}), ...(luckNegate ? { luckNegate } : {}), ...(pick ? { rollId: pick.rollId, changes: pick.changes } : {}) }),
  // Answered (9d6c2): rolled, and whether it settled a waiting attack; `aim` (9d6c3b), a save spell's DAMAGE at one.
  onGearRoll: (line: number, column: string, above?: number, aim?: boolean) =>
    ask<GearRollAnswer>(socket, 'requestSheetRoll', { gear: { line, column, ...(above ? { above } : {}), ...(aim ? { aim } : {}) }, ...as }),
  onReadGearDice: (text: string) => ask<GearDiceRead>(socket, 'readGearDice', { text, ...as }),
  onReadGearLines: async (texts: string[]) => {
    const answer = await ask<{ ok: boolean; reads?: GearDiceRead[] }>(socket, 'readGearLines', { texts, ...as });
    return answer?.ok ? answer.reads ?? null : null;
  },
});

/** What is done on the sheet: picks and uses, WEAR, ATTUNE and PREPARE, FIRE and RELOAD, CAST. */
export const actsOn = (socket: Socket, whose: Whose) => ({
  onChoices: (action: ChoicesAction) => socket.emit('choicesAction', { ...action, ...whose }),
  onItem: (action: ItemAction) => socket.emit('itemAction', { ...action, ...whose }),
  onGearCount: (line: number, column: string, kind: CountKind, from?: number) =>
    ask<CountAnswer>(socket, 'countAction', { kind, line, column, ...whose, ...(from !== undefined ? { from } : {}) }),
  onCast: (action: CastAction) => ask<CastAnswer>(socket, 'castFromPool', { ...action, ...whose }),
});
