import { useEffect, useRef, useState } from 'react';
import { TokenRing } from './TokenRing';
import type { Someone } from '../hooks/useTokenFace';
import { SIDE_COLOR } from '../utils/tokenGem';
import type { TokenLook } from '../utils/tokenLook';

/** How long after the color was last moved it is saved: a color box says every shade it is dragged over. */
const SETTLES = 300;

interface Props {
  authToken: string;
  npcId: number;
  /** Who is on it, but for the color. */
  who: Omit<Someone, 'color'>;
  /** The color the GM gave it, null for its side's; and that another is kept now. */
  color: string | null;
  onColor: (color: string | null) => void;
  /** Its side, where the sheet was opened from a token. */
  side?: 'enemy' | 'friendly';
  look: TokenLook;
}

/**
 * NPC_SHEET.EXE's TOKEN: how an NPC looks on the map, for the GM (the user, 2026-12-27: red and blue only where they start, "more GM agency with
 * NPCs"). Its color, and its ring where the table's tokens are photos. Both are kept on its sheet, so all its tokens and its copies have them.
 */
export function NpcToken({ authToken, npcId, who, color, onColor, side, look }: Props) {
  const [wrong, setWrong] = useState('');
  /** Picked and not kept yet. */
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const waiting = useRef<{ timer: ReturnType<typeof setTimeout>; save: () => void } | null>(null);
  // Closed before it settled: saved now.
  useEffect(() => () => { if (waiting.current) { clearTimeout(waiting.current.timer); waiting.current.save(); } }, []);

  const pick = (next: string | null, after: number) => {
    setPicked(next);
    setWrong('');
    if (waiting.current) clearTimeout(waiting.current.timer);
    const save = async () => {
      waiting.current = null;
      try {
        const res = await fetch(`/api/sheets/npcs/${npcId}/token-color`, { method: 'PUT', headers: { Authorization: `Bearer ${authToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ color: next }) });
        if (!res.ok) throw new Error();
        onColor(next);
      } catch { setWrong('NOT SAVED. TRY AGAIN'); }
      // Not while a newer one waits.
      if (!waiting.current) setPicked(undefined);
    };
    waiting.current = { timer: setTimeout(save, after), save };
  };
  const own = picked === undefined ? color : picked;
  const now = own ?? SIDE_COLOR[side ?? 'enemy'];
  return (
    <div className="npc-token">
      <div>
        <label>TOKEN_COLOR<input type="color" value={now} onChange={(e) => pick(e.target.value, SETTLES)} /></label>
        <button type="button" className="utility-btn" disabled={own === null} title={own === null ? 'It has the color it started with' : 'Back to red for an enemy, blue for a friendly'} onClick={() => pick(null, 0)}>RESET</button>
        <small>{own === null ? 'RED FOR AN ENEMY, BLUE FOR A FRIENDLY, TILL YOU PICK ONE' : 'ON ALL OF ITS TOKENS'}</small>
        {wrong && <small role="alert" style={{ color: 'var(--danger)', opacity: 1 }}>{wrong}</small>}
      </div>
      {look.photo && <TokenRing authToken={authToken} whose={`?npc_id=${npcId}`} background={look.background} moving={look.moving} who={{ ...who, color: now }} />}
    </div>
  );
}
