import { useEffect, useState } from 'react';

/** What the hook needs of the socket. */
interface AimSocket { on: (event: string, fn: () => void) => unknown; off: (event: string, fn: () => void) => unknown }

/**
 * An attack started by this player turns their sheet to ACTIONS (approved mockup docs/mockups/actions-tab.html, Q6 A: "with the sheet on
 * another tab, attack: it turns to ACTIONS by itself"). The server says so to every connection signed in as them (backend sockets/index.js
 * initiateAttack, 'attackAimed'), so SHEET.EXE and the CHARACTER_SHEET tab alike. Gives a request for SheetRenderer's `showTab`, new each
 * attack; none until the first.
 */
export function useAttackShowsActions(socket: AimSocket | null | undefined): { tab: string; at: number } | undefined {
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    if (!socket) return;
    const aimed = () => setAt((n) => (n ?? 0) + 1);
    socket.on('attackAimed', aimed);
    return () => { socket.off('attackAimed', aimed); };
  }, [socket]);
  return at === null ? undefined : { tab: 'ACTIONS', at };
}
