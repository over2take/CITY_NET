import React, { useRef, useState } from 'react';

// A name typed right where it goes (2026-12-22, NPC_LIBRARY.EXE; approved mockup docs/mockups/npc-library.html): renaming an NPC or
// a header in place, and + on a header. Enter saves it, and so does clicking away, as Windows does; Esc leaves it as it was.

interface Props {
  label: string;
  value?: string;
  placeholder?: string;
  most: number;
  /** The name as typed, tidied; only when there is one and it isn't what it was. */
  onSave: (name: string) => void;
  /** It has nothing more to do: saved, left empty, or let go with Esc. */
  onDone: () => void;
  /** Enter saves and empties it, ready for the next name; Esc, clicking away, or Enter with nothing typed ends it. */
  again?: boolean;
  style?: React.CSSProperties;
}

export function NameBox({ label, value = '', placeholder, most, onSave, onDone, again, style }: Props) {
  const [name, setName] = useState(value);
  // Going away takes the focus off it, which would save it a second time.
  const over = useRef(false);
  const save = (on: boolean) => {
    if (over.current) return;
    const typed = name.trim();
    const some = !!typed && typed !== value;
    if (some) onSave(typed);
    if (some && on) { setName(''); return; }
    over.current = true;
    onDone();
  };
  return (
    <input autoFocus aria-label={label} value={name} placeholder={placeholder} maxLength={most}
      onChange={(e) => setName(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={() => save(false)}
      onKeyDown={(e) => {
        // The keys are the box's while it is there, not the row's or the window's it is in.
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); save(!!again); }
        if (e.key === 'Escape') { over.current = true; onDone(); }
      }}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      style={{ fontFamily: 'monospace', letterSpacing: 1, fontSize: 12, background: 'var(--black)', border: '1px solid var(--green)', color: 'var(--green)', padding: '2px 6px', minWidth: 0, width: '100%', boxSizing: 'border-box', ...style }} />
  );
}
