import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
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
import type { HealPerson, RollHeal } from '../../sheets/healTo';

/** HEAL ▾ in the dice tray (2026-12-15; approved mockup docs/mockups/healing-spells.html, section 2): under a line the server says may be sent. */

const GRACE: RollHeal = { rollId: 7, what: 'Shared Grace', from: 'Mira', total: 20, how: 'split', left: 20, healed: [] };
const PEOPLE: HealPerson[] = [
  { locationId: 1, name: 'KES', current: 5, max: 24, state: null, healed: false },
  { locationId: 2, name: 'SAM', current: 0, max: 18, state: 'down', healed: false },
  { locationId: 3, name: 'OLD ROOK', current: 0, max: 9, state: 'dead', healed: false },
];
let people: HealPerson[];
let answer: unknown;
const tray = (heal?: RollHeal, gm = false) => {
  const emit = vi.fn((event: string, _payload: unknown, ack?: (a: unknown) => void) => {
    if (event === 'healPreview') ack!({ ok: true, targets: people });
    if (event === 'healRoll') ack!(answer);
  });
  const socketRef = { current: { emit, on: vi.fn(), off: vi.fn() } };
  render(<DiceTrayWindow pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} socketRef={socketRef} openHistory gm={gm} healTargets={[1, 2, 3].map((id) => ({ id, name: '', inFight: false }))} />);
  const handler = (name: string) => socketRef.current.on.mock.calls.find((c: unknown[]) => c[0] === name)![1] as (d: unknown) => void;
  act(() => handler('diceRollHistory')([{ total: 20, results: {}, color: '#00ff00', historyString: 'Mira rolled Shared Grace HEALING 18 + 2 = 20', ...(heal ? { heal } : {}) }]));
  return { emit, handler, sent: () => emit.mock.calls.filter((c) => c[0] === 'healRoll').map((c) => c[1]) };
};
const open = () => { fireEvent.click(screen.getByRole('button', { name: 'Heal with Shared Grace' })); return within(screen.getByRole('group', { name: 'HEAL WITH SHARED GRACE (20)' })); };
const foot = () => screen.getByRole('status', { name: 'Who and how much' }).textContent;

beforeEach(() => { people = PEOPLE; answer = { ok: true, healed: ['KES'] }; });
afterEach(() => cleanup());

describe('HEAL under a line', () => {
  it('only on a line this person may send', () => {
    tray();
    expect(screen.queryByRole('button', { name: /^Heal with/ })).toBeNull();
  });

  it('SPLIT: an amount each, what is left, never more; the dead not offered; sent, and shut', async () => {
    const t = tray(GRACE);
    const box = open();
    expect(t.emit).toHaveBeenCalledWith('healPreview', { rollId: 7, ids: [1, 2, 3] }, expect.any(Function));
    expect(box.getByRole('checkbox', { name: 'OLD ROOK' })).toHaveProperty('disabled', true);
    expect(box.getAllByTestId('heal-health').map((e) => e.textContent)).toEqual(['5 / 24', 'DOWN', 'DEAD']);
    fireEvent.click(box.getByRole('checkbox', { name: 'SAM' }));
    fireEvent.change(box.getByRole('textbox', { name: 'How much to SAM' }), { target: { value: '8x' } });
    expect(box.getByTestId('heal-would').textContent).toBe('BACK UP, 0 → 8');
    fireEvent.click(box.getByRole('checkbox', { name: 'KES' }));
    expect(foot()).toBe('0 OF 20 LEFT');
    fireEvent.change(box.getByRole('textbox', { name: 'How much to KES' }), { target: { value: '15' } });
    expect(foot()).toBe('3 MORE THAN IS LEFT');
    expect(box.getByRole('button', { name: 'HEAL' })).toHaveProperty('disabled', true);
    fireEvent.change(box.getByRole('textbox', { name: 'How much to KES' }), { target: { value: '5' } });
    fireEvent.click(box.getByRole('button', { name: 'HEAL' }));
    expect(t.sent()).toEqual([{ rollId: 7, targets: [{ locationId: 1, amount: 5 }, { locationId: 2, amount: 8 }] }]);
    await waitFor(() => expect(screen.queryByRole('group', { name: /HEAL WITH/ })).toBeNull());
    act(() => t.handler('rollHealed')({ ...GRACE, left: 7, healed: [{ name: 'KES', amount: 5 }, { name: 'SAM', amount: 8 }] }));
    expect(screen.getByTestId('heal-left').textContent).toBe('7 OF 20 LEFT');
    expect(screen.getByTestId('healed').textContent).toBe('HEALED → KES 5, SAM 8');
    act(() => t.handler('rollHealed')({ ...GRACE, left: 0, healed: [{ name: 'KES', amount: 20 }] }));
    expect(screen.queryByRole('button', { name: 'Heal with Shared Grace' })).toBeNull();
  });

  it('ONE: one person, the next in the first\'s place; the GM any number; done once it healed, but for the GM', () => {
    const t = tray({ ...GRACE, how: 'one' });
    const box = open();
    fireEvent.click(box.getByRole('radio', { name: 'KES' }));
    fireEvent.click(box.getByRole('radio', { name: 'SAM' }));
    expect(foot()).toBe('1 picked');
    fireEvent.click(box.getByRole('button', { name: 'HEAL' }));
    expect(t.sent()[0]).toEqual({ rollId: 7, targets: [{ locationId: 2 }] });
    act(() => t.handler('rollHealed')({ ...GRACE, how: 'one', healed: [{ name: 'SAM', amount: 20 }] }));
    expect(screen.queryByRole('button', { name: 'Heal with Shared Grace' })).toBeNull();
    cleanup();
    tray({ ...GRACE, how: 'one' }, true);
    const gms = open();
    fireEvent.click(gms.getByRole('checkbox', { name: 'KES' }));
    fireEvent.click(gms.getByRole('checkbox', { name: 'SAM' }));
    expect(foot()).toBe('2 picked');
  });

  it('EACH: one it healed already is said and can\'t be picked; why the server said no; CANCEL lets go', async () => {
    people = [{ ...PEOPLE[0], healed: true }, PEOPLE[1]];
    answer = { ok: false, error: 'SAM has no health set' };
    tray({ ...GRACE, how: 'each' });
    const box = open();
    expect(box.getByRole('checkbox', { name: 'KES' })).toHaveProperty('disabled', true);
    fireEvent.click(box.getByRole('checkbox', { name: 'SAM' }));
    fireEvent.click(box.getByRole('button', { name: 'HEAL' }));
    await waitFor(() => expect(box.getByRole('alert').textContent).toBe('SAM has no health set'));
    fireEvent.click(box.getByRole('button', { name: 'CANCEL' }));
    open();
    expect(foot()).toBe('Pick who it heals.');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('nobody here to heal, said', () => {
    people = [];
    tray(GRACE);
    expect(open().getByText('Nobody here to heal.')).toBeTruthy();
  });
});
