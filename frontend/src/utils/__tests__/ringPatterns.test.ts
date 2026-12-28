import { describe, it, expect, vi, afterEach } from 'vitest';
import * as THREE from 'three';
import { inkOf } from '../photoToken';
import { RINGS, ringMoves, ringOf, STILL } from '../ringPatterns';
import { dropRing, takeRing, turnRing } from '../ringTextures';
import { DISC, discLift, discReach, poseDisc, STEM } from '../photoDisc';

// The rings of photo tokens (2026-12-27): what each draws, when the map draws it again, and where the disc is.

/** A drawing surface that writes down what is done to it. */
const paper = () => {
  const did: string[] = [], colors: string[] = [];
  const say = (v: unknown) => (typeof v === 'number' ? v.toFixed(3) : typeof v === 'string' ? v : '~');
  const own: Record<string, unknown> = { globalAlpha: 1, canvas: { width: 100, height: 100 } };
  let deep = 0;
  const g = new Proxy(own, {
    get: (_, key: string) => {
      if (key in own) return own[key];
      return (...args: unknown[]) => {
        did.push(`${key}(${args.map(say).join()})`);
        if (key === 'save') deep += 1;
        if (key === 'restore') deep -= 1;
        if (key.startsWith('create')) return { addColorStop: (_at: number, c: string) => colors.push(c) };
        if (key === 'measureText') return { width: 5 };
        return undefined;
      };
    },
    set: (_, key: string, v) => { own[key] = v; did.push(`${key}=${say(v)}`); if (/Style$|Color$/.test(key) && typeof v === 'string') colors.push(v); return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { g, did, colors, left: () => [deep, own.globalAlpha] };
};
const drawn = (id: string, t: number, color = '#ff20c0') => { const p = paper(); ringOf(id).draw(p.g, 50, inkOf(color, '#001000'), t); return p; };
afterEach(() => vi.restoreAllMocks());

describe('the patterns', () => {
  it('are thirteen, PLAIN first and for anything unknown', () => {
    expect([RINGS.length, new Set(RINGS.map((r) => r.id)).size, new Set(RINGS.map((r) => r.name)).size]).toEqual([13, 13, 13]);
    expect([undefined, null, '', 'nope', 'neon'].map((id) => ringOf(id).id)).toEqual(['plain', 'plain', 'plain', 'plain', 'neon']);
  });
  it.each(RINGS.map((r) => r.id))('%s: the same picture at the same moment, another later unless it holds still, and the surface left as it was', (id) => {
    const [a, b] = [drawn(id, STILL), drawn(id, STILL)];
    expect(a.did.length).toBeGreaterThan(5);
    expect(a.did).toEqual(b.did);
    expect(a.left()).toEqual([0, 1]);
    const later = [0.4, 1.1, 3.9].map((t) => drawn(id, t).did.join());
    expect(later.some((d) => d !== a.did.join())).toBe(ringMoves(id));
    expect(a.did.join()).not.toMatch(/NaN|Infinity/);
  });
  it.each(RINGS.map((r) => r.id))('%s: in the token\'s own color', (id) => {
    const [pink, green] = ['#ff20c0', '#20ff40'].map((c) => drawn(id, STILL, c).colors);
    expect(pink.some((c) => c.startsWith('#ff20c0'))).toBe(true);
    expect(green.some((c) => c.startsWith('#ff20c0'))).toBe(false);
    expect(green.some((c) => c.startsWith('#20ff40'))).toBe(true);
  });
});

describe('the rings on the map', () => {
  it('one for a pattern and color, however many wear it, gone with the last', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const [a, b, c] = [takeRing('neon', '#fff', '#000'), takeRing('neon', '#fff', '#000'), takeRing('neon', '#f00', '#000')];
    expect([a === b, a === c]).toEqual([true, false]);
    const gone = vi.spyOn(a.map, 'dispose');
    dropRing(a);
    expect(gone).not.toHaveBeenCalled();
    expect(takeRing('neon', '#fff', '#000')).toBe(a);
    dropRing(a); dropRing(b);
    expect(gone).toHaveBeenCalledTimes(1);
    const next = takeRing('neon', '#fff', '#000');
    expect(next).not.toBe(a);
    dropRing(next); dropRing(c);
  });
  it('drawn again some twenty times a second, once for all of them; PLAIN and one told to hold still, at rest and then no more', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const [ring, plain] = [takeRing('radar', '#fff', '#000'), takeRing('plain', '#fff', '#000')];
    const [at, never] = [vi.spyOn(ring, 'draw'), vi.spyOn(plain, 'draw')];
    for (let i = 0; i <= 100; i++) { turnRing(ring, 10 + i / 100, true); turnRing(ring, 10 + i / 100, true); turnRing(plain, 10 + i / 100, true); }
    expect(at.mock.calls.length).toBeGreaterThan(17);
    expect(at.mock.calls.length).toBeLessThan(23);
    expect(never).not.toHaveBeenCalled();
    at.mockClear();
    turnRing(ring, 11.01, false); turnRing(ring, 12, false);
    expect(at.mock.calls).toEqual([[STILL]]);
    dropRing(ring); dropRing(plain);
  });
});

describe('the disc', () => {
  it('faces whoever looks, as big as it is there and has grown, its stem upright', () => {
    const [disc, stem, camera] = [new THREE.Group(), new THREE.Group(), new THREE.PerspectiveCamera()];
    camera.position.set(10, 20, 30); camera.lookAt(0, 0, 0);
    poseDisc(disc, stem, camera, 0.5, 3);
    expect(disc.quaternion.equals(camera.quaternion)).toBe(true);
    expect([disc.scale.x, stem.scale.y]).toEqual([1.5, 1.5]);
    expect(stem.rotation.x).toBe(0);
    expect(() => poseDisc(disc, null, camera, 1, 1)).not.toThrow();
  });
  it('stands on its spot in the city however far it has grown; on a battle map lies just over it', () => {
    for (const grown of [1, 4]) expect(1.875 + discLift(false, grown, 1.875) - (DISC.city + STEM) * grown).toBeCloseTo(0);
    expect(discLift(true, 3, 0.1)).toBeCloseTo(0.25);
    expect(discLift(true, 3, 2)).toBe(0);
  });
  it('reaches higher with a head out over the ring', () => {
    for (const battle of [true, false]) expect(discReach(battle, true)).toBeGreaterThan(discReach(battle, false));
    expect(discReach(true, false)).toBeGreaterThan(discReach(false, false));
  });
});
