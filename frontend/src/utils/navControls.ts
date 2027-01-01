// What NAV_CONTROLS says: how to move around the map being looked at (the user, 2026-12-24: "accurately reflects how to move and navigate").
// Beside what the controls are set to (cameraMoves.ts, Camera.tsx, CursorPing.tsx); navControls.test.ts holds the two together. Pure.

export interface NavControl { name: string; how: string[] }

const MOVE: NavControl = { name: 'PAN / MOVE VIEW', how: ['LEFT-CLICK + DRAG', 'W A S D or ARROW KEYS'] };
const PING: NavControl = { name: 'SPOT / PING LOCATION', how: ['Q KEY: everyone sees it, at your cursor'] };
const ZOOM: NavControl = { name: 'ZOOM IN/OUT', how: ['SCROLL WHEEL: toward your cursor', 'MIDDLE-CLICK + DRAG: down is closer'] };

const CITY: NavControl[] = [
  MOVE,
  { name: 'ROTATE / TILT VIEW', how: ['RIGHT-CLICK + DRAG: around the spot you click'] },
  ZOOM,
  { name: 'GO TO A PLACE', how: ['QUICK_ACCESS: ◎ beside its name', '⌂ RETURN_TO_ORIGIN: the middle of the city'] },
  PING,
  { name: 'TOUCH SCREEN', how: ['ONE FINGER: rotate', 'TWO FINGERS: move, pinch to zoom'] },
];

const BATTLE_MAP: NavControl[] = [
  MOVE,
  ZOOM,
  { name: 'SEE IT ALL', how: ['QUICK_ACCESS: ⌂ SHOW_WHOLE_MAP'] },
  PING,
  { name: 'TOUCH SCREEN', how: ['ONE FINGER: move', 'TWO FINGERS: move, pinch to zoom'] },
];

/** At eye level (CameraOnFoot in Camera.tsx). */
const ON_FOOT: NavControl[] = [
  { name: 'LOOK AROUND', how: ['MOVE THE MOUSE'] },
  { name: 'WALK', how: ['W A S D or ARROW KEYS', 'HOLD SHIFT: run'] },
  { name: 'MOUSE ON / OFF', how: ['RIGHT-CLICK: frees it to click and open windows', 'RIGHT-CLICK THE MAP: back to looking around'] },
  { name: 'SPOT / PING LOCATION', how: ['Q KEY: everyone sees it, in the middle of your view, or at your cursor'] },
  { name: 'BACK TO THE MAP', how: ['ESC'] },
];

export const navControls = (view: string, onFoot = false): NavControl[] => (onFoot ? ON_FOOT : view === 'battle_map' ? BATTLE_MAP : CITY);
