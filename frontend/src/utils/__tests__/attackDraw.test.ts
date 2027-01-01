import { describe, it, expect } from 'vitest';
import { drawAttack } from '../attackDraw';
import { ANIMATIONS } from '../../sheets/attackPlays';

/** What draws an attack, on the map and in the builder's PREVIEW, watched through a canvas that only writes down where it is drawn on (2026-12-22). */
const paper = () => {
  const drawn: { x: number; y: number }[] = [];
  let [dx, dy, turn] = [0, 0, 0];
  const kept: [number, number, number][] = [];
  let depth = 0;
  const alphas: number[] = [];
  const at = (x: number, y: number) => { drawn.push({ x: dx + x * Math.cos(turn) - y * Math.sin(turn), y: dy + x * Math.sin(turn) + y * Math.cos(turn) }); };
  const c = {
    save: () => { kept.push([dx, dy, turn]); depth += 1; }, restore: () => { [dx, dy, turn] = kept.pop()!; depth -= 1; }, translate: (x: number, y: number) => { dx += x; dy += y; }, rotate: (a: number) => { turn += a; }, scale: () => {},
    beginPath: () => {}, closePath: () => {}, fill: () => {}, stroke: () => {}, moveTo: at, lineTo: at, arc: (x: number, y: number, r: number) => { if (r < 0) throw new Error('a negative radius'); at(x, y); }, quadraticCurveTo: (_a: number, _b: number, x: number, y: number) => at(x, y),
    set globalAlpha(v: number) { alphas.push(v); }, get globalAlpha() { return alphas.at(-1) ?? 1; },
  };
  return { c: c as unknown as CanvasRenderingContext2D, drawn, alphas, depth: () => depth };
};
const A = { x: 100, y: 200 };
const B = { x: 700, y: 500 };
const at = (id: (typeof ANIMATIONS)[number]['id'], t: number) => { const p = paper(); drawAttack(p.c, id, t, A, B, 20, '#ffffff'); return p; };
const near = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);

describe('each of the twelve', () => {
  for (const { id, crosses } of ANIMATIONS) {
    it(`${id}: something drawn all the way through, nothing impossible, the canvas left as it was`, () => {
      for (let t = 0; t <= 1; t += 0.05) {
        const p = at(id, t);
        expect(p.depth()).toBe(0);
        for (const spot of p.drawn) expect(Number.isFinite(spot.x + spot.y)).toBe(true);
        for (const a of p.alphas) expect(a >= -1e-9 && a <= 1 + 1e-9, `${t}: ${a}`).toBe(true);
        if (t < 0.9) expect(p.drawn.length, String(t)).toBeGreaterThan(0);
      }
    });

    it(`${id}: ${crosses ? 'from the attacker over to the target' : 'at the target by its middle'}`, () => {
      if (crosses) expect(Math.min(...at(id, 0.02).drawn.map((p) => near(p, A)))).toBeLessThan(60);
      const late = [0.45, 0.6, 0.75, 0.9].flatMap((t) => at(id, t).drawn);
      expect(Math.min(...late.map((p) => near(p, B)))).toBeLessThan(90);
      // Never far off the way between them.
      const off = (p: { x: number; y: number }) => Math.abs((B.y - A.y) * p.x - (B.x - A.x) * p.y + B.x * A.y - B.y * A.x) / near(A, B);
      for (let t = 0; t <= 1; t += 0.1) for (const p of at(id, t).drawn) expect(off(p)).toBeLessThan(90);
    });
  }

  it('an arrow lies along its flight, whichever way that is', () => {
    const off = (p: { x: number; y: number }) => Math.abs((B.y - A.y) * p.x - (B.x - A.x) * p.y + B.x * A.y - B.y * A.x) / near(A, B);
    expect(Math.max(...at('arrow', 0.5).drawn.map(off))).toBeLessThan(6);
  });

  it('a beam and a bolt reach back to the attacker all along', () => {
    for (const id of ['beam', 'lightning'] as const) expect(Math.min(...at(id, 0.5).drawn.map((p) => near(p, A)))).toBeLessThan(1);
  });
});
