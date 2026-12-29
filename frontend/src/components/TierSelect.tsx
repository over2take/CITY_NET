import React, { useState } from 'react';
import { TIERS_BEFORE_FIND, tiersFound } from '../sheets/npcs';

/**
 * An NPC tier picked from a list, for GENERATE_SHEET (TokenWindow) and TRY IT; past ten of them, with a FIND box that narrows it
 * (2026-12-29; approved mockup docs/mockups/features-and-dice.html, part 11). What the list shows is what is picked: where typing leaves the
 * picked one out, the first found is picked instead, and with none found it stays as it was.
 */
export function TierSelect({ tiers, value, onChange, label, style }: {
  tiers: { id: string; label: string }[]; value: string; onChange: (id: string) => void; label: string; style: React.CSSProperties;
}) {
  const [find, setFind] = useState('');
  const many = tiers.length > TIERS_BEFORE_FIND;
  const found = many ? tiersFound(tiers, find) : tiers;
  const picked = tiers.find((t) => t.id === value) ?? tiers[0];
  // Picked some other way, past what FIND leaves: still in the list, or it would show another.
  const shown = !picked || found.includes(picked) ? found : [picked, ...found];
  const type = (text: string) => {
    setFind(text);
    const now = tiersFound(tiers, text);
    if (now.length && picked && !now.includes(picked)) onChange(now[0].id);
  };
  return (
    <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', minWidth: 0 }}>
      {many && <input type="search" aria-label="Find a tier" placeholder="FIND" value={find} style={{ ...style, width: 110 }} onChange={(e) => type(e.target.value)} />}
      <select aria-label={label} value={picked?.id} onChange={(e) => onChange(e.target.value)} style={style}>
        {shown.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
      {many && find.trim() && <span role="status" aria-label="What FIND found" style={{ fontSize: 10, opacity: 0.7 }}>{found.length ? `${found.length} OF ${tiers.length}` : 'NONE CALLED THAT'}</span>}
    </span>
  );
}
