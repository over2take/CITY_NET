import { describe, it, expect, vi } from 'vitest';
import { rollFor, pretendTraySocket, MOST_TRAY_ROLLS } from '../tryTray';
import type { TryRoll } from '../systemsApi';

/**
 * TRY IT's dice tray (8t2b). Approved mockup try-it-catch-up (2026-12-02, Q1 A): the players' own DICE_TRAY.EXE on a pretend
 * socket only TRY IT talks to, each roll shown as the server would send it to the GM or to a player.
 */

const roll = (n: number, more: object = {}): TryRoll => ({ historyString: `Kes rolled ${n}`, total: n, ...more });

describe('a roll as each is sent it', () => {
  const kept = roll(14, { players: { historyText: 'Kes rolled 14 → THE OGRE', board: { label: 'TO HIT' } }, gm: { sendable: true }, board: { label: 'TO HIT', outcome: 'HIT' } });

  it('the GM: the whole of it, with what only the GM is told', () => {
    expect(rollFor(kept, true)).toEqual({ historyString: 'Kes rolled 14', total: 14, board: { label: 'TO HIT', outcome: 'HIT' }, sendable: true });
  });

  it('a player: the players\' words and board where it has them, never the GM\'s own', () => {
    expect(rollFor(kept, false)).toEqual({ historyString: 'Kes rolled 14 → THE OGRE', total: 14, board: { label: 'TO HIT' } });
    expect(rollFor(roll(3, { players: null }), false)).toEqual({ historyString: 'Kes rolled 3', total: 3 });
  });
});

/** A moment for the history to come back in. */
const answered = () => Promise.resolve();

describe('the pretend socket', () => {
  it('answers the history a moment after it is asked, as a server does: the tray asks before it listens', async () => {
    const s = pretendTraySocket();
    s.hear(roll(1));
    const history = vi.fn();
    s.emit('requestDiceHistory');
    s.on('diceRollHistory', history);
    expect(history).not.toHaveBeenCalled();
    await answered();
    expect(history).toHaveBeenCalledWith([roll(1)]);
  });

  it('a roll heard is thrown in an open tray, and kept for the history it asks for', async () => {
    const s = pretendTraySocket();
    const heard = vi.fn();
    const history = vi.fn();
    s.on('diceRollBroadcast', heard);
    s.on('diceRollHistory', history);
    s.hear(roll(1));
    expect(heard).toHaveBeenCalledWith(roll(1));
    s.emit('requestDiceHistory');
    await answered();
    expect(history).toHaveBeenLastCalledWith([roll(1)]);
    // Gone once it stops listening.
    s.off('diceRollBroadcast', heard);
    s.hear(roll(2));
    expect(heard).toHaveBeenCalledTimes(1);
    s.emit('requestDiceHistory');
    await answered();
    expect(history).toHaveBeenLastCalledWith([roll(1), roll(2)]);
  });

  it('heard with no tray open, kept all the same: a tray opened after finds it', async () => {
    const s = pretendTraySocket();
    s.hear(roll(7));
    const history = vi.fn();
    s.on('diceRollHistory', history);
    s.emit('requestDiceHistory');
    await answered();
    expect(history).toHaveBeenCalledWith([roll(7)]);
  });

  it('keeps the newest 50; CLEAR forgets them and empties an open tray', async () => {
    const s = pretendTraySocket();
    for (let i = 0; i <= MOST_TRAY_ROLLS; i += 1) s.hear(roll(i));
    const history = vi.fn();
    s.on('diceRollHistory', history);
    s.emit('requestDiceHistory');
    await answered();
    expect(MOST_TRAY_ROLLS).toBe(50);
    const kept = history.mock.calls[0][0] as TryRoll[];
    expect(kept).toHaveLength(50);
    expect(kept[0].total).toBe(1);
    s.clear();
    expect(history).toHaveBeenLastCalledWith([]);
    s.emit('requestDiceHistory');
    await answered();
    expect(history).toHaveBeenLastCalledWith([]);
    expect(history).toHaveBeenCalledTimes(3);
  });

  it('asked anything with an answer, it answers nothing waits (no hit waits under a tried roll)', () => {
    const s = pretendTraySocket();
    const ack = vi.fn();
    s.emit('waitingOnLines', { rollIds: [1] }, ack);
    expect(ack).toHaveBeenCalledWith({ lines: [] });
    const bare = vi.fn();
    s.emit('somethingElse', bare);
    expect(bare).toHaveBeenCalledWith({ lines: [] });
    // Nothing to answer, nothing thrown.
    expect(() => s.emit('requestSomething', { a: 1 })).not.toThrow();
  });
});
