import React, { useState } from 'react';

// A password box with SHOW and HIDE in it (user, 2026-12-29), on every box of the sign-in, account and reset screens. Hidden to start,
// and hidden again on the next screen. Each box has its own, so showing one leaves the other covered.

interface Props {
  value?: string;
  onChange: (text: string) => void;
  placeholder: string;
  style?: React.CSSProperties;
}

const ROOM = 62;

export function PasswordField({ value, onChange, placeholder, style }: Props) {
  const [shown, setShown] = useState(false);
  const name = placeholder.replace(/_/g, ' ').toLowerCase();
  return (
    <div style={{ position: 'relative', width: '100%', marginBottom: 15 }}>
      {/* The same room each side, so centered text stays in the middle and never runs under the button. */}
      <input type={shown ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        autoCapitalize="off" autoCorrect="off" spellCheck={false} style={{ ...style, width: '100%', boxSizing: 'border-box', margin: 0, paddingLeft: ROOM, paddingRight: ROOM }} />
      <button type="button" aria-label={`${shown ? 'Hide' : 'Show'} ${name}`} aria-pressed={shown} onClick={() => setShown(!shown)}
        style={{ position: 'absolute', top: 1, right: 1, bottom: 1, width: ROOM - 6, margin: 0, padding: 0, background: 'transparent', color: 'var(--green)', border: 0, boxShadow: 'none', fontSize: 11, letterSpacing: 1 }}>
        {shown ? 'HIDE' : 'SHOW'}
      </button>
    </div>
  );
}
