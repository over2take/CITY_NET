import React, { useRef, useState } from 'react';

// A name typed right where it goes (2026-12-22, NPC_LIBRARY.EXE; approved mockup docs/mockups/npc-library.html): renaming an NPC or
// a header in place, and + on a header. Enter saves it, so does [>] at its end (the user, 2026-12-25: "a clear save button"), and so does
// clicking away, as Windows does; Esc leaves it as it was.

interface Props {
  label: string;
  value?: string;
  placeholder?: string;
  most: number;
  /** The name as typed, tidied; only when there is one and it isn't what it was. */
  onSave: (name: string) => void;
  /** It has nothing more to do: saved, left empty, or let go with Esc. */
  onDone: () => void;
  /** Enter or [>] saves and empties it, ready for the next name; Esc, clicking away, or Enter with nothing typed ends it. */
  again?: boolean;
  style?: React.CSSProperties;
}

export function NameBox({ label, value = '', placeholder, most, onSave, onDone, again, style }: Props) {
  const [name, setName] = useState(value);
  const [on, setOn] = useState(false);
  const empty = !name.trim();
  // Going away takes the focus off it, which would save it a second time.
  const over = useRef(false);
  const save = (more: boolean) => {
    if (over.current) return;
    const typed = name.trim();
    const some = !!typed && typed !== value;
    if (some) onSave(typed);
    if (some && more) { setName(''); return; }
    over.current = true;
    onDone();
  };
  return (
    <span onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}
      style={{ display: 'flex', alignItems: 'stretch', gap: 6, height: 26, flex: 1, minWidth: 0, width: '100%', ...style }}>
      <input autoFocus aria-label={label} value={name} placeholder={placeholder} maxLength={most}
        onChange={(e) => setName(e.target.value)}
        onFocus={(e) => { setOn(true); e.target.select(); }}
        onBlur={() => { setOn(false); save(false); }}
        onKeyDown={(e) => {
          // The keys are the box's while it is there, not the row's or the window's it is in.
          e.stopPropagation();
          if (e.key === 'Enter') { e.preventDefault(); save(!!again); }
          if (e.key === 'Escape') { over.current = true; onDone(); }
        }}
        // Its ring inside it: outside, it would touch the button.
        style={{ fontFamily: 'monospace', letterSpacing: 1, fontSize: 12, background: 'var(--black)', border: `1px solid ${on ? 'var(--cyan)' : 'var(--green)'}`, boxShadow: on ? 'inset 0 0 0 1px var(--cyan)' : 'none', outline: 'none', color: 'var(--green)', margin: 0, padding: '0 6px', minWidth: 0, flex: 1, boxSizing: 'border-box' }} />
      {/* Pressing it must not take the focus first, as leaving the box saves too. */}
      <button type="button" aria-label="Save the name" title="SAVE" disabled={empty} onMouseDown={(e) => e.preventDefault()} onClick={() => save(!!again)}
        style={{ width: 30, flexShrink: 0, margin: 0, padding: 0, display: 'grid', placeItems: 'center', boxSizing: 'border-box', fontFamily: 'monospace', fontSize: 14, fontWeight: 'bold', lineHeight: 1, border: '1px solid var(--green)', background: empty ? 'var(--black)' : 'var(--green)', color: empty ? 'var(--green)' : 'var(--black)', opacity: empty ? 0.5 : 1, cursor: empty ? 'default' : 'pointer' }}>&gt;</button>
    </span>
  );
}
