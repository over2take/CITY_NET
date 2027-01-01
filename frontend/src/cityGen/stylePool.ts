import type { Block } from './types';

export type StyleSelector<S extends string> = (site: Block, roll: number, originalCount: number) => S | number;

/** One history per family per city. Numeric styles belong to the original
 * editor catalog. Names can expand without renumbering any custom style.
 * Callers provide a roll in [0, 1) and keep at least one positive weight. */
export function stylePool<S extends string, C>(
  styles: readonly S[],
  weight: (style: number | S, site: Block, context: C) => number,
  radius: number,
  uniqueAcrossCity?: (context: C) => boolean,
) {
  type Choice = S | number;
  const cells = new Map<string, { site: Block; style: Choice }[]>();
  const citywide = new Set<Choice>();
  return (context: C): StyleSelector<S> => (site, roll, originalCount) => {
    const unique = uniqueAcrossCity?.(context);
    const nearby = new Set<Choice>(unique ? citywide : []);
    const x = Math.floor(site.x / radius);
    const z = Math.floor(site.z / radius);
    for (let i = x - 1; i <= x + 1; i++) {
      for (let j = z - 1; j <= z + 1; j++) {
        for (const p of cells.get(i + ',' + j) ?? []) {
          if (Math.hypot(p.site.x - site.x, p.site.z - site.z) < radius) nearby.add(p.style);
        }
      }
    }
    const pool: Choice[] = [...Array.from({ length: originalCount }, (_, i) => i), ...styles];
    const weights = pool.map(style => weight(style, site, context));
    const available = weights.map((w, i) => nearby.has(pool[i]) ? 0 : w);
    // A dense block may have exhausted every design that fits.
    const choices = available.some(w => w > 0) ? available : weights;
    let target = roll * choices.reduce((a, b) => a + b, 0);
    const style = pool[choices.findIndex(w => (target -= w) < 0)];
    const key = x + ',' + z;
    const cell = cells.get(key) ?? [];
    cell.push({ site, style });
    cells.set(key, cell);
    if (unique) citywide.add(style);
    return style;
  };
}
