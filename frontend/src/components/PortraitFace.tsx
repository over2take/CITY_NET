import React from 'react';
import { readCrop, squareOf } from '../utils/portraitCrop';

// A face, small and square, as CROP.EXE has it (2026-12-27): in the initiative tracker, on the character cards and in the NPC library.
// Without a crop, the middle of the picture, as they always were.

export function PortraitFace({ src, crop: kept, style }: { src: string; crop?: unknown; style?: React.CSSProperties }) {
  const crop = readCrop(kept);
  if (!crop) return <img src={src} alt="" draggable={false} style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover', ...style }} />;
  return (
    <span style={{ position: 'relative', display: 'block', width: '100%', height: '100%', overflow: 'hidden', ...style }}>
      <img src={crop.cut ?? src} alt="" draggable={false} style={{ position: 'absolute', maxWidth: 'none', objectFit: 'fill', ...squareOf(crop) }} />
    </span>
  );
}
