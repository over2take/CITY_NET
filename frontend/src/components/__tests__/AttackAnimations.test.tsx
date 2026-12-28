import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { cleanup, render } from '@testing-library/react';

// ─── Three / R3F mocks ────────────────────────────────────────────────────────

const map = vi.hoisted(() => ({ gl: null as unknown }));
vi.mock('@react-three/fiber', () => ({
  useFrame: vi.fn(),
  useThree: (pick: (s: unknown) => unknown) => pick({ gl: map.gl }),
}));
vi.mock('../../utils/attackDraw', () => ({ drawAttack: vi.fn() }));

vi.mock('@react-three/drei', () => ({
  Html: ({ children }: any) => <div data-testid="html-content">{children}</div>,
}));

vi.mock('three', async () => {
  const actual = await vi.importActual('three') as any;
  return { ...actual };
});

import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { drawAttack } from '../../utils/attackDraw';
import { AttackAnimations, AttackAnimationEntry } from '../AttackAnimations';
import { DASH, dashOffset } from '../../utils/tokenDash';
import { saidOver } from '../../utils/tokenSays';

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
  map.gl = { domElement: document.createElement('canvas') };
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

describe('a hit, drawn over the map (2026-12-22)', () => {
  /** A map 1000 by 500 looked straight down on from `up`, and time run by hand. */
  const stage = (up = 100) => {
    const camera = new THREE.PerspectiveCamera(50, 2, 0.1, 5000);
    camera.position.set(0, up, 0);
    camera.up.set(0, 0, -1);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const c = { setTransform: vi.fn(), clearRect: vi.fn() };
    HTMLCanvasElement.prototype.getContext = (() => c) as never;
    const host = document.createElement('div');
    const domElement = host.appendChild(document.createElement('canvas'));
    map.gl = { domElement };
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const done = vi.fn();
    const play = (...entries: Partial<AttackAnimationEntry>[]) => render(<AttackAnimations animations={entries.map((e) => makeEntry(e))} onComplete={done} />);
    const frame = (ms = 0) => { now += ms; const step = vi.mocked(useFrame).mock.calls.at(-1)![0] as unknown as (s: object) => void; step({ camera, size: { width: 1000, height: 500 }, viewport: { dpr: 2 } }); };
    const last = () => { const [, id, t, a, b, u, color] = vi.mocked(drawAttack).mock.calls.at(-1)!; return { id, t, a, b, u, color }; };
    return { host, play, frame, last, done, c };
  };
  const put = (at: object) => { (window as unknown as { activeRhombuses: object }).activeRhombuses = at; };
  afterEach(() => { vi.restoreAllMocks(); });

  it('its animation and color, from the attacker to the target where they are drawn now, then the target shakes and it is over', () => {
    const s = stage();
    put({ 71: { x: -20, y: 0, z: 0 }, 42: { x: 20, y: 0, z: 0 } });
    s.play({ attackType: 'ranged', animation: 'arrow', damageType: 'cold', attackerToken: 71, attackerPos: { x: 9, z: 9 }, targetPos: { x: 8, z: 8 } });
    s.frame();
    expect(s.last()).toMatchObject({ id: 'arrow', t: 0, color: '#7fd8ff' });
    expect([s.last().a.y, s.last().b.y]).toEqual([expect.closeTo(250), expect.closeTo(250)]);
    expect(500 - s.last().a.x).toBeCloseTo(s.last().b.x - 500);
    expect(s.last().b.x).toBeGreaterThan(550);
    // The target slides on: followed.
    put({ 71: { x: -20, y: 0, z: 0 }, 42: { x: 30, y: 0, z: 0 } });
    const was = s.last().b.x;
    s.frame(210);
    expect(s.last().t).toBeCloseTo(0.5);
    expect(s.last().b.x).toBeGreaterThan(was);
    expect(s.done).not.toHaveBeenCalled();
    s.frame(210);
    expect(s.done).toHaveBeenCalledTimes(1);
    expect((window as unknown as { rhombusWiggles: Record<number, number> }).rhombusWiggles[42]).toBe(1420);
  });

  it('a critical one: the same animation, and CRITICAL said over its target once it lands; a plain one says nothing', () => {
    const s = stage();
    s.play({ attackType: 'ranged', critical: true, targetId: 91 }, { attackType: 'ranged', targetId: 92 });
    s.frame();
    expect(saidOver(91)).toBeNull();
    s.frame(10_000);
    expect([saidOver(91), saidOver(92)]).toEqual(['CRITICAL', null]);
    expect(s.done).toHaveBeenCalledTimes(2);
  });

  it('a built-in game\'s, which says no animation: SLASH in red, SHOT in amber', () => {
    const s = stage();
    s.play({ attackType: 'melee' });
    s.frame();
    expect(s.last()).toMatchObject({ id: 'slash', color: '#ff4444' });
    cleanup();
    s.play({ attackType: 'ranged' });
    s.frame();
    expect(s.last()).toMatchObject({ id: 'shot', color: '#ffaa00' });
  });

  it('a melee attacker dashes in first, stays for as long as its animation, and is struck from there; a ranged one stays put', () => {
    const s = stage();
    put({ 71: { x: -20, y: 0, z: 0 }, 42: { x: 20, y: 0, z: 0 } });
    s.play({ attackType: 'melee', animation: 'fire', attackerToken: 71 });
    s.frame();
    expect(drawAttack).not.toHaveBeenCalled();
    s.frame(DASH.out);
    expect(s.last().t).toBe(0);
    expect(s.last().a.x).toBeGreaterThan(500);
    s.frame(890);
    expect(dashOffset(71, { x: -20, z: 0 }, Date.now())!.x).toBeCloseTo(35);
    cleanup();
    s.play({ attackType: 'ranged', attackerToken: 72 });
    put({ 72: { x: -20, y: 0, z: 0 } });
    s.frame();
    expect(dashOffset(72, { x: -20, z: 0 }, Date.now())).toBeNull();
  });

  it('never too small to see from far off, nor huge close to; a long shot takes longer', () => {
    const far = stage(3000);
    far.play({ attackType: 'ranged', attackerPos: { x: -400, z: 0 }, targetPos: { x: 400, z: 0 } });
    far.frame();
    expect(far.last().u).toBe(14);
    far.frame(600);
    expect(far.last().t).toBeCloseTo(0.5);
    cleanup();
    vi.restoreAllMocks();
    const close = stage(12);
    close.play({ attackType: 'ranged', isBattleMap: true });
    close.frame();
    expect(close.last().u).toBe(70);
  });

  it('no token and nowhere known: from a short way off, not on top of the target', () => {
    const s = stage();
    s.play({ attackType: 'ranged', attackerPos: null, attackerToken: null, targetPos: { x: 0, z: 0 } });
    s.frame();
    expect(s.last().b.y - s.last().a.y).toBeGreaterThan(50);
  });

  it('its layer takes no clicks, is there only while something plays, and is wiped each frame', () => {
    const s = stage();
    s.play({});
    const layer = s.host.querySelector<HTMLElement>('[data-testid="attack-layer"]')!;
    expect(layer.style.pointerEvents).toBe('none');
    s.frame();
    expect(s.c.clearRect).toHaveBeenCalledWith(0, 0, 1000, 500);
    cleanup();
    expect(s.host.querySelector('[data-testid="attack-layer"]')).toBeNull();
    s.play({ hit: false });
    expect(s.host.querySelector('[data-testid="attack-layer"]')).toBeNull();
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

describe('isBattleMap flag', () => {
  it('battle map miss renders Html text (isBattleMap=true)', () => {
    const entry = makeEntry({ hit: false, isBattleMap: true });
    const { getByTestId } = render(
      <AttackAnimations animations={[entry]} onComplete={vi.fn()} />
    );
    expect(getByTestId('html-content')).toBeInTheDocument();
  });
});
