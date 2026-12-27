import React from 'react';
import { readCrop, squareOf } from '../utils/portraitCrop';

// Glitchy TV/CRT portrait effect: chromatic R/B fringe layers, scanlines,
// rolling refresh band, and an intermittent glitch jitter. Self-contained —
// carries its own CSS and SVG filters so it works anywhere a portrait is
// shown (sheets, token windows, ...). Fills its parent; give the parent
// position:relative and an explicit size.
// silhouette: darkens the image to an ominous shadow figure — lets the GM
// reuse stock art without players recognizing a repeated character.
// crop: where CROP.EXE has the face, as the small cards draw it; none, and it fills its parent.
export function TvPortrait({ src: whole, silhouette = false, crop: kept }: { src: string; silhouette?: boolean; crop?: unknown }) {
  const crop = readCrop(kept);
  const src = crop?.cut ?? whole;
  const imgStyle: React.CSSProperties = crop
    ? { position: 'absolute', maxWidth: 'none', ...squareOf(crop) }
    : { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' };
  // A square in the middle: all of one coming out over the ring, one with a background to the edges.
  const box: React.CSSProperties = { position: 'absolute', inset: 0, ...(crop ? { margin: 'auto', aspectRatio: '1', ...(crop.open ? { width: 'auto', height: '100%' } : { width: '100%', height: 'auto' }) } : {}) };
  const dark = silhouette ? ' brightness(0.12) contrast(1.4)' : '';
  return (
    <div className="portrait-tv" style={{ position: 'absolute', inset: 0 }}>
      <style>{`
        .portrait-tv { animation: portrait-glitch 4s infinite steps(1); }
        @keyframes portrait-glitch {
          0%, 91% { transform: none; filter: none; }
          92% { transform: translateX(2px) skewX(-1deg); }
          93% { transform: translateX(-2px); filter: brightness(1.3); }
          94% { transform: translateX(1px) skewX(0.5deg); }
          95%, 100% { transform: none; filter: none; }
        }
        .portrait-scanlines {
          position: absolute; inset: 0; pointer-events: none;
          background: repeating-linear-gradient(
            to bottom,
            rgba(0, 0, 0, 0) 0px, rgba(0, 0, 0, 0) 2px,
            rgba(0, 0, 0, 0.28) 2px, rgba(0, 0, 0, 0.28) 3px
          );
        }
        .portrait-rollband {
          position: absolute; left: 0; right: 0; height: 22%; pointer-events: none;
          background: linear-gradient(to bottom, rgba(255,255,255,0) 0%, rgba(255,255,255,0.07) 50%, rgba(255,255,255,0) 100%);
          animation: portrait-roll 6s linear infinite;
        }
        @keyframes portrait-roll {
          from { top: -25%; }
          to { top: 105%; }
        }
      `}</style>
      <div style={box}>
      {/* Chromatic fringe: R and B copies offset either side of the base */}
      <img src={src} alt="" aria-hidden style={{ ...imgStyle, filter: `url(#portrait-red)${dark}`, transform: 'translateX(1.5px)', mixBlendMode: 'screen', opacity: 0.85 }} />
      <img src={src} alt="" aria-hidden style={{ ...imgStyle, filter: `url(#portrait-blue)${dark}`, transform: 'translateX(-1.5px)', mixBlendMode: 'screen', opacity: 0.85 }} />
      <img src={src} alt="portrait" style={{ ...imgStyle, filter: dark || undefined, mixBlendMode: 'screen' }} />
      </div>
      {/* Scanlines + rolling refresh band */}
      <div className="portrait-scanlines" />
      <div className="portrait-rollband" />
      {/* SVG color-isolation filters for the fringe layers */}
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
        <filter id="portrait-red"><feColorMatrix type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" /></filter>
        <filter id="portrait-blue"><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" /></filter>
      </svg>
    </div>
  );
}
