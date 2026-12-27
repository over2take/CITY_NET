// The picture CROP.EXE works on: a copy no larger than LONGEST, so cutting out never touches the one uploaded (2026-12-27).

const LONGEST = 512;

export const loadPicture = (src: string) => new Promise<HTMLImageElement>((ok, no) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => no(new Error('unreadable'));
  img.src = src;
});

/** A copy of a picture to cut from, showing `shown`: itself, or the one cut out before. */
export const copyOf = (picture: HTMLImageElement, shown = picture) => {
  const by = Math.min(1, LONGEST / Math.max(picture.naturalWidth, picture.naturalHeight));
  const copy = document.createElement('canvas');
  copy.width = Math.max(1, Math.round(picture.naturalWidth * by));
  copy.height = Math.max(1, Math.round(picture.naturalHeight * by));
  drawWhole(copy, shown);
  return copy;
};

const pen = (copy: HTMLCanvasElement) => copy.getContext('2d', { willReadFrequently: true })!;
const drawWhole = (copy: HTMLCanvasElement, picture: HTMLImageElement) => {
  const g = pen(copy);
  g.imageSmoothingQuality = 'high';
  g.clearRect(0, 0, copy.width, copy.height);
  g.drawImage(picture, 0, 0, copy.width, copy.height);
};

export const pixelsOf = (copy: HTMLCanvasElement) => pen(copy).getImageData(0, 0, copy.width, copy.height);
export const putPixels = (copy: HTMLCanvasElement, pixels: ImageData) => pen(copy).putImageData(pixels, 0, 0);

export type Spot = [x: number, y: number];
/** A stroke of the brush, `r` its radius on the copy, from one spot to the next: rubbed out, or with `back` that part of the picture as it was. */
export const brush = (copy: HTMLCanvasElement, from: Spot, to: Spot, r: number, back: HTMLImageElement | null) => {
  const g = pen(copy);
  const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / (r / 3)));
  g.save();
  g.beginPath();
  for (let i = 0; i <= steps; i++) {
    const [x, y] = [from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps];
    g.moveTo(x + r, y);
    g.arc(x, y, r, 0, Math.PI * 2);
  }
  g.clip();
  g.clearRect(0, 0, copy.width, copy.height);
  // Added to what the clearing left: along the brush's soft edge the two make up a whole, where drawing over it left a faint line.
  if (back) { g.imageSmoothingQuality = 'high'; g.globalCompositeOperation = 'lighter'; g.drawImage(back, 0, 0, copy.width, copy.height); }
  g.restore();
};

export const asPng = (copy: HTMLCanvasElement) => new Promise<Blob | null>((ok) => copy.toBlob(ok, 'image/png'));
