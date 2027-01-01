// Stress, sanity and the like on a character's sheet, as logic (approved mockup docs/mockups/stress.html, 2026-12-23): what the box at the
// top of the sheet shows of each. The rule comes with the template (backend systemBuilder/gauges.js gaugesShown: no condition, word or
// formula in it), the character's numbers with their sheet, worked out on the server under its WORKED_KEY. − and + ask the server, which
// rolls the dice, does what the points say and tells the player and the GM. Pure, so components/GaugeBox.tsx only draws.

/** One as the server shows a sheet it: whether it builds UP, whether NPCS HAVE IT TOO, and the points it reaches. */
export interface GaugeShown { id: string; name: string; up: boolean; npcs: boolean; marks: number[] }
/** One on a character: where it is, of the most, and the points along it, each a share of the way. */
export interface GaugeNow { id: string; name: string; up: boolean; current: number; most: number; marks: { at: number; share: number; reached: boolean }[] }

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const whole = (v: unknown): number | null => (Number.isInteger(v) && (v as number) >= 0 ? v as number : null);

/** A character's, in the game's order; none it wasn't worked out for, and on an NPC only those NPCs have. */
export const gaugesNowOf = (shown: GaugeShown[] | null | undefined, worked: unknown, npc: boolean): GaugeNow[] => {
  const at = isObject(worked) && isObject(worked.gauges) ? worked.gauges : {};
  return (shown ?? []).filter((g) => !npc || g.npcs).flatMap((g) => {
    const now = at[g.id];
    const current = isObject(now) ? whole(now.current) : null;
    const most = isObject(now) ? whole(now.most) : null;
    if (current === null || !most) return [];
    return [{
      id: g.id, name: g.name, up: g.up, current, most,
      marks: g.marks.filter((m) => m <= most).map((m) => ({ at: m, share: m / most, reached: g.up ? current >= m : current <= m })),
    }];
  });
};

/** The longest amount the box takes. */
export const AMOUNT_MOST = 8;
/** What − or + is asked for: a whole number over 0 or dice like 1d6, 2d6+1; null for anything else. Nothing typed is 1. */
export const amountTyped = (typed: string): string | null => {
  const t = typed.replace(/\s+/g, '').toLowerCase();
  if (!t) return '1';
  if (/^\d{1,3}$/.test(t)) return Number(t) > 0 ? String(Number(t)) : null;
  return /^\d{0,2}d\d{1,3}([+-]\d{1,2})?$/.test(t) ? t : null;
};
