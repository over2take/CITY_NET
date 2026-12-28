import { useEffect, useState } from 'react';
import type { SheetDefense } from '../sheets/sheetDefense';

// What a token's defense is on its sheet, and what the GM typed over it (GET /api/locations/:id/defense, 2026-12-28), for the GM's DEFENSE in
// ID.EXE; null where it is typed on the token. Asked again as the number on the token changes (`key`) and whenever a sheet or the map does.

/** As much of the socket as this needs. */
interface Listens { on: (event: string, fn: () => void) => void; off: (event: string, fn: () => void) => void }

export function useTokenDefense(socket: Listens | null | undefined, locationId: number | null | undefined, authToken: string | null | undefined, key = '') {
  const [kept, setKept] = useState<{ id: number; shown: SheetDefense | null } | null>(null);
  useEffect(() => {
    if (!locationId || locationId < 0 || !authToken) return undefined;
    let live = true;
    const ask = () => {
      fetch(`/api/locations/${locationId}/defense`, { headers: { Authorization: `Bearer ${authToken}` } })
        .then((res) => (res.ok ? res.json() : null))
        .then((v: Partial<SheetDefense> | null) => { if (live) setKept({ id: locationId, shown: v?.sheet && v.by ? { sheet: v.sheet, by: v.by } : null }); })
        .catch(() => { /* kept as it was: asked again on the next change */ });
    };
    ask();
    socket?.on('sheetUpdated', ask);
    socket?.on('dataUpdated', ask);
    return () => {
      live = false;
      socket?.off('sheetUpdated', ask);
      socket?.off('dataUpdated', ask);
    };
  }, [socket, locationId, authToken, key]);
  // Another token's, until its own arrives, is not said.
  return kept && kept.id === locationId ? kept.shown : null;
}
