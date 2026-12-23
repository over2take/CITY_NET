import React from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import { classesOf } from '../sheets/itemTypes';
import {
  LEARN_LIMITS, wayOf, withWay, withCount, withClass, withLeast, withMost, mostText, changeWayOf, withChange, withAlways, learnsWords,
  type LearnsSpells,
} from '../sheets/learnsSpells';
import { ToggleSwitch } from './ToggleSwitch';
import { HINTS } from '../sheets/builderHelp';
import { FieldName } from './HelpHint';
import { useFormulaBox } from '../hooks/useFormulaBox';

// LEARNS SPELLS on a feature or an improvement (9d4c; approved mockups magic-pools 12A and learning-spells, all A): how it
// teaches, how many, whose lists, which levels, CHANGE AT LEVEL UP, ALWAYS PREPARED, and all of it in words under. What it
// reads and writes is sheets/learnsSpells.ts.

interface Props {
  definition: Definition;
  api?: ReturnType<typeof systemsApi>;
  learns: LearnsSpells;
  /** What none ticked on FROM means here: "its own class's list (MAGE)", "each class's own list" or "every list". */
  own: string;
  /** For the boxes' ids: the feature's. */
  idOf: (part: string) => string;
  onChange: (learns: LearnsSpells) => void;
  input: React.CSSProperties;
}

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const words: React.CSSProperties = { fontSize: 11, lineHeight: 1.45, opacity: 0.85 };
const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: '110px minmax(0, 1fr)', gap: '8px 10px', alignItems: 'start' };
const seg = (on: boolean): React.CSSProperties => ({
  background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : 'var(--green)', border: '1px solid var(--dark-green)', fontFamily: 'monospace', fontSize: 11, padding: '2px 8px', cursor: 'pointer',
});

export function LearnsSpellsEditor({ definition, api, learns, own, idOf, onChange, input }: Props) {
  const way = wayOf(learns);
  const change = changeWayOf(learns);
  const classes = classesOf(definition);
  const most = useFormulaBox({ definition, api, kind: 'formula', value: mostText(learns), onChange: (text) => onChange(withMost(learns, text)),
    label: 'Up to level', placeholder: 'any', inputStyle: input });
  return (
    <div role="group" aria-label="Learns spells" style={{ ...grid, padding: '8px 10px', border: '1px solid var(--dark-green)' }}>
      <FieldName beside hint={HINTS['choices.learnsWay']} style={small}>TEACHES</FieldName>
      <span role="group" aria-label="Teaches" style={{ display: 'inline-flex', flexWrap: 'wrap', justifySelf: 'start' }}>
        <button type="button" aria-pressed={way === 'pick'} style={seg(way === 'pick')} onClick={() => onChange(withWay(learns, 'pick'))}>PICK A NUMBER</button>
        <button type="button" aria-pressed={way === 'all'} style={seg(way === 'all')} onClick={() => onChange(withWay(learns, 'all'))}>THE WHOLE LIST</button>
      </span>

      {way === 'pick' && <>
        <FieldName beside htmlFor={idOf('learns-count')} hint={HINTS['choices.learnsCount']} style={small}>HOW MANY</FieldName>
        <input id={idOf('learns-count')} type="number" min={1} max={LEARN_LIMITS.count} step={1} value={learns.count ?? 1} style={{ ...input, width: 64, justifySelf: 'start' }}
          onChange={(e) => onChange(withCount(learns, Number(e.target.value)))} />
      </>}

      <FieldName beside hint={HINTS['choices.learnsFrom']} style={small}>FROM</FieldName>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
        <span role="group" aria-label="From the lists of" style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 10px' }}>
          {classes.map((c) => (
            <label key={c.id} style={{ display: 'inline-flex', gap: 4, alignItems: 'center', fontSize: 11 }}>
              <input type="checkbox" checked={!!learns.classes?.includes(c.id)} onChange={(e) => onChange(withClass(learns, c.id, e.target.checked))} style={{ accentColor: 'var(--green)', margin: 0 }} />
              {c.label.toUpperCase()}
            </label>
          ))}
        </span>
        <span style={words}>{!classes.length ? 'No classes yet: every list, until there are.' : `None ticked: ${own}.`}</span>
      </span>

      <FieldName beside htmlFor={idOf('learns-least')} hint={HINTS['choices.learnsLevels']} style={small}>LEVELS</FieldName>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
        {/* FROM a number, then UP TO on a line of its own: a formula needs the room (9d4c, seen squeezed in a browser). */}
        <span style={{ display: 'grid', gridTemplateColumns: '44px minmax(0, 1fr)', gap: 6, alignItems: 'center' }}>
          <span style={small}>FROM</span>
          <input id={idOf('learns-least')} type="number" min={0} max={LEARN_LIMITS.level} step={1} placeholder="0" value={learns.least ?? ''} style={{ ...input, width: 64 }}
            onChange={(e) => onChange(withLeast(learns, e.target.value))} />
          <span style={small}>UP TO</span>
          <span style={{ minWidth: 0 }}>{most.field}</span>
        </span>
        {most.help}
      </span>

      {way === 'pick' && <>
        <FieldName beside hint={HINTS['choices.learnsChange']} style={small}>AT LEVEL UP</FieldName>
        <span style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <span role="group" aria-label="Change at level up" style={{ display: 'inline-flex', flexWrap: 'wrap' }}>
            <button type="button" aria-pressed={change === 'any'} style={seg(change === 'any')} onClick={() => onChange(withChange(learns, 'any'))}>ANY</button>
            <button type="button" aria-pressed={change === 'upto'} style={seg(change === 'upto')} onClick={() => onChange(withChange(learns, 'upto', typeof learns.change === 'number' ? learns.change : 1))}>UP TO</button>
            <button type="button" aria-pressed={change === 'none'} style={seg(change === 'none')} onClick={() => onChange(withChange(learns, 'none'))}>NONE</button>
          </span>
          {change === 'upto' && (
            <input type="number" aria-label="How many may change" min={1} max={LEARN_LIMITS.count} step={1} value={typeof learns.change === 'number' ? learns.change : 1} style={{ ...input, width: 56 }}
              onChange={(e) => onChange(withChange(learns, 'upto', Number(e.target.value) || 1))} />
          )}
        </span>
      </>}

      <FieldName beside hint={HINTS['choices.learnsAlways']} style={small}>PREPARED</FieldName>
      <ToggleSwitch label="ALWAYS PREPARED" on={!!learns.always} style={{ alignSelf: 'start' }} onChange={(on) => onChange(withAlways(learns, on))} />

      <span />
      <span role="note" aria-label="What it teaches" style={words}>{learnsWords(definition, learns, own)}</span>
    </div>
  );
}
