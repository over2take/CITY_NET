import { MONUMENT_COLOR, POLY_COUNT } from './monuments';
import { seededRng } from './rng';
import { streetBuilding } from './streetBuilding';
import type { Block, RawBuilding } from './types';

export const civicStyles = ['helix', 'court', 'relay'] as const;
type CivicStyle = typeof civicStyles[number];
type Setting = 'plot' | 'island';
export type CivicSelector = (site: Block, roll: number, setting: Setting) => RawBuilding[] | undefined;

/** A single catalog for both settings. Preserve the 64 by 48 reference
 * proportions, including the circular section of the mast on narrow sites. */
export function civicMonument(style: CivicStyle, site: Block, setting: Setting) {
  // Plot eligibility clears 70% of each axis. On islands the full diagonal
  // must fit the disc and even the mast must stay below twice the span.
  const width = Math.min(site.w, site.d * 4 / 3) * (setting === 'plot' ? .7 : .68);
  const pad = { ...site, w: width, d: width * .75 };
  const { box, parts } = streetBuilding(pad, width / 64, 'south', 'LANDMARK');
  box(0, 0, 1, 1, 0, 9);
  function drum(diameter: number, bottom: number, top: number) {
    box(0, 0, diameter / 64, diameter / 48, bottom, top, 'cylinder');
  }
  if (style === 'relay') {
    drum(42, 9, 21);
    drum(19, 21, 102);
    drum(46, 102, 107);
    drum(32, 107, 123);
    drum(40, 123, 127);
    drum(15, 127, 137);
    drum(4, 137, 164);
  } else if (style === 'court') {
    for (const x of [-22, 22]) {
      for (const z of [-15, 15]) box(x / 64, z / 48, 12 / 64, 12 / 48, 9, 81);
    }
    for (const z of [-17, 17]) box(0, z / 48, 62 / 64, 12 / 48, 81, 107);
    for (const x of [-24, 24]) box(x / 64, 0, 14 / 64, 22 / 48, 81, 107);
  } else {
    drum(42, 9, 24);
    drum(30, 24, 105);
    drum(43, 105, 110);
    drum(9, 110, 121);
    // A rhombus is a token. Two matching cones meet at their bases
    // to give the crown its diamond profile without creating a token.
    box(0, 0, .75, 1, 117, 137, 'pyramid');
    // Flip both axes to keep the pentagonal bases aligned.
    parts[parts.length - 1].rotation_x = Math.PI;
    parts[parts.length - 1].rotation = Math.PI;
    box(0, 0, .75, 1, 137, 157, 'pyramid');
  }
  for (const part of parts) {
    part.polyCount = POLY_COUNT;
    part.color = MONUMENT_COLOR;
  }
  return parts;
}

/** Only existing landmark and monument opportunities can draw a civic
 * design. Share a finite pool so each silhouette appears at most once. */
export function civicPool(): CivicSelector {
  const remaining = [...civicStyles];
  return (site, roll, setting) => {
    if (!remaining.length || Math.min(site.w, site.d) < 12) return;
    const rng = seededRng(Math.floor(roll * 4294967296) ^ 0x43495649);
    if (rng() >= .42) return;
    const [style] = remaining.splice(Math.floor(rng() * remaining.length), 1);
    return civicMonument(style, site, setting);
  };
}
