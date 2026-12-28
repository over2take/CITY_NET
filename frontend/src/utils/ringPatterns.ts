import { BAND, drawRing, type Ink } from './photoToken';

// The patterns a photo token's ring can have (approved mockup docs/mockups/photo-tokens.html, 2026-12-24), drawn flat around their own middle: `R` is
// the ring's outer edge, `t` the seconds gone by. Always in the token's own color. Which there are is backend/sheets/tokenRing.js's too. Pure.

type G = CanvasRenderingContext2D;
type Draw = (g: G, R: number, ink: Ink, t: number) => void;

/** How far what comes off a ring, or out over it, may reach, in rings. */
export const PAD = 1.5;
/** The moment a ring is drawn at while it holds still: every pattern looks like itself then. */
export const STILL = 2.3;

const TAU = Math.PI * 2;
/** The middle of the band. */
const MID = 1 - BAND / 2;
const frac = (x: number) => x - Math.floor(x);
/** A number from 0 to 1, the same one every time for the same three. */
const chance = (a: number, b = 0, c = 0) => frac(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453);

const arc = (g: G, r: number, wide: number, color: string, from = 0, to = TAU) => { g.beginPath(); g.arc(0, 0, r, from, to); g.lineWidth = wide; g.strokeStyle = color; g.stroke(); };
const dot = (g: G, x: number, y: number, r: number, color: string) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = color; g.fill(); };
const line = (g: G, points: [number, number][]) => { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const round = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
/** Drawn only so much. */
const faint = (g: G, much: number, draw: () => void) => { const was = g.globalAlpha; g.globalAlpha = was * Math.max(0, Math.min(1, much)); draw(); g.globalAlpha = was; };

/** A soft light, white in the middle. */
const glow = (g: G, ink: Ink, x: number, y: number, r: number, much = 1) => {
  const light = g.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, '#ffffff'); light.addColorStop(0.16, ink.light); light.addColorStop(0.38, ink.color); light.addColorStop(1, `${ink.color}00`);
  faint(g, much, () => { g.fillStyle = light; g.fillRect(x - r, y - r, r * 2, r * 2); });
};
/** A wide one, without the white. */
const haze = (g: G, ink: Ink, x: number, y: number, r: number, much: number) => {
  const light = g.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, ink.color); light.addColorStop(1, `${ink.color}00`);
  faint(g, much, () => { g.fillStyle = light; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); });
};
/** What is behind the person: the token's color, dark. */
const behind = (g: G, R: number, ink: Ink, dark = false) => {
  const shade = g.createRadialGradient(0, -R * 0.3, 0, 0, 0, R);
  shade.addColorStop(0, dark ? ink.back : ink.mid); shade.addColorStop(1, dark ? '#000000' : ink.back);
  dot(g, 0, 0, R, '#000000');
  g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fillStyle = shade; g.fill();
};
/** A dark band with a thin bright line on either side, for what runs round inside it. */
const groove = (g: G, R: number, ink: Ink) => {
  faint(g, 0.82, () => arc(g, R * MID, R * BAND, '#000000'));
  arc(g, R * 0.985, R * 0.03, ink.color); arc(g, R * (1 - BAND), R * 0.02, ink.color);
};

const neon: Draw = (g, R, ink, t) => {
  behind(g, R, ink, true);
  const breath = 0.72 + 0.28 * Math.sin(t * 2.6);
  g.save(); g.shadowColor = ink.color; g.shadowBlur = R * 0.34 * breath;
  arc(g, R * MID, R * 0.06, ink.color); arc(g, R * MID, R * 0.06, ink.color); g.restore();
  faint(g, breath, () => arc(g, R * MID, R * 0.028, ink.light));
};

