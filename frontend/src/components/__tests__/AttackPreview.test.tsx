import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AttackPreview } from '../AttackPreview';
import { drawAttack } from '../../utils/attackDraw';

vi.mock('../../utils/attackDraw', () => ({ drawAttack: vi.fn() }));

/** The builder's PREVIEW of an animation (approved mockup weapon-animations, section 3, 2026-12-22), its clock run by hand. */
let now = 0;
let waiting: (() => void) | null = null;
const run = (ms: number) => { now += ms; const step = waiting; waiting = null; step?.(); };
const motion = (less: boolean) => { window.matchMedia = (() => ({ matches: less })) as never; };

beforeEach(() => {
  now = 0;
  waiting = null;
  vi.clearAllMocks();
  motion(false);
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => { waiting = cb; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => { waiting = null; });
  HTMLCanvasElement.prototype.getContext = (() => new Proxy({}, { get: () => () => {}, set: () => true })) as never;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const last = () => { const [, id, t, a, b, , color] = vi.mocked(drawAttack).mock.calls.at(-1)!; return { id, t, a, b, color }; };

describe('the preview', () => {
  it('plays what is picked in its color, over and over', () => {
    render(<AttackPreview animation="beam" way="ranged" damageType="cold" of="Ray" />);
    expect(last()).toMatchObject({ id: 'beam', t: 0, color: '#7fd8ff' });
    run(260);
    expect(last().t).toBeCloseTo(0.5);
    const from = last().a.x;
    run(1300);
    run(0);
    expect(last()).toMatchObject({ t: 0 });
    expect(last().a.x).toBe(from);
  });

  it('MELEE dashes in before it strikes', () => {
    render(<AttackPreview animation="slash" way="melee" of="Saber" />);
    expect(drawAttack).not.toHaveBeenCalled();
    run(200);
    expect(last()).toMatchObject({ id: 'slash', t: 0, color: '#ff4444' });
    expect(last().b.x - last().a.x).toBeLessThan(50);
  });

  it('asked for less motion: once, and again only when pressed or another is picked', () => {
    motion(true);
    const { rerender } = render(<AttackPreview animation="shot" way="ranged" of="Bow" />);
    run(1500);
    expect(waiting).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Play SHOT for Bow' }));
    expect(waiting).not.toBeNull();
    run(1500);
    expect(waiting).toBeNull();
    rerender(<AttackPreview animation="arrow" way="ranged" of="Bow" />);
    expect(waiting).not.toBeNull();
  });

  it('gone, nothing is left running', () => {
    const { unmount } = render(<AttackPreview animation="shot" way="ranged" of="Bow" />);
    unmount();
    expect(waiting).toBeNull();
  });
});
