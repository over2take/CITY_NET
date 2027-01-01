import { bridgeFrame } from '../cityGen/v2/crossings/styles';
import type { ThemeColors } from '../theme/themes';
import { deckParts, type Station } from './deckParts';
import { SIDEWALK_WIDTH } from './junctions';
import type { BridgeLook, OverpassPillar } from './overpassHelpers';

/** The gates or towers of a bridge, and the stretch between them that they carry, if it has any. */
export function standTowers(parts: ReturnType<typeof deckParts>, width: number, look: BridgeLook) {
  const { length, along, across, light, deckAt, at, onDeck, wire, bar, neon, block } = parts;
  const { outer, feet, tall, stays } = bridgeFrame(look, length, width, SIDEWALK_WIDTH);

  if (look.style === 'gates') {
    const leg = outer + 1.1, [from, to] = feet;
    // Legs that narrow upward from a square foot, a block across with a sloped cap, and a lit strip up each leg and across.
    for (const s of feet) {
      const y = deckAt(s), top = y + tall - 1.7;
      for (const side of [-1, 1]) {
        block(s, side * leg, 0, y + .5, 2.5, 4.6);
        block(s, side * leg, y + .5, top, 2, 3.8, 1.5, 2.8);
        for (const face of [-1, 1]) neon(at(s + face * 1.92, side * leg, y + .7), at(s + face * 1.46, side * leg, top - .1), across, .2);
      }
      block(s, 0, top, y + tall - .5, 2 * leg + 2.8, 4.2);
      block(s, 0, y + tall - .5, y + tall + .3, 2 * leg + 2.8, 4.2, 2 * leg + .6, 2.4);
      for (const face of [-1, 1]) neon(at(s + face * 2.14, -leg - .7, y + tall - 1.1), at(s + face * 2.14, leg + .7, y + tall - 1.1), along, .24);
    }
    // One beam along each side with a lit line on its outside, on a post every so often. Open above, so tokens show.
    const pieces = Math.max(6, Math.round((to - from) / 4)), posts = Math.max(2, Math.round((to - from) / 11));
    for (const side of [-1, 1]) {
      const run = (out: number) => Array.from({ length: pieces + 1 }, (_, i) => onDeck(from + (to - from) * i / pieces, side * out, tall - 1.2));
      bar(run(outer + .5), .8, .9, across);
      bar(run(outer + .94), .18, .18, across, [], light);
      for (let i = 1; i < posts; i++) {
        const s = from + (to - from) * i / posts;
        bar([onDeck(s, side * (outer + .5), -.1), onDeck(s, side * (outer + .5), tall - 1.5)], .4, .4, across);
      }
    }
  }

  if (look.style === 'cable') for (const s of feet) {
    const y = deckAt(s), foot = outer + .75, head = outer * .5, legAt = (up: number) => foot + (head - foot) * up;
    // A heavy pier that flares out to carry the deck, and two legs that lean together above it.
    block(s, 0, 0, y * .4, foot * 1.25, 4.4);
    block(s, 0, y * .4, y - .28, foot * 1.15, 3.6, 2 * foot + 1.6, 5.2);
    block(s, 0, y - .95, y - .28, 2 * foot + 2, 5.6);
    const count = Math.max(4, Math.round(stays / 5.5));
    for (const side of [-1, 1]) {
      bar([at(s, side * foot, y - .4), at(s, side * head, y + tall)], 1.9, 1.15, along, [1, .62]);
      for (const face of [-1, 1]) {
        neon(at(s + face * .98, side * legAt(.02), y + .4), at(s + face * .64, side * legAt(.97), y + tall * .97), along, .16);
        for (let k = 1; k <= count; k++) {
          const up = .52 + .44 * k / count;
          wire(at(s, side * legAt(up), y + tall * up), onDeck(s + face * stays * .97 * k / count, side * outer, .15));
        }
      }
    }
    for (const up of [.5, .97]) bar([at(s, -legAt(up), y + tall * up), at(s, legAt(up), y + tall * up)], 1.2, .9, along);
    // The lit sign between the legs.
    neon(at(s, 0, y + tall * .56), at(s, 0, y + tall * .9), along, .7);
  }

  if (look.style === 'needle') for (const s of feet) {
    // Two straight legs: apart where the road passes, meeting at the tip.
    const y = deckAt(s), wide = (outer + .9) * tall / (tall - 2), knee = y + .8;
    const legAt = (up: number) => Math.max(.35, wide * (1 - up)), height = (up: number) => knee + (y + tall - knee) * up;
    for (const side of [-1, 1]) {
      bar([at(s, side * wide * .6, 0), at(s, side * wide, knee), at(s, side * .35, y + tall)], 2.2, 1.5, along, [1, 1, .45]);
      for (const face of [-1, 1]) {
        neon(at(s + face * 1.12, side * legAt(.03), height(.03)), at(s + face * .56, side * legAt(.95), height(.95)), along, .22);
        for (let k = 1; k <= 4; k++) wire(at(s, side * legAt(.55 + .1 * k), height(.55 + .1 * k)), onDeck(s + face * stays * k / 4, side * outer, .15));
      }
    }
  }

  if (look.style === 'arches') {
    // One arch along each side, from bank to bank, with a lit line on its outside. The deck hangs from it on a few cables.
    const [from, to] = feet, span = to - from, pieces = Math.max(8, 2 * Math.round(span / 6)), hangers = Math.max(3, Math.round(span / 6));
    const rise = (part: number) => (tall - .35) * (1 - (2 * part - 1) ** 2);
    for (const side of [-1, 1]) {
      const run = (out: number) => Array.from({ length: pieces + 1 }, (_, i) => onDeck(from + span * i / pieces, side * out, rise(i / pieces)));
      bar(run(outer), .55, .7, across);
      bar(run(outer + .34), .16, .16, across, [], light);
      for (const s of feet) block(s, side * outer, 0, deckAt(s) + .4, .9, 1.3);
      for (let i = 1; i < hangers; i++) if (rise(i / hangers) > .8) wire(onDeck(from + span * i / hangers, side * outer, .15), onDeck(from + span * i / hangers, side * outer, rise(i / hangers)));
    }
  }

  if (look.style === 'suspension') {
    // Two towers, a cable along each side that hangs between them and comes down at the banks, and hangers from it to the deck.
    const [from, to] = look.banks, [near, far] = feet, middle = (from + to) / 2, top = tall - .5, low = 1.4;
    const cable = (s: number) => {
      const out = Math.abs(s - middle), half = (far - near) / 2;
      return out <= half ? low + (top - low) * (out / half) ** 2 : .2 + (top - .2) * Math.max(0, ((to - from) / 2 - out) / ((to - from) / 2 - half)) ** 1.35;
    };
    const stretch = (a: number, b: number, side: number, pieces: number) =>
      bar(Array.from({ length: pieces + 1 }, (_, i) => a + (b - a) * i / pieces).map(s => onDeck(s, side * outer, cable(s))), .28, .28, across);
    const main = Math.max(8, 2 * Math.round((far - near) / 6)), ends = Math.max(3, Math.round((near - from) / 3)), hangers = Math.max(4, 2 * Math.round((to - from) / 10));
    for (const side of [-1, 1]) {
      stretch(from, near, side, ends); stretch(near, far, side, main); stretch(far, to, side, ends);
      for (const s of feet) {
        const y = deckAt(s);
        block(s, side * (outer + .3), 0, y + tall, 1.1, 1.4, 1, 1.1);
        neon(at(s, side * (outer + .87), y + .4), at(s, side * (outer + .82), y + tall - .3), along, .16);
      }
      for (let i = 1; i < hangers; i++) {
        const s = from + (to - from) * i / hangers;
        if (cable(s) > .9 && feet.every(foot => Math.abs(s - foot) > 1.2)) wire(onDeck(s, side * outer, .15), onDeck(s, side * outer, cable(s)));
      }
    }
    // Each pair of towers is tied at the top, over the traffic and under the deck.
    for (const s of feet) for (const y of [deckAt(s) + tall - .45, deckAt(s) + Math.max(3.8, tall * .62), deckAt(s) - .7]) bar([at(s, -outer - .3, y), at(s, outer + .3, y)], .9, .8, along);
  }

  // The gates or cables carry the deck between them, so only the rest needs pillars.
  return feet.length ? look.banks : undefined;
}

