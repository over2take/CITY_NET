import React, { useState } from 'react';
import { armorShown, armorTyped, type Armor, type Defense } from '../sheets/vitals';
import type { SheetToken } from '../sheets/types';

// The token's armor class on the vitals strip (8s3c), for quick reference while playing. Typed there since 2026-12-22 (the user: health and
// AC off the token panel, AC clicked on the sheet as MAX is): a click opens the melee one and, where the game has one, the ranged one, in
// place. Enter, or leaving the box, sets them; Escape leaves them. A blank ranged is the melee one, said in its placeholder.

const box: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: '6px', border: '1px solid var(--green)', padding: '2px 7px', fontSize: '0.6rem',
  letterSpacing: '1px', lineHeight: 1.2, whiteSpace: 'nowrap', color: 'var(--green)', background: 'none', fontFamily: 'inherit',
};
const typed: React.CSSProperties = {
  width: '2.6ch', padding: 0, margin: 0, textAlign: 'center', background: 'none', color: 'var(--cyan)', border: 0, borderBottom: '2px solid var(--cyan)',
  outline: 'none', fontFamily: 'inherit', fontSize: '0.8rem', fontWeight: 'bold', lineHeight: 1.2,
};
const word: React.CSSProperties = { opacity: 0.7 };

export function ArmorClassBox({ defense, token, onSet }: {
  defense: Defense; token: SheetToken;
  /** Sets it, answering whether it was taken; none where it can't be typed here. */
  onSet?: (armor: Armor) => Promise<boolean>;
}) {
  const [text, setText] = useState<{ melee: string; ranged: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const shown = armorShown(defense, token);
  if (!shown) return null;
  const { melee, ranged, apart } = shown;
  const said = `${defense.label} ${melee}${apart ? `, ${defense.ranged} ${ranged}` : ''}`;
  const why = `Your token's ${apart ? `${defense.label} and ${defense.ranged}` : defense.label}: what an attack has to reach.`;
  const numbers = (
    <>
      <span style={word}>{defense.label}</span>
      <b style={{ fontSize: '0.8rem' }}>{melee}</b>
      {apart && <><span style={word}>{defense.ranged}</span><b style={{ fontSize: '0.8rem' }}>{ranged}</b></>}
    </>
  );
  if (!onSet) return <span role="note" aria-label={said} title={why} style={box}>{numbers}</span>;
  if (!text) {
    return (
      <button type="button" aria-label={said} title={`${why}\nClick to set it`} style={{ ...box, cursor: 'pointer' }}
        onClick={() => setText({ melee: String(melee), ranged: apart ? String(ranged) : '' })}>{numbers}</button>
    );
  }
  const save = async () => {
    if (busy) return;
    const armor = armorTyped(shown, text.melee, text.ranged);
    if (!armor) { setText(null); return; }
    setBusy(true);
    const taken = await onSet(armor);
    setBusy(false);
    if (taken) setText(null);
  };
  const number = (id: 'melee' | 'ranged', label: string) => (
    <input autoFocus={id === 'melee'} className="sheet-input in-place-number" type="number" min={0} max={99} inputMode="numeric" aria-label={label}
      placeholder={id === 'ranged' ? text.melee || String(melee) : String(melee)}
      title={id === 'ranged' ? `Leave it blank for the same as ${defense.label}` : undefined}
      value={text[id]} onChange={(e) => setText({ ...text, [id]: e.target.value })}
      onKeyDown={(e) => { if (e.key === 'Enter') void save(); if (e.key === 'Escape') setText(null); }} style={typed} />
  );
  return (
    <span role="group" aria-label={`Set ${defense.label}`} style={{ ...box, borderColor: 'var(--cyan)' }}
      // From one number to the other stays in the box; out of it sets them.
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) void save(); }}>
      <span style={word}>{defense.label}</span>{number('melee', defense.label)}
      {defense.ranged && <><span style={word}>{defense.ranged}</span>{number('ranged', defense.ranged)}</>}
    </span>
  );
}
