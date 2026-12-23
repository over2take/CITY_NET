import React, { useEffect, useRef } from 'react';
import { drawAttack } from '../utils/attackDraw';
import { animationOf, colorOf } from '../sheets/attackPlays';
import type { Way } from '../sheets/attackWays';

// PREVIEW beside ANIMATION on the builder's ITEMS page (approved mockup docs/mockups/weapon-animations.html, section 3; the user: "we should add
// it to the builder too, a little gif"): two tokens, the picked animation looping between them, drawn by what draws it on the map
// (utils/attackDraw.ts). MELEE dashes in and goes back. Where the computer asks for less motion it plays once, when picked or pressed.

const [WIDE, HIGH, U] = [220, 88, 15];
const DASH_IN = 200;
const DASH_BACK = 320;
const SHAKE = 420;
const REST = 900;
const ease = (k: number) => { const q = Math.min(1, Math.max(0, k)); return q * q * (3 - 2 * q); };

export function AttackPreview({ animation, way, damageType, of }: { animation: string; way: Way; damageType?: string | null; of: string }) {
  const paper = useRef<HTMLCanvasElement>(null);
  const play = useRef<() => void>(() => {});
  const plays = animationOf(animation, way);

  useEffect(() => {
    const canvas = paper.current;
    const c = canvas?.getContext('2d');
    if (!canvas || !c) return;
    const still = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = WIDE * dpr;
    canvas.height = HIGH * dpr;
    const dash = way === 'melee' ? DASH_IN : 0;
    const color = colorOf(plays, way, damageType);
    const theme = getComputedStyle(canvas);
    const [mine, theirs, lines] = ['--cyan', '--danger', '--dark-green'].map((v) => theme.getPropertyValue(v).trim());
    const token = (x: number, y: number, paint: string) => {
      c.strokeStyle = c.fillStyle = paint;
      c.lineWidth = 2;
      c.beginPath(); c.moveTo(x, y - U * 0.75); c.lineTo(x + U * 0.55, y); c.lineTo(x, y + U * 0.75); c.lineTo(x - U * 0.55, y); c.closePath();
      c.globalAlpha = 0.3; c.fill(); c.globalAlpha = 1; c.stroke();
    };
    let start = performance.now();
    let raf = 0;
    const draw = () => {
      const at = performance.now() - start - dash;
      const { ms } = plays;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, WIDE, HIGH);
      c.strokeStyle = lines;
      c.lineWidth = 1;
      for (let x = 14; x < WIDE; x += 27) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, HIGH); c.stroke(); }
      for (let y = 14; y < HIGH; y += 27) { c.beginPath(); c.moveTo(0, y); c.lineTo(WIDE, y); c.stroke(); }
      const b = { x: WIDE * 0.74, y: HIGH * 0.55 };
      const home = WIDE * 0.14;
      const lean = !dash ? 0 : at < 0 ? ease((at + dash) / dash) : 1 - ease((at - ms - 120) / DASH_BACK);
      const a = { x: home + (b.x - U * 2.7 - home) * lean, y: b.y };
      const shake = !still && at > ms ? Math.sin((at - ms) / 22) * U * 0.22 * Math.max(0, 1 - (at - ms) / SHAKE) : 0;
      token(a.x, a.y, mine);
      token(b.x + shake, b.y, theirs);
      if (at >= 0 && at <= ms) drawAttack(c, plays.id, at / ms, a, b, U, color);
      if (at > ms + REST) {
        if (still) { raf = 0; return; }
        start = performance.now();
      }
      raf = requestAnimationFrame(draw);
    };
    play.current = () => { cancelAnimationFrame(raf); start = performance.now(); draw(); };
    draw();
    return () => { cancelAnimationFrame(raf); play.current = () => {}; };
  }, [plays, way, damageType]);

  // Every canvas fills what holds it (App.css, for the map), so the button is what has a size and keeps it in.
  return (
    <button type="button" aria-label={`Play ${plays.name} for ${of}`} title="PLAY AGAIN" data-browse onClick={() => play.current()}
      style={{ background: 'var(--black)', border: '1px solid var(--dark-green)', padding: 0, cursor: 'pointer', boxSizing: 'content-box', position: 'relative', isolation: 'isolate', overflow: 'hidden', width: WIDE, maxWidth: '100%', aspectRatio: `${WIDE} / ${HIGH}` }}>
      <canvas ref={paper} role="img" aria-label={`${plays.name} preview`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
    </button>
  );
}
