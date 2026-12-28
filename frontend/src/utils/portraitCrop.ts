// Where a face is in a picture (2026-12-27; approved mockup docs/mockups/photo-tokens.html): what CROP.EXE sets, and the tracker, the cards and
// the photo tokens draw. A circle on the picture, as wide as the token's inside. Kept by backend/sheets/portraitCrop.js. Pure: a picture here is its
// pixels, red, green, blue and how solid, as a canvas gives them.

export interface PortraitCrop {
  /** The middle of the circle, as parts of the picture's width and height. */
  x: number; y: number;
  /** How far zoomed in: at 1 the circle is as wide as the picture's shorter side. */
  z: number;
  /** How far down it comes out over the ring: 0 the circle's middle, 1 its bottom, below IN not at all. */
  line: number;
  /** The picture's width over its height. */
  a: number;
  /** It has a see-through background, so it comes out over the ring. */
  open: boolean;
  /** The file with its background cut out by hand, drawn in place of the picture. */
  cut?: string;
}

export interface Pixels { data: Uint8ClampedArray; width: number; height: number }

export const ZOOM = { min: 0.7, max: 4 } as const;
export const LINE = { min: -1.4, max: 1 } as const;
/** `line` below this: it stays inside the ring. */
const IN = -1.3;
/** A pixel fainter than this isn't there; one more solid than HERE is part of whoever it is. */
const GONE = 40, HERE = 120;

const within = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

/** A crop as the server sends it, JSON or read already; null for none, or for anything that isn't one. */
export const readCrop = (kept: unknown): PortraitCrop | null => {
  let c = kept;
  if (typeof c === 'string') { try { c = JSON.parse(c); } catch { return null; } }
  if (!c || typeof c !== 'object') return null;
  const crop = c as PortraitCrop;
  return [crop.x, crop.y, crop.z, crop.line, crop.a].every((n) => typeof n === 'number' && Number.isFinite(n)) && crop.z > 0 && crop.a > 0 ? crop : null;
};

/** Whether the person comes out over the ring. */
export const comesOut = (crop: Pick<PortraitCrop, 'open' | 'line'>) => crop.open && crop.line > IN;

/** Whether a picture has a see-through background: more than a corner of it isn't there. */
export const seeThrough = ({ data }: Pixels) => {
  let gone = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < GONE) gone += 1;
  return gone > (data.length / 4) * 0.06;
};

/** Where a picture starts: one with a background whole, a cut-out person's head over the top of the ring and the bottom of the picture on the bottom of it. */
export const startingCrop = (picture: Pixels): PortraitCrop => {
  const { data, width, height } = picture;
  const whole = { x: 0.5, y: 0.5, z: 1, line: 0, a: width / height, open: seeThrough(picture) };
  if (!whole.open) return whole;
  const here = (x: number, y: number) => data[(y * width + x) * 4 + 3] > HERE;
  const across = (y: number) => { let n = 0; for (let x = 0; x < width; x++) if (here(x, y)) n += 1; return n; };
  let top = 0;
  while (top < height && across(top) <= width * 0.03) top += 1;
  if (top === height) return whole;
  let sum = 0, many = 0;
  for (let y = top; y < Math.min(height, top + height * 0.35); y++) for (let x = 0; x < width; x++) if (here(x, y)) { sum += x; many += 1; }
  // As parts of the shorter side, which is what the zoom counts in.
  const short = Math.min(width, height);
  const z = within((REACH * short) / (height - top), ZOOM.min, 1.7);
  return { ...whole, x: sum / many / width, y: within(1 - short / (2 * z * height), 0, 1), z };
};
/** How far a cut-out person starts from the bottom of the circle to the top of their head, in circles. */
const REACH = 1.19;
/** How far up from there a square picture shows, in circles: as far as CROP.EXE's own picture, so no head seen whole there is cut off here. */
const ROOM = 1.32;

