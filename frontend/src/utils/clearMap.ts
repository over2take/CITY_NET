// Emptying the map: NEW_MAP in CITY_DATA_BASE and CLEAR_MAP in the CITY tab's CLEAN_UP do the same thing and ask the same way.

/** Asks a question; `yes` is the words on the button that goes on. */
type Ask = (question: string, yes: string, go: () => void) => void;

/** Asks before the map is emptied, and before that about what is not saved. */
export function askToClear(unsaved: boolean, ask: Ask, clear: () => void) {
  const sure = () => ask('CLEAR_ACTIVE_MAP?', 'PURGE_MAP', clear);
  if (unsaved) ask('UNSAVED_CHANGES_DETECTED. PROCEED_WITH_NEW_MAP?', 'PROCEED', sure);
  else sure();
}

/** Whether something on the map has changed since it was saved or loaded (App.tsx and useSocket.ts keep it). */
export const mapUnsaved = () => !!(window as { hasUnsavedChanges?: boolean }).hasUnsavedChanges;

/** Empties the map, and says whether the server did. */
export async function clearMap(token: string): Promise<boolean> {
  try {
    const res = await fetch('/api/maps/clear', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) window.dispatchEvent(new CustomEvent('clearUnsavedChanges'));
    return res.ok;
  } catch (e) { console.error(e); return false; }
}