/** Traces that start at a contact behind the person, run out to the ring, follow it, change track and stop at another contact. */
const TRACES = Array.from({ length: 18 }, (_, i) => {
  const a = (i / 18) * TAU + (chance(i, 1) - 0.5) * 0.16, way = i % 2 ? 1 : -1;
  const tracks = [0.885, 0.925, 0.965], first = i % 3, second = (first + 1 + (i % 2)) % 3;
  const beside = (chance(i, 2) > 0.5 ? 1 : -1) * (0.1 + chance(i, 3) * 0.1), inner = 0.3 + chance(i, 4) * 0.34;
  // Straight out, one bend of 45 degrees, straight out again.
  const at = (r: number, s: number): [number, number] => [Math.cos(a) * r - Math.sin(a) * s, Math.sin(a) * r + Math.cos(a) * s];
  const points = [at(inner, beside), at(inner + 0.14, beside), at(inner + 0.14 + Math.abs(beside), 0), at(tracks[first], 0)];
  const long = 0.5 + chance(i, 5) * 0.55, more = 0.22 + chance(i, 6) * 0.3, turn = a + way * (long + 0.05);
  for (let k = 1; k <= 10; k++) points.push(round(a + (way * long * k) / 10, tracks[first]));
  for (let k = 0; k <= 6; k++) points.push(round(turn + (way * more * k) / 6, tracks[second]));
  if (i % 4 === 0) points.reverse();
  const from = [0];
  for (let k = 1; k < points.length; k++) from.push(from[k - 1] + Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]));
  return { points, from, long: from[from.length - 1], start: chance(i, 7) * 3, speed: 0.55 + chance(i, 8) * 0.5 };
});
const along = ({ points, from, long }: (typeof TRACES)[number], far: number): [number, number] => {
  const d = Math.max(0, Math.min(long, far));
  let k = 1;
  while (k < from.length - 1 && from[k] < d) k += 1;
  const part = (d - from[k - 1]) / (from[k] - from[k - 1] || 1), [a, b] = [points[k - 1], points[k]];
  return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
};
const circuit: Draw = (g, R, ink, t) => {
  behind(g, R, ink);
  faint(g, 0.85, () => arc(g, R * MID, R * BAND, ink.back));
  arc(g, R * 0.992, R * 0.018, ink.color);
  faint(g, 0.6, () => arc(g, R * (1 - BAND), R * 0.012, ink.color));
  const out = ([x, y]: [number, number]): [number, number] => [x * R, y * R];
  g.lineJoin = 'round'; g.lineCap = 'round';
  faint(g, 0.62, () => { g.strokeStyle = ink.color; g.lineWidth = R * 0.017; for (const trace of TRACES) line(g, trace.points.map(out)); });
  for (const { points } of TRACES) for (const end of [points[0], points[points.length - 1]]) { dot(g, ...out(end), R * 0.034, ink.color); dot(g, ...out(end), R * 0.016, '#000000'); }
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const trace of TRACES) {
    const lap = trace.long + 0.9;
    for (const half of [0, lap / 2]) {
      const d = frac((t * trace.speed + trace.start + half) / lap) * lap;
      g.strokeStyle = ink.light; g.lineWidth = R * 0.026;
      if (d < trace.long + 0.3) for (let k = 0; k < 6; k++) faint(g, 1 - k / 6, () => line(g, [out(along(trace, d - k * 0.05)), out(along(trace, d - (k + 1) * 0.05))]));
      // The bit itself, then the contact it lights.
      if (d < trace.long) glow(g, ink, ...out(along(trace, d)), R * 0.11);
      else glow(g, ink, ...out(trace.points[trace.points.length - 1]), R * 0.17, 1 - (d - trace.long) / 0.6);
    }
  }
  g.restore();
};

/** Columns falling behind the person, and the same signs running round the ring: plain letters and numbers, never an alphabet strung together into nothing. */
const rain = (signs: string, many: number): Draw => (g, R, ink, t) => {
  behind(g, R, ink, true);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const columns = 11, rows = 12, cell = (R * 2) / columns, sign = (n: number) => signs[Math.floor(n * signs.length)];
  g.save(); g.beginPath(); g.arc(0, 0, R * (1 - BAND), 0, TAU); g.clip();
  g.font = `bold ${cell * 1.05}px "Courier New", monospace`;
  for (let c = 0; c < columns; c++) for (const half of [0, 0.5]) {
    const lap = rows + 12, head = Math.floor(frac((t * (4 + chance(c, 1) * 5)) / lap + chance(c, 2) + half) * lap);
    for (let j = 0; j < 9; j++) {
      const row = head - j;
      if (row < 0 || row >= rows) continue;
      g.fillStyle = j ? ink.color : '#ffffff';
      faint(g, (1 - j / 9) ** 1.3, () => g.fillText(sign(chance(c, row, Math.floor(t * 1.5 + chance(row, c) * 2))), -R + (c + 0.5) * cell, -R + (row + 0.5) * cell));
    }
  }
  g.restore();
  groove(g, R, ink);
  g.font = `bold ${R * 0.15}px "Courier New", monospace`;
  for (let k = 0; k < many; k++) {
    const tail = frac((t * 0.22 - k / many) * 2);
    g.save(); g.rotate((k / many) * TAU); g.translate(0, -R * 0.92);
    g.fillStyle = tail < 0.06 ? '#ffffff' : ink.color;
    faint(g, 0.3 + 0.7 * (1 - tail) ** 2, () => g.fillText(sign(chance(k, 9, Math.floor(t * 0.8 + chance(k) * 3))), 0, 0));
    g.restore();
  }
};

