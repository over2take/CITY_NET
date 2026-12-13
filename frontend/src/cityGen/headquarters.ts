import type { TowerDesign } from './corporate';
import type { RawBuilding } from './types';

export const headquartersStyles = [
  'congress', 'westAnnex', 'capitol', 'northGate', 'meridian',
  'tapeStack', 'exchange', 'coldStorage', 'switchboard',
] as const;

type Headquarters = typeof headquartersStyles[number];

// The gallery uses a 64 by 48 podium. Keep the same relative heights across
// designs so a trading hall remains lower than an office tower on equal land.
export function headquarters(style: Headquarters): TowerDesign {
  return ({ x, z, w, d }, height) => {
    const parts: RawBuilding[] = [];
    const alongX = w >= d;
    function part(u: number, v: number, span: number, depth: number, bottom: number, top: number,
      shape = 'box') {
      parts.push({
        name: '', color: '', shape, polyCount: shape === 'box' ? 5 : 8,
        x: x + w * (alongX ? u / 64 : -v / 48),
        z: z + d * (alongX ? v / 48 : u / 64),
        width: w * (alongX ? span / 64 : depth / 48),
        depth: d * (alongX ? depth / 48 : span / 64),
        y: height * bottom / 140, height: height * (top - bottom) / 140,
        ...(parts.length ? { parent_name: 'ROOT' } : {}),
      });
    }
    part(0, 0, 64, 48, 0, 9);
    switch (style) {
      case 'northGate':
        for (const side of [-1, 1]) part(22 * side, 0, 13, 33, 9, 117);
        part(0, 0, 60, 39, 117, 144);
        part(0, 0, 43, 24, 144, 150);
        part(0, 0, 29, 20, 9, 23);
        // Recessed wall spans exactly between the blades' inner faces.
        part(0, 0, 31, 3, 23, 117);
        break;
      case 'meridian':
        for (const side of [-1, 1]) {
          part(24 * side, 0, 10, 23, 9, 74);
          part(14 * side, 0, 10, 32, 9, 119);
        }
        part(0, 0, 18, 39, 9, 141);
        part(0, 0, 8, 31, 141, 153);
        part(0, 0, 3, 14, 153, 160);
        break;
      case 'tapeStack':
        part(0, 0, 23, 22, 9, 133);
        for (let i = 0; i < 4; i++) part(i % 2 ? 8 : -8, 0, 44, 35, 15 + i * 30, 38 + i * 30);
        break;
      case 'exchange':
        part(0, 0, 56, 42, 9, 27);
        part(0, 0, 42, 42, 27, 44, 'cylinder');
        part(0, 0, 42, 42, 44, 79, 'pyramid');
        for (const side of [-1, 1]) part(25 * side, 0, 6, 28, 27, 36);
        break;
      case 'coldStorage':
        part(0, 0, 48, 36, 9, 25);
        for (let i = 0; i < 3; i++) {
          part(0, 0, 59, 43, 25 + i * 27, 46 + i * 27);
          part(0, 0, 41, 30, 46 + i * 27, 52 + i * 27);
        }
        for (const u of [-14, 0, 14]) part(u, 0, 10, 25, 106, 112);
        break;
      case 'switchboard':
        part(-19, 0, 18, 38, 9, 148);
        for (let i = 0; i < 3; i++) {
          part(9, 0, 38, 31, 19 + i * 43, 48 + i * 43);
          part(10, 0, 40, 35, 15 + i * 43, 19 + i * 43);
        }
        break;
      case 'congress':
        part(0, -3, 48, 27, 9, 17);
        part(0, 13, 52, 8, 12, 14);
        for (let i = 0; i < 3; i++) {
          const y = 17 + i * 39;
          part(0, -3, 54, 32, y, y + 36);
          part(0, -3, 49, 28, y + 36, y + 39);
        }
        part(0, -3, 54, 32, 134, 138);
        part(-7, -5, 26, 14, 138, 144);
        break;
      case 'westAnnex':
        part(-15, -2, 26, 38, 9, 130);
        part(-15, -4, 19, 28, 130, 138);
        part(13, -9, 30, 24, 9, 89);
        part(10, -9, 24, 21, 89, 95);
        part(7, 11, 18, 16, 9, 41);
        part(19, 11, 6, 16, 9, 24);
        part(1, 20, 28, 2, 11, 13);
        break;
      case 'capitol':
        part(-6, -3, 42, 42, 9, 58, 'cylinder');
        part(-6, -3, 38, 38, 58, 62, 'cylinder');
        part(-6, -3, 42, 42, 62, 111, 'cylinder');
        part(-6, -3, 35, 35, 111, 124, 'cylinder');
        part(-6, -3, 22, 22, 124, 128, 'cylinder');
        part(22, 0, 14, 36, 9, 39);
        part(22, 0, 10, 30, 39, 43);
        part(3, 18, 24, 6, 9, 20);
        break;
    }
    return parts;
  };
}
