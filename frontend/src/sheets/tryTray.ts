// TRY IT's dice tray (8t2b; approved mockup docs/mockups/try-it-catch-up.html, 2026-12-02, Q1 A): the players' own
// DICE_TRAY.EXE, its 3D throw and history and board, fed by a pretend socket that only TRY IT's tries talk to, so a roll
// tried looks exactly as the table will see it and never reaches the table. AS THE PLAYER, a roll is shown in the players'
// words where its target is kept from them, as the server sends each person theirs (backend utils/rollSeen.js rollFor).

import type { TryRoll } from './systemsApi';
import { healOf, withHealNews } from './healTo';
import { withHealing, type TryHealing } from './tryHeal';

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
   * it listens (DiceTray.tsx). Anything asked with an answer is answered by its `answers`, or else with nothing.
   */
  emit: (event: string, payload?: unknown, ack?: (answer: never) => void) => void;
  /** A roll heard: kept in the history and thrown in the tray if it is open. Gives the HEALING kept with it, or null. */
  hear: (roll: TryRoll) => TryHealing | null;
  /** Who answers an ask of the tray's, as a server would: HEAL ▾'s picker and send (2026-12-16). */
  answers: (event: string, fn: (payload: never) => unknown) => void;
  /** A HEALING in the history, by its number; null once it is gone from it. */
  healing: (rollId: unknown) => TryHealing | null;
  /** A HEALING's news, who it healed: kept, and told to an open tray. */
  healed: (news: TryHealing) => void;
  /** Every roll forgotten (RESET TO THE SAMPLE), and an open tray's history emptied. */
  clear: () => void;
}

export const pretendTraySocket = (): PretendTraySocket => {
  const listeners = new Map<string, Set<Listener>>();
  let history: TryRoll[] = [];
  let healings = 0;
  const asked = new Map<string, (payload: never) => unknown>();
  const fire = (event: string, ...args: unknown[]) => {
    for (const fn of [...(listeners.get(event) ?? [])]) fn(...args);
  };
  return {
    on: (event, fn) => { if (!listeners.has(event)) listeners.set(event, new Set()); listeners.get(event)!.add(fn); },
    off: (event, fn) => { listeners.get(event)?.delete(fn); },
    emit: (event, payload, ack) => {
      if (event === 'requestDiceHistory') { queueMicrotask(() => fire('diceRollHistory', [...history])); return; }
      // A moment later, as a server would: the tray asks as it is drawn, before the page it is on is ready to answer.
      if (asked.has(event)) { void Promise.resolve().then(() => asked.get(event)!(payload as never)).then((a) => ack?.(a as never)); return; }
      // No hits wait under a tried roll (useWaitingLines asks): none, so nothing is offered to APPLY.
      const answer = (typeof ack === 'function' ? ack : typeof payload === 'function' ? payload : null) as ((a: unknown) => void) | null;
      if (answer) answer({ lines: [] });
    },
    hear: (roll) => {
      if (roll.heal) healings += 1;
      const kept = withHealing(roll, healings);
      history = [...history, kept].slice(-MOST_TRAY_ROLLS);
      fire('diceRollBroadcast', kept);
      return healOf(kept) as TryHealing | null;
    },
    answers: (event, fn) => { asked.set(event, fn); },
    healing: (rollId) => (history.map(healOf).find((h) => h?.rollId === rollId) as TryHealing | undefined) ?? null,
    healed: (news) => {
      history = withHealNews(history, news);
      fire('rollHealed', news);
    },
    clear: () => {
      history = [];
      fire('diceRollHistory', []);
    },
  };
};
