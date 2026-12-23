import React, { useLayoutEffect, useRef, useState } from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import { insertGroups } from '../sheets/formulaBox';
import { fixWords, formulasIn, insertInWords, sampleWords, wordShapes } from '../sheets/wordsBox';
import { useFormulaReads } from '../hooks/useFormulaReads';
import { FormulaIcon } from './FormulaIcon';

// A description's box in the builder (2026-12-22), for the words of an item, a feature, an improvement and a move: the text, with the
// formula box's own button beside it. A {formula} in the words is said under them as the sample character reads it, and one with a slip
// in red with its fix. The button opens ready-made formulas and the names, put in at the cursor with their braces.

interface Props {
  definition: Definition;
  api?: Pick<ReturnType<typeof systemsApi>, 'previewFormulas'>;
  value: string;
  onChange: (text: string) => void;
  /** What the words are of, for the button: `Help writing DASH words`. */
  label: string;
  /** The box's id, for a name beside it; without one the box is named by `label`. */
  id?: string;
  maxLength: number;
  inputStyle: React.CSSProperties;
}

const small: React.CSSProperties = { fontSize: 9, letterSpacing: 3, opacity: 0.7 };
const chip: React.CSSProperties = { border: '1px dashed var(--green)', background: 'none', color: 'var(--green)', fontFamily: 'monospace', fontSize: 10, letterSpacing: 1, padding: '3px 7px', cursor: 'pointer' };

export function WordsBox({ definition, api, value, onChange, label, id, maxLength, inputStyle }: Props) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLTextAreaElement | null>(null);
  const cursor = useRef(value.length);
  const placeAt = useRef<number | null>(null);
  // Asked by the formula's own text, so typing the words around one never asks for its answer to be forgotten.
  const answers = useFormulaReads(definition, api, formulasIn(value).map((f) => ({ key: f, text: f, kind: 'formula' as const })));
  const { reads, of, mistakes } = sampleWords(value, answers);

  // After something is put in, the cursor goes after it, before another key can land.
  useLayoutEffect(() => {
    if (placeAt.current === null || !box.current) return;
    box.current.focus();
    box.current.setSelectionRange(placeAt.current, placeAt.current);
    cursor.current = placeAt.current;
    placeAt.current = null;
  });

  const put = (token: string) => {
    const next = insertInWords(value, cursor.current, token);
    if (next.text.length > maxLength) return;
    placeAt.current = next.cursor;
    onChange(next.text);
  };
  const shapes = wordShapes(definition);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
      <span style={{ display: 'flex', gap: 6, minWidth: 0, alignItems: 'flex-start' }}>
        <textarea ref={box} id={id} aria-label={id ? undefined : label} rows={2} maxLength={maxLength} value={value} aria-invalid={mistakes.length ? true : undefined}
          style={{ ...inputStyle, flex: 1, minWidth: 0, resize: 'vertical', fontFamily: 'inherit', ...(mistakes.length ? { borderColor: 'var(--danger)' } : {}) }}
          onChange={(e) => { cursor.current = e.target.selectionStart ?? e.target.value.length; onChange(e.target.value); }}
          onSelect={(e) => { cursor.current = (e.target as HTMLTextAreaElement).selectionStart ?? 0; }} />
        <button type="button" aria-label={`Help writing ${label}`} aria-expanded={open} title="Put in a number that works itself out" onClick={() => setOpen(!open)}
          style={{
            width: 28, height: 26, flexShrink: 0, padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
            border: `1px ${open ? 'solid var(--cyan)' : 'dashed var(--green)'}`, color: open ? 'var(--cyan)' : 'var(--green)',
            background: open ? 'color-mix(in srgb, var(--cyan) 18%, transparent)' : 'none',
          }}>
          <FormulaIcon />
        </button>
      </span>
      {(reads !== null || mistakes.length > 0) && (
        <div role="status" data-testid="words-read" style={{ textAlign: 'left', fontSize: 11, lineHeight: 1.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
          {reads !== null && <span style={{ color: 'var(--cyan)', overflowWrap: 'anywhere' }}><span style={{ color: 'var(--green)', opacity: 0.75 }}>{of ? `sample ${of} reads: ` : 'reads: '}</span>{reads}</span>}
          {mistakes.map((m) => (
            <span key={m.formula} style={{ color: 'var(--danger)', display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span>{`{${m.formula}}`} shows as typed: {m.problem}</span>
              {m.name && m.suggest && <button type="button" style={chip} onClick={() => onChange(fixWords(value, m))}>USE @{m.suggest}</button>}
            </span>
          ))}
        </div>
      )}
      {open && (
        <div role="group" aria-label={`Help writing ${label}`} style={{ textAlign: 'left', border: '1px solid var(--cyan)', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11 }}>
          <span style={{ color: 'var(--cyan)' }}>A formula between braces shows as its number on each character. Pick one to put in at the cursor, then change it to suit.</span>
          {shapes.length > 0 && (
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={small}>READY MADE</span>
              {shapes.map((s) => <button key={s.label} type="button" title={`{${s.formula}}`} style={chip} onMouseDown={(e) => e.preventDefault()} onClick={() => put(s.formula)}>{s.label}</button>)}
            </div>
          )}
          {insertGroups(definition, 'formula').map((g) => (
            <div key={g.title} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={small}>{g.title}</span>
              <div style={{ display: 'flex', gap: '2px 10px', flexWrap: 'wrap' }}>
                {g.items.map((it) => (
                  <button key={it.token} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => put(it.token)}
                    style={{ background: 'none', border: 0, padding: 0, color: 'var(--cyan)', fontFamily: 'monospace', fontSize: 11, cursor: 'pointer' }}>
                    {it.token} <span style={{ fontSize: 9, opacity: 0.6 }}>{it.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
