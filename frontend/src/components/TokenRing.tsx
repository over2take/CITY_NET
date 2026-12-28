import { useEffect, useRef, useState } from 'react';
import { inkOf } from '../utils/photoToken';
import { PAD, RINGS, ringOf, STILL } from '../utils/ringPatterns';
import { useTokenFace, type Someone } from '../hooks/useTokenFace';

/** Seconds between two drawings, as on the map. */
const EVERY = 0.048;

/** One ring, moving as on the map, with `face` over it. */
function Swatch({ id, color, background, moving, size, face }: { id: string; color: string; background: string; moving: boolean; size: number; face?: HTMLCanvasElement | null }) {
  const at = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const k = at.current, g = k?.getContext('2d');
    if (!k || !g) return undefined;
    const ink = inkOf(color, background), { draw } = ringOf(id), n = k.width;
    const paint = (t: number) => {
      g.setTransform(1, 0, 0, 1, n / 2, n / 2);
      g.clearRect(-n / 2, -n / 2, n, n);
      draw(g, n / 2 / PAD, ink, t);
      if (face) g.drawImage(face, -n / 2, -n / 2, n, n);
    };
    paint(STILL);
    if (!moving || id === 'plain') return undefined;
    let next = 0, last = 0;
    const frame = (ms: number) => { if (ms / 1000 - last >= EVERY) { last = ms / 1000; paint(last); } next = requestAnimationFrame(frame); };
    next = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(next);
  }, [id, color, background, moving, face]);
  return <canvas ref={at} width={size * 2} height={size * 2} aria-hidden style={{ '--ring': `${size}px` } as React.CSSProperties} />;
}

/**
 * CHARACTER_CONTROLS' TOKEN_RING, under TOKEN_COLOR, where the table's tokens are photos (approved mockup docs/mockups/photo-tokens.html): their
 * token as it is now, and on a click the thirteen rings, each moving, in their color. Kept with their character (backend/sheets/tokenRing.js).
 * `whose`: '' their own, or for the GM '?npc_id=', an NPC's (NpcToken.tsx).
 */
export function TokenRing({ authToken, whose = '', who, background, moving }: { authToken: string; whose?: string; who: Someone; background: string; moving: boolean }) {
  const [ring, setRing] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [wrong, setWrong] = useState('');
  const face = useTokenFace(who);
  const ask = async (init?: RequestInit) => {
    const res = await fetch(`/api/sheets/token-ring${whose}`, { ...init, headers: { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' } });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error);
    return body.ring as string | null;
  };
  // Again when their picture changes: another character is played, and has its own.
  useEffect(() => {
    let gone = false;
    ask().then((r) => { if (!gone) { setRing(r); setWrong(''); } }, () => { if (!gone) setRing(null); });
    return () => { gone = true; };
  }, [authToken, whose, who.name, who.portrait_url]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = async (id: string) => {
    const was = ring;
    setRing(id);
    setWrong('');
    try { await ask({ method: 'PUT', body: JSON.stringify({ ring: id }) }); } catch (e) { setRing(was); setWrong((e as Error).message || 'NOT SAVED. TRY AGAIN'); }
  };
  const now = ringOf(ring);
  const look = { color: who.color, background, moving };
  return (
    <div style={{ width: '100%' }}>
      <span style={{ fontSize: '0.7rem', display: 'block', marginBottom: '5px' }}>TOKEN_RING</span>
      <button type="button" className="ring-now" aria-expanded={open} aria-label={`TOKEN_RING: ${now.name}`} onClick={() => setOpen(!open)}>
        <Swatch id={now.id} {...look} size={96} face={face?.canvas} />
        <span>{now.name} {open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div role="group" aria-label="Rings" className="ring-list">
          {RINGS.map((r) => (
            <button key={r.id} type="button" aria-pressed={r.id === now.id} onClick={() => pick(r.id)}><Swatch id={r.id} {...look} size={80} />{r.name}</button>
          ))}
        </div>
      )}
      {wrong && <p role="alert" style={{ margin: '5px 0 0', fontSize: '0.65rem', color: 'var(--danger)' }}>{wrong}</p>}
    </div>
  );
}
