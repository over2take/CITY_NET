import { useState } from 'react';
import type { Definition } from '../sheets/systemsApi';
import { conditionsOf, withNumber, NEW_NUMBER, LIMITS, type Listed, type ConditionPatch, type NumberRule } from '../sheets/conditions';
import { restList } from '../sheets/rests';
import { PRESETS, presetFor } from '../sheets/conditionPresets';
import { HINTS } from '../sheets/builderHelp';
import { FieldName } from './HelpHint';
import { ToggleSwitch } from './ToggleSwitch';
import { WholeBox } from './WholeBox';
import { small, why, btn, input, row, choice, restChip, boxStyle } from './conditionStyles';

// A condition's NUMBER in the builder (8d2a; approved mockup docs/mockups/condition-number.html, 2026-11-27, every recommended
// answer): a part of the condition's own editor under ENDS, its rows beside the editor's names. Switched on, the condition ends
// WHEN ITS NUMBER REACHES 0; PUT ON AT, THE MOST, AT THE MOST (nothing more, another condition, words), GETTING IT AGAIN (adds,
// keeps the higher), LOWERED BY (rests, the end of their turn, each by an amount, or neither: only by hand) and AT EACH NUMBER.
// The rules are sheets/conditions.ts withNumber; the server's conditions.js checks and runs them. PRESETS (8d2b) put a game's
// own in at a click, fitted to the system (sheets/conditionPresets.ts), saying what it couldn't place.

type AtMostWay = 'nothing' | 'condition' | 'words';
const atMostWayOf = (n: NumberRule): AtMostWay => (!n.at_most ? 'nothing' : 'condition' in n.at_most ? 'condition' : 'words');

