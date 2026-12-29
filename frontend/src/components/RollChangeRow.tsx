import React from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import { isFloor, LEAST_TEXT, type RollChange, type RollFloor, type rollChoices } from '../sheets/choices';
import { DAMAGE_ROLLS, DOES_WORDS, damageColumns, damageValue, doesOf, isAgain, isDamageAgain, isOffer, madeForDamage, madeTo, withSaid, type Does } from '../sheets/rollAgain';
import { useFormulaBox } from '../hooks/useFormulaBox';
import { FieldName } from './HelpHint';
import { HINTS } from '../sheets/builderHelp';

// One of a feature's CHANGES A ROLL: a roll, and one of the changes its player may pick (ADVANTAGE), or COUNTS AT LEAST, a lowest number
// that is always on (approved mockup docs/mockups/features-and-dice.html, part 7, 2026-12-28; backend rollFloor.js), with what counts as
// at least it and, if it says, when. Since 2026-12-29 (approved mockup docs/mockups/spells-attacks-rerolls.html, parts 13 and 14) also ROLLS AGAIN, on
// a roll or on DAMAGE, and what is offered after the roll is seen: a reroll, or a die added (sheets/rollAgain.ts).

/** What a change does, past the roll's own, as its box's values. */
const PAST: Does[] = ['least', 'again', 'offer', 'die'];

interface Props {
  definition: Definition;
  api?: Pick<ReturnType<typeof systemsApi>, 'previewFormulas'>;
  i: number;
  change: RollChange;
  rolls: ReturnType<typeof rollChoices>;
  /** Whether the feature has uses, its own or another's, for what is offered to spend. */
  spends?: boolean;
  onChange: (change: RollChange) => void;
  onRemove: () => void;
  input: React.CSSProperties;
  button: (on: boolean) => React.CSSProperties;
  xBtn: React.CSSProperties;
  small: React.CSSProperties;
}

