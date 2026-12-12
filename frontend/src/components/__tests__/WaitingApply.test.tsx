import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act, within, cleanup, fireEvent, waitFor } from '@testing-library/react';

vi.mock('../DraggableWindow', () => ({
  DraggableWindow: ({ children, titleControls }: { children: React.ReactNode; titleControls?: React.ReactNode }) => <div>{titleControls}{children}</div>,
  NotifyBell: () => null,
}));
vi.mock('@react-three/fiber', () => ({
  Canvas: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  useThree: () => ({ scene: { children: [], add: vi.fn(), remove: vi.fn() }, camera: { lookAt: vi.fn(), position: { set: vi.fn() } } }),
  useFrame: () => {},
}));
vi.mock('../../assets/lets-icons--paper-fill.svg', () => ({ default: 'paper-fill.svg' }));
vi.mock('../../assets/lets-icons--paper-light.svg', () => ({ default: 'paper-light.svg' }));

import { DiceTrayWindow } from '../DiceTray';

/**
 * APPLY and DISMISS from the dice tray (8w1; approved mockup docs/mockups/waiting-hits-quicker.html, section 1): under a line a
 * hit waits under, for whoever the server says may apply it; pressed, the hit is applied or dismissed through waitingHitAct and
 * the line says so; asked again when a token's waiting hits change.
 */

const line = (historyString: string, rollId?: number) => ({ total: 7, results: {}, color: '#00ff00', historyString, ...(rollId ? { rollId } : {}) });
const GOBLIN = 'Kes rolled Cutlass DAMAGE 1d8 [(5) + 2 = 7] → GOBLIN A · WAITING ON ITS HEALTH · WOULD TAKE 7 OF 7';
const SENT = 'SENT BY GM · Frag Grenade (from KES) → GOBLIN B · WAITING ON ITS HEALTH · WOULD TAKE 5 OF 10';

let mayApply: { rollId: number; hitId: number; locationId: number }[];
let actAnswer: unknown;
const tray = (lines: unknown[]) => {
  const handlers = new Map<string, (...a: unknown[]) => void>();
  const emit = vi.fn((event: string, _payload: unknown, ack?: (a: unknown) => void) => {
    if (event === 'waitingOnLines' && ack) ack({ ok: true, lines: mayApply });
    if (event === 'waitingHitAct' && ack) ack(actAnswer);
  });
  const socketRef = { current: { emit, on: vi.fn((e: string, fn: (...a: unknown[]) => void) => handlers.set(e, fn)), off: vi.fn() } };
  render(<DiceTrayWindow pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} socketRef={socketRef} openHistory />);
  act(() => handlers.get('diceRollHistory')!(lines));
  return { emit, handlers };
};

afterEach(() => { cleanup(); mayApply = []; actAnswer = { ok: true, done: 1 }; });

