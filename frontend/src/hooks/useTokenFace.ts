import { useEffect, useState } from 'react';
import { comesOut, readCrop, startingCrop } from '../utils/portraitCrop';
import { copyOf, loadPicture, pixelsOf } from '../utils/cropPicture';
import { drawHidden, drawLetter, drawNobody, drawPerson } from '../utils/photoToken';
import { PAD } from '../utils/ringPatterns';

/** Its picture's width and height: the map keeps this small copy, never the upload. */
const SIZE = 384;

export interface Someone { name: string; color: string; portrait_url?: string | null; portrait_crop?: string | null;
  /** An NPC the GM has SHADOW on for. */
  shadow?: boolean;
}

/**
 * Who is on a photo token, drawn once to go over its ring (utils/photoToken.ts): their picture as CROP.EXE has it, or their first letter where
 * they have none. With SHADOW on, whoever is sent no picture sees a shape in the dark, and the GM the face, marked. `out`: they come out over the ring. Asked for no one (a rhombus), nothing is loaded.
 */
export function useTokenFace(who: Someone | null) {
  const nobody = !who;
  const { name = '', color = '', portrait_url: url, portrait_crop: kept, shadow = false } = who ?? {};
  const [face, setFace] = useState<{ canvas: HTMLCanvasElement; out: boolean } | null>(null);
  useEffect(() => {
    if (nobody) return undefined;
    let gone = false;
    const blank = () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = SIZE;
      const g = canvas.getContext('2d');
      g?.translate(SIZE / 2, SIZE / 2);
      return { canvas, g };
    };
    const letter = () => {
      const { canvas, g } = blank();
      if (g && shadow) drawNobody(g, color, SIZE / 2 / PAD);
      else if (g) drawLetter(g, name, color, SIZE / 2 / PAD);
      if (!gone) setFace({ canvas, out: false });
    };
    if (!url) { letter(); return () => { gone = true; }; }
    (async () => {
      try {
        const crop = readCrop(kept);
        const copy = copyOf(await loadPicture(crop?.cut ?? url));
        const { canvas, g } = blank();
        const at = crop ?? startingCrop(pixelsOf(copy));
        if (g) drawPerson(g, document.createElement('canvas'), copy, at, SIZE / 2 / PAD);
        if (g && shadow) drawHidden(g, color, SIZE / 2 / PAD);
        if (!gone) setFace({ canvas, out: comesOut(at) });
      } catch { letter(); }
    })();
    return () => { gone = true; };
  }, [nobody, name, color, url, kept, shadow]);
  return face;
}
