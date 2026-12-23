import React, { useState } from 'react';
import { AMOUNT_MOST, amountTyped, type GaugeNow } from '../sheets/gaugeBox';

// Stress, sanity and the like at the top of a character's sheet (approved mockup docs/mockups/stress.html, section 2): each one's name, where
// it is of its most, a bar with a mark at each point it reaches, and − + by an amount, a number or dice (1d6), which the server
// rolls. What it shows is sheets/gaugeBox.ts.

const button: React.CSSProperties = { background: 'none', border: '1px solid var(--green)', color: 'var(--green)', fontFamily: 'inherit', fontSize: '0.8rem', lineHeight: 1, padding: '3px 9px', cursor: 'pointer' };

export function GaugeBox({ now, onChange }: {
  now: GaugeNow;
  /** Changing it by an amount; none where the sheet can't (read only). */
  onChange?: (way: 'more' | 'less', amount: string) => void;
}) {
  const [typed, setTyped] = useState('1');
  const amount = amountTyped(typed);
  const press = (way: 'more' | 'less') => { if (amount && onChange) onChange(way, amount); };
  return (
    <div role="group" aria-label={now.name} style={{ marginTop: '6px', border: '1px solid var(--dark-green)', padding: '5px 8px', display: 'flex', flexDirection: 'column', gap: '4px', flex: '1 1 200px', minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.7rem', letterSpacing: '0.5px', opacity: 0.65, overflowWrap: 'anywhere' }}>{now.name}</span>
        <span style={{ fontSize: '0.8rem', color: 'var(--green)' }}>{now.current}<span style={{ opacity: 0.6 }}> / {now.most}</span></span>
        {onChange && (
          <span style={{ display: 'inline-flex', gap: '4px', alignItems: 'center', marginLeft: 'auto' }}>
            <button type="button" aria-label={`${now.name} down`} disabled={!amount} onClick={() => press('less')} style={{ ...button, opacity: amount ? 1 : 0.4 }}>−</button>
            <input type="text" aria-label={`${now.name} by`} title="By how much: a number, or dice such as 1d6" value={typed} maxLength={AMOUNT_MOST} spellCheck={false}
              aria-invalid={amount ? undefined : true} onChange={(e) => setTyped(e.target.value)}
              style={{ width: '4.2em', background: 'var(--black)', color: 'var(--green)', border: `1px solid ${amount ? 'var(--green)' : 'var(--danger)'}`, fontFamily: 'inherit', fontSize: '0.7rem', padding: '2px 4px', textAlign: 'center' }} />
            <button type="button" aria-label={`${now.name} up`} disabled={!amount} onClick={() => press('more')} style={{ ...button, opacity: amount ? 1 : 0.4 }}>+</button>
          </span>
        )}
      </div>
      <div role="meter" aria-label={`${now.name}, ${now.current} of ${now.most}`} aria-valuemin={0} aria-valuemax={now.most} aria-valuenow={now.current}
        style={{ position: 'relative', height: '9px', border: '1px solid var(--dark-green)', background: 'var(--black)' }}>
        <div style={{ position: 'absolute', inset: 0, width: `${(now.current / now.most) * 100}%`, background: 'var(--green)', opacity: 0.75, transition: 'width 0.2s' }} />
        {now.marks.map((m) => (
          <span key={m.at} title={`${m.at}${m.reached ? ', reached' : ''}`} data-mark={m.at}
            style={{ position: 'absolute', top: '-3px', bottom: '-3px', width: m.reached ? '4px' : '2px', left: `calc(${m.share * 100}% - ${m.reached ? 2 : 1}px)`, background: 'var(--warning)' }} />
        ))}
      </div>
    </div>
  );
}