/** Three bolts, a new shape twelve times a second. */
const electric: Draw = (g, R, ink, t) => {
  behind(g, R, ink, true);
  faint(g, 0.55, () => arc(g, R * MID, R * 0.02, ink.color));
  const step = Math.floor(t * 12);
  const stroke = (points: [number, number][], color: string, wide: number) => { g.strokeStyle = color; g.lineWidth = R * wide; line(g, points); };
  g.save(); g.lineJoin = 'round'; g.shadowColor = ink.color; g.shadowBlur = R * 0.16;
  for (let b = 0; b < 3; b++) {
    const from = (b * TAU) / 3 + t * 0.7 + chance(step, b) * 0.5, wide = 1.1 + chance(step, b, 2) * 0.9;
    const bolt = Array.from({ length: 17 }, (_, k) => round(from + (wide * k) / 16, R * (MID + (chance(step, k, b + 3) - 0.5) * 0.2 * Math.min(1, Math.min(k, 16 - k) / 5))));
    stroke(bolt, ink.color, 0.05); stroke(bolt, '#ffffff', 0.018);
    // One now and then jumps inward.
    const a = from + wide / 2, r = R * 0.9;
    if (chance(step, b, 5) > 0.45) stroke([round(a, r), round(a + 0.1, r * 0.84), round(a - 0.05, r * 0.7)], ink.light, 0.016);
  }
  g.restore();
};

const radar: Draw = (g, R, ink, t) => {
  behind(g, R, ink, true);
  const a = (t * 1.5) % TAU, r = R * (1 - BAND);
  faint(g, 0.45, () => {
    for (const k of [0.3, 0.62]) arc(g, r * k, R * 0.012, ink.color);
    g.strokeStyle = ink.color; g.lineWidth = R * 0.01; line(g, [[-r, 0], [r, 0]]); line(g, [[0, -r], [0, r]]);
  });
  const sweep = g.createConicGradient(a, 0, 0);
  sweep.addColorStop(0, `${ink.color}00`); sweep.addColorStop(0.7, `${ink.color}00`); sweep.addColorStop(1, ink.color);
  g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = sweep; faint(g, 0.7, () => g.fill());
  g.strokeStyle = ink.light; g.lineWidth = R * 0.02; line(g, [[0, 0], round(a, r)]);
  for (const [q, d] of [[0.5, 0.72], [2.7, 0.55], [3.9, 0.8], [5.4, 0.66]]) glow(g, ink, ...round(q, r * d), R * 0.1, 1 - frac((a - q) / TAU + 1));
  groove(g, R, ink);
  g.strokeStyle = ink.color; g.lineWidth = R * 0.014;
  for (let k = 0; k < 48; k++) { const q = (k / 48) * TAU; line(g, [round(q, R * 0.965), round(q, R * (k % 4 ? 0.93 : 0.89))]); }
  glow(g, ink, ...round(a, R * MID), R * 0.15);
};

/** The ring in pieces, a few knocked out of line; it settles between bursts. */
const glitch: Draw = (g, R, ink, t) => {
  behind(g, R, ink);
  const step = Math.floor(t * 9), wild = chance(Math.floor(t * 1.1), 3) > 0.35 ? 1 : 0.15, r = R * MID, wide = R * BAND, part = TAU / 16;
  g.save(); g.beginPath(); g.arc(0, 0, R * (1 - BAND), 0, TAU); g.clip();
  for (let k = 0; k < 5; k++) faint(g, 0.5 * wild, () => {
    g.fillStyle = k % 2 ? ink.color : ink.light;
    g.fillRect(-R + chance(step, k, 4) * R, (chance(step, k, 1) * 2 - 1) * R, R * (0.3 + chance(step, k, 5)), R * (0.03 + chance(step, k, 2) * 0.1));
  });
  faint(g, 0.3, () => { g.fillStyle = '#000000'; for (let y = -R; y < R; y += R * 0.07) g.fillRect(-R, y, R * 2, R * 0.028); });
  g.restore();
  for (let k = 0; k < 16; k++) {
    const a = k * part, out = chance(step, k, 7) > 0.72 ? wild : 0;
    const [dx, dy] = [(chance(step, k, 8) - 0.5) * R * 0.3 * out, (chance(step, k, 9) - 0.5) * R * 0.1 * out];
    // A piece out of line shows its red and its blue apart, as a bad picture does.
    if (out) for (const [side, color] of [[-1, '#ff2a6d'], [1, '#05d9e8']] as const) { g.save(); g.translate(dx + side * R * 0.035, dy); faint(g, 0.8, () => arc(g, r, wide * 0.8, color, a, a + part)); g.restore(); }
    g.save(); g.translate(dx, dy); arc(g, r, wide, k % 5 === 2 ? ink.light : ink.color, a, a + part - 0.025); g.restore();
  }
};

