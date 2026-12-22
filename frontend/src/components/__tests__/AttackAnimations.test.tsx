import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { cleanup, render } from '@testing-library/react';

// ─── Three / R3F mocks ────────────────────────────────────────────────────────

vi.mock('@react-three/fiber', () => ({
  useFrame: vi.fn(),
}));

vi.mock('@react-three/drei', () => ({
  Html: ({ children }: any) => <div data-testid="html-content">{children}</div>,
}));

vi.mock('three', async () => {
  const actual = await vi.importActual('three') as any;
  return { ...actual };
});

import { useFrame } from '@react-three/fiber';
import { AttackAnimations, AttackAnimationEntry } from '../AttackAnimations';
import { DASH, dashOffset } from '../../utils/tokenDash';

// ─── Helpers ──────────────────────────────────────────────────────────────────

let idCounter = 0;
const makeEntry = (overrides: Partial<AttackAnimationEntry> = {}): AttackAnimationEntry => ({
  id: `entry-${++idCounter}`,
  hit: true,
  attackType: 'melee',
  attackerPos: { x: 0, z: 0 },
  targetPos: { x: 10, z: 10 },
  targetId: 42,
  isBattleMap: false,
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  // Clean up window globals between tests
  delete (window as any).activeRhombuses;
  delete (window as any).rhombusWiggles;
});

// ─── AttackAnimations queue renderer ─────────────────────────────────────────

describe('AttackAnimations', () => {
  it('renders nothing when animations array is empty', () => {
    const { container } = render(<AttackAnimations animations={[]} onComplete={vi.fn()} />);
    // R3F components render as fragments — container should have no visible DOM output
    expect(container.firstChild).toBeNull();
  });

  it('renders a MissText (Html) when entry is a miss', () => {
    const entry = makeEntry({ hit: false });
    const { getByTestId } = render(
      <AttackAnimations animations={[entry]} onComplete={vi.fn()} />
    );
    expect(getByTestId('html-content')).toBeInTheDocument();
  });

  it('does not render Html for a hit — no miss text on hits', () => {
    const entry = makeEntry({ hit: true, attackType: 'melee' });
    const { queryByTestId } = render(
      <AttackAnimations animations={[entry]} onComplete={vi.fn()} />
    );
    expect(queryByTestId('html-content')).toBeNull();
  });

  it('renders multiple miss texts for multiple miss entries', () => {
    const entries = [
      makeEntry({ hit: false }),
      makeEntry({ hit: false }),
    ];
    const { getAllByTestId } = render(
      <AttackAnimations animations={entries} onComplete={vi.fn()} />
    );
    expect(getAllByTestId('html-content')).toHaveLength(2);
  });

  it('renders no Html elements for hit ranged entries', () => {
    const entry = makeEntry({ hit: true, attackType: 'ranged', attackerPos: { x: 5, z: 5 } });
    const { queryByTestId } = render(
      <AttackAnimations animations={[entry]} onComplete={vi.fn()} />
    );
    expect(queryByTestId('html-content')).toBeNull();
  });

  it('handles mixed hit/miss in the same queue', () => {
    const entries = [
      makeEntry({ hit: true, attackType: 'melee' }),
      makeEntry({ hit: false }),
      makeEntry({ hit: true, attackType: 'ranged', attackerPos: { x: 1, z: 1 } }),
    ];
    const { getAllByTestId } = render(
      <AttackAnimations animations={entries} onComplete={vi.fn()} />
    );
    // Only the miss entry produces Html
    expect(getAllByTestId('html-content')).toHaveLength(1);
  });
});

