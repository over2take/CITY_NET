// TRY IT's dice tray (8t2b; approved mockup docs/mockups/try-it-catch-up.html, 2026-12-02, Q1 A): the players' own
// DICE_TRAY.EXE, its 3D throw and history and board, fed by a pretend socket that only TRY IT's tries talk to, so a roll
// tried looks exactly as the table will see it and never reaches the table. AS THE PLAYER, a roll is shown in the players'
// words where its target is kept from them, as the server sends each person theirs (backend utils/rollSeen.js rollFor).

import type { TryRoll } from './systemsApi';

/** The most rolls the tray's history keeps, the newest last. */
export const MOST_TRAY_ROLLS = 50;

/** A roll as one person is sent it: the GM's whole; anyone else the players' words and board where it has them. */
export const rollFor = (roll: TryRoll, gm: boolean): TryRoll => {
  const { players, gm: gmOnly, ...sent } = roll as TryRoll & { players?: { historyText: string; board?: unknown } | null; gm?: object };
  if (gm) return { ...sent, ...(gmOnly || {}) } as TryRoll;
  if (!players) return sent as TryRoll;
  return { ...sent, historyString: players.historyText, board: players.board } as TryRoll;
};

type Listener = (...args: unknown[]) => void;

/** The socket the tray listens on (the part of socket.io it uses), with TRY IT's own ways in. */
export interface PretendTraySocket {
  on: (event: string, fn: Listener) => void;
  off: (event: string, fn: Listener) => void;
  /**
   * The tray asking for its history is answered with the rolls heard, a moment later as a server would: the tray asks before
   * it listens (DiceTray.tsx). Anything asked with an answer is answered with nothing.
   */
  emit: (event: string, payload?: unknown, ack?: (answer: never) => void) => void;
  /** A roll heard: kept in the history and thrown in the tray if it is open. */
  hear: (roll: TryRoll) => void;
  /** Every roll forgotten (RESET TO THE SAMPLE), and an open tray's history emptied. */
  clear: () => void;
}

export const pretendTraySocket = (): PretendTraySocket => {
  const listeners = new Map<string, Set<Listener>>();
  let history: TryRoll[] = [];
  const fire = (event: string, ...args: unknown[]) => {
    for (const fn of [...(listeners.get(event) ?? [])]) fn(...args);
  };
  return {
    on: (event, fn) => { if (!listeners.has(event)) listeners.set(event, new Set()); listeners.get(event)!.add(fn); },
    off: (event, fn) => { listeners.get(event)?.delete(fn); },
    emit: (event, payload, ack) => {
      if (event === 'requestDiceHistory') { queueMicrotask(() => fire('diceRollHistory', [...history])); return; }
      // No hits wait under a tried roll (useWaitingLines asks): none, so nothing is offered to APPLY.
      const answer = (typeof ack === 'function' ? ack : typeof payload === 'function' ? payload : null) as ((a: unknown) => void) | null;
      if (answer) answer({ lines: [] });
    },
    hear: (roll) => {
      history = [...history, roll].slice(-MOST_TRAY_ROLLS);
      fire('diceRollBroadcast', roll);
    },
    clear: () => {
      history = [];
      fire('diceRollHistory', []);
    },
  };
};
