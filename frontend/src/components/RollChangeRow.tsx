import React from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import { isFloor, LEAST_TEXT, type RollChange, type RollFloor, type rollChoices } from '../sheets/choices';
import { useFormulaBox } from '../hooks/useFormulaBox';
import { FieldName } from './HelpHint';
import { HINTS } from '../sheets/builderHelp';

// One of a feature's CHANGES A ROLL: a roll, and one of the changes its player may pick (ADVANTAGE), or COUNTS AT LEAST, a lowest number
// that is always on (approved mockup docs/mockups/features-and-dice.html, part 7, 2026-12-28; backend rollFloor.js), with what counts as
// at least it and, if it says, when.

const COUNTS = '+least';

interface Props {
  definition: Definition;
  api?: Pick<ReturnType<typeof systemsApi>, 'previewFormulas'>;
  i: number;
  change: RollChange;
  rolls: ReturnType<typeof rollChoices>;
  onChange: (change: RollChange) => void;
  onRemove: () => void;
  input: React.CSSProperties;
  button: (on: boolean) => React.CSSProperties;
  xBtn: React.CSSProperties;
  small: React.CSSProperties;
}

export function RollChangeRow({ definition, api, i, change, rolls, onChange, onRemove, input, button, xBtn, small }: Props) {
  const roll = rolls.find((r) => r.id === change.roll);
  const floor = isFloor(change) ? change : null;
  const n = i + 1;
  const picked = 'change' in change ? change.change : '';
  // Made whether or not it is a lowest number (a hook can't wait behind one); shown only when it is.
  const least = useFormulaBox({
    definition, api, kind: 'floor', roll: change.roll, value: floor?.least ?? '', label: `Change ${n}: counts at least`, placeholder: '10', maxLength: LEAST_TEXT,
    onChange: (text) => { if (floor) onChange({ ...floor, least: text }); }, inputStyle: input,
  });
  const when = useFormulaBox({
    definition, api, kind: 'only_if', roll: change.roll, value: floor?.if ?? '', label: `Change ${n}: only if`, placeholder: 'always · @this > 0', maxLength: LEAST_TEXT,
    onChange: (text) => { if (floor) onChange(kept(floor, floor.of === 'total', text)); }, inputStyle: input,
  });
  const kept = (f: RollFloor, total: boolean, only?: string): RollFloor => ({ roll: f.roll, least: f.least, ...(total ? { of: 'total' as const } : {}), ...(only?.trim() ? { if: only } : {}) });
  const of = (total: boolean) => () => { if (floor) onChange(kept(floor, total, floor.if)); };
  return (
    <div role="group" aria-label={`Change ${n}`} style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
      <span style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) auto', gap: 6, alignItems: 'center' }}>
        <select aria-label={`Change ${n}: roll`} value={change.roll} style={input}
          onChange={(e) => {
            const r = rolls.find((x) => x.id === e.target.value);
            onChange(floor ? { ...floor, roll: e.target.value } : r?.changes[0] ? { roll: e.target.value, change: r.changes[0].id } : { roll: e.target.value, least: '' });
          }}>
          {!roll && <option value={change.roll}>{change.roll || 'PICK ONE'}</option>}
          {rolls.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
        <select aria-label={`Change ${n}: which`} value={floor ? COUNTS : picked} style={input}
          onChange={(e) => onChange(e.target.value === COUNTS ? { roll: change.roll, least: '' } : { roll: change.roll, change: e.target.value })}>
          {!floor && !roll?.changes.some((c) => c.id === picked) && <option value={picked}>{picked || 'PICK ONE'}</option>}
          {(roll?.changes ?? []).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          <option value={COUNTS}>COUNTS AT LEAST</option>
        </select>
        <button type="button" className="utility-btn" style={xBtn} aria-label={`Remove change ${n}`} onClick={onRemove}>×</button>
      </span>
      {floor && <>
        <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ flex: '1 1 110px', minWidth: 0 }}>{least.field}</span>
          <span role="group" aria-label={`Change ${n}: of what`} style={{ display: 'flex', gap: 5 }}>
            <button type="button" aria-pressed={floor.of !== 'total'} style={button(floor.of !== 'total')} onClick={of(false)}>EACH DIE</button>
            <button type="button" aria-pressed={floor.of === 'total'} style={button(floor.of === 'total')} onClick={of(true)}>THE TOTAL</button>
          </span>
        </span>
        {least.help}
        <span style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: 8 }}>
          <FieldName beside hint={HINTS['choices.onlyIf']} style={small}>ONLY IF</FieldName>
          {when.field}
        </span>
        {when.help}
      </>}
    </div>
  );
}
