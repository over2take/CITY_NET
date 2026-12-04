import type React from 'react';

// The builder's CONDITIONS page's looks (4e1b), shared by its parts: ConditionsPage, ConditionNumber (8d2a) and WholeBox.

export const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
export const why: React.CSSProperties = { fontSize: 12, lineHeight: 1.45, opacity: 0.85, margin: 0 };
export const btn: React.CSSProperties = { fontFamily: 'monospace', fontSize: 11, letterSpacing: 1, padding: '4px 9px' };
export const input: React.CSSProperties = {
  background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', fontFamily: 'monospace', fontSize: 12, padding: '4px 6px', minWidth: 0, boxSizing: 'border-box',
};
export const row: React.CSSProperties = { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' };
export const choice = (on: boolean): React.CSSProperties => ({ ...btn, padding: '3px 10px', border: '1px solid var(--dark-green)', cursor: 'pointer',
  background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : 'var(--green)' });
/** The shared whole number box (WholeBox.tsx) as this page's boxes look. */
export const boxStyle: React.CSSProperties = { border: '1px solid var(--green)', padding: '4px 6px', textAlign: 'left' };
/** A rest picked, as AT A REST and LOWERED BY show it: warning-colored, a ticked box. */
export const restChip = (on: boolean, restOn: boolean): React.CSSProperties => ({ ...btn, cursor: 'pointer', fontWeight: 'normal', opacity: restOn ? 1 : 0.5,
  border: `1px solid ${on ? 'var(--warning)' : 'var(--dark-green)'}`, color: on ? 'var(--warning)' : 'var(--green)',
  background: on ? 'color-mix(in srgb, var(--warning) 10%, transparent)' : 'none' });