/** A crop moved or zoomed, kept on the picture: one with a background may never show past its edge. */
export const held = <T extends PortraitCrop>(crop: T): T => {
  const z = within(crop.z, crop.open ? ZOOM.min : 1, ZOOM.max);
  const [w, h] = [Math.max(1, crop.a), Math.max(1, 1 / crop.a)];
  const [x, y] = crop.open ? [0, 0] : [0.5 / z / w, 0.5 / z / h];
  return { ...crop, z, x: within(crop.x, x, 1 - x), y: within(crop.y, y, 1 - y), line: within(crop.line, LINE.min, LINE.max) };
};

/** Moved by parts of the circle's width, the way the picture was dragged. */
export const dragged = (crop: PortraitCrop, dx: number, dy: number) =>
  held({ ...crop, x: crop.x - dx / crop.z / Math.max(1, crop.a), y: crop.y - dy / crop.z / Math.max(1, 1 / crop.a) });

/**
 * The background clicked away: everything like the clicked spot that touches it, each step no big jump from the last and none far from
 * where it began. Its edge is softened, and no hairline is left between two cleared patches. Changes the pixels; whether any went.
 */
export const clickAway = ({ data, width, height }: Pixels, atX: number, atY: number) => {
  const [x0, y0] = [Math.floor(atX), Math.floor(atY)];
  if (x0 < 0 || y0 < 0 || x0 >= width || y0 >= height) return false;
  const start = y0 * width + x0;
  if (data[start * 4 + 3] < GONE) return false;
  const color = (p: number) => [data[p * 4], data[p * 4 + 1], data[p * 4 + 2]];
  const off = (p: number, [r, g, b]: number[]) => Math.abs(data[p * 4] - r) + Math.abs(data[p * 4 + 1] - g) + Math.abs(data[p * 4 + 2] - b);
  const from = color(start);
  const done = new Uint8Array(width * height);
  done[start] = 1;
  const todo = [start];
  while (todo.length) {
    const p = todo.pop()!, here = color(p), x = p % width;
    for (const q of [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1, p - width, p + width]) {
      if (q < 0 || q >= done.length || done[q] || data[q * 4 + 3] < GONE || off(q, here) >= 26 || off(q, from) >= 150) continue;
      done[q] = 1;
      todo.push(q);
    }
  }
  const beside = (p: number) => { const x = p % width; return [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1, p - width, p + width].filter((q) => q >= 0 && q < done.length); };
  for (let p = 0; p < done.length; p++) if (done[p]) data[p * 4 + 3] = 0;
  for (let p = 0; p < done.length; p++) if (!done[p] && beside(p).some((q) => done[q])) data[p * 4 + 3] *= 0.35;
  const thin: number[] = [];
  for (let p = 0; p < done.length; p++) {
    if (!data[p * 4 + 3]) continue;
    const x = p % width, y = Math.floor(p / width);
    let solid = false;
    for (let dy = -1; dy <= 1 && !solid; dy++) for (let dx = -1; dx <= 1; dx++) {
      const [qx, qy] = [x + dx, y + dy];
      if ((dx || dy) && qx >= 0 && qy >= 0 && qx < width && qy < height && data[(qy * width + qx) * 4 + 3] > 200) { solid = true; break; }
    }
    if (!solid) thin.push(p);
  }
  for (const p of thin) data[p * 4 + 3] = 0;
  return true;
};

/**
 * The picture in a square box, as the crop has it: where it goes, in percent of the box. One coming out over the ring is shown whole, head and
 * all: the box is then as tall as a cut-out person starts, on the bottom of the circle.
 */
export const squareOf = (crop: PortraitCrop) => {
  const out = comesOut(crop);
  const size = crop.z / (out ? ROOM : 1);
  const [w, h] = [Math.max(1, crop.a) * size, Math.max(1, 1 / crop.a) * size];
  const middle = out ? 1 - 0.5 / ROOM : 0.5;
  const pct = (n: number) => `${Math.round(n * 1e4) / 100}%`;
  return { width: pct(w), height: pct(h), left: pct(0.5 - crop.x * w), top: pct(middle - crop.y * h) };
};

/** Where CROP.EXE opens: right of the portrait on the sheet it came from, which changes with it; further left where the screen ends first. */
export const besidePortrait = (sheet: { x: number; y: number }, screen = window.innerWidth) => ({ x: Math.max(0, Math.min(sheet.x + 215, screen - 590)), y: sheet.y + 40 });
