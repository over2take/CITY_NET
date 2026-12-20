import { garageDesigns, type GarageDesign } from './garageSites';
import type { RawBuilding } from '../../types';

type Model = Exclude<GarageDesign, 'West Deck'>;

// Study coordinates use part centers. City locations store the bottom elevation.
export function garageModel(design: Model) {
  const parts: RawBuilding[] = [];
  const { w, height: h } = garageDesigns[design];
  function box(x: number, y: number, z: number, width: number, height: number, depth: number, rotation_z = 0, rotation = 0, cylinder = false) {
    parts.push({ x, y: y - height / 2, z, width, height, depth, rotation_z, rotation, design, name: '', color: '',
      shape: cylinder ? 'cylinder' : 'box', ...(cylinder ? { polyCount: 12 } : {}), ...(parts.length ? { parent_name: 'ROOT' } : {}) });
  }
  const post = (x: number, z: number, H: number, s = 1.2) => box(x, H / 2, z, s, H, s);
  const beam = (x: number, y: number, X: number, Y: number, z: number, s = .55) => box((x + X) / 2, (y + Y) / 2, z, Math.hypot(X - x, Y - y), s, s, Math.atan2(Y - y, X - x));
  function car(x: number, y: number, z: number, r = 0) {
    // Lower the cab on the two decks with only 1.2 units above the bays.
    const cab = design === 'Switchback' || design === 'Orbit Plaza' ? .35 : .6;
    box(x, y + .45, z, 2, .9, 4, 0, r);
    box(x, y + .85 + cab / 2, z, 1.72, cab, 2.2, 0, r);
  }
  function stack(x: number, z: number, W: number, D: number, n: number, step = 4, y = 0) {
    for (let k = 0; k < n; k++) {
      const v = y + k * step;
      box(x, v + .36, z, W, .72, D);
      if (k)
        box(x, v + 1, z + D / 2 - .25, W, .5, .5);
    }
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        post(x + a * (W / 2 - 1), z + b * (D / 2 - 1), y + (n - 1) * step + 1);
  }
  function bays(x: number, y: number, z: number, n: number) {
    for (let j = 0; j <= n; j++) {
      const u = x + (j - n / 2) * 3;
      box(u, y, z, .09, .08, 5);
      if ([0, 2, 3, 6].includes(j) && j < n)
        car(u + 1.5, y, z);
    }
  }
  function ring(x: number, y: number, z: number, r: number, s: number) {
    for (let j = 0; j < 16; j++) {
      const a = j * Math.PI / 8;
      box(x + r * Math.sin(a), y, z + r * Math.cos(a), 2 * r * Math.tan(Math.PI / 16), s, s, 0, a);
    }
  }

  switch (design) {
    case 'Switchback': {
      for (const a of [-1, 1]) {
        stack(11 * a, 0, 12, 30, 5, 4, a + 1);
        bays(11 * a, 16.8 + a + 1, -8, 3);
      }
      for (let k = 0; k < 8; k++) {
        const y = k * 2 + .4;
        box(0, y + 1, k % 2 ? -10 : 10, 10.2, .55, 7, Math.atan2(k % 2 ? -2 : 2, 10));
      }
      box(-14, 9.5, 12, 5, 19, 5);
      break;
    }
    case 'Orbit Plaza': {
      stack(-9, 0, 30, 32, 5, 3.5);
      bays(-9, 14.8, 10, 8);
      for (let j = 0; j < 64; j++) {
        const a = j * Math.PI / 8;
        box(15 + 6 * Math.sin(a), .45 + 14 * j / 64, 6 * Math.cos(a), 2.85, .45, 5.5, .09, a);
      }
      for (let j = 0; j < 8; j++)
        post(15 + 8 * Math.sin(j * Math.PI / 4), 8 * Math.cos(j * Math.PI / 4), 15, .65);
      ring(15, 15.5, 0, 8, .5);
      break;
    }
    case 'Meridian': {
      stack(0, -3, 44, 24, 5);
      bays(0, 16.8, -8, 9);
      for (const a of [-1, 1]) {
        box(a * 16, 9.5, 10, 7, 19, 9);
        for (let j = -1; j <= 1; j++)
          box(a * 16 + j * 1.7, 10, 14.6, .32, 15, .25);
      }
      box(0, 6, 11, 27, 1, 8);
      box(0, 17, 8, 44, 1.4, 5);
      for (let k = 0; k < 5; k++)
        box(0, 17.5, 4 - k * 1.6, 19, 1, .65);
      break;
    }
    case 'Skybridge': {
      for (const a of [-1, 1]) {
        stack(a * 17, 0, 20, 32, 6);
        box(a * 9, 11.5, -11, 4, 23, 8);
        bays(a * 17, 20.8, 8, 5);
      }
      for (const z of [-6, 8]) {
        box(0, 15, z, 14, 4, 6);
        for (let j = -6; j <= 6; j += 3)
          box(j, 15, z + 3.1, .25, 4, .25);
      }
      break;
    }
    case 'Terrace House': {
      for (let k = 0; k < 5; k++) {
        const D = 34 - k * 4;
        box(0, 4 * k + .45, -2 * k, 46, .9, D);
        for (const a of [-1, 1]) {
          post(21 * a, 15 - 4 * k, 4 * k + .8);
          box(13 * a, 4 * k + 1.6, 15 - 4 * k, 12, 1.4, 2);
        }
      }
      for (const a of [-1, 1])
        post(a * 21, -15, 17);
      box(-10, 10, -6, 7, 20, 17);
      bays(7, 17, -11, 6);
      break;
    }
    case 'Freight Hall': {
      stack(0, 0, 54, 34, 3, 6);
      for (let x = -27; x < 27; x += 9) {
        beam(x + .12, 13, x + 8.88, 16.6, 16);
        box(x + 4.5, 14.8, 0, 9.48, .5, 32, .38);
        box(x + 8.8, 14.8, 0, .35, 3.6, 32);
        if (x !== 0)
          post(x + .7, 16, 13);
      }
      for (const x of [-18, 18])
        box(x, 3, 12, 5, 4.5, 9);
      break;
    }
    case 'Dock Nine': {
      stack(-4, 0, 42, 32, 3, 5);
      bays(-5, 10.8, -7, 9);
      for (let k = 0; k < 2; k++)
        for (let x = -24; x < 16; x += 10) {
          beam(x, 1 + k * 5, x + 10, 5 + k * 5, -15);
          if (k || x !== -4)
            beam(x, 1 + k * 5, x + 10, 5 + k * 5, 15);
        }
      for (const x of [-21, 22]) {
        post(x, 6, 17, 2);
        post(x, -5, 17, 2);
        box(x, 16, 0, 2, 1, 14);
      }
      box(0, 17, 5, 50, 1.7, 3);
      box(12, 15.3, 5, 5, 2, 4);
      box(12, 13, 5, .4, 3, .4);
      box(21, 1, 0, 8, 2, 30);
      break;
    }
    case 'Foundry Yard': {
      stack(-5, -4, 38, 28, 4, 4.5);
      bays(-8, 14.3, -10, 7);
      for (const x of [-21, -12, 7, 12])
        post(x, 9, 15, 2.5);
      for (const z of [-12, -2]) {
        box(19, 10, z, 6, 20, 6, 0, 0, true);
        for (const y of [6, 14, 20])
          box(19, y, z, 7, .9, 7, 0, 0, true);
      }
      box(14, 3, 13, 19, 6, 10);
      for (const y of [7, 9, 11])
        box(14, y, 6, 16, .7, .7);
      break;
    }
    case 'Shuttle Pair':
    case 'Lift Bank': {
      for (const a of [-1, 1]) {
        const x = a * (design === 'Lift Bank' ? 7 : 10), n = design === 'Lift Bank' ? 10 : a === 1 ? 12 : 8, W = design === 'Lift Bank' ? 8 : 13;
        stack(x, -3, W, 15, n, 3.2, 4);
        for (let k = 0; k < n - 1; k++) {
          if (k % 3 !== 1)
            car(x, 4.8 + 3.2 * k, 1);
          if (design === 'Shuttle Pair' && k % 2)
            car(x + a * 3.7, 4.8 + 3.2 * k, 1);
        }
        for (const z of [-8, 4])
          post(a * 2.8, z, h - 1, .7);
        box(x, 4 + (n - 1) * 3.2 + 1, -3, W, 1.4, 15);
      }
      box(0, 4, 7, w, .8, 8);
      for (const a of [-1, 1])
        box(a * (w / 4 + 2), 2, 7, w / 2 - 4, 4, 8);
      box(0, 16, 0, 5.5, .6, 9);
      car(0, 16.4, 0);
      if (design === 'Shuttle Pair') {
        box(0, 26, 1, 8, 3, 8);
        box(6, 40, -3, 20, 3, 12);
      }
      else
        box(0, 33, -2, 7, 4, 12);
      break;
    }
    case 'Carousel': {
      box(0, 15, 0, 5, 30, 5, 0, 0, true);
      for (let k = 0; k < 8; k++) {
        const y = 4 + k * 3.4;
        ring(0, y, 0, 10, .65);
        for (let j = 0; j < 8; j++) {
          const a = j * Math.PI / 4, x = 7 * Math.sin(a), z = 7 * Math.cos(a);
          box(x, y, z, 4, .5, 8, 0, a);
          if ((k + j) % 3 === 0)
            car(x, y + .28, z, a);
        }
      }
      for (let j = 0; j < 8; j++) {
        const a = (j + .5) * Math.PI / 4;
        post(11 * Math.sin(a), 11 * Math.cos(a), 29, .65);
      }
      ring(0, 29, 0, 11, 1);
      box(0, 29, 0, 14, 4, 14, 0, 0, true);
      box(0, 2, 9, 9, 4, 8);
      box(0, 2, 12.9, 5, 3.8, .2);
      break;
    }
    case 'Grand Terminal': {
      for (const a of [-1, 1]) {
        stack(a * 30, 0, 40, 64, 8, 4);
        for (const z of [-25, -13, 14, 26])
          bays(30 * a, 28.8, z, 10);
        for (const z of [-21, 0, 21])
          for (const j of [12, 48])
            post(a * j, z, 29, 2);
        box(a * 15, 17, 24, 8, 34, 14);
        for (let j = -1; j <= 1; j++)
          box(a * 15 + 2 * j, 17, 31.2, .5, 30, .4);
        box(a * 5, .35, 22, 1.4, .7, 14);
        box(0, 20, 16 * a, 20, 5, 11);
        for (let j = -8; j <= 8; j += 4)
          box(j, 20, 16 * a + 5.6, .6, 5, .5);
        box(a * 30, 8, 30, 38, 1.5, 4);
      }
      break;
    }
    case 'Helix Center': {
      stack(0, 0, 54, 60, 9, 4);
      for (const z of [-23, -11, 12, 23])
        bays(0, 32.8, z, 14);
      for (const a of [-1, 1]) {
        const x = a * 37;
        for (let k = 0; k < 8; k++)
          for (let j = 0; j < 16; j++) {
            const r = j * Math.PI / 8;
            box(x + 7 * Math.sin(r), .4 + k * 4 + j * .25, 7 * Math.cos(r), 3, .45, 5, .09, r);
          }
        for (let j = 0; j < 8; j++) {
          const r = j * Math.PI / 4;
          post(x + 9.5 * Math.sin(r), 9.5 * Math.cos(r), 34, .8);
        }
        for (const y of [1, 17, 34])
          ring(x, y, 0, 9.4, .8);
        box(19 * a, 19, 20, 8, 38, 12);
        for (let k = 0; k < 9; k++)
          box(19 * a, k * 4 + 2, 26.2, 7, .7, .4);
      }
      box(0, 6, 26, 32, 1.5, 8);
      break;
    }
    case 'Crown District': {
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          const x = 27 * a, z = 24 * b, n = b < 0 ? 11 : 7;
          stack(x, z, 36, 32, n, 4);
          stack(x, z, 23, 21, 2, 4, 4 * (n - 1) + 1);
          bays(x, 4 * n + 1.8, z, 6);
          box(x + 14 * a, 2 * n + 2, z + 11 * b, 6, 4 * n + 4, 8);
          for (let y = 5; y < 4 * n; y += 8)
            box(x, y, z + 15 * b, 35, .8, 2);
        }
      for (const a of [-1, 1]) {
        box(0, 18, 23 * a, 18, 4, 10);
        box(26 * a, 18, 0, 10, 4, 16);
        for (let j = -6; j <= 6; j += 3) {
          box(j, 18, 23 * a + 5.1, .5, 4, .5);
          box(26 * a + 5.1, 18, j, .5, 4, .5);
        }
        for (let k = -36; k <= 36; k += 6)
          if (Math.abs(k) > 8) {
            box(4 * a, .1, k, .3, .2, 3);
            box(k, .1, 4 * a, 3, .2, .3);
          }
      }
      break;
    }
  }
  return parts;
}
