import React, { useCallback, useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { DraggableWindow } from './DraggableWindow';
import { themeRoot } from '../utils/themeRoot';
import { clickAway, comesOut, dragged, held, LINE, readCrop, seeThrough, startingCrop, ZOOM, type PortraitCrop } from '../utils/portraitCrop';
import { asPng, brush, copyOf, loadPicture, pixelsOf, putPixels, type Spot } from '../utils/cropPicture';
import { BAND, drawPerson, drawPicture, inkOf, pictureScale } from '../utils/photoToken';
import { PAD, ringOf, STILL } from '../utils/ringPatterns';

// CROP.EXE (2026-12-27; approved mockup docs/mockups/photo-tokens.html): where the face is in someone's portrait, dragged and zoomed on the ring of
// their token, and its background cut out by hand where it has one. The uploaded picture is never changed, so START AGAIN always works.
// What is kept is backend/sheets/portraitCrop.js's; the sums are utils/portraitCrop.ts, the drawing utils/photoToken.ts.

interface Props {
  authToken: string;
  /** Whose, as the portrait routes ask it: '' their own, or for the GM '?username=' or '?npc_id='. */
  whose?: string;
  name: string;
  at: { x: number; y: number };
  onClose: () => void;
  /** The crop as it is kept now. */
  onSaved?: (crop: string) => void;
}

type Tool = 'move' | 'wand' | 'rub' | 'back';
const TOOLS: [Tool, string][] = [['move', 'MOVE'], ['wand', 'CLICK IT AWAY'], ['rub', 'ERASE'], ['back', 'RESTORE']];
const SAYS: Record<Exclude<Tool, 'move'>, string> = {
  wand: 'Click the background. Everything like it that touches goes. Click again for what is left.',
  rub: 'Drag over what should go. The circle is the brush: set its size, or zoom in for the small parts.',
  back: 'Drag over what should come back. The circle is the brush: set its size, or zoom in for the small parts.',
};

/** The big canvas, and how much of it is the ring. */
const SIZE = 640, EDGE = 0.36;
/** The inside of the ring, as a part of the big canvas. */
const INSIDE = 2 * EDGE * (1 - BAND);

/** The brush, across, as a part of the big canvas: the same on the screen at any zoom, so zoomed in it does finer work. */
const BRUSH = { min: 0.02, max: 0.3, start: 0.08 };

/** What is being worked on: the picture, the copy cut from, and its cut-out as it was, new, or none. */
interface Work { url: string; picture: HTMLImageElement; copy: HTMLCanvasElement; cut: 'none' | 'kept' | 'new'; color: string | null; ring?: string | null }

const small: React.CSSProperties = { fontSize: 11, textAlign: 'center' };

export function CropWindow({ authToken, whose = '', name, at, onClose, onSaved }: Props) {
  const [pos, setPos] = useState(at);
  const [work, setWork] = useState<Work | null>(null);
  const [crop, setCrop] = useState<PortraitCrop | null>(null);
  const [tool, setTool] = useState<Tool>('move');
  /** Counts what was cut, as the copy is drawn on in place. */
  const [cuts, setCuts] = useState(0);
  const [tip, setTip] = useState(BRUSH.start);
  /** Where on the big canvas the pointer is, as parts of it; none while it is elsewhere. */
  const [over, setOver] = useState<Spot | null>(null);
  const [said, setSaid] = useState<{ words: string; wrong?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const big = useRef<HTMLCanvasElement>(null);
  const onMap = useRef<HTMLCanvasElement>(null);
  const inCity = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLCanvasElement | null>(null);
  const grab = useRef<{ x: number; y: number; spot: Spot } | null>(null);
  /** Its background has only just gone: the person starts again where a cut-out one does, once the cutting is done, never under the pointer. */
  const fresh = useRef(false);

  const path = `/api/sheets/portrait-crop${whose}`;
  useEffect(() => {
    let gone = false;
    (async () => {
      try {
        const res = await fetch(path, { headers: { Authorization: `Bearer ${authToken}` } });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error);
        const kept = readCrop(body.portrait_crop);
        const picture = await loadPicture(body.portrait_url);
        const copy = copyOf(picture, kept?.cut ? await loadPicture(kept.cut) : undefined);
        if (gone) return;
        setWork({ url: body.portrait_url, picture, copy, cut: kept?.cut ? 'kept' : 'none', color: body.color, ring: body.ring });
        setCrop(kept ? held(kept) : startingCrop(pixelsOf(copy)));
      } catch {
        if (!gone) setSaid({ words: 'THE PICTURE COULDN’T BE OPENED', wrong: true });
      }
    })();
    return () => { gone = true; };
  }, [path, authToken]);

  useEffect(() => {
    if (!work || !crop || !big.current) return;
    const theme = getComputedStyle(big.current);
    const themed = (v: string, or: string) => theme.getPropertyValue(v).trim() || or;
    const [black, green, dark] = [themed('--black', '#000000'), themed('--green', '#00ff00'), themed('--dark-green', '#003300')];
    const ink = inkOf(work.color ?? green, black);
    layer.current ??= document.createElement('canvas');
    for (const k of [big.current, onMap.current, inCity.current]) {
      const g = k?.getContext('2d');
      if (!k || !g) continue;
      const n = k.width, whole = k === big.current, R = whole ? n * EDGE : n / 2 / PAD;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, n, n);
      if (whole) {
        g.fillStyle = black; g.fillRect(0, 0, n, n);
        g.globalAlpha = 0.35; g.fillStyle = dark;
        for (let y = 0; y < 20; y++) for (let x = y % 2; x < 20; x += 2) g.fillRect((x * n) / 20, (y * n) / 20, n / 20, n / 20);
      }
      g.translate(n / 2, n / 2);
      // All of the picture, faint, so there is something to drag.
      if (whole) { g.globalAlpha = 0.3; drawPicture(g, work.copy, crop, R); g.globalAlpha = 1; }
      ringOf(work.ring).draw(g, R, ink, STILL);
      drawPerson(g, layer.current, work.copy, crop, R);
      if (whole && comesOut(crop)) {
        g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.setLineDash([10, 8]);
        g.beginPath(); g.moveTo(-n / 2, crop.line * R); g.lineTo(n / 2, crop.line * R); g.stroke(); g.setLineDash([]);
      }
    }
  }, [work, crop, cuts]);

  const change = useCallback((next: (c: PortraitCrop) => PortraitCrop) => { setSaid(null); setCrop((c) => (c ? next(c) : c)); }, []);

  // The wheel zooms, and the page behind stays where it is: React's own wheel can't say that.
  useEffect(() => {
    const k = big.current;
    const zoom = (e: WheelEvent) => { e.preventDefault(); change((c) => held({ ...c, z: c.z * (e.deltaY < 0 ? 1.06 : 1 / 1.06) })); };
    k?.addEventListener('wheel', zoom, { passive: false });
    return () => k?.removeEventListener('wheel', zoom);
  }, [change]);

  /** Where on the copy a click is. */
  const spotOf = (e: React.PointerEvent): Spot => {
    const r = big.current!.getBoundingClientRect(), s = pictureScale(work!.copy, crop!, SIZE * EDGE);
    return [(((e.clientX - r.left) / r.width - 0.5) * SIZE) / s + crop!.x * work!.copy.width, (((e.clientY - r.top) / r.height - 0.5) * SIZE) / s + crop!.y * work!.copy.height];
  };
  /** The brush's radius on the copy. */
  const reach = () => ((tip / 2) * SIZE) / pictureScale(work!.copy, crop!, SIZE * EDGE);
  /** Something was cut or brought back: whether its background has gone may have changed with it. */
  const wasCut = () => {
    setWork((w) => (w ? { ...w, cut: 'new' } : w));
    const open = seeThrough(pixelsOf(work!.copy));
    if (open !== crop!.open) fresh.current = open;
    change((c) => held({ ...c, open }));
    setCuts((n) => n + 1);
  };
  const pick = (next: Tool) => {
    setTool(next);
    if (next === 'move' && fresh.current) { fresh.current = false; change(() => startingCrop(pixelsOf(work!.copy))); }
  };
  const startAgain = () => {
    const copy = copyOf(work!.picture);
    fresh.current = false;
    setWork({ ...work!, copy, cut: 'none' });
    setTool('move');
    change(() => startingCrop(pixelsOf(copy)));
  };

  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!work || !crop || e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const spot = spotOf(e);
    if (tool === 'wand') {
      const pixels = pixelsOf(work.copy);
      if (clickAway(pixels, ...spot)) { putPixels(work.copy, pixels); wasCut(); }
      return;
    }
    grab.current = { x: e.clientX, y: e.clientY, spot };
    if (tool !== 'move') { brush(work.copy, spot, spot, reach(), tool === 'back' ? work.picture : null); setCuts((n) => n + 1); }
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setOver([(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]);
    const was = grab.current;
    if (!was || !work) return;
    const spot = spotOf(e);
    grab.current = { x: e.clientX, y: e.clientY, spot };
    if (tool === 'move') {
      const wide = r.width * INSIDE;
      change((c) => dragged(c, (e.clientX - was.x) / wide, (e.clientY - was.y) / wide));
    } else {
      brush(work.copy, was.spot, spot, reach(), tool === 'back' ? work.picture : null);
      setCuts((n) => n + 1);
    }
  };
  const up = () => { if (grab.current && tool !== 'move') wasCut(); grab.current = null; };
  const keys = (e: React.KeyboardEvent) => {
    const by = ({ ArrowLeft: [-0.03, 0], ArrowRight: [0.03, 0], ArrowUp: [0, -0.03], ArrowDown: [0, 0.03] } as Record<string, Spot>)[e.key];
    if (!by) return;
    e.preventDefault();
    change((c) => dragged(c, ...by));
  };

  const save = async () => {
    if (!work || !crop) return;
    setBusy(true);
    setSaid(null);
    try {
      const { x, y, z, line, a, open } = crop;
      const form = new FormData();
      form.append('of', work.url);
      form.append('crop', JSON.stringify({ x, y, z, line, a, open }));
      if (work.cut === 'kept') form.append('keep_cut', '1');
      if (work.cut === 'new') {
        const png = await asPng(work.copy);
        if (!png) throw new Error('png');
        form.append('cut', png, 'cut.png');
      }
      const res = await fetch(path, { method: 'PUT', headers: { Authorization: `Bearer ${authToken}` }, body: form });
      const body = await res.json();
      if (res.ok) {
        setWork((w) => (w && w.cut === 'new' ? { ...w, cut: 'kept' } : w));
        onSaved?.(body.portrait_crop);
      }
      setSaid(res.ok ? { words: 'SAVED' } : { words: body.error ?? 'NOT SAVED', wrong: true });
    } catch {
      setSaid({ words: 'NOT SAVED. TRY AGAIN', wrong: true });
    }
    setBusy(false);
  };

  const ready = !!work && !!crop;
  const brushing = ready && (tool === 'rub' || tool === 'back');
  const says = !ready ? 'OPENING…' : tool !== 'move' ? SAYS[tool] : crop.open
    ? 'Above the dashed line it comes out over the ring.'
    : 'This picture has a background, so it stays inside the ring. Upload a PNG or WebP without one to skip step 1.';
  return ReactDOM.createPortal(
    <DraggableWindow title={`CROP.EXE · ${name.toUpperCase()}`} pos={pos} setPos={setPos} onClose={onClose} windowStyle={{ width: 580, maxWidth: '96vw' }} contentStyle={{ maxHeight: '80vh' }}>
      <div className="crop-body">
        <div className="crop-view">
        <canvas ref={big} width={SIZE} height={SIZE} tabIndex={0} role="img" aria-label="The picture, as it will sit on the ring" className={`crop-big ${tool}`}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => setOver(null)} onKeyDown={keys} />
        {/* What the brush covers: under the pointer, in the middle while its size is set. */}
        {brushing && <i data-testid="crop-brush" className="crop-brush" style={{ width: `${tip * 100}%`, left: `${(over?.[0] ?? 0.5) * 100}%`, top: `${(over?.[1] ?? 0.5) * 100}%` }} />}
        </div>
        <div className="crop-side">
          <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'end' }}>
            <div style={small}><canvas ref={onMap} width={264} height={264} aria-hidden />BATTLE MAP</div>
            <div style={small}><canvas ref={inCity} width={132} height={132} aria-hidden className="crop-city" />CITY</div>
          </div>
          <label>ZOOM
            <input type="range" min={crop && !crop.open ? 1 : ZOOM.min} max={ZOOM.max} step={0.01} value={crop?.z ?? 1} disabled={!ready}
              onChange={(e) => { const z = Number(e.target.value); change((c) => held({ ...c, z })); }} />
          </label>
          <label title={ready && !crop.open ? 'Off while the picture has a background: it can only come out over the ring without one.' : undefined}>HOW FAR DOWN IT COMES OUT
            <input type="range" min={LINE.min} max={LINE.max} step={0.02} value={crop?.line ?? 0} disabled={!ready || !crop.open}
              onChange={(e) => { const line = Number(e.target.value); change((c) => held({ ...c, line })); }} />
          </label>
          {/* Why it is off, right beside it; its room is kept, so the buttons under it stay where they are. */}
          <small className="crop-why">{ready && !crop.open ? 'OFF: DO STEP 1 FIRST' : ''}</small>
          <div role="group" aria-label="Cut out the background">
            <span>CUT OUT THE BACKGROUND</span>
            <div className="crop-tools">
              {TOOLS.map(([id, words]) => (
                <button key={id} type="button" className={`utility-btn ${tool === id ? 'active' : ''}`} aria-pressed={tool === id} disabled={!ready} onClick={() => pick(id)}>{words}</button>
              ))}
            </div>
          </div>
          <label title={brushing ? undefined : 'For ERASE and RESTORE. Press one of them first.'}>BRUSH SIZE
            <input type="range" min={BRUSH.min} max={BRUSH.max} step={0.01} value={tip} disabled={!brushing} onChange={(e) => setTip(Number(e.target.value))} />
          </label>
          <div className="crop-tools">
            <button type="button" className="utility-btn" disabled={!ready || busy} onClick={startAgain}>START AGAIN</button>
            <button type="button" className="upload-btn" disabled={!ready || busy} onClick={save}>{busy ? 'SAVING…' : 'SAVE'}</button>
          </div>
        </div>
        <ol aria-label="How to">
          <li className={ready && crop.open ? 'done' : undefined}>Press CLICK IT AWAY, then click the background.{ready && crop.open ? ' ✓' : ''}</li>
          <li>Press MOVE. Drag the face into the ring, and ZOOM in on it.</li>
          <li>HOW FAR DOWN IT COMES OUT moves the dashed line. SAVE when it looks right.</li>
        </ol>
        <p role="status" className={said?.wrong ? 'wrong' : undefined}>{said?.words ?? says}</p>
      </div>
    </DraggableWindow>,
    themeRoot(),
  );
}
