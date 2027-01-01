// Each person's TEXT SIZE (approved mockup docs/mockups/user-fonts.html, 2026-12-18: Q2 A, Q3 A): five sizes from a list, every window
// and the sidebar's panels grown by it, text, boxes and buttons together; the map, its labels and the rail of icons as they are. Kept
// on the account as the theme is (backend accounts/settings.js TEXT_SIZES, the same ids). Pure.

export const SIZES = [
  { id: '0.9', label: '90%' }, { id: '1', label: '100%' }, { id: '1.1', label: '110%' }, { id: '1.25', label: '125%' }, { id: '1.5', label: '150%' },
];
export const SIZE_IDS = SIZES.map((s) => s.id);
/** As the app is today. */
export const NORMAL_SIZE = '1';

/** How much bigger a size draws, 1 as today; 1 for one the app doesn't know. */
export const zoomOf = (id: string | null | undefined): number => (SIZE_IDS.includes(id ?? '') ? Number(id) : 1);

/**
 * Where a window grown by `zoom` is drawn so it shows at `pos` on the screen: a grown window's left and top grow with it, so they are
 * given divided (the browser's CSS zoom).
 */
export const drawnAt = (pos: { x: number; y: number }, zoom: number): { left: number; top: number } => ({ left: pos.x / zoom, top: pos.y / zoom });

/**
 * A grown window kept on the screen: `size` as laid out (offsetWidth and offsetHeight, before it grows), its top edge pinned where it
 * is taller than the screen so the title bar stays in reach. And beside the sidebar, which ends at `left` (2026-12-27); one too wide for that
 * goes over it as far as it must, or its × would be off the screen.
 */
export const keptOnScreen = (pos: { x: number; y: number }, size: { w: number; h: number }, zoom: number, screen: { w: number; h: number; left?: number }): { x: number; y: number } => {
  const most = Math.max(0, screen.w - size.w * zoom);
  return {
    x: Math.max(Math.min(screen.left ?? 0, most), Math.min(pos.x, most)),
    y: Math.max(0, Math.min(pos.y, screen.h - size.h * zoom)),
  };
};