const hazard: Draw = (g, R, ink, t) => {
  behind(g, R, ink);
  arc(g, R * MID, R * BAND, '#0a0a0a');
  const [near, far] = [R * (1 - BAND), R * 0.985], part = TAU / 18, slant = 0.13;
  g.save(); g.rotate(t * 0.35); g.fillStyle = ink.color;
  for (let k = 0; k < 18; k++) { const a = k * part; g.beginPath(); g.arc(0, 0, near, a, a + part / 2); g.arc(0, 0, far, a + part / 2 + slant, a + slant, true); g.closePath(); g.fill(); }
  g.restore();
  arc(g, R * 0.99, R * 0.02, ink.color); arc(g, near, R * 0.02, ink.color);
};

/** A monitor's line round the ring, and the beat in the light behind. */
const heartbeat: Draw = (g, R, ink, t) => {
  behind(g, R, ink, true);
  haze(g, ink, 0, 0, R * 0.85, 0.22 + Math.exp(-frac(t * 1.1) * 7) * 0.4);
  groove(g, R, ink);
  const wave = (x: number) => { const f = frac(x * 6); return f < 0.3 ? 0 : f < 0.36 ? -0.25 : f < 0.44 ? 1 : f < 0.52 ? -0.8 : f < 0.58 ? 0.2 : f > 0.74 && f < 0.86 ? 0.22 : 0; };
  const at = (x: number) => round(x * TAU - TAU / 4, R * (MID + wave(x) * 0.055)), head = frac(t * 0.3);
  g.save(); g.lineJoin = 'round'; g.lineWidth = R * 0.022;
  for (let k = 0; k < 150; k++) { const tail = frac(head - k / 150); g.strokeStyle = tail < 0.04 ? '#ffffff' : ink.color; faint(g, 0.22 + 0.78 * (1 - tail) ** 1.6, () => line(g, [at(k / 150), at((k + 1) / 150)])); }
  g.restore();
  glow(g, ink, ...round(head * TAU - TAU / 4, R * MID), R * 0.13);
};

/** Letters of the Elder Futhark, f u th a r g w h n e m l, as strokes in a box 1 wide and 2 high. The few that hate groups have taken for their own are left out. */
const RUNES = [
  [0, 0, 0, 2, 0, 0.7, 1, 0, 0, 1.2, 1, 0.5], [0, 2, 0, 0, 0, 0, 1, 0.6, 1, 0.6, 1, 2], [0, 0, 0, 2, 0, 0.5, 0.8, 1, 0.8, 1, 0, 1.5],
  [0, 0, 0, 2, 0, 0, 1, 0.5, 0, 0.7, 1, 1.2], [0, 0, 0, 2, 0, 0, 1, 0.5, 1, 0.5, 0, 1, 0, 1, 1, 2], [0, 0, 1, 2, 1, 0, 0, 2],
  [0, 0, 0, 2, 0, 0, 0.8, 0.5, 0.8, 0.5, 0, 1], [0, 0, 0, 2, 1, 0, 1, 2, 0, 0.8, 1, 1.2], [0.5, 0, 0.5, 2, 0, 0.7, 1, 1.3],
  [0, 2, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5, 1, 0, 1, 0, 1, 2], [0, 0, 0, 2, 1, 0, 1, 2, 0, 0, 1, 1, 1, 0, 0, 1], [0, 0, 0, 2, 0, 0, 0.9, 0.6],
];
/** Runes that light up in turn over a star of eight points, turning. */
const runes: Draw = (g, R, ink, t) => {
  behind(g, R, ink, true);
  const r = R * 0.84;
  g.save(); g.rotate(-t * 0.12);
  faint(g, 0.55, () => {
    g.strokeStyle = ink.color; g.lineWidth = R * 0.014;
    for (const turn of [0, TAU / 8]) line(g, [0, 1, 2, 3, 4].map((k) => round((k / 4) * TAU + turn, r)));
    arc(g, r * 0.5, R * 0.014, ink.color);
  });
  g.restore();
  groove(g, R, ink);
  const tall = R * 0.048;
  g.save(); g.rotate(t * 0.1); g.lineCap = 'round'; g.lineWidth = R * 0.017;
  for (let k = 0; k < 20; k++) {
    const on = Math.max(0, Math.cos((k / 20 - t * 0.11) * TAU * 2)) ** 3, rune = RUNES[k % RUNES.length];
    g.save(); g.rotate((k / 20) * TAU); g.translate(-tall / 2, -R * MID - tall);
    if (on > 0.5) glow(g, ink, tall / 2, tall, R * 0.13, on * 0.7);
    g.strokeStyle = on > 0.6 ? ink.light : ink.color;
    faint(g, 0.5 + on * 0.5, () => { for (let i = 0; i < rune.length; i += 4) line(g, [[rune[i] * tall, rune[i + 1] * tall], [rune[i + 2] * tall, rune[i + 3] * tall]]); });
    g.restore();
  }
  g.restore();
};

