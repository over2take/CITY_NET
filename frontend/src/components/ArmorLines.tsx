import React from 'react';
import type { ArmorShown } from '../sheets/armorTakes';

// What stands between a character and a hit, under their health (approved mockup docs/mockups/armor.html, answer 3 A, 2026-12-29): what
// soaks first as a thin bar with what is left of it, and what comes off each hit in a line. On the sheet's strip, a token's HEALTH and
// TRY IT's NPC.

const small: React.CSSProperties = { fontSize: '0.6rem', letterSpacing: '1px' };

export function ArmorLines({ armor }: { armor: ArmorShown | null | undefined }) {
  if (!armor) return null;
  const { soak, off } = armor;
  return (
    <div role="group" aria-label="Armor" style={{ display: 'flex', flexDirection: 'column', gap: '4px', color: 'var(--cyan)', textAlign: 'left' }}>
      {soak && (
        <div title={`${soak.label} takes the whole hit until it runs out`} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={small}>{soak.label}</span>
          <span role="meter" aria-label={soak.label} aria-valuemin={0} aria-valuemax={soak.most} aria-valuenow={soak.now}
            style={{ flex: 1, minWidth: 0, height: '5px', border: '1px solid currentColor', boxSizing: 'border-box' }}>
            <span style={{ display: 'block', height: '100%', width: `${soak.most > 0 ? Math.max(0, Math.min(100, (soak.now / soak.most) * 100)) : 0}%`, background: 'currentColor', transition: 'width 0.2s' }} />
          </span>
          <span style={{ ...small, fontVariantNumeric: 'tabular-nums' }}>{soak.now}/{soak.most}</span>
        </div>
      )}
      {off && <span style={small} title="What armor stops of each hit">ARMOR · {off.label} {off.text}</span>}
    </div>
  );
}
