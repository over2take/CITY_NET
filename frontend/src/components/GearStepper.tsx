import React from 'react';

// − and + on a line of gear (9d6d3c; approved mockup material-components, answers 8A and 9A; out of GearTypeTables 2026-12-16, for GEAR
// and ACTIONS alike): full-size, the number between, set apart by a rule and a gap. − at 1 asks first. One line asks at a time, so who
// draws it keeps which.

const small: React.CSSProperties = { fontSize: '0.55rem', letterSpacing: '1px' };
const smallButton: React.CSSProperties = { fontSize: '0.5rem', padding: '0 5px', letterSpacing: '1px', flexShrink: 0 };
const step: React.CSSProperties = { width: '26px', height: '22px', padding: 0, background: 'none', border: '1px solid var(--green)', color: 'var(--green)', fontFamily: 'inherit', fontSize: '0.85rem', lineHeight: 1, cursor: 'pointer' };
const answer = (color: string): React.CSSProperties => ({ ...smallButton, background: 'none', border: `1px solid ${color}`, color, fontFamily: 'inherit', cursor: 'pointer' });

export function GearStepper({ name, qty, asking, onAsk, onQty, onRemove }: {
  name: string; qty: number; asking: boolean; onAsk: (on: boolean) => void; onQty: (qty: number) => void; onRemove: () => void;
}) {
  return (
    <span role="group" aria-label={`How many ${name}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', marginLeft: '6px', paddingLeft: '10px', borderLeft: '1px solid var(--dark-green)' }}>
      {asking ? (
        <span role="group" aria-label={`Take off the last ${name}?`} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', ...small, color: 'var(--warning)' }}>
          TAKE OFF THE LAST?
          <button type="button" onClick={onRemove} style={answer('var(--danger)')}>REMOVE</button>
          <button type="button" onClick={() => onAsk(false)} style={answer('var(--green)')}>KEEP</button>
        </span>
      ) : (
        <>
          <button type="button" aria-label={`One fewer ${name}`} title={qty > 1 ? 'One fewer' : 'The last one: asks first'} style={step} onClick={() => { if (qty > 1) onQty(qty - 1); else onAsk(true); }}>−</button>
          <span style={{ minWidth: '2ch', textAlign: 'center', fontSize: '0.7rem' }}>{qty}</span>
          <button type="button" aria-label={`One more ${name}`} title="One more" style={step} onClick={() => onQty(qty + 1)}>+</button>
        </>
      )}
    </span>
  );
}