export function RollChangeRow({ definition, api, i, change, rolls, spends = true, onChange, onRemove, input, button, xBtn, small }: Props) {
  const damage = isDamageAgain(change) ? change : null;
  const rollId = 'roll' in change ? change.roll : '';
  const roll = rolls.find((r) => r.id === rollId);
  const does = doesOf(change);
  const again = isAgain(change) ? change : null;
  const offer = isOffer(change) ? change : null;
  // Every one but a change its player picks may say when.
  const ruled = 'change' in change ? null : change;
  const floor = isFloor(change) ? change : null;
  const n = i + 1;
  const picked = 'change' in change ? change.change : '';
  // Made whether or not it is a lowest number (a hook can't wait behind one); shown only when it is.
  const least = useFormulaBox({
    definition, api, kind: 'floor', roll: rollId, value: floor?.least ?? '', label: `Change ${n}: counts at least`, placeholder: '10', maxLength: LEAST_TEXT,
    onChange: (text) => { if (floor) onChange({ ...floor, least: text }); }, inputStyle: input,
  });
  const when = useFormulaBox({
    definition, api, kind: damage ? 'requires' : 'only_if', roll: rollId || undefined, value: ruled?.if ?? '', label: `Change ${n}: only if`, placeholder: damage ? 'always · has(…)' : 'always · @this > 0', maxLength: LEAST_TEXT,
    onChange: (text) => { if (floor) onChange(kept(floor, floor.of === 'total', text)); else if (ruled) onChange(withSaid(ruled, 'if', text)); }, inputStyle: input,
  });
  const showing = useFormulaBox({
    definition, api, kind: damage ? 'again_damage' : 'again', roll: rollId || undefined, value: again?.again ?? '', label: `Change ${n}: a die showing`, placeholder: '1', maxLength: LEAST_TEXT,
    onChange: (text) => { if (again) onChange({ ...again, again: text }); }, inputStyle: input,
  });
  const added = useFormulaBox({
    definition, api, kind: 'refill', value: offer?.add ?? '', label: `Change ${n}: adds`, placeholder: '1d6', maxLength: LEAST_TEXT,
    onChange: (text) => { if (offer) onChange({ ...offer, add: text }); }, inputStyle: input,
  });
  const hasDamage = damageColumns(definition).length > 0;
  const columns = damage ? damageColumns(definition) : [];
  const kept = (f: RollFloor, total: boolean, only?: string): RollFloor => ({ roll: f.roll, least: f.least, ...(total ? { of: 'total' as const } : {}), ...(only?.trim() ? { if: only } : {}) });
  const of = (total: boolean) => () => { if (floor) onChange(kept(floor, total, floor.if)); };
  return (
    <div role="group" aria-label={`Change ${n}`} style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
      {/* Each its own line where both don't fit: a word cut short says little. */}
      <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <select aria-label={`Change ${n}: roll`} value={damage ? damageValue(damage.damage) : rollId} style={{ ...input, flex: '1 1 140px' }}
          onChange={(e) => {
            const way = DAMAGE_ROLLS.find(([v]) => v === e.target.value);
            if (way) { onChange(madeForDamage(way[1], again ?? {})); return; }
            const r = rolls.find((x) => x.id === e.target.value);
            if (again || offer) { onChange(damage ? madeTo('again', e.target.value, damage) : { ...(again ?? offer)!, roll: e.target.value } as RollChange); return; }
            onChange(floor ? { ...floor, roll: e.target.value } : r?.changes[0] ? { roll: e.target.value, change: r.changes[0].id } : { roll: e.target.value, least: '' });
          }}>
          {!roll && !damage && <option value={rollId}>{rollId || 'PICK ONE'}</option>}
          {rolls.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          {(damage || hasDamage) && DAMAGE_ROLLS.map(([v, , label]) => <option key={v} value={v}>{label}</option>)}
        </select>
        <select aria-label={`Change ${n}: which`} value={does ? `+${does}` : picked} style={{ ...input, flex: '1 1 140px' }} disabled={!!damage}
          onChange={(e) => {
            const to = PAST.find((d) => `+${d}` === e.target.value);
            onChange(to ? madeTo(to, rollId, change) : { roll: rollId, change: e.target.value });
          }}>
          {!does && !roll?.changes.some((c) => c.id === picked) && <option value={picked}>{picked || 'PICK ONE'}</option>}
          {(roll?.changes ?? []).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          {PAST.map((d) => <option key={d} value={`+${d}`}>{DOES_WORDS[d]}</option>)}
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
      </>}
      {again && <>
        <span style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) auto', gap: 8, alignItems: 'center' }}>
          <span style={small}>A DIE SHOWING</span>
          {showing.field}
          <span style={small}>OR LESS</span>
        </span>
        {showing.help}
      </>}
      {damage && (columns.length > 1 || damage.column !== undefined) && (
        <span style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: 8, alignItems: 'center' }}>
          <FieldName beside hint={HINTS['choices.rollOf']} style={small}>OF</FieldName>
          <select aria-label={`Change ${n}: whose damage`} value={damage.column ?? ''} style={input} onChange={(e) => onChange(withSaid(damage, 'column', e.target.value))}>
            <option value="">ALL OF IT</option>
            {damage.column !== undefined && !columns.some((c) => c.id === damage.column) && <option value={damage.column}>{damage.column}</option>}
            {columns.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </span>
      )}
      {offer?.offer === 'die' && <>
        <span style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: 8, alignItems: 'center' }}><span style={small}>ADDS</span>{added.field}</span>
        {added.help}
      </>}
      {(again || offer?.offer === 'again') && (
        <span style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: 8 }}>
          <FieldName beside hint={HINTS['choices.rollKeeps']} style={small}>KEEPS</FieldName>
          <span role="group" aria-label={`Change ${n}: keeps`} style={{ display: 'flex', gap: 5 }}>
            {([[undefined, 'THE NEW ONE'], ['better', 'THE BETTER ONE']] as const).map(([k, label]) => (
              <button key={label} type="button" aria-pressed={(again ?? offer)!.keep === k} style={button((again ?? offer)!.keep === k)} onClick={() => onChange(withSaid((again ?? offer)!, 'keep', k))}>{label}</button>
            ))}
          </span>
        </span>
      )}
      {offer && <span role="note" style={{ fontSize: 11, lineHeight: 1.45, color: spends ? undefined : 'var(--warning)', opacity: 0.85 }}>{spends ? 'A button in the dice tray, on their own last roll. Each time spends one use.' : 'It spends a use each time: give this feature USES, or another\'s to spend.'}</span>}
      {ruled && <>
        <span style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: 8 }}>
          <FieldName beside hint={HINTS['choices.onlyIf']} style={small}>ONLY IF</FieldName>
          {when.field}
        </span>
        {when.help}
      </>}
    </div>
  );
}
