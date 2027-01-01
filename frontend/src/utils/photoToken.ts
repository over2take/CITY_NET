import * as THREE from 'three';
import { comesOut, type PortraitCrop } from './portraitCrop';

// A photo token drawn flat, around its own middle (approved mockup docs/mockups/photo-tokens.html): the ring in the token's own color, and the
// person over it, inside it below `line` and out over it above. `R` is the ring's outer edge.

type G = CanvasRenderingContext2D;
type Picture = HTMLImageElement | HTMLCanvasElement;

/** How wide the ring is, of its radius. */
export const BAND = 0.15;
const TAU = Math.PI * 2;

const mix = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
/** The shades of a ring: its color, lighter and darker, on the theme's background. */
export const inkOf = (color: string, background: string) => ({
  color: mix(color, color, 0), light: mix(color, '#ffffff', 0.62), low: mix(background, color, 0.5), mid: mix(background, color, 0.42), back: mix(background, color, 0.16),
});
export type Ink = ReturnType<typeof inkOf>;

const circle = (g: G, r: number, wide: number, color: string | CanvasGradient) => { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.lineWidth = wide; g.strokeStyle = color; g.stroke(); };

/** PLAIN: a solid ring on a disc of its own color, dark. The others are utils/ringPatterns.ts. */
export const drawRing = (g: G, R: number, ink: Ink) => {
  const inside = g.createRadialGradient(0, -R * 0.3, 0, 0, 0, R);
  inside.addColorStop(0, ink.mid); inside.addColorStop(1, ink.back);
  g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fillStyle = '#000'; g.fill(); g.fillStyle = inside; g.fill();
  const band = g.createLinearGradient(-R, -R, R, R);
  band.addColorStop(0, ink.light); band.addColorStop(0.35, ink.color); band.addColorStop(1, ink.low);
  circle(g, R * (1 - BAND / 2), R * BAND, band);
};

/** How many of the picture's pixels go to one of the canvas's, for a ring of `R`. */
export const pictureScale = (picture: { width: number; height: number }, crop: Pick<PortraitCrop, 'z'>, R: number) =>
  (2 * R * (1 - BAND) * crop.z) / Math.min(picture.width, picture.height);

/** The whole picture, placed so that its crop fills the ring. */
export const drawPicture = (g: G, picture: Picture, crop: PortraitCrop, R: number) => {
  const s = pictureScale(picture, crop, R), [w, h] = [picture.width * s, picture.height * s];
  g.imageSmoothingQuality = 'high';
  g.drawImage(picture, -crop.x * w, -crop.y * h, w, h);
};

/** Someone with no picture: their first letter, in a lighter shade of their color. */
export const drawLetter = (g: G, name: string, color: string, R: number) => {
  const r = R * (1 - BAND);
  g.save(); g.fillStyle = mix(color, '#ffffff', 0.25); g.font = `bold ${r * 1.25}px "Courier New", monospace`;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#000'; g.shadowBlur = R * 0.2;
  // Twice, for a shadow dark enough to read it on any ring.
  for (let i = 0; i < 2; i++) g.fillText([...name.trim()][0]?.toUpperCase() ?? '?', 0, r * 0.06);
  g.restore();
};

/** Someone whose face is hidden from whoever looks: a head and shoulders in the dark, edged in their color. */
export const drawNobody = (g: G, color: string, R: number) => {
  const r = R * (1 - BAND);
  g.save(); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip();
  g.beginPath(); g.ellipse(0, r * 1.05, r * 0.82, r * 0.72, 0, 0, TAU); g.moveTo(r * 0.4, -r * 0.18); g.ellipse(0, -r * 0.18, r * 0.4, r * 0.5, 0, 0, TAU);
  g.lineWidth = R * 0.09; g.strokeStyle = mix(color, '#ffffff', 0.25); g.stroke();
  g.fillStyle = '#050505'; g.fill(); g.restore();
};

/** On the GM's map, on a token whose face the players don't see: a crossed-out eye on its ring, at its lower right. */
export const drawHidden = (g: G, color: string, R: number) => {
  const r = R * 0.3;
  g.save(); g.translate(R * 0.72, R * 0.72);
  g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = '#000'; g.fill();
  g.strokeStyle = mix(color, '#ffffff', 0.62); g.lineWidth = R * 0.045; g.stroke();
  g.lineCap = 'round'; g.beginPath(); g.moveTo(-r * 0.62, 0); g.quadraticCurveTo(0, -r * 0.72, r * 0.62, 0); g.quadraticCurveTo(0, r * 0.72, -r * 0.62, 0); g.stroke();
  g.beginPath(); g.arc(0, 0, r * 0.17, 0, TAU); g.fillStyle = g.strokeStyle; g.fill();
  g.beginPath(); g.moveTo(-r * 0.5, r * 0.5); g.lineTo(r * 0.5, -r * 0.5); g.stroke(); g.restore();
};

/** The person over the ring, with a shadow on what they cover and one inside the ring. `layer` is a canvas to work on. */
export const drawPerson = (g: G, layer: HTMLCanvasElement, picture: Picture, crop: PortraitCrop, R: number) => {
  const q = layer.getContext('2d');
  if (!q) return;
  const n = g.canvas.width, r = R * (1 - BAND), out = comesOut(crop), line = crop.line * R;
  layer.width = layer.height = n;
  q.save(); q.translate(n / 2, n / 2);
  q.beginPath(); q.arc(0, 0, r, 0, TAU); if (out) q.rect(-n / 2, -n / 2, n, n / 2 + line); q.clip();
  drawPicture(q, picture, crop, R); q.restore();
  if (out) {
    g.save(); g.beginPath(); g.rect(-n / 2, -n / 2, n, n / 2 + line); g.clip();
    g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = R * 0.12; g.shadowOffsetY = R * 0.05;
    g.drawImage(layer, -n / 2, -n / 2); g.restore();
  }
  g.drawImage(layer, -n / 2, -n / 2);
  g.save(); g.beginPath(); g.rect(-n / 2, out ? line : -n / 2, n, n); g.clip(); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip();
  g.shadowColor = '#000'; g.shadowBlur = R * 0.16; circle(g, r, R * 0.035, 'rgba(0,0,0,.65)'); g.restore();
};
