import type { AnimationId } from '../sheets/attackPlays';

/**
 * One frame of an attack's animation, on a flat canvas (approved mockup docs/mockups/weapon-animations.html, 2026-12-22): the builder's
 * PREVIEW and the map draw with this, so what is picked is what plays. `t` how far through, 0 to 1; `a` the attacker and `b` the target,
 * in the canvas's own units; `u` about a token's size there; `color` what it is drawn in. The colors inside FIRE, ICE and WATER are part of
 * the picture, not of a theme.
 */
export interface Spot { x: number; y: number }
type Paint = CanvasRenderingContext2D;
interface Frame { c: Paint; t: number; a: Spot; b: Spot; u: number; color: string; ang: number }

const mix = (p: number, q: number, k: number) => p + (q - p) * k;
/** A spot `k` of the way over, `off` to its side. */
const over = ({ a, b, ang }: Frame, k: number, off = 0): Spot => ({ x: mix(a.x, b.x, k) - Math.sin(ang) * off, y: mix(a.y, b.y, k) + Math.cos(ang) * off });
/** A spot `d` out from the target, `g` round it. */
const round = ({ b }: Frame, g: number, d: number): Spot => ({ x: b.x + Math.cos(g) * d, y: b.y + Math.sin(g) * d });

const line = (c: Paint, p: Spot, q: Spot, w: number) => { c.lineWidth = w; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke(); };
const ball = (c: Paint, p: Spot, r: number) => { c.beginPath(); c.arc(p.x, p.y, r, 0, Math.PI * 2); c.fill(); };
const shape = (c: Paint, ...points: [number, number][]) => { c.beginPath(); points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); };
const ring = ({ c, b }: Frame, r: number, w: number, alpha: number) => { c.globalAlpha = Math.max(0, alpha); c.lineWidth = w; c.beginPath(); c.arc(b.x, b.y, r, 0, Math.PI * 2); c.stroke(); };
/** Drawn about a spot, turned. */
const about = (c: Paint, p: Spot, turn: number, draw: () => void) => { c.save(); c.translate(p.x, p.y); c.rotate(turn); draw(); c.restore(); };

