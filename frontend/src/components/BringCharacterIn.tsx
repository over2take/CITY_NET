import React, { useState } from 'react';
import { askCharacter, beforeBringing, whoLine, type AsksSocket, type BringAnswer, type CharacterPreview } from '../sheets/characterFile';

// Who is in a character's file, in IMPORT.EXE, and BRING THEM IN (Phase 9; approved mockup docs/mockups/dead-characters.html,
// section 4): over the character being played. Coming in as a new one waits for players having more than one.

interface Props {
  socket: AsksSocket | null | undefined;
  /** The GM on this player's character; none for one's own. */
  username?: string;
  preview: CharacterPreview;
  file: unknown;
  onDone?: () => void;
}

const box: React.CSSProperties = { border: '1px solid var(--cyan)', padding: 8, display: 'flex', flexDirection: 'column', gap: 6, fontFamily: 'monospace', fontSize: 10, lineHeight: 1.5, color: 'var(--green)' };

const intoView = (el: HTMLElement | null) => el?.scrollIntoView?.({ block: 'nearest' });

export function BringCharacterIn({ socket, username, preview, file, onDone }: Props) {
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<BringAnswer | null>(null);
  const done = !!answer && answer.ok;

  const bring = async () => {
    setBusy(true);
    const said = await askCharacter<BringAnswer>(socket, 'importCharacter', { username, file });
    setBusy(false);
    setAnswer(said);
    if (said.ok) onDone?.();
  };

  return (
    <div role="group" aria-label="Bring them in" ref={intoView} style={box}>
      <div style={{ color: 'var(--cyan)', overflowWrap: 'anywhere' }}>{whoLine(preview)}</div>
      {done ? <div role="status">{preview.name} is in play, rested.</div> : (
        <>
          {beforeBringing(preview).map((line) => <div key={line} style={{ overflowWrap: 'anywhere' }}>{line}</div>)}
          <button type="button" className="upload-btn" style={{ padding: 5, marginTop: 0 }} disabled={busy || !!preview.refused} onClick={bring}>
            {busy ? 'BRINGING THEM IN…' : preview.over ? `BRING THEM IN OVER ${preview.over.toUpperCase()}` : 'BRING THEM IN'}
          </button>
          {(preview.refused || (answer && !answer.ok)) && (
            <div role="alert" style={{ color: 'var(--danger)' }}>{answer && !answer.ok ? answer.error : preview.refused}</div>
          )}
        </>
      )}
    </div>
  );
}
