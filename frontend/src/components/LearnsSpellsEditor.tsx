import React from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import { classesOf } from '../sheets/itemTypes';
import {
  LEARN_LIMITS, wayOf, withWay, withCount, withClass, withLeast, withMost, mostText, changeWayOf, withChange, withAlways, learnsWords, withOwnCasting, withOwnSaid, withPaid, withKnown,
  type LearnsSpells,
} from '../sheets/learnsSpells';
import { ToggleSwitch } from './ToggleSwitch';
import { NamedSpells } from './NamedSpells';
import { PoolFormula } from './CastingPoolEditor';
import { HINTS } from '../sheets/builderHelp';
import { FieldName } from './HelpHint';
import { useFormulaBox } from '../hooks/useFormulaBox';

// LEARNS SPELLS on a feature or an improvement (9d4c; approved mockups magic-pools 12A and learning-spells, all A): how it
// teaches, how many, whose lists, which levels, CHANGE AT LEVEL UP, ALWAYS PREPARED, and all of it in words under. What it
// reads and writes is sheets/learnsSpells.ts.
//
// THESE SPELLS and MORE TO PICK FROM name them (approved mockup features-and-dice, part 4, 2026-12-28), and CAST WITH says whose HIT, DC and
// MODIFIER they roll with: ITS CLASS'S, or ITS OWN.

interface Props {
  definition: Definition;
  api?: Pick<ReturnType<typeof systemsApi>, 'previewFormulas'>;
  learns: LearnsSpells;
  /** What none ticked on FROM means here: "its own class's list (MAGE)", "each class's own list" or "every list". */
  own: string;
  /** For the boxes' ids: the feature's. */
  idOf: (part: string) => string;
  onChange: (learns: LearnsSpells) => void;
  input: React.CSSProperties;
  /** Whether the feature has USES of its own, to cast them with (2026-12-29); an improvement has none. */
  uses?: boolean;
}

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const words: React.CSSProperties = { fontSize: 11, lineHeight: 1.45, opacity: 0.85 };
const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: '110px minmax(0, 1fr)', gap: '8px 10px', alignItems: 'start' };
const seg = (on: boolean): React.CSSProperties => ({
  background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : 'var(--green)', border: '1px solid var(--dark-green)', fontFamily: 'monospace', fontSize: 11, padding: '2px 8px', cursor: 'pointer',
});