/** What stands on a City Gen 2.0 bridge: pillars, and its gates or towers. `solid` is the dark structure
 * with its lit strips, and `lines` its edges and cables. Straight pieces only, to sit with the buildings.
 * `mark` colors them in place of the theme, and the lit strips stay as they are. */
export function bridgeTowers({ path, width, pillars, look }: {
  /** The middle of the deck, evenly spaced from one end to the other. */
  path: Station[]; width: number; pillars: OverpassPillar[]; look: BridgeLook;
}, theme: ThemeColors, mark?: string) {
  const parts = deckParts(path, theme, mark), { along, dark, join, block } = deckParts(path, theme, mark, { onto: parts, road: true }), carried = standTowers(parts, width, look);
  for (const p of pillars) {
    const s = (p.x - path[0].x) * along.x + (p.z - path[0].z) * along.z;
    if (carried && s > carried[0] && s < carried[1]) continue;
    // A cap under the road, and a column down to the ground.
    block(s, 0, p.height - .6, p.height - .06, width * .84, .9);
    join([[0, .8], [p.height - .6, .5]].map(([y, r]) => Array.from({ length: 8 }, (_, k) => {
      const t = (k + .5) * Math.PI / 4;
      return [p.x + r * Math.cos(t), y, p.z + r * Math.sin(t)];
    })), dark, true);
  }
  return parts.geometry();
}