const DRAW: Record<AnimationId, (f: Frame) => void> = {
  slash: ({ c, t, b, u, ang }) => {
    const from = ang + Math.PI + 1.4 - (1 - (1 - t) ** 3) * 3.5;
    c.globalAlpha = t < 0.6 ? 0.9 : 0.9 * (1 - (t - 0.6) / 0.4);
    c.lineCap = 'butt';
    c.lineWidth = u * 0.55;
    c.beginPath();
    c.arc(b.x, b.y, u * 1.15, from - 1, from + 1);
    c.stroke();
  },
  stab: ({ c, t, b, u, ang }) => about(c, b, ang, () => {
    const d = mix(-u * 2.6, u * 0.5, t < 0.5 ? t * 2 : 1 - (t - 0.5) * 1.2);
    c.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
    line(c, { x: d - u * 1.6, y: 0 }, { x: d, y: 0 }, u * 0.14);
    shape(c, [d + u * 0.5, 0], [d - u * 0.1, -u * 0.24], [d - u * 0.1, u * 0.24]);
  }),
  smash: (f) => {
    const { c, t, u } = f;
    if (t < 0.35) {
      const k = t / 0.35;
      const at = over(f, k * k);
      c.globalAlpha = 0.4 + k * 0.6;
      ball(c, { x: at.x, y: at.y - Math.sin(k * Math.PI) * u }, u * mix(0.35, 0.6, k));
      return;
    }
    const k = (t - 0.35) / 0.65;
    ring(f, u * (0.6 + k * 1.5), u * 0.32 * (1 - k) + 1, 1 - k);
    ring(f, u * (0.4 + k * 0.9), u * 0.16, 1 - k);
    for (let i = 0; i < 8; i += 1) { const g = i * 0.785 + 0.3; line(c, round(f, g, u * (0.9 + k)), round(f, g, u * (1.15 + k * 1.2)), 2); }
  },
  shot: (f) => { const at = over(f, f.t); ball(f.c, { x: at.x, y: at.y - Math.sin(f.t * Math.PI) * f.u * 1.4 }, f.u * 0.28); },
  arrow: (f) => {
    const { c, u } = f;
    about(c, over(f, f.t), f.ang, () => {
      const tail = { x: -u * 1.3, y: 0 };
      line(c, tail, { x: 0, y: 0 }, 2.5);
      shape(c, [u * 0.3, 0], [-u * 0.15, -u * 0.18], [-u * 0.15, u * 0.18]);
      for (const side of [-1, 1]) line(c, tail, { x: -u * 1.55, y: u * 0.2 * side }, 2);
    });
  },
  burst: (f) => {
    for (let i = 0; i < 3; i += 1) {
      const k = (f.t - i * 0.2) / 0.6;
      const off = (i - 1) * f.u * 0.28;
      if (k >= 0 && k <= 1) line(f.c, over(f, Math.max(0, k - 0.14), off), over(f, k, off), 3);
    }
  },
  beam: (f) => {
    const { c, t, a, u, color } = f;
    const k = Math.min(1, t / 0.18);
    const alpha = t < 0.65 ? 1 : 1 - (t - 0.65) / 0.35;
    const to = over(f, k);
    c.globalAlpha = alpha * 0.35;
    line(c, a, to, u * 0.5);
    c.globalAlpha = alpha;
    line(c, a, to, u * 0.2);
    c.strokeStyle = '#ffffff';
    line(c, a, to, u * 0.07);
    c.strokeStyle = color;
    if (k === 1) ring(f, u * (0.5 + t * 0.6), 2, alpha);
  },
  blast: (f) => {
    const { c, t, b, u } = f;
    if (t < 0.5) { ball(c, over(f, t * 2), u * 0.3); return; }
    const k = (t - 0.5) * 2;
    c.globalAlpha = (1 - k) * 0.55;
    ball(c, b, u * (0.5 + k * 1.7));
    ring(f, u * (0.5 + k * 2), 3, 1 - k);
  },
  // Leaps from the attacker to the target, a new jagged path every few frames, so it flickers.
  lightning: (f) => {
    const { c, t, u, ang, color } = f;
    const n = Math.floor(t * 8);
    const k = Math.min(1, t / 0.2);
    const on = t < 0.75 ? (n % 3 === 2 ? 0.4 : 1) : 1 - (t - 0.75) / 0.25;
    const jag = (i: number) => { const v = Math.sin((i + 1) * 12.9898 + n * 78.233) * 43758.5453; return (v - Math.floor(v) - 0.5) * u * 1.2; };
    const path = Array.from({ length: 11 }, (_, i) => over(f, (i / 10) * k, i === 0 || i === 10 ? 0 : jag(i)));
    const draw = (points: Spot[], w: number) => { c.lineWidth = w; c.lineJoin = 'round'; c.beginPath(); points.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.stroke(); };
    c.globalAlpha = on * 0.35;
    draw(path, u * 0.4);
    c.globalAlpha = on;
    draw(path, u * 0.15);
    for (const [i, side] of [[3, -0.8], [6, 0.8]]) draw([path[i], { x: path[i].x + Math.cos(ang) * u * 0.7, y: path[i].y + u * side }], u * 0.07);
    c.strokeStyle = '#ffffff';
    draw(path, u * 0.05);
    c.strokeStyle = color;
    if (k === 1) ring(f, u * (0.5 + t * 0.9), 2, on * (1 - t * 0.5));
  },
  // A gout of flame from the attacker, widening as it goes, then a blaze on the target.
  fire: (f) => {
    const { c, t, b, u, ang, color } = f;
    for (let i = 0; i < 26; i += 1) {
      const k = (t - i * 0.02) / 0.45;
      if (k < 0 || k > 1) continue;
      const at = over(f, k, Math.sin(i * 2.4) * u * 0.75 * k);
      const r = u * (0.16 + k * 0.4);
      c.globalAlpha = 0.8 * (1 - k * 0.35);
      c.fillStyle = k < 0.3 ? '#ffe08a' : k < 0.75 ? color : '#e04a10';
      about(c, { x: at.x, y: at.y - k * u * 0.2 }, ang, () => { c.beginPath(); c.moveTo(r * 1.7, 0); c.quadraticCurveTo(0, r * 1.1, -r, 0); c.quadraticCurveTo(0, -r * 1.1, r * 1.7, 0); c.fill(); });
    }
    for (let i = 0; i < 12; i += 1) {
      const k = (t - 0.42 - i * 0.018) / 0.4;
      if (k < 0 || k > 1) continue;
      const x = b.x + Math.sin(i * 2.4) * u;
      const y = b.y + u * 0.7 - k * u * 2.3;
      const r = u * 0.5 * (1 - k * 0.7);
      c.globalAlpha = (1 - k * k) * 0.85;
      c.fillStyle = k < 0.22 ? '#ffe08a' : k < 0.6 ? color : '#d02a10';
      c.beginPath(); c.moveTo(x, y - r * 2); c.quadraticCurveTo(x + r * 1.1, y - r * 0.2, x, y + r); c.quadraticCurveTo(x - r * 1.1, y - r * 0.2, x, y - r * 2); c.fill();
    }
  },
  // A volley of shards from the attacker, shattering on the target.
  ice: (f) => {
    const { c, t, u, ang } = f;
    const shard = (p: Spot, turn: number, s: number, alpha: number) => about(c, p, turn, () => { c.globalAlpha = Math.max(0, alpha); shape(c, [s, 0], [-s * 0.3, -s * 0.28], [-s * 0.8, 0], [-s * 0.3, s * 0.28]); });
    [0, 0.7, -0.6, 0.3, -0.9, 0.95].forEach((side, i) => {
      const k = (t - i * 0.05) / 0.42;
      if (k >= 0 && k <= 1) shard(over(f, k, side * u * (1 - k * 0.5)), ang, u * 0.75, 1);
    });
    const broke = (t - 0.5) / 0.5;
    if (broke <= 0) return;
    for (let i = 0; i < 9; i += 1) { const g = i * 0.698 + 0.3; shard(round(f, g, u * (0.5 + broke * 1.9)), g + broke * 2 * (i % 2 ? 1 : -1), u * 0.5 * (1 - broke * 0.5), 1 - broke); }
    ring(f, u * (0.6 + broke * 1.3), 2, 1 - broke);
  },
  // A wave rolls out from the attacker, growing, and breaks over the target.
  water: (f) => {
    const { c, t, u, ang, color } = f;
    const foam = '#dff2ff';
    if (t < 0.55) {
      const k = t / 0.55;
      const z = u * (0.6 + k * 0.5);
      about(c, over(f, k), 0, () => {
        c.scale(Math.cos(ang) < 0 ? -1 : 1, 1);
        c.globalAlpha = Math.min(1, k * 5) * 0.85;
        c.beginPath(); c.moveTo(-z * 2, z); c.quadraticCurveTo(-z * 0.6, z * 0.7, -z * 0.2, -z * 1.1); c.quadraticCurveTo(z * 0.7, -z * 1.4, z * 0.75, -z * 0.4); c.quadraticCurveTo(z * 0.2, -z * 0.7, z * 0.3, z); c.closePath(); c.fill();
        c.strokeStyle = foam;
        c.lineWidth = 2;
        c.beginPath(); c.moveTo(-z * 0.2, -z * 1.1); c.quadraticCurveTo(z * 0.7, -z * 1.4, z * 0.75, -z * 0.4); c.stroke();
      });
      return;
    }
    const k = (t - 0.55) / 0.45;
    ring(f, u * (0.7 + k * 1.6), u * 0.22 * (1 - k) + 1, 1 - k);
    ring(f, u * (0.4 + k), 2, 1 - k);
    for (let i = 0; i < 9; i += 1) {
      const drop = round(f, (-Math.PI * (i + 0.5)) / 9, u * (0.6 + k * 1.9));
      c.globalAlpha = 1 - k;
      c.fillStyle = i % 2 ? foam : color;
      ball(c, { x: drop.x, y: drop.y + k * k * u * 2 }, u * 0.16 * (1.3 - k));
    }
  },
};

export const drawAttack = (c: Paint, id: AnimationId, t: number, a: Spot, b: Spot, u: number, color: string) => {
  c.save();
  c.strokeStyle = color;
  c.fillStyle = color;
  c.lineCap = 'round';
  DRAW[id]({ c, t: Math.min(1, Math.max(0, t)), a, b, u, color, ang: Math.atan2(b.y - a.y, b.x - a.x) });
  c.restore();
};
