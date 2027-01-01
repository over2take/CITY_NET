// Where ID.EXE and SITE.EXE open until they are moved (2026-12-17). Never over the sidebar's panel: MELEE there is answered with
// DICE_ROLLER's d20. Left of the dashboard while it is open and there is room; with too little for both (1280 wide), low on the screen,
// under the dashboard's EDIT. Else in the middle. Once moved, a window opens where it was left (DraggableWindow).

/** A TerminalWindow's width, and about as tall as these two get. */
export const INFO_WIDTH = 660;
const INFO_HEIGHT = 470;
const GAP = 8;
/** The sidebar with a panel open. */
const SIDEBAR = 376;
/** From the screen's right, the dashboard's edge (App.css .admin-panel and its padding), and where its buttons start. */
const DASHBOARD = 423;
const DASHBOARD_BUTTONS = 390;

export const infoWindowAt = (screen: { width: number; height: number }, dashboard: boolean): { x: number; y: number } => {
  const middle = (screen.width - INFO_WIDTH) / 2;
  const clear = Math.max(SIDEBAR + GAP, dashboard ? Math.min(middle, screen.width - DASHBOARD - GAP - INFO_WIDTH) : middle);
  const x = Math.max(0, Math.min(clear, screen.width - INFO_WIDTH));
  const covers = dashboard && x + INFO_WIDTH > screen.width - DASHBOARD_BUTTONS;
  const y = Math.max(0, screen.height / 2 - 200, covers ? screen.height - INFO_HEIGHT - GAP : 0);
  return { x: Math.round(x), y: Math.round(y) };
};