const embers: Draw = (g, R, ink, t) => {
  behind(g, R, ink, true);
  g.save(); g.shadowColor = ink.color;
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * TAU, hot = 0.5 + 0.5 * Math.sin(a * 3 + t * 2.1) * Math.sin(a * 5 - t * 1.3);
    g.shadowBlur = R * 0.1 * hot;
    arc(g, R * MID, R * BAND * (0.7 + hot * 0.3), hot > 0.72 ? ink.light : hot > 0.3 ? ink.color : ink.low, a - 0.01, a + TAU / 40 + 0.01);
  }
  g.restore();
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 34; k++) {
    const life = frac(t * (0.28 + chance(k, 1) * 0.35) + chance(k, 2)), [x0, y0] = round(chance(k, 3) * TAU, R * 0.92);
    const [x, y] = [x0 + Math.sin(t * 2 + k) * R * 0.05, y0 - life * R * (0.5 + chance(k, 4) * 0.5)];
    if (Math.hypot(x, y) < R * 1.4) glow(g, ink, x, y, R * (0.075 - life * 0.045), (1 - life) * 0.95);
  }
  g.restore();
};

const stars: Draw = (g, R, ink, t) => {
  behind(g, R, ink, true);
  haze(g, ink, -R * 0.3, -R * 0.3, R * 0.5, 0.4); haze(g, ink, R * 0.38, R * 0.1, R * 0.45, 0.28);
  for (let k = 0; k < 60; k++) {
    const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (1 + chance(k, 3) * 2) + k)) ** 2;
    faint(g, twinkle, () => dot(g, ...round(chance(k, 1) * TAU, Math.sqrt(chance(k, 2)) * R * 0.84), R * (0.008 + chance(k, 4) * 0.016), k % 4 ? '#ffffff' : ink.light));
  }
  groove(g, R, ink);
  const head = t * 1.1;
  g.save(); g.lineCap = 'round';
  for (let k = 0; k < 26; k++) faint(g, (1 - k / 26) ** 1.6, () => arc(g, R * MID, R * 0.07 * (1 - k / 32), k < 3 ? '#ffffff' : k < 9 ? ink.light : ink.color, head - (k + 1) * 0.06, head - k * 0.06));
  g.restore();
  glow(g, ink, ...round(head, R * MID), R * 0.2);
};

export const RINGS: { id: string; name: string; draw: Draw }[] = [
  { id: 'plain', name: 'PLAIN', draw: drawRing }, { id: 'circuit', name: 'CIRCUIT', draw: circuit },
  { id: 'code', name: 'CODE RAIN', draw: rain('0123456789ABCDEF:=*+<>#$%', 32) }, { id: 'binary', name: 'BINARY', draw: rain('01', 36) },
  { id: 'neon', name: 'NEON', draw: neon }, { id: 'electric', name: 'ELECTRIC', draw: electric }, { id: 'radar', name: 'RADAR', draw: radar },
  { id: 'glitch', name: 'GLITCH', draw: glitch }, { id: 'hazard', name: 'HAZARD', draw: hazard }, { id: 'heartbeat', name: 'HEARTBEAT', draw: heartbeat },
  { id: 'runes', name: 'RUNES', draw: runes }, { id: 'embers', name: 'EMBERS', draw: embers }, { id: 'stars', name: 'STARS', draw: stars },
];

/** The one called `id`; PLAIN for none, or for one the app doesn't know. */
export const ringOf = (id: string | null | undefined) => RINGS.find((r) => r.id === id) ?? RINGS[0];
/** Whether it moves at all. */
export const ringMoves = (id: string | null | undefined) => ringOf(id).id !== 'plain';