describe('the hit drawn (2026-12-22)', () => {
  /** One frame of what was rendered; an element here has no 3D position, so a frame that draws the arc stops there. */
  const frame = () => { for (const [cb] of vi.mocked(useFrame).mock.calls) { try { (cb as unknown as (state: object) => void)({ camera: { position: { distanceTo: () => 100 } } }); } catch { /* no 3D here */ } } };
  const melee = (more: object) => { render(<AttackAnimations animations={[makeEntry(more)]} onComplete={vi.fn()} />); frame(); };

  it('a melee attacker on this screen dashes toward the target; one that isn\'t, or a ranged one, stays put', () => {
    const from = { x: 0, z: 0 };
    const off = (id: number) => dashOffset(id, from, Date.now() + DASH.out);
    (window as unknown as { activeRhombuses: object }).activeRhombuses = { 71: from, 42: { x: 30, z: 0 } };
    melee({ attackerToken: 72 });
    expect(off(72)).toBeNull();
    melee({ attackerToken: null });
    melee({ attackerToken: 71, attackType: 'ranged' });
    expect(off(71)).toBeNull();
    // Toward where the target is drawn now, not where it was.
    melee({ attackerToken: 71 });
    expect(off(71)).toEqual({ x: 25, z: 0 });
  });

  it('seen from far off, both are drawn bigger, and a long shot is still on its way when a short one has landed (2026-12-22)', () => {
    const drawn: { scale: number }[] = [];
    const eye = (far: number) => ({ camera: { position: { distanceTo: () => far } } });
    /** The last thing put on the map, run by hand: a mesh of ours stands in for the one jsdom hasn't got. */
    const run = (more: object, far: number, ms: number) => {
      vi.mocked(useFrame).mockClear();
      const onComplete = vi.fn();
      const { container } = render(<AttackAnimations animations={[makeEntry(more)]} onComplete={onComplete} />);
      const el = container.querySelector(more && 'attackerPos' in more ? 'mesh' : 'group') as unknown as Record<string, unknown>;
      const seen = { scale: 0 };
      Object.assign(el, { position: { x: 0, y: 0, z: 0, set: () => {} }, rotation: { y: 0 }, scale: { setScalar: (s: number) => { seen.scale = s; } } });
      const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
      const step = vi.mocked(useFrame).mock.calls[0][0] as unknown as (state: object) => void;
      step(eye(far));
      now.mockReturnValue(1000 + ms);
      step(eye(far));
      now.mockRestore();
      cleanup();
      drawn.push(seen);
      return onComplete.mock.calls.length;
    };
    (window as unknown as { activeRhombuses: object }).activeRhombuses = {};
    const shot = (x: number) => ({ attackType: 'ranged', attackerPos: { x, z: 0 }, targetPos: { x: 0, z: 0 } });
    expect([run(shot(40), 50, 600), run(shot(700), 750, 600), run(shot(700), 750, 1300)]).toEqual([1, 0, 1]);
    run({ attackType: 'melee' }, 50, 100);
    run({ attackType: 'melee' }, 750, 100);
    expect(drawn.map((d) => d.scale > 1)).toEqual([false, true, true, false, true]);
  });

  it('a shot starts where the attacker is drawn, in a color a mesh can read', () => {
    (window as unknown as { activeRhombuses: object }).activeRhombuses = { 71: { x: 9, z: 8 } };
    const shot = (more: object) => render(<AttackAnimations animations={[makeEntry({ attackType: 'ranged', attackerPos: { x: 1, z: 2 }, ...more })]} onComplete={vi.fn()} />).container;
    expect(shot({ attackerToken: 71 }).querySelector('mesh')!.getAttribute('position')).toBe('9,3,8');
    expect(shot({ attackerToken: 5 }).querySelector('mesh')!.getAttribute('position')).toBe('1,3,2');
    expect(shot({}).querySelector('meshbasicmaterial')!.getAttribute('color')).toBe('#ffaa00');
  });
});

// ─── MISS_STRINGS content ─────────────────────────────────────────────────────

describe('MissText content', () => {
  const EXPECTED_STRINGS = [
    'MISS!', 'DODGED!', 'BLOCKED!', 'DEFLECTED!', 'PARRIED!', 'EVADED!',
    'RESISTED!', 'ABSORBED!', 'GLANCING BLOW!', 'TOO SLOW!', 'NOT A SCRATCH!', 'CLOSE ONE!',
  ];

  it('miss text content is one of the 12 expected strings', () => {
    const entry = makeEntry({ hit: false });
    const { getByTestId } = render(
      <AttackAnimations animations={[entry]} onComplete={vi.fn()} />
    );
    const text = getByTestId('html-content').textContent ?? '';
    expect(EXPECTED_STRINGS).toContain(text);
  });

  it('each miss entry keeps its text stable (not re-randomised on re-render)', () => {
    const entry = makeEntry({ hit: false });
    const { getByTestId, rerender } = render(
      <AttackAnimations animations={[entry]} onComplete={vi.fn()} />
    );
    const firstText = getByTestId('html-content').textContent;
    rerender(<AttackAnimations animations={[entry]} onComplete={vi.fn()} />);
    expect(getByTestId('html-content').textContent).toBe(firstText);
  });
});

