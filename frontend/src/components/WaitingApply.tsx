import React from 'react';
import { doneWords, type LineDone, type WaitingLine } from '../sheets/waitingLines';

// APPLY and DISMISS under a waiting hit's line in the dice tray (8w1; approved mockup docs/mockups/waiting-hits-quicker.html,
// section 1): for whoever may apply it, the hit applied or dismissed as the token's HEALTH does, nothing opened; after, what
// was done, in cyan as SEND TO's SENT. The rule is sheets/waitingLines.ts; useWaitingLines asks and acts.

const small: React.CSSProperties = { fontSize: '0.6rem', letterSpacing: '1px', padding: '1px 8px', fontFamily: 'inherit', cursor: 'pointer', background: 'none' };

export function WaitingApply({ line, done, error, onAct }: {
  line?: WaitingLine;
  done?: LineDone;
  error?: string;
  onAct: (line: WaitingLine, what: LineDone) => void;
}) {
  if (done) return <span data-testid="waiting-done" style={{ display: 'block', marginTop: '4px', fontSize: '0.6rem', letterSpacing: '1px', color: 'var(--cyan)' }}>{doneWords(done)}</span>;
  if (!line) return null;
  return (
    <span role="group" aria-label="The waiting hit" style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap', marginTop: '4px', textShadow: 'none' }}>
      {/* Told apart by more than color (a theme's cyan may be its red): APPLY filled, DISMISS outlined. */}
      <button type="button" onClick={() => onAct(line, 'apply')} style={{ ...small, border: '1px solid var(--cyan)', background: 'var(--cyan)', color: 'var(--black)', fontWeight: 'bold' }}>APPLY</button>
      <button type="button" onClick={() => onAct(line, 'dismiss')} style={{ ...small, border: '1px solid var(--danger)', color: 'var(--danger)' }}>DISMISS</button>
      {error && <span role="alert" style={{ fontSize: '0.6rem', color: 'var(--danger)' }}>{error}</span>}
    </span>
  );
}
