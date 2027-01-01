import React from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import type { Uses } from '../sheets/choices';
import { HINTS } from '../sheets/builderHelp';
import { useFormulaBox } from '../hooks/useFormulaBox';
import { FieldName } from './HelpHint';

/**
 * ALSO AT, under a feature's REFILLED BY (2026-12-29; approved mockup docs/mockups/spells-attacks-rerolls.html, part 1; backend
 * usesBack.js): another rest that gives its uses back too, ALL of them or SOME, as one back at a short rest and all at a long one.
 */
export function AlsoAt({ definition, api, uses, rests, small, row, choice, input, onChange }: {
  definition: Definition; api?: Pick<ReturnType<typeof systemsApi>, 'previewFormulas'>; uses: Uses; rests: { id: string; label: string }[];
  small: React.CSSProperties; row: React.CSSProperties; choice: (on: boolean) => React.CSSProperties; input: React.CSSProperties; onChange: (uses: Uses) => void;
}) {
  const { also } = uses;
  const others = rests.filter((r) => r.id !== uses.refill);
  const some = also?.back !== undefined;
  const box = useFormulaBox({
    definition, api, kind: 'refill', value: also?.back ?? '', onChange: (back) => { if (also) onChange({ ...uses, also: { ...also, back } }); },
    label: 'How many come back at the other rest', placeholder: '1', inputStyle: input,
  });
  if (!others.length && !also) return null;
  return (
    <>
      <span role="group" aria-label="Also at" style={row}>
        <FieldName hint={HINTS['choices.usesAlso']} style={small}>ALSO AT</FieldName>
        <select aria-label="Another rest" value={also?.rest ?? ''} style={input}
          onChange={(e) => onChange({ ...uses, also: e.target.value ? { back: '1', ...also, rest: e.target.value } : undefined })}>
          <option value="">NO OTHER REST</option>
          {also && !others.some((r) => r.id === also.rest) && <option value={also.rest}>{also.rest}</option>}
          {others.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
        {also && <>
          <button type="button" aria-label="All at the other rest" aria-pressed={!some} style={choice(!some)} onClick={() => onChange({ ...uses, also: { rest: also.rest } })}>ALL</button>
          <button type="button" aria-label="Some at the other rest" aria-pressed={some} style={choice(some)} onClick={() => { if (!some) onChange({ ...uses, also: { ...also, back: '1' } }); }}>SOME</button>
          {some && <span style={{ width: 170 }}>{box.field}</span>}
        </>}
      </span>
      {some && box.help}
    </>
  );
}