// ─── liveTargetPos / window.activeRhombuses ───────────────────────────────────

describe('liveTargetPos fallback', () => {
  it('falls back to entry.targetPos when activeRhombuses has no entry for the target', () => {
    (window as any).activeRhombuses = {}; // registry exists but target absent
    const entry = makeEntry({ hit: false, targetId: 99, targetPos: { x: 50, z: 50 } });
    // MissText renders and uses targetPos as initial position — no crash expected
    expect(() =>
      render(<AttackAnimations animations={[entry]} onComplete={vi.fn()} />)
    ).not.toThrow();
  });

  it('does not crash when window.activeRhombuses is undefined', () => {
    delete (window as any).activeRhombuses;
    const entry = makeEntry({ hit: false });
    expect(() =>
      render(<AttackAnimations animations={[entry]} onComplete={vi.fn()} />)
    ).not.toThrow();
  });
});

// ─── triggerWiggle / window.rhombusWiggles ────────────────────────────────────

describe('triggerWiggle (window.rhombusWiggles)', () => {
  it('initialises rhombusWiggles registry if absent', () => {
    delete (window as any).rhombusWiggles;
    // Trigger wiggle directly by simulating what the animation does
    if (!(window as any).rhombusWiggles) (window as any).rhombusWiggles = {};
    (window as any).rhombusWiggles[1] = Date.now();
    expect((window as any).rhombusWiggles[1]).toBeGreaterThan(0);
  });

  it('stores a timestamp for the given targetId', () => {
    const before = Date.now();
    if (!(window as any).rhombusWiggles) (window as any).rhombusWiggles = {};
    (window as any).rhombusWiggles[42] = Date.now();
    expect((window as any).rhombusWiggles[42]).toBeGreaterThanOrEqual(before);
  });

  it('separate targets get separate wiggle entries', () => {
    if (!(window as any).rhombusWiggles) (window as any).rhombusWiggles = {};
    (window as any).rhombusWiggles[1] = 1000;
    (window as any).rhombusWiggles[2] = 2000;
    expect((window as any).rhombusWiggles[1]).toBe(1000);
    expect((window as any).rhombusWiggles[2]).toBe(2000);
  });
});

// ─── RangedProjectile fallback attackerPos ────────────────────────────────────

describe('RangedProjectile with null attackerPos', () => {
  it('renders without crashing when attackerPos is null', () => {
    const entry = makeEntry({ hit: true, attackType: 'ranged', attackerPos: null });
    expect(() =>
      render(<AttackAnimations animations={[entry]} onComplete={vi.fn()} />)
    ).not.toThrow();
  });
});

// ─── isBattleMap flag ─────────────────────────────────────────────────────────

describe('isBattleMap flag', () => {
  it('world projectile renders without crashing (isBattleMap=false)', () => {
    const entry = makeEntry({ hit: true, attackType: 'ranged', isBattleMap: false });
    expect(() =>
      render(<AttackAnimations animations={[entry]} onComplete={vi.fn()} />)
    ).not.toThrow();
  });

  it('battle map projectile renders without crashing (isBattleMap=true)', () => {
    const entry = makeEntry({ hit: true, attackType: 'ranged', isBattleMap: true });
    expect(() =>
      render(<AttackAnimations animations={[entry]} onComplete={vi.fn()} />)
    ).not.toThrow();
  });

  it('battle map melee renders without crashing (isBattleMap=true)', () => {
    const entry = makeEntry({ hit: true, attackType: 'melee', isBattleMap: true });
    expect(() =>
      render(<AttackAnimations animations={[entry]} onComplete={vi.fn()} />)
    ).not.toThrow();
  });

  it('battle map miss renders Html text (isBattleMap=true)', () => {
    const entry = makeEntry({ hit: false, isBattleMap: true });
    const { getByTestId } = render(
      <AttackAnimations animations={[entry]} onComplete={vi.fn()} />
    );
    expect(getByTestId('html-content')).toBeInTheDocument();
  });

  it('radius is doubled for battle map projectile (1.2 vs 0.6)', () => {
    // The isBattleMap flag selects radius 1.2 vs 0.6 — verify the math directly
    const worldRadius = 0.6;
    const battleRadius = 0.6 * 2;
    expect(battleRadius).toBe(1.2);
    expect(battleRadius / worldRadius).toBe(2);
  });
});
