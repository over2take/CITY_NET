import { fitted, type ArtPlace, type Fit } from './signArt';
import { cellOf } from './sheet';

/** A picture ready to be drawn, however it was opened. */
export type Picture = HTMLImageElement | HTMLCanvasElement | ImageBitmap;
/** The longest side a picture is kept at: twice the biggest sign, so any fit is sharp, and a photo from a phone doesn't take ten times the room. */
const MOST = 2048;

const paper = (width: number, height: number) => {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  canvas.width = width;
  canvas.height = height;
  if (!g) throw new Error('No canvas');
  g.imageSmoothingQuality = 'high';
  return { canvas, g };
};

/** The picture cut to its sign, and the color of the light around it: the picture's own, as bright as it goes. */
export function cutPicture(picture: Picture, place: ArtPlace, fit: Fit, across: number): { canvas: HTMLCanvasElement; light: string } {
  const { width, height } = cellOf(place.kind, place.cell), { canvas, g } = paper(width, height), spots = fitted(picture, { width, height }, fit, across);
  if (fit === 'whole') {
    // Drawn very small and back again, a picture is a soft blur of its colors, in every browser.
    const small = paper(12, Math.max(1, Math.round(12 * height / width))), { x, y, width: w, height: h } = spots.shift()!, k = 12 / width;
    small.g.drawImage(picture, x * k, y * k, w * k, h * k);
    g.drawImage(small.canvas, 0, 0, width, height);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(0, 0, 0, .45)';
    g.fillRect(0, 0, width, height);
    g.globalCompositeOperation = 'source-over';
  }
  // A hair wider than it is when repeated, so no line shows between two.
  const seam = fit === 'tile' ? .5 : 0;
  for (const s of spots) g.drawImage(picture, s.x, s.y, s.width + seam, s.height + seam);
  const dot = paper(1, 1);
  dot.g.drawImage(canvas, 0, 0, 1, 1);
  const [r, gr, b] = dot.g.getImageData(0, 0, 1, 1).data, top = Math.max(r, gr, b);
  return { canvas, light: top ? '#' + [r, gr, b].map(v => Math.round(v / top * 255).toString(16).padStart(2, '0')).join('') : '#ffffff' };
}

/** The picture as it was picked, made smaller when it is a big one. */
export function keepPicture(picture: Picture): HTMLCanvasElement {
  const k = Math.min(1, MOST / Math.max(picture.width, picture.height)), width = Math.max(1, Math.round(picture.width * k)), height = Math.max(1, Math.round(picture.height * k)), { canvas, g } = paper(width, height);
  g.drawImage(picture, 0, 0, width, height);
  return canvas;
}

/** As a file to send: WebP, or PNG from a browser that can't make one. */
export const asFile = (canvas: HTMLCanvasElement) => new Promise<Blob>((done, no) => canvas.toBlob(blob => (blob ? done(blob) : no(new Error('No picture'))), 'image/webp', .9));

export const openPicture = (url: string) => new Promise<HTMLImageElement>((done, no) => {
  const image = new Image();
  image.onload = () => done(image);
  image.onerror = () => no(new Error('No picture'));
  image.src = url;
});