export function ConditionNumber({ c, definition, set }: { c: Listed; definition: Definition; set: (patch: ConditionPatch) => void }) {
  const on = c.ends === 'number';
  const n = c.number ?? NEW_NUMBER;
  const put = (patch: Parameters<typeof withNumber>[1]) => set({ number: withNumber(n, patch) });
  const steps = n.steps ?? [];
  // AT EACH NUMBER's boxes shown: those with words, and any added since that are empty yet.
  const [added, setAdded] = useState(0);
  // The preset last put in, and what it couldn't place in this system.
  const [lastPreset, setPut] = useState<{ label: string; missing: string[] } | null>(null);
  const shown = Math.max(steps.length, added);
  const others = conditionsOf(definition).filter((x) => x.id !== c.id);
  const way = atMostWayOf(n);
  const restAt = n.rest?.at ?? [];
  const rests = restList(definition).filter((r) => r.on || restAt.includes(r.id));

  return (
    <>
      <FieldName beside hint={HINTS['conditions.number']} style={small}>A NUMBER</FieldName>
      <span style={row}>
        <ToggleSwitch on={on} name="A number" label={on ? 'ON' : 'OFF'} onChange={(next) => set({ ends: next ? 'number' : 'removed' })} />
        <span style={{ ...why, fontSize: 11 }}>{on ? 'its modifiers read the number as @value, ALL ROLLS too' : 'a level, like Exhaustion 1 to 6'}</span>
      </span>
      {on && <>
        <FieldName beside hint={HINTS['conditions.presets']} style={small}>PRESETS</FieldName>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
          <span role="group" aria-label="Presets" style={{ ...row, gap: 4 }}>
            {PRESETS.map((p) => (
              <button key={p.id} type="button" className="utility-btn" style={btn} onClick={() => {
                const made = presetFor(definition, c.id, p.id);
                set(made.patch);
                setAdded(0);
                setPut({ label: p.label, missing: made.missing });
              }}>{p.label}</button>
            ))}
          </span>
          {lastPreset && (
            <span role="status" aria-label="Preset put in" style={{ ...why, fontSize: 11, ...(lastPreset.missing.length ? { color: 'var(--warning)' } : {}) }}>
              {lastPreset.label} put in{lastPreset.missing.length ? `; not placed: ${lastPreset.missing.join('; ')}` : '.'}
            </span>
          )}
        </div>
        <FieldName beside style={small}>PUT ON AT</FieldName>
        <span style={row}>
          <WholeBox label="Put on at" value={n.start ?? 1} style={boxStyle} onChange={(v) => put({ start: v })} />
          <span style={{ ...why, fontSize: 11 }}>unless changed when it&apos;s put on</span>
        </span>
        <FieldName beside style={small}>THE MOST</FieldName>
        <WholeBox label="The most" value={n.most} style={{ ...boxStyle, justifySelf: 'start' }} onChange={(v) => put({ most: v })} />
        <FieldName beside style={small}>AT THE MOST</FieldName>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
          <span role="group" aria-label="At the most" style={{ display: 'inline-flex', alignSelf: 'flex-start', flexWrap: 'wrap' }}>
            <button type="button" aria-pressed={way === 'nothing'} style={choice(way === 'nothing')} onClick={() => put({ at_most: undefined })}>NOTHING MORE</button>
            <button type="button" aria-pressed={way === 'condition'} style={choice(way === 'condition')} disabled={!others.length}
              onClick={() => put({ at_most: { condition: others[0].id } })}>ANOTHER CONDITION</button>
            <button type="button" aria-pressed={way === 'words'} style={choice(way === 'words')} onClick={() => put({ at_most: { words: '' } })}>WORDS</button>
          </span>
          {n.at_most && 'condition' in n.at_most && (
            <select aria-label="At the most, put on" value={n.at_most.condition} style={{ ...input, alignSelf: 'flex-start' }}
              onChange={(e) => put({ at_most: { condition: e.target.value } })}>
              {others.map((x) => <option key={x.id} value={x.id}>{x.name.toUpperCase()}</option>)}
              {!others.some((x) => x.id === (n.at_most as { condition: string }).condition) && <option value={n.at_most.condition}>{n.at_most.condition} (GONE)</option>}
            </select>
          )}
          {n.at_most && 'words' in n.at_most && (
            <input type="text" aria-label="At the most, words" maxLength={LIMITS.description} value={n.at_most.words} placeholder="Said in the log, as: Flees in terror."
              style={{ ...input, width: '100%' }} onChange={(e) => put({ at_most: { words: e.target.value } })} />
          )}
        </div>
        <FieldName beside style={small}>GETTING IT AGAIN</FieldName>
        <span role="group" aria-label="Getting it again" style={{ display: 'inline-flex', justifySelf: 'start', flexWrap: 'wrap' }}>
          <button type="button" aria-pressed={n.again !== 'higher'} style={choice(n.again !== 'higher')} onClick={() => put({ again: undefined })}>ADDS ITS NUMBER</button>
          <button type="button" aria-pressed={n.again === 'higher'} style={choice(n.again === 'higher')} onClick={() => put({ again: 'higher' })}>KEEPS THE HIGHER</button>
        </span>
        <FieldName beside style={small}>LOWERED BY</FieldName>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
          <span style={row}>
            <ToggleSwitch on={!!n.rest} name="Lowered by a rest" label="A REST" onChange={(next) => put({ rest: next ? { at: [], by: 1 } : undefined })} />
            {n.rest && <>
              <span role="group" aria-label="Lowered at" style={{ ...row, gap: 4 }}>
                {rests.map((r) => {
                  const picked = restAt.includes(r.id);
                  return (
                    <button key={r.id} type="button" role="checkbox" aria-checked={picked} style={restChip(picked, r.on)}
                      onClick={() => put({ rest: { at: picked ? restAt.filter((a) => a !== r.id) : [...restAt, r.id], by: n.rest!.by } })}>
                      {(r.name || r.id).toUpperCase()}{!r.on && ' (OFF)'}
                    </button>
                  );
                })}
              </span>
              <span style={small}>BY</span>
              <WholeBox label="Lowered by a rest, by" value={n.rest.by} width={52} style={boxStyle} onChange={(v) => put({ rest: { at: restAt, by: v } })} />
            </>}
          </span>
          {n.rest && !restAt.length && <span style={{ ...why, fontSize: 11, color: 'var(--warning)' }}>Pick at least one rest.</span>}
          <span style={row}>
            <ToggleSwitch on={!!n.turn} name="Lowered at the end of their turn" label="THE END OF THEIR TURN" onChange={(next) => put({ turn: next ? { by: 1 } : undefined })} />
            {n.turn && <>
              <span style={small}>BY</span>
              <WholeBox label="Lowered at the end of their turn, by" value={n.turn.by} width={52} style={boxStyle} onChange={(v) => put({ turn: { by: v } })} />
            </>}
          </span>
          {!n.rest && !n.turn && <span style={{ ...why, fontSize: 11 }}>Neither: only by hand.</span>}
        </div>
        <FieldName beside hint={HINTS['conditions.steps']} style={small}>AT EACH NUMBER</FieldName>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
          {Array.from({ length: shown }, (_, i) => (
            <span key={i} style={{ display: 'grid', gridTemplateColumns: '28px minmax(0, 1fr)', gap: 6, alignItems: 'center' }}>
              <span style={{ ...small, textAlign: 'right' }}>{i + 1}</span>
              <input type="text" aria-label={`At ${i + 1}, words`} maxLength={LIMITS.description} value={steps[i] ?? ''} style={{ ...input, width: '100%' }}
                onChange={(e) => put({ steps: Array.from({ length: Math.max(steps.length, i + 1) }, (_, j) => (j === i ? e.target.value : steps[j] ?? '')) })} />
            </span>
          ))}
          <span style={row}>
            <button type="button" className="utility-btn" style={btn} disabled={shown >= n.most} onClick={() => setAdded(shown + 1)}>+ WORDS AT {shown + 1}</button>
            {!shown && <span style={{ ...why, fontSize: 11 }}>None: its modifiers say what each number does.</span>}
            {steps.length > n.most && <span style={{ ...why, fontSize: 11, color: 'var(--warning)' }}>Words past THE MOST: take them out, or raise THE MOST.</span>}
          </span>
        </div>
      </>}
    </>
  );
}