export function LearnsSpellsEditor({ definition, api, learns, own, idOf, onChange, input, uses = false }: Props) {
  const way = wayOf(learns);
  const change = changeWayOf(learns);
  const named = way === 'these' || way === 'more';
  const { with: ownSaid } = learns;
  const classes = classesOf(definition);
  const most = useFormulaBox({ definition, api, kind: 'formula', value: mostText(learns), onChange: (text) => onChange(withMost(learns, text)),
    label: 'Up to level', placeholder: 'any', inputStyle: input });
  return (
    <div role="group" aria-label="Learns spells" style={{ ...grid, padding: '8px 10px', border: '1px solid var(--dark-green)' }}>
      <FieldName beside hint={HINTS['choices.learnsWay']} style={small}>TEACHES</FieldName>
      <span role="group" aria-label="Teaches" style={{ display: 'inline-flex', flexWrap: 'wrap', justifySelf: 'start' }}>
        <button type="button" aria-pressed={way === 'pick'} style={seg(way === 'pick')} onClick={() => onChange(withWay(learns, 'pick'))}>PICK A NUMBER</button>
        <button type="button" aria-pressed={way === 'all'} style={seg(way === 'all')} onClick={() => onChange(withWay(learns, 'all'))}>THE WHOLE LIST</button>
        <button type="button" aria-pressed={way === 'these'} style={seg(way === 'these')} onClick={() => onChange(withWay(learns, 'these'))}>THESE SPELLS</button>
        <button type="button" aria-pressed={way === 'more'} style={seg(way === 'more')} onClick={() => onChange(withWay(learns, 'more'))}>MORE TO PICK FROM</button>
      </span>

      {way === 'pick' && <>
        <FieldName beside htmlFor={idOf('learns-count')} hint={HINTS['choices.learnsCount']} style={small}>HOW MANY</FieldName>
        <input id={idOf('learns-count')} type="number" min={1} max={LEARN_LIMITS.count} step={1} value={learns.count ?? 1} style={{ ...input, width: 64, justifySelf: 'start' }}
          onChange={(e) => onChange(withCount(learns, Number(e.target.value)))} />
      </>}

      {way === 'pick' && <>
        <FieldName beside hint={HINTS['choices.learnsKnown']} style={small}>PICK FROM</FieldName>
        <span role="group" aria-label="Pick from" style={{ display: 'inline-flex', flexWrap: 'wrap', justifySelf: 'start' }}>
          <button type="button" aria-pressed={!learns.known} style={seg(!learns.known)} onClick={() => onChange(withKnown(learns, false))}>NEW SPELLS</button>
          <button type="button" aria-pressed={!!learns.known} style={seg(!!learns.known)} onClick={() => onChange(withKnown(learns, true))}>SPELLS THEY KNOW</button>
        </span>
      </>}

      {named && <>
        <FieldName beside hint={HINTS['choices.learnsNamed']} style={small}>SPELLS</FieldName>
        <NamedSpells definition={definition} learns={learns} onChange={onChange} input={input} />
      </>}

      {!named && <>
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
          <input id={idOf('learns-least')} type="number" min={0} max={LEARN_LIMITS.level} step={1} placeholder="0" value={learns.least ?? ''} style={{ ...input, width: 64, maxWidth: '100%', minWidth: 0 }}
            onChange={(e) => onChange(withLeast(learns, e.target.value))} />
          <span style={small}>UP TO</span>
          <span style={{ minWidth: 0 }}>{most.field}</span>
        </span>
        {most.help}
      </span>
      </>}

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

      {!named && <>
      <FieldName beside hint={HINTS['choices.learnsAlways']} style={small}>PREPARED</FieldName>
      <ToggleSwitch label="ALWAYS PREPARED" on={!!learns.always} style={{ alignSelf: 'start' }} onChange={(on) => onChange(withAlways(learns, on))} />
      </>}

      {way !== 'more' && <>
        <FieldName beside hint={HINTS['choices.learnsWith']} style={small}>CAST WITH</FieldName>
        <span role="group" aria-label="Cast with" style={{ display: 'inline-flex', flexWrap: 'wrap', justifySelf: 'start' }}>
          <button type="button" aria-pressed={!ownSaid} style={seg(!ownSaid)} onClick={() => onChange(withOwnCasting(learns, false))}>ITS CLASS&apos;S</button>
          <button type="button" aria-pressed={!!ownSaid} style={seg(!!ownSaid)} onClick={() => onChange(withOwnCasting(learns, true))}>ITS OWN</button>
        </span>
        {ownSaid && <>
          <FieldName beside style={small}>HIT</FieldName>
          <PoolFormula definition={definition} api={api} kind="refill" value={ownSaid.hit ?? ''} label="Its own hit" placeholder="1d20 + @cha_mod + @prof" maxLength={LEARN_LIMITS.formula} input={input}
            onChange={(hit) => onChange(withOwnSaid(learns, { hit }))} />
          <FieldName beside style={small}>DC</FieldName>
          <PoolFormula definition={definition} api={api} kind="dc" value={ownSaid.dc ?? ''} label="Its own DC" placeholder="8 + @cha_mod + @prof" maxLength={LEARN_LIMITS.formula} input={input}
            onChange={(dc) => onChange(withOwnSaid(learns, { dc }))} />
          <FieldName beside style={small}>MODIFIER</FieldName>
          <PoolFormula definition={definition} api={api} value={ownSaid.mod ?? ''} label="Its own modifier" placeholder="@cha_mod" maxLength={LEARN_LIMITS.formula} input={input}
            onChange={(mod) => onChange(withOwnSaid(learns, { mod }))} />
        </>}
      </>}

      {/* PAID WITH (2026-12-29; approved mockup spells-attacks-rerolls, part 4): besides a slot, CAST FREE. */}
      {(way === 'these' || way === 'pick') && <>
        <FieldName beside hint={HINTS['choices.learnsPaid']} style={small}>PAID WITH</FieldName>
        <span role="group" aria-label="Paid with" style={{ display: 'inline-flex', flexWrap: 'wrap', justifySelf: 'start' }}>
          {([[undefined, 'A SLOT', true], ['uses', 'ITS OWN USES', uses], ['both', 'A SLOT AND A USE', uses], ['free', 'NOTHING', true]] as const).map(([paid, label, can]) => (
            <button key={label} type="button" aria-pressed={learns.paid === paid} disabled={!can && learns.paid !== paid} title={can ? undefined : 'Give the feature USES first'} style={{ ...seg(learns.paid === paid), ...(can ? {} : { opacity: 0.45 }) }}
              onClick={() => onChange(withPaid(learns, paid))}>{label}</button>
          ))}
        </span>
      </>}

      <span />
      <span role="note" aria-label="What it teaches" style={words}>{learnsWords(definition, learns, own)}</span>
    </div>
  );
}