describe('APPLY and DISMISS in the dice tray', () => {
  it('asks about the lines that say a roll, each once; buttons only under those it may apply', async () => {
    mayApply = [{ rollId: 21, hitId: 5, locationId: 3 }];
    const t = tray([line('Kes rolled 1d20 [(15) + 6 = 21]'), line(GOBLIN, 21), line(SENT, 22)]);
    await waitFor(() => expect(screen.getAllByRole('group', { name: 'The waiting hit' })).toHaveLength(1));
    expect(t.emit).toHaveBeenCalledWith('waitingOnLines', { rollIds: [21, 22] }, expect.any(Function));
    const g = screen.getByRole('group', { name: 'The waiting hit' });
    // Under the goblin's line, not the sent one's.
    expect(g.parentElement!.textContent).toContain('GOBLIN A');
    expect(g.parentElement!.textContent).not.toContain('GOBLIN B');
    expect(within(g).getByRole('button', { name: 'APPLY' })).toBeTruthy();
    expect(within(g).getByRole('button', { name: 'DISMISS' })).toBeTruthy();
  });

  it('APPLY applies that hit on its token and the line says APPLIED; DISMISS says DISMISSED', async () => {
    mayApply = [{ rollId: 21, hitId: 5, locationId: 3 }, { rollId: 22, hitId: 6, locationId: 4 }];
    const t = tray([line(GOBLIN, 21), line(SENT, 22)]);
    await waitFor(() => expect(screen.getAllByRole('group', { name: 'The waiting hit' })).toHaveLength(2));
    const [first, second] = screen.getAllByRole('group', { name: 'The waiting hit' });
    fireEvent.click(within(first).getByRole('button', { name: 'APPLY' }));
    expect(t.emit).toHaveBeenCalledWith('waitingHitAct', { act: 'apply', locationId: 3, hitId: 5 }, expect.any(Function));
    fireEvent.click(within(second).getByRole('button', { name: 'DISMISS' }));
    expect(t.emit).toHaveBeenCalledWith('waitingHitAct', { act: 'dismiss', locationId: 4, hitId: 6 }, expect.any(Function));
    expect(screen.getAllByTestId('waiting-done').map((d) => d.textContent)).toEqual(['APPLIED', 'DISMISSED']);
    expect(screen.queryByRole('group', { name: 'The waiting hit' })).toBeNull();
  });

  it('a refusal said beside the buttons, which stay', async () => {
    mayApply = [{ rollId: 21, hitId: 5, locationId: 3 }];
    actAnswer = { ok: false, error: 'No such hit waiting' };
    tray([line(GOBLIN, 21)]);
    const g = await screen.findByRole('group', { name: 'The waiting hit' });
    fireEvent.click(within(g).getByRole('button', { name: 'APPLY' }));
    expect(within(g).getByRole('alert').textContent).toBe('No such hit waiting');
    expect(screen.queryByTestId('waiting-done')).toBeNull();
  });

  it('asked again when a token\'s waiting hits change: applied elsewhere, the buttons go', async () => {
    mayApply = [{ rollId: 21, hitId: 5, locationId: 3 }];
    const t = tray([line(GOBLIN, 21)]);
    await screen.findByRole('group', { name: 'The waiting hit' });
    mayApply = [];
    act(() => t.handlers.get('waitingHitsChanged')!({ locationId: 3 }));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'The waiting hit' })).toBeNull());
  });

  it('no line saying a roll: nothing asked', () => {
    const t = tray([line('Kes rolled 1d20 [(15) + 6 = 21]')]);
    expect(t.emit.mock.calls.some((c) => c[0] === 'waitingOnLines')).toBe(false);
  });
});

describe('a SAVE\'s ALL, HALF and NONE in the tray (9d6c3b; approved mockup save-spell-target)', () => {
  const SAVE_LINE = 'Kes rolled Ember Fan DAMAGE 13 FIRE [13] = 13 FIRE DMG → 6 FIRE DMG on a save\nSAVE: MIGHT · DC 8\n→ JACK · WOULD TAKE 6 OF 13 · WAITING ON ITS HEALTH';

  it('ALL and HALF with what each would take, and NONE; each does its act, the line saying it after', async () => {
    mayApply = [{ rollId: 31, hitId: 7, locationId: 9, save: 'MIGHT · DC 8 · HALF', taken: 6, halfTaken: 3 } as never, { rollId: 32, hitId: 8, locationId: 9, save: 'MIGHT · DC 8 · HALF', taken: 6, halfTaken: 3 } as never,
      { rollId: 33, hitId: 10, locationId: 9, save: 'MIGHT · DC 8 · HALF', taken: null, halfTaken: null } as never];
    const t = tray([line(SAVE_LINE, 31), line(SAVE_LINE, 32), line(SAVE_LINE, 33)]);
    await waitFor(() => expect(screen.getAllByRole('group', { name: 'How the hit lands' })).toHaveLength(3));
    const [first, second, third] = screen.getAllByRole('group', { name: 'How the hit lands' });
    expect(within(first).getAllByRole('button').map((b) => b.textContent)).toEqual(['ALL · 6', 'HALF · 3', 'NONE']);
    // Its numbers kept from this viewer: the words alone.
    expect(within(third).getAllByRole('button').map((b) => b.textContent)).toEqual(['ALL', 'HALF', 'NONE']);
    expect(screen.queryByRole('group', { name: 'The waiting hit' })).toBeNull();
    fireEvent.click(within(first).getByRole('button', { name: 'HALF · 3' }));
    expect(t.emit).toHaveBeenCalledWith('waitingHitAct', { act: 'half', locationId: 9, hitId: 7 }, expect.any(Function));
    fireEvent.click(within(second).getByRole('button', { name: 'NONE' }));
    expect(t.emit).toHaveBeenCalledWith('waitingHitAct', { act: 'dismiss', locationId: 9, hitId: 8 }, expect.any(Function));
    fireEvent.click(within(third).getByRole('button', { name: 'ALL' }));
    expect(t.emit).toHaveBeenCalledWith('waitingHitAct', { act: 'apply', locationId: 9, hitId: 10 }, expect.any(Function));
    expect(screen.getAllByTestId('waiting-done').map((d) => d.textContent)).toEqual(['SAVED: HALF · APPLIED', 'SAVED: NONE', 'ALL · APPLIED']);
  });
});
