// Which window is in front - the one that is focused, the way a desktop OS has one.
//
// Every open window registers how high it is stacked. The highest is the focused one: it
// keeps the solid title bar and answers Esc; the rest show an outlined, inactive bar. Kept
// outside React so every window can read it without a provider wrapped round the app.

import { useSyncExternalStore, createContext } from 'react';

const stacked = new Map<symbol, number>();
const listeners = new Set<() => void>();

let top = 0;
const recompute = () => {
  top = stacked.size ? Math.max(...stacked.values()) : 0;
  listeners.forEach((l) => l());
};

/** A window is at this height now (it opened, or it was brought to the front). */
export const setStacked = (id: symbol, z: number) => { stacked.set(id, z); recompute(); };

/** A window closed; whichever is highest of the rest becomes the focused one. */
export const unstack = (id: symbol) => { stacked.delete(id); recompute(); };

/** How high the focused window is. */
export const focusedZ = () => top;

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
};

/** Whether the window stacked at `z` is the focused one. */
export const useIsFocused = (z: number) => useSyncExternalStore(subscribe, () => top === z);

// Whether the system builder is open (the user, 2026-10-30): it takes over the screen, so the map's
// windows are hidden while it is, never closed, and come back as they were when it shuts. A hidden
// window answers no Esc. Set by BuilderScreen while it is mounted.
let builderOpen = false;
const builderListeners = new Set<() => void>();

/** The builder opened or shut. */
export const setBuilderOpen = (open: boolean) => {
  if (builderOpen === open) return;
  builderOpen = open;
  builderListeners.forEach((l) => l());
};

/** Whether the builder is open now, outside React. */
export const isBuilderOpen = () => builderOpen;

const subscribeBuilder = (fn: () => void) => {
  builderListeners.add(fn);
  return () => { builderListeners.delete(fn); };
};

/** Whether the builder is open, kept up to date. */
export const useBuilderOpen = () => useSyncExternalStore(subscribeBuilder, () => builderOpen);

/**
 * Inside the builder (8t2b): the windows it opens itself (TRY IT's DICE_TRAY.EXE and LEVEL_UP.EXE) are its own, shown while
 * the map's are hidden. Given by BuilderScreen to everything in it.
 */
export const InBuilderContext = createContext(false);

// Where the sidebar ends (2026-12-27): windows keep to the screen beside it. Told by the sidebar itself, open or not; 0 with none.
let sidebarEdge = 0;
const edgeListeners = new Set<() => void>();
const subscribeEdge = (fn: () => void) => {
  edgeListeners.add(fn);
  return () => { edgeListeners.delete(fn); };
};

export const setSidebarEdge = (edge: number) => {
  if (sidebarEdge === edge) return;
  sidebarEdge = edge;
  edgeListeners.forEach((l) => l());
};

export const useSidebarEdge = () => useSyncExternalStore(subscribeEdge, () => sidebarEdge);

// The windows minimized to their title bar (2026-12-27; approved mockup docs/mockups/minimize.html), by title, each with what puts it back.
// A button that opens a window finds it open already then, so it asks here first (hooks/useWindowOpen.ts).
const minimized = new Map<symbol, { title: string; back: () => void }>();
const minimizedListeners = new Set<() => void>();
const subscribeMinimized = (fn: () => void) => {
  minimizedListeners.add(fn);
  return () => { minimizedListeners.delete(fn); };
};
/** A window goes by its whole title, or by its program's name. */
const goesBy = (title: string, name: string) => title === name || windowKey(title) === name;

/** A window is minimized under this title now, until what this gives back is called. */
export const setMinimized = (title: string, back: () => void) => {
  const id = Symbol(title);
  minimized.set(id, { title, back });
  minimizedListeners.forEach((l) => l());
  return () => { minimized.delete(id); minimizedListeners.forEach((l) => l()); };
};

/** Put back the minimized windows of this name, or all of them. */
export const putBack = (name?: string) => { [...minimized.values()].forEach((w) => { if (!name || goesBy(w.title, name)) w.back(); }); };

export const useIsMinimized = (name: string) => useSyncExternalStore(subscribeMinimized, () => [...minimized.values()].some((w) => goesBy(w.title, name)));

/**
 * Where each kind of window was last left, per browser.
 *
 * Keyed by the program name at the front of the title - "SHOP.EXE · VIC'S ARMS" is kept as
 * SHOP.EXE - so every shop opens where the last one was, whichever building it is.
 * Wrapped because storage can be refused (private windows); then nothing is remembered.
 */
export const windowKey = (title: string) => title.split(/ · | — /)[0].trim();

const STORAGE = 'citynet_window_pos';

const readAll = (): Record<string, { x: number; y: number }> => {
  try { return JSON.parse(localStorage.getItem(STORAGE) || '{}') ?? {}; } catch { return {}; }
};

export const rememberedPos = (key: string): { x: number; y: number } | null => {
  const p = readAll()[key];
  return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x, y: p.y } : null;
};

export const rememberPos = (key: string, pos: { x: number; y: number }) => {
  try {
    const all = readAll();
    all[key] = { x: Math.round(pos.x), y: Math.round(pos.y) };
    localStorage.setItem(STORAGE, JSON.stringify(all));
  } catch { /* storage refused: nothing is remembered */ }
};
