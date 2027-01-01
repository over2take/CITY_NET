import React, { useState } from 'react';
import type { Definition, systemsApi, TestedRoll } from '../sheets/systemsApi';
import {
  PRESETS, SIDES, rollList, rollables, stepsOf, fieldsRolledBy,
  withNewRoll, withRollPreset, withRollLabel, withRolledBy, withRollHits, withoutRoll,
  withRollDice, withRollDiceAdded, withRollDiceRemoved, withRollRead, withRollAdd, withRollAgainst, withRollBands,
  withRollExplode, withRollList, withRollCancel, withRollGlitch, withRollZero, withRollChange, costables,
  type Roll, type Sides, type ChangePatch,
} from '../sheets/rolls';
import { slotOfRoll, spentOfRoll } from '../sheets/featureRolls';
import { small, why, btn, field } from './statsRulesStyles';
import { dieList, symbolList } from '../sheets/dice';
import { FaceShown } from './DiceLook';
import { allRollsWords, onAllRolls } from '../sheets/conditions';
import { FieldName, HelpHint } from './HelpHint';
import { HINTS } from '../sheets/builderHelp';
import { SEEN_LEVELS, systemSeen, rollSeen, seenLabel, seenLine, withSystemSeen, withRollSeen, previewOf, type Seen } from '../sheets/targetSeen';
import { ToggleSwitch } from './ToggleSwitch';
import { AfterRollStep } from './AfterRollStep';
import { useFormulaBox } from '../hooks/useFormulaBox';

// STATS & RULES' ROLLS tab (Phase 6, 6b1a; approved mockup docs/mockups/builder-rolls.html,
// 2026-10-19, on the builder design's Dice page): the system's rolls on the left; the one picked in
// the middle, its name, the preset it started from, its five steps and what it is ROLLED BY; TEST
// ROLL on the right, made by the server's own engine for the sample character. All five steps are
// edited in place: the dice, how they are read, what is added, a target and the bands (6b1b1); the
// special results (6b1b2); the changes a player picks before rolling (6b1b3). Every change goes
// through sheets/rolls.ts and the builder's `edit`.

interface Props {
  definition: Definition;
  edit: (next: Definition) => void;
  api?: ReturnType<typeof systemsApi>;
  /** Open a HELP topic, by id: WHO SEES THE TARGET (6c4h). */
  onHelp?: (topic: string) => void;
}

const choice = (on: boolean): React.CSSProperties => ({ background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : 'var(--green)', border: '1px solid var(--dark-green)', fontFamily: 'monospace', fontSize: 11, padding: '2px 8px', cursor: 'pointer' });

/** What a player and the GM read at `seen`, for a roll of 15 against 12 (6c4h): it changes as the choice does. */
function SeenPreview({ seen }: { seen: Seen }) {
  const { player, gm } = previewOf(seen);
  return (
    <div data-testid="seen-preview" style={{ display: 'grid', gridTemplateColumns: 'max-content minmax(0, 1fr)', gap: '2px 10px', fontSize: 11, borderLeft: '2px solid var(--dark-green)', paddingLeft: 8 }}>
      <span style={{ opacity: 0.6, letterSpacing: 1 }}>A PLAYER SEES</span><span>{player}</span>
      <span style={{ opacity: 0.6, letterSpacing: 1 }}>YOU SEE</span><span>{gm}</span>
    </div>
  );
}

const PRESET_KEYS = Object.keys(PRESETS);

/** One of the five steps, numbered as the Dice design numbers them, with its "?". */
function Step({ n, title, note, hint, children }: { n: number; title: string; note?: string; hint: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} style={{ border: '1px solid var(--dark-green)', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 10, letterSpacing: 2, color: 'var(--green)' }}>
        <span style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>{n} · {title}<HelpHint text={hint} /></span>{note && <span style={{ color: 'var(--cyan)', letterSpacing: 1 }}>{note}</span>}
      </div>
      {children}
    </section>
  );
}
const None = ({ text = 'NONE' }: { text?: string }) => <span style={{ opacity: 0.55 }}>{text}</span>;

/** A whole number box: kept as typed while typing (an empty box, a lone minus), each whole number applied, the real one back when left. */
function WholeBox({ label, value, onWhole, onBlank, placeholder, width = 64 }: {
  label: string; value: number | undefined; onWhole: (n: number) => void; onBlank?: () => void; placeholder?: string; width?: number;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input type="number" step={1} aria-label={label} value={typed ?? (value ?? '')} placeholder={placeholder} style={{ ...field, width }}
      onChange={(e) => {
        setTyped(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value.trim() === '') onBlank?.();
        else if (Number.isInteger(n)) onWhole(n);
      }}
      onBlur={() => setTyped(null)} />
  );
}

/** A small on/off switch, as TRY ON THE MAP's. */
const CRITICAL: [string, string][] = [['', 'NOT A CRITICAL'], ['success', 'CRITICAL SUCCESS'], ['failure', 'CRITICAL FAILURE']];
const xBtn: React.CSSProperties = { ...btn, padding: '1px 7px' };
const sideLabel = (s: Sides) => (s === 'F' ? 'dF (FATE)' : `d${s}`);

/** Step 1: each kind of dice, how many (formula text), its size and its name; + ADD DICE. */
function DiceStep({ definition, edit, roll }: { definition: Definition; edit: (next: Definition) => void; roll: Roll }) {
  return (
    <>
      {roll.dice.map((d, i) => {
        const sides = d.sides ?? 6;
        const sizes = SIDES.includes(sides) ? SIDES : [...SIDES, sides];
        const own = dieList(definition);
        return (
          <div key={i} data-testid={`dice-${i + 1}`} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto 96px minmax(0, 1fr) auto', gap: 6, alignItems: 'center', ...(d.name ? { borderLeft: '3px solid var(--danger)', paddingLeft: 6 } : {}) }}>
            <input type="text" aria-label={`Dice ${i + 1}: how many`} maxLength={1000} value={d.count} style={{ ...field, width: '100%' }}
              onChange={(e) => edit(withRollDice(definition, roll.id, i, { count: e.target.value }))} />
            <span>×</span>
            <select aria-label={`Dice ${i + 1}: size`} value={d.die !== undefined ? `die:${d.die}` : String(sides)} style={{ ...field, width: '100%' }}
              onChange={(e) => edit(e.target.value.startsWith('die:')
                ? withRollDice(definition, roll.id, i, { die: e.target.value.slice(4) })
                : withRollDice(definition, roll.id, i, { sides: e.target.value === 'F' ? 'F' : Number(e.target.value) }))}>
              {sizes.map((sz) => <option key={sz} value={String(sz)}>{sideLabel(sz)}</option>)}
              {/* The system's own dice (6c3), from the DICE tab; one no longer there still shows what it named. */}
              {(own.length > 0 || d.die !== undefined) && (
                <optgroup label="THE SYSTEM'S OWN">
                  {own.map((o) => <option key={o.id} value={`die:${o.id}`}>{o.name.toUpperCase()}</option>)}
                  {d.die !== undefined && !own.some((o) => o.id === d.die) && <option value={`die:${d.die}`}>{d.die.toUpperCase()} (GONE)</option>}
                </optgroup>
              )}
            </select>
            {d.die !== undefined
              ? <span style={{ ...why, fontSize: 11 }}>ITS OWN FACES AND NAME</span>
              : <input type="text" aria-label={`Dice ${i + 1}: name`} maxLength={40} value={d.name ?? ''} placeholder="NAMED? (HUNGER)" style={{ ...field, width: '100%' }}
                onChange={(e) => edit(withRollDice(definition, roll.id, i, { name: e.target.value }))} />}
            <button type="button" className="utility-btn" style={xBtn} aria-label={`Remove dice ${i + 1}`} disabled={roll.dice.length <= 1}
              onClick={() => edit(withRollDiceRemoved(definition, roll.id, i))}>×</button>
          </div>
        );
      })}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" className="utility-btn" style={btn} disabled={roll.dice.length >= 6} onClick={() => edit(withRollDiceAdded(definition, roll.id))}>+ ADD DICE</button>
        <span style={{ ...why, fontSize: 11 }}>How many can read the sheet: @this, @hunger. A named kind (Hunger) is shown apart and can have its own effects. The system&apos;s own dice, from the DICE tab, are under the sizes.</span>
      </div>
    </>
  );
}

const READS: [NonNullable<Roll['read']>, string][] = [['sum', 'SUM'], ['highest', 'KEEP HIGHEST'], ['lowest', 'KEEP LOWEST'], ['count', 'COUNT SUCCESSES'], ['symbols', 'COUNT THE SYMBOLS']];

/** Step 2: how the dice are read, with how many are kept or the face a success starts at. */
function ReadStep({ definition, edit, roll }: { definition: Definition; edit: (next: Definition) => void; roll: Roll }) {
  const read = roll.read ?? 'sum';
  // Counting the symbols reads the system's own dice: offered once the roll has one (6c3).
  const ownDice = roll.dice.some((d) => d.die !== undefined);
  const symbols = symbolList(definition);
  return (
    <>
      <div role="group" aria-label="Read the dice as" style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
        {READS.filter(([k]) => k !== 'symbols' || ownDice || read === 'symbols').map(([k, label]) => (
          <button key={k} type="button" aria-pressed={read === k} onClick={() => edit(withRollRead(definition, roll.id, k))}
            style={{ background: read === k ? 'var(--green)' : 'none', color: read === k ? 'var(--black)' : 'var(--green)', border: '1px solid var(--dark-green)', fontFamily: 'monospace', fontSize: 11, padding: '2px 8px', cursor: 'pointer' }}>{label}</button>
        ))}
      </div>
      {(read === 'highest' || read === 'lowest') && (
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span>KEEP</span>
          <input type="text" aria-label="How many dice are kept" value={roll.keep ?? '1'} maxLength={1000} style={{ ...field, width: 120 }}
            onChange={(e) => edit(withRollRead(definition, roll.id, read, { keep: e.target.value }))} />
          <span style={{ opacity: 0.7 }}>{read === 'highest' ? 'HIGHEST' : 'LOWEST'}</span>
        </label>
      )}
      {read === 'symbols' && (
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>READ WHAT IS LEFT OF</span>
          <select aria-label="Read what is left of" value={roll.on ?? ''} style={field} onChange={(e) => edit(withRollRead(definition, roll.id, 'symbols', { on: e.target.value || null }))}>
            <option value="">NO SYMBOL: THE NUMBERS, SUMMED</option>
            {symbols.map((s) => <option key={s.id} value={s.id}>{s.name.toUpperCase()}</option>)}
          </select>
          <span style={{ ...why, fontSize: 11 }}>Each pair cancels first (a HIT against a MISS). AGAINST 1 then means at least one left.</span>
        </label>
      )}
      {read === 'count' && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span>A DIE SHOWING</span>
          <WholeBox label="A success starts at" value={roll.at} onWhole={(n) => edit(withRollRead(definition, roll.id, 'count', { at: n }))} />
          <span>OR MORE IS A SUCCESS</span>
        </div>
      )}
    </>
  );
}

/**
 * Step 3: what is added, a target met at or over it (or under), and the bands the total is read on.
 * ADD and AGAINST are formula boxes (formula box 2): said in words, worked out for the sample
 * rolling the roll's first ROLLED BY stat, a mistake in red with its fix.
 */
function CompareStep({ definition, edit, roll, api }: { definition: Definition; edit: (next: Definition) => void; roll: Roll; api?: ReturnType<typeof systemsApi> }) {
  const bands = roll.bands ?? [];
  // Given by a feature that spends a slot (2026-12-28): both read @slot.
  const slot = slotOfRoll(definition, roll.id);
  // And one that spends as many as they pick (2026-12-29): @spent.
  const spent = spentOfRoll(definition, roll.id);
  const add = useFormulaBox({
    definition, api, slot, spent, kind: 'add', roll: roll.id, value: roll.add ?? '', onChange: (text) => edit(withRollAdd(definition, roll.id, text)),
    label: 'Add', placeholder: 'NOTHING · @this + @tie_mod', inputStyle: field,
  });
  const against = useFormulaBox({
    definition, api, slot, spent, kind: 'against', roll: roll.id, value: roll.against ?? '', onChange: (text) => edit(withRollAgainst(definition, roll.id, text)),
    label: 'Against', placeholder: 'NOTHING · @this, 13', inputStyle: field,
  });
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: '84px minmax(0, 1fr)', gap: 6, alignItems: 'center' }}>
        <FieldName beside hint={HINTS['rolls.add']}>ADD</FieldName>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>{add.field}{add.help}</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '84px minmax(0, 1fr)', gap: 6, alignItems: 'center' }}>
        <FieldName beside hint={HINTS['rolls.against']}>AGAINST</FieldName>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>{against.field}{against.help}</div>
        <span />
        <ToggleSwitch label="ROLL UNDER: AT OR UNDER SUCCEEDS" on={!!roll.under} disabled={roll.against === undefined}
          onChange={(under) => edit(withRollAgainst(definition, roll.id, roll.against ?? '', under))} />
        <FieldName beside hint={HINTS['rolls.rollSeen']}>PLAYERS SEE</FieldName>
        {/* Off until there is a target: with nothing to beat there is nothing to keep (6c4h). */}
        <div role="group" aria-label="This roll: players see" style={{ display: 'flex', flexWrap: 'wrap', gap: 5, opacity: roll.against === undefined ? 0.4 : 1 }}>
          {[{ id: null, label: `AS THE SYSTEM (${seenLabel(systemSeen(definition))})` }, ...SEEN_LEVELS].map((c) => {
            const on = (roll.seen ?? null) === c.id;
            return <button key={c.label} type="button" aria-pressed={on} disabled={roll.against === undefined} onClick={() => edit(withRollSeen(definition, roll.id, c.id))} style={choice(on)}>{c.label}</button>;
          })}
        </div>
      </div>
      {roll.against !== undefined && <SeenPreview seen={rollSeen(definition, roll)} />}
      {bands.length ? (
        <div data-testid="bands" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <FieldName hint={HINTS['rolls.bands']} style={small}>BANDS · READ TOP TO BOTTOM, LIKE A TABLE: THE FIRST THE TOTAL ISN&apos;T ABOVE</FieldName>
          {bands.map((b, i) => {
            const last = i === bands.length - 1;
            const below = i > 0 ? bands[i - 1].upTo : undefined;
            return (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '80px 72px minmax(0, 1fr) auto', gap: 6, alignItems: 'center' }}>
                <span>{last ? 'ABOVE' : 'UP TO'}</span>
                {last ? <span style={{ opacity: 0.8 }}>{below ?? 'ANY'}</span>
                  : <WholeBox label={`Band ${i + 1}: up to`} value={b.upTo} onWhole={(n) => edit(withRollBands(definition, roll.id, { set: i, upTo: n }))} />}
                <input type="text" aria-label={`Band ${i + 1}: words`} maxLength={40} value={b.label} style={{ ...field, width: '100%' }}
                  onChange={(e) => edit(withRollBands(definition, roll.id, { set: i, label: e.target.value }))} />
                <button type="button" className="utility-btn" style={xBtn} aria-label={`Remove band ${i + 1}`} disabled={last} onClick={() => edit(withRollBands(definition, roll.id, { remove: i }))}>×</button>
              </div>
            );
          })}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="utility-btn" style={btn} disabled={bands.length >= 20} onClick={() => edit(withRollBands(definition, roll.id, { add: true }))}>+ BAND</button>
            <button type="button" className="utility-btn" style={btn} onClick={() => edit(withRollBands(definition, roll.id, { none: true }))}>NO BANDS</button>
          </div>
        </div>
      ) : (
        <div><button type="button" className="utility-btn" style={btn} onClick={() => edit(withRollBands(definition, roll.id, { start: true }))}>+ BANDS</button> <HelpHint text={HINTS['rolls.bands']} /> <span style={{ ...why, fontSize: 11 }}>Words for the total: 6− MISS, 7–9 A COST, 10+ A HIT.</span></div>
      )}
    </>
  );
}

/** One part of the special results: its name and "?", and what it does when on. */
function Part({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={title} style={{ display: 'flex', flexDirection: 'column', gap: 4, paddingTop: 6, borderTop: '1px solid color-mix(in srgb, var(--dark-green) 60%, transparent)' }}>
      <FieldName hint={hint} style={small}>{title}</FieldName>
      {children}
    </div>
  );
}
const row: React.CSSProperties = { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' };

/**
 * Step 4: exploding, naturals, matches, cancelling (counting only), a glitch, a named kind's
 * effects (with a named kind only) and the zero-dice rule, each switched on or added, then changed.
 */
function SpecialStep({ definition, edit, roll }: { definition: Definition; edit: (next: Definition) => void; roll: Roll }) {
  const id = roll.id;
  const x = roll.explode;
  const named = [...new Set(roll.dice.map((d) => d.name).filter((n): n is string => !!n))];
  const list = <K extends 'natural' | 'matches' | 'effects'>(key: K, change: Parameters<typeof withRollList<K>>[3]) => edit(withRollList(definition, id, key, change));
  return (
    <>
      <Part title="EXPLODING" hint={HINTS['rolls.explode']}>
        <ToggleSwitch label="A DIE ON ITS FACE ROLLS ANOTHER, ADDED" on={!!x} onChange={() => edit(withRollExplode(definition, id, x ? null : {}))} />
        {x && (
          <>
            <div style={row}>
              <span>ON</span>
              <WholeBox label="Explodes on" value={x.on} placeholder="TOP" onWhole={(n) => edit(withRollExplode(definition, id, { on: n }))} onBlank={() => edit(withRollExplode(definition, id, { on: null }))} />
              <span style={{ opacity: 0.7 }}>(BLANK: THE HIGHEST FACE)</span>
            </div>
            <div style={row}>
              <ToggleSwitch label="ONLY ONCE" on={!!x.once} onChange={() => edit(withRollExplode(definition, id, { once: !x.once }))} />
              <ToggleSwitch label="FIRST DIE ONLY" on={!!x.first} onChange={() => edit(withRollExplode(definition, id, { first: !x.first }))} />
            </div>
            {(roll.read ?? 'sum') === 'sum' && (
              <div style={row}>
                <span>A</span>
                <WholeBox label="Takes one away on" value={x.low} placeholder="—" onWhole={(n) => edit(withRollExplode(definition, id, { low: n }))} onBlank={() => edit(withRollExplode(definition, id, { low: null }))} />
                <span>ROLLS ANOTHER, TAKEN AWAY (CP:R&apos;S 1)</span>
              </div>
            )}
          </>
        )}
      </Part>

      <Part title="NATURALS · WHAT THE DICE SHOW BEFORE ANYTHING IS ADDED" hint={HINTS['rolls.natural']}>
        {(roll.natural ?? []).map((n, i) => (
          <div key={i} style={row}>
            <span>NATURAL</span>
            <WholeBox label={`Natural ${i + 1}: face`} value={n.face} onWhole={(v) => list('natural', { set: i, patch: { face: v } })} />
            <input type="text" aria-label={`Natural ${i + 1}: words`} maxLength={40} value={n.label} style={{ ...field, flex: 1, minWidth: 100 }} onChange={(e) => list('natural', { set: i, patch: { label: e.target.value } })} />
            <select aria-label={`Natural ${i + 1}: critical`} value={n.critical ?? ''} style={field} onChange={(e) => list('natural', { set: i, patch: { critical: (e.target.value || undefined) as 'success' | 'failure' | undefined } })}>
              {CRITICAL.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <button type="button" className="utility-btn" style={xBtn} aria-label={`Remove natural ${i + 1}`} onClick={() => list('natural', { remove: i })}>×</button>
          </div>
        ))}
        <div><button type="button" className="utility-btn" style={btn} disabled={(roll.natural ?? []).length >= 10} onClick={() => list('natural', { add: true })}>+ NATURAL</button></div>
      </Part>

      <Part title="MATCHES · DICE SHOWING THE SAME FACE" hint={HINTS['rolls.matches']}>
        {(roll.matches ?? []).map((m, i) => (
          <div key={i} style={row}>
            <WholeBox label={`Match ${i + 1}: how many`} value={m.count} width={52} onWhole={(v) => list('matches', { set: i, patch: { count: v } })} />
            <span>×</span>
            <WholeBox label={`Match ${i + 1}: face`} value={m.face} placeholder="ANY" width={60} onWhole={(v) => list('matches', { set: i, patch: { face: v } })} onBlank={() => list('matches', { set: i, patch: { face: undefined } })} />
            <span>ADDS</span>
            <WholeBox label={`Match ${i + 1}: adds`} value={m.adds} placeholder="0" width={52} onWhole={(v) => list('matches', { set: i, patch: { adds: v } })} onBlank={() => list('matches', { set: i, patch: { adds: undefined } })} />
            <input type="text" aria-label={`Match ${i + 1}: words`} maxLength={40} value={m.label} style={{ ...field, flex: 1, minWidth: 90 }} onChange={(e) => list('matches', { set: i, patch: { label: e.target.value } })} />
            <select aria-label={`Match ${i + 1}: critical`} value={m.critical ?? ''} style={field} onChange={(e) => list('matches', { set: i, patch: { critical: (e.target.value || undefined) as 'success' | 'failure' | undefined } })}>
              {CRITICAL.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <button type="button" className="utility-btn" style={xBtn} aria-label={`Remove match ${i + 1}`} onClick={() => list('matches', { remove: i })}>×</button>
          </div>
        ))}
        <div><button type="button" className="utility-btn" style={btn} disabled={(roll.matches ?? []).length >= 10} onClick={() => list('matches', { add: true })}>+ MATCH</button></div>
      </Part>

      {roll.read === 'count' && (
        <Part title="CANCELLING" hint={HINTS['rolls.cancel']}>
          <div style={row}>
            <ToggleSwitch label="EACH DIE SHOWING" on={!!roll.cancel} onChange={() => edit(withRollCancel(definition, id, roll.cancel ? null : 1))} />
            {roll.cancel && <WholeBox label="Cancels on" value={roll.cancel.face} width={52} onWhole={(v) => edit(withRollCancel(definition, id, v))} />}
            <span>TAKES A SUCCESS AWAY</span>
          </div>
        </Part>
      )}

      <Part title="GLITCH" hint={HINTS['rolls.glitch']}>
        <ToggleSwitch label="TOO MANY OF ONE FACE IS A GLITCH (SR6)" on={!!roll.glitch} onChange={() => edit(withRollGlitch(definition, id, roll.glitch ? null : {}))} />
        {roll.glitch && (
          <>
            <div style={row}>
              <WholeBox label="Glitch face" value={roll.glitch.face} width={52} onWhole={(v) => edit(withRollGlitch(definition, id, { face: v }))} />
              <span>s ON</span>
              <WholeBox label="Glitch share, percent" value={Math.round(roll.glitch.share * 100)} width={60} onWhole={(v) => edit(withRollGlitch(definition, id, { share: Math.max(1, Math.min(100, v)) / 100 }))} />
              <span>% OF THE DICE OR MORE</span>
            </div>
            <div style={row}>
              <input type="text" aria-label="Glitch words" maxLength={40} value={roll.glitch.label} style={{ ...field, flex: 1, minWidth: 100 }} onChange={(e) => edit(withRollGlitch(definition, id, { label: e.target.value }))} />
              <input type="text" aria-label="Glitch words with no success" maxLength={40} value={roll.glitch.none ?? ''} placeholder="WITH NO SUCCESS: (OPTIONAL)" style={{ ...field, flex: 1, minWidth: 100 }} onChange={(e) => edit(withRollGlitch(definition, id, { none: e.target.value }))} />
            </div>
          </>
        )}
      </Part>

      <Part title="NAMED DICE · THEIR OWN EFFECTS" hint={HINTS['rolls.named']}>
        {!named.length ? <span style={{ opacity: 0.6 }}>NAME A KIND OF DICE IN STEP 1 (HUNGER) TO GIVE IT EFFECTS.</span> : (
          <>
            {(roll.effects ?? []).map((e, i) => (
              <div key={i} style={row}>
                <select aria-label={`Effect ${i + 1}: which dice`} value={e.name} style={field} onChange={(ev) => list('effects', { set: i, patch: { name: ev.target.value } })}>
                  {[...new Set([...named, e.name])].map((n) => <option key={n} value={n}>{n.toUpperCase()}</option>)}
                </select>
                <WholeBox label={`Effect ${i + 1}: face`} value={e.face} width={52} onWhole={(v) => list('effects', { set: i, patch: { face: v } })} />
                <select aria-label={`Effect ${i + 1}: when`} value={e.when} style={field} onChange={(ev) => list('effects', { set: i, patch: { when: ev.target.value as 'critical' | 'success' | 'failure' | 'any' } })}>
                  <option value="critical">ON A CRITICAL</option><option value="success">ON A SUCCESS</option><option value="failure">ON A FAILURE</option><option value="any">ON ANY ROLL</option>
                </select>
                <input type="text" aria-label={`Effect ${i + 1}: words`} maxLength={40} value={e.label} style={{ ...field, flex: 1, minWidth: 90 }} onChange={(ev) => list('effects', { set: i, patch: { label: ev.target.value } })} />
                <button type="button" className="utility-btn" style={xBtn} aria-label={`Remove effect ${i + 1}`} onClick={() => list('effects', { remove: i })}>×</button>
              </div>
            ))}
            <div><button type="button" className="utility-btn" style={btn} disabled={(roll.effects ?? []).length >= 10} onClick={() => list('effects', { add: true })}>+ EFFECT</button></div>
          </>
        )}
      </Part>

      <Part title="NO DICE TO ROLL" hint={HINTS['rolls.zero']}>
        <ToggleSwitch label="ROLL SOME ANYWAY AND KEEP ONE (BLADES), NEVER A CRITICAL" on={!!roll.zero} onChange={() => edit(withRollZero(definition, id, roll.zero ? null : {}))} />
        {roll.zero && (
          <div style={row}>
            <span>ROLL</span>
            <WholeBox label="Dice rolled with none" value={roll.zero.count} width={52} onWhole={(v) => edit(withRollZero(definition, id, { count: Math.max(1, Math.min(10, v)) }))} />
            <span>, KEEP THE</span>
            <select aria-label="Kept with none" value={roll.zero.read} style={field} onChange={(e) => edit(withRollZero(definition, id, { read: e.target.value as 'highest' | 'lowest' }))}>
              <option value="lowest">LOWEST</option><option value="highest">HIGHEST</option>
            </select>
          </div>
        )}
      </Part>
    </>
  );
}

/**
 * Step 5: the changes a player picks before rolling (asked in a chooser by the sheet): each one's
 * words, the dice it adds and which it keeps, what it adds to the total, and what it costs.
 */
function ChangesStep({ definition, edit, roll }: { definition: Definition; edit: (next: Definition) => void; roll: Roll }) {
  const id = roll.id;
  const stats = costables(definition);
  const set = (i: number, patch: ChangePatch) => edit(withRollChange(definition, id, { set: i, patch }));
  const changes = roll.changes ?? [];
  return (
    <>
      {!changes.length && <None text="NONE · ROLLS ON THE FIRST CLICK" />}
      {changes.map((c, i) => (
        <div key={c.id} role="group" aria-label={`Change ${i + 1}`} style={{ display: 'flex', flexDirection: 'column', gap: 4, paddingTop: 6, borderTop: i ? '1px solid color-mix(in srgb, var(--dark-green) 60%, transparent)' : 0 }}>
          <div style={row}>
            <span style={{ color: 'var(--cyan)' }}>◆</span>
            <input type="text" aria-label={`Change ${i + 1}: words`} maxLength={40} value={c.label} style={{ ...field, flex: 1, minWidth: 120 }} onChange={(e) => set(i, { label: e.target.value })} />
            <span style={{ opacity: 0.6, fontSize: 11 }}>{c.id}</span>
            <button type="button" className="utility-btn" style={xBtn} aria-label={`Remove change ${i + 1}`} onClick={() => edit(withRollChange(definition, id, { remove: i }))}>×</button>
          </div>
          <div style={row}>
            <ToggleSwitch label="+ DICE" on={!!c.extra} onChange={() => set(i, { extra: c.extra ? null : { dice: 1 } })} />
            {c.extra && (
              <>
                <WholeBox label={`Change ${i + 1}: extra dice`} value={c.extra.dice} width={52} onWhole={(n) => set(i, { extra: { ...c.extra!, dice: n } })} />
                <select aria-label={`Change ${i + 1}: kept`} value={c.extra.keep ?? ''} style={field} onChange={(e) => set(i, { extra: { dice: c.extra!.dice, ...(e.target.value ? { keep: e.target.value as 'highest' | 'lowest' } : {}) } })}>
                  <option value="">JOINING THE DICE</option>
                  <option value="highest">KEEPING THE HIGHEST (ADVANTAGE)</option>
                  <option value="lowest">KEEPING THE LOWEST (DISADVANTAGE)</option>
                </select>
              </>
            )}
          </div>
          <div style={row}>
            <ToggleSwitch label="+ TO THE TOTAL" on={c.add !== undefined} onChange={() => set(i, { add: c.add !== undefined ? null : '1' })} />
            {c.add !== undefined && (
              <input type="text" aria-label={`Change ${i + 1}: adds`} maxLength={1000} value={c.add} style={{ ...field, flex: 1, minWidth: 100 }} onChange={(e) => set(i, { add: e.target.value })} />
            )}
          </div>
          <div style={row}>
            <ToggleSwitch label="COSTS" on={!!c.cost} disabled={!stats.length && !c.cost} onChange={() => set(i, { cost: c.cost ? null : { from: stats[0].id, amount: 1 } })} />
            <HelpHint text={HINTS['rolls.cost']} />
            {c.cost && (
              <>
                <select aria-label={`Change ${i + 1}: which way`} value={c.cost.adds ? 'adds' : 'takes'} style={field} onChange={(e) => set(i, { cost: { from: c.cost!.from, amount: c.cost!.amount, ...(e.target.value === 'adds' ? { adds: true } : {}) } })}>
                  <option value="takes">TAKES</option><option value="adds">ADDS</option>
                </select>
                <WholeBox label={`Change ${i + 1}: costs how many`} value={c.cost.amount} width={52} onWhole={(n) => set(i, { cost: { ...c.cost!, amount: n } })} />
                <select aria-label={`Change ${i + 1}: costs what`} value={c.cost.from} style={field} onChange={(e) => set(i, { cost: { ...c.cost!, from: e.target.value } })}>
                  {[...stats, ...(stats.some((st) => st.id === c.cost!.from) ? [] : [{ id: c.cost.from, label: c.cost.from.toUpperCase() }])].map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
                </select>
                <span style={{ opacity: 0.7, fontSize: 11 }}>{c.cost.adds ? 'ADDED TO IT WHEN ROLLED, NEVER PAST ITS HIGHEST (BLADES\' STRESS)' : 'TAKEN FROM IT WHEN ROLLED, NEVER BELOW 0 (A FATE POINT)'}</span>
              </>
            )}
            {!stats.length && !c.cost && <span style={{ opacity: 0.6, fontSize: 11 }}>A COST IS TAKEN FROM A STAT: ADD ONE ON STATS (STRESS)</span>}
          </div>
        </div>
      ))}
      <div><button type="button" className="utility-btn" style={btn} disabled={changes.length >= 10} onClick={() => edit(withRollChange(definition, id, { add: true }))}>+ CHANGE</button></div>
    </>
  );
}

/** The roll picked: its name, its preset, its five steps, ROLLED BY and REMOVE. */
export function RollEditor({ definition, edit, roll, onRemoved, api }: Props & { roll: Roll; onRemoved: () => void }) {
  const [replacing, setReplacing] = useState<string | null>(null);
  const choices = rollables(definition);
  const by = new Set(roll.by ?? []);
  const kinds: [string, 'group' | 'stat' | 'formula'][] = [['STATS GROUPS', 'group'], ['STATS', 'stat'], ['FORMULAS', 'formula']];
  return (
    <div data-testid={`roll-${roll.id}`} style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <input type="text" aria-label="Roll name" maxLength={40} value={roll.label ?? ''} placeholder={roll.id} style={{ ...field, flex: 1, minWidth: 160 }}
          onChange={(e) => edit(withRollLabel(definition, roll.id, e.target.value))} />
        <span style={{ opacity: 0.6, fontSize: 11 }}>{roll.id}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        <FieldName hint={HINTS['rolls.preset']} style={small}>START FROM A PRESET · THEN CHANGE ANYTHING</FieldName>
        <div role="group" aria-label="Presets" style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {PRESET_KEYS.map((k) => <button key={k} type="button" className="utility-btn" style={btn} onClick={() => setReplacing(k)}>{PRESETS[k].label.toUpperCase()}</button>)}
        </div>
        {replacing && (
          <div role="alertdialog" aria-label="Replace the five steps?" style={{ border: '1px solid var(--warning)', padding: '6px 10px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 12 }}>
            <span style={{ flex: 1, minWidth: 0 }}>Replace {(roll.label || roll.id).toUpperCase()}&apos;s five steps with {PRESETS[replacing].label.toUpperCase()}? Its name, ROLLED BY and what it moves stay.</span>
            <button type="button" className="utility-btn" style={btn} onClick={() => { edit(withRollPreset(definition, roll.id, replacing)); setReplacing(null); }}>REPLACE</button>
            <button type="button" className="utility-btn" style={btn} onClick={() => setReplacing(null)}>KEEP</button>
          </div>
        )}
      </div>
      <Step n={1} hint={HINTS['rolls.dice']} title="DICE"><DiceStep definition={definition} edit={edit} roll={roll} /></Step>
      <Step n={2} hint={HINTS['rolls.read']} title="READ THE DICE"><ReadStep definition={definition} edit={edit} roll={roll} /></Step>
      <Step n={3} hint={HINTS['rolls.compare']} title="ADD AND COMPARE"><CompareStep definition={definition} edit={edit} roll={roll} api={api} /></Step>
      <Step n={4} hint={HINTS['rolls.special']} title="SPECIAL RESULTS"><SpecialStep definition={definition} edit={edit} roll={roll} /></Step>
      <Step n={5} hint={HINTS['rolls.changes']} title="CHANGE A ROLL" note="ASKED BEFORE ROLLING"><ChangesStep definition={definition} edit={edit} roll={roll} /></Step>
      <Step n={6} hint={HINTS['rolls.after']} title="AFTER THE ROLL" note="WHAT IT MOVES"><AfterRollStep definition={definition} edit={edit} roll={roll} /></Step>
      <section aria-label="Rolled by" style={{ border: '1px solid var(--dark-green)', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 10, letterSpacing: 2, color: 'var(--green)' }}>
          <span style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>ROLLED BY<HelpHint text={HINTS['rolls.rolledBy']} /></span><span style={{ color: 'var(--cyan)', letterSpacing: 1 }}>EACH GETS A DIE BUTTON ON THE SHEET</span>
        </div>
        {kinds.map(([title, kind]) => {
          const these = choices.filter((c) => c.kind === kind);
          return these.length > 0 && (
            <div key={kind} style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
              <span style={{ ...small, width: '100%' }}>{title}</span>
              {these.map((c) => (
                <button key={c.id} type="button" aria-pressed={by.has(c.id)} onClick={() => edit(withRolledBy(definition, roll.id, c.id, !by.has(c.id)))}
                  style={{ background: by.has(c.id) ? 'var(--green)' : 'none', color: by.has(c.id) ? 'var(--black)' : 'var(--green)', border: '1px solid var(--dark-green)', fontFamily: 'monospace', fontSize: 11, padding: '2px 8px', cursor: 'pointer' }}>
                  {c.label}
                </button>
              ))}
            </div>
          );
        })}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 8px', alignItems: 'center' }}>
          <button type="button" role="checkbox" aria-checked={roll.hits === true} onClick={() => edit(withRollHits(definition, roll.id, roll.hits !== true))}
            style={{ background: roll.hits ? 'var(--green)' : 'none', color: roll.hits ? 'var(--black)' : 'var(--green)', border: '1px solid var(--dark-green)', fontFamily: 'monospace', fontSize: 11, padding: '2px 8px', cursor: 'pointer' }}>
            {roll.hits ? '✓ ' : ''}HIT, ON EVERY WEAPON AND SPELL
          </button>
          <HelpHint text={HINTS['rolls.hits']} />
          {roll.hits && !roll.changes?.length && <span style={{ ...why, fontSize: 11, color: 'var(--warning)' }}>It has no changes to offer yet: add them in step 5.</span>}
        </div>
        {!choices.length && <None text="NO STATS OR FORMULAS YET: ADD THEM ON STATS AND FORMULAS" />}
        <span style={{ ...why, fontSize: 11 }}>In the roll, @this is what is rolled and @this_mod its modifier; a skill&apos;s @tie and @tie_mod are its ability&apos;s. A modifier is a formula reading that stat alone: through a table, or named after it, as str_mod is for str.</span>
      </section>
      <div><button type="button" className="utility-btn" style={btn} onClick={() => { edit(withoutRoll(definition, roll.id)); onRemoved(); }}>REMOVE ROLL</button></div>
    </div>
  );
}

/** A condition's − or + in TEST ROLL (8d3c): one box with its number between, dimmed at its end as well as off. */
const stepButton = (off: boolean): React.CSSProperties => ({
  background: 'none', border: 0, color: 'var(--warning)', fontFamily: 'monospace', fontSize: 15, lineHeight: 1, width: 24, padding: '3px 0',
  cursor: off ? 'default' : 'pointer', opacity: off ? 0.35 : 1,
});

/**
 * TEST ROLL: the roll made by the server's engine for the sample character, for a field it is rolled
 * by, with changes picked, and under the conditions that change every roll (6b3b; the mockup's HURT).
 */
export function TestRoll({ definition, api, roll }: { definition: Definition; api?: ReturnType<typeof systemsApi>; roll: Roll }) {
  const fields = fieldsRolledBy(definition, roll);
  const names = new Map(rollables(definition).map((c) => [c.id, c.label]));
  const conditions = onAllRolls(definition);
  const [pickedField, setField] = useState<string>('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [under, setUnder] = useState<string[]>([]);
  // A condition's number to try it at (8d3c), by id: its PUT ON AT until changed.
  const [values, setValues] = useState<Record<string, number>>({});
  const valueOf = (c: (typeof conditions)[number]) => (c.number ? values[c.id] ?? c.number.start : undefined);
  const [shown, setShown] = useState<{ tested?: TestedRoll; error?: string; busy?: boolean }>({});
  const fieldNow = fields.includes(pickedField) ? pickedField : fields[0] ?? '';
  const run = async () => {
    if (!api) return;
    setShown({ busy: true });
    const r = await api.testRoll(definition, roll.id, fieldNow || null, chosen.filter((c) => (roll.changes ?? []).some((x) => x.id === c)),
      conditions.filter((c) => under.includes(c.id)).map((c) => (c.number ? { id: c.id, value: valueOf(c)! } : c.id)));
    setShown(r.ok ? { tested: r.value } : { error: r.error });
  };
  const res = shown.tested?.result;
  const outcome = res ? (res.band?.toUpperCase() ?? (res.success === true ? 'SUCCESS' : res.success === false ? 'FAILURE' : `= ${res.total}`)) : null;
  const tone = !res ? '' : res.critical === 'success' ? 'var(--warning)' : res.critical === 'failure' || res.success === false ? 'var(--danger)' : 'var(--green)';
  return (
    <aside aria-label="Test roll" data-testid="test-roll" style={{ border: '1px solid var(--dark-green)', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0, fontSize: 12 }}>
      <FieldName hint={HINTS['rolls.test']} style={{ ...small, color: 'var(--cyan)' }}>TEST ROLL · ON THE SAMPLE</FieldName>
      {fields.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <FieldName hint={HINTS['rolls.testFor']} style={small}>FOR</FieldName>
          <select aria-label="Roll it for" value={fieldNow} style={{ ...field, width: '100%' }} onChange={(e) => setField(e.target.value)}>
            {fields.map((f) => <option key={f} value={f}>{names.get(f) ?? f}</option>)}
          </select>
        </div>
      ) : <span style={{ ...why, fontSize: 11 }}>Rolled by nothing yet, so @this reads 0.</span>}
      {(roll.changes ?? []).length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {(roll.changes ?? []).map((c) => {
            const on = chosen.includes(c.id);
            return <ToggleSwitch key={c.id} label={c.label.toUpperCase()} on={on} onChange={() => setChosen(on ? chosen.filter((x) => x !== c.id) : [...chosen, c.id])} />;
          })}
        </div>
      )}
      {conditions.length > 0 && (
        <div role="group" aria-label="Conditions on the sample" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {conditions.map((c) => {
            const on = under.includes(c.id);
            const toggle = <ToggleSwitch key={c.id} label={allRollsWords(c, valueOf(c))} on={on} color="var(--warning)" onChange={() => setUnder(on ? under.filter((x) => x !== c.id) : [...under, c.id])} />;
            if (!c.number) return toggle;
            // Its number (8d3c): − and +, off at 1 and at the most (the server keeps it within them too).
            const n = valueOf(c)!;
            const step = (by: number) => setValues({ ...values, [c.id]: n + by });
            return (
              <span key={c.id} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                {toggle}
                <span role="group" aria-label={`${c.short}: its number`} style={{ display: 'inline-flex', alignItems: 'center', border: '1px solid var(--warning)' }}>
                  <button type="button" style={stepButton(n <= 1)} aria-label={`Lower ${c.short}`} disabled={n <= 1} onClick={() => step(-1)}>−</button>
                  <b aria-hidden style={{ minWidth: '1.6em', textAlign: 'center', fontSize: 12, color: 'var(--warning)' }}>{n}</b>
                  <button type="button" style={stepButton(n >= c.number.most)} aria-label={`Raise ${c.short}`} disabled={n >= c.number.most} onClick={() => step(1)}>+</button>
                </span>
              </span>
            );
          })}
        </div>
      )}
      <div><button type="button" className="utility-btn" style={btn} disabled={!api || shown.busy} onClick={run}>TEST ROLL ▸</button></div>
      {res && (
        <>
          <div data-testid="test-dice" style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {res.groups.flatMap((g, gi) => g.faces.map((f, fi) => {
              // A system's own die shows the face it landed on, its symbols' looks too (6c3).
              const ownDie = g.die !== undefined ? dieList(definition).find((d) => d.id === g.die) : undefined;
              const face = ownDie && f.face !== undefined && ownDie.faces[f.face]
                ? <FaceShown die={ownDie} face={ownDie.faces[f.face]} symbols={symbolList(definition)} size={13} />
                : g.sides === 'F' ? (f.value > 0 ? '+' : f.value < 0 ? '−' : ' ') : `${f.minus ? '−' : ''}${f.value}`;
              const color = g.name ? 'var(--danger)' : 'var(--green)';
              return (
                <span key={`${gi}-${fi}`} title={`${g.name ?? (g.sides === 'F' ? 'dF' : `d${g.sides}`)}${f.kept ? '' : ', not counted'}${f.extra ? ', exploded' : ''}`}
                  style={{ minWidth: 30, height: 30, padding: '0 3px', boxSizing: 'border-box', display: 'grid', placeItems: 'center', fontWeight: 'bold', border: `2px solid ${color}`, background: f.kept ? color : 'none', color: f.kept ? 'var(--black)' : color, opacity: f.kept ? 1 : 0.45 }}>
                  {face}
                </span>
              );
            }))}
          </div>
          <span data-testid="test-working" style={{ wordBreak: 'break-word' }}>{shown.tested!.historyText.replace(/^.*?\[/, '[')}</span>
          <b data-testid="test-outcome" style={{ fontSize: 16, letterSpacing: 2, color: tone }}>{outcome}</b>
          {res.costs.length > 0 && <span style={{ ...why, fontSize: 11 }}>At the table this {res.costs.map((c) => `${c.adds ? 'adds' : 'costs'} ${c.amount} ${c.from.toUpperCase()}`).join(' and ')}.</span>}
        </>
      )}
      {shown.error && <span role="alert" style={{ color: 'var(--danger)', fontSize: 11 }}>{shown.error}</span>}
      <span style={{ ...why, fontSize: 11 }}>Never reaches the game or the log. The table rolls with the same engine, on the server.</span>
    </aside>
  );
}

/** The system's own setting (6c4h), at the top of the tab: every roll follows it unless it picks its own. */
function SystemSeen({ definition, edit, onHelp }: Props) {
  const seen = systemSeen(definition);
  return (
    <section aria-label="Players see a roll's target" style={{ display: 'flex', flexDirection: 'column', gap: 6, border: '1px solid var(--dark-green)', padding: '8px 10px', maxWidth: 640 }}>
      <FieldName hint={HINTS['rolls.seen']} style={small}>PLAYERS SEE A ROLL&apos;S TARGET</FieldName>
      <div role="group" aria-label="Every roll: players see" style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
        {SEEN_LEVELS.map((l) => <button key={l.id} type="button" aria-pressed={seen === l.id} onClick={() => edit(withSystemSeen(definition, l.id))} style={choice(seen === l.id)}>{l.label}</button>)}
        {onHelp && <button type="button" className="utility-btn" style={{ ...btn, marginLeft: 6 }} onClick={() => onHelp('target')}>HOW PLAYERS SEE IT</button>}
      </div>
      <span style={{ ...why, fontSize: 11 }}>{seenLine(seen)}</span>
      <SeenPreview seen={seen} />
    </section>
  );
}

export function RollsTab({ definition, edit, api, onHelp }: Props) {
  const rolls = rollList(definition);
  const [picked, setPicked] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const roll = rolls.find((r) => r.id === picked) ?? rolls[0];
  const add = (preset: string) => {
    const r = withNewRoll(definition, preset);
    if (!r) return;
    edit(r.definition);
    setPicked(r.id);
    setAdding(false);
  };
  return (
    // textAlign: the page around the builder centres text; the tab reads from the left, as FORMS does.
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, textAlign: 'left' }}>
      <p style={{ ...why, margin: 0, maxWidth: '72ch' }}>
        The system&apos;s own rolls: the dice, how they are read, what is added, and what the result means. Give each the stats it is rolled by and players get a die button by them on the sheet.
      </p>
      <SystemSeen definition={definition} edit={edit} onHelp={onHelp} />
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(150px, 200px) minmax(0, 1fr) minmax(200px, 280px)', gap: 14, alignItems: 'start' }}>
        <nav aria-label="Rolls" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {rolls.map((r) => (
            <button key={r.id} type="button" aria-current={r.id === roll?.id && !adding} onClick={() => { setPicked(r.id); setAdding(false); }}
              style={{ textAlign: 'left', background: r.id === roll?.id && !adding ? 'color-mix(in srgb, var(--green) 8%, transparent)' : 'none', border: `1px solid ${r.id === roll?.id && !adding ? 'var(--green)' : 'transparent'}`, color: 'var(--green)', fontFamily: 'monospace', fontSize: 12, padding: '5px 8px', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span>{(r.label || r.id).toUpperCase()}</span>
              <span style={{ fontSize: 10, opacity: 0.6 }}>{stepsOf(r, definition).dice.join(' + ')}</span>
            </button>
          ))}
          <div><button type="button" className="utility-btn" style={btn} onClick={() => setAdding(true)}>+ ROLL</button></div>
        </nav>
        {adding || !roll ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <FieldName hint={HINTS['rolls.preset']} style={small}>A NEW ROLL · START FROM A PRESET, THEN CHANGE ANYTHING</FieldName>
            <div role="group" aria-label="New roll from a preset" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {PRESET_KEYS.map((k) => <button key={k} type="button" className="utility-btn" style={btn} onClick={() => add(k)}>{PRESETS[k].label.toUpperCase()}</button>)}
            </div>
            {!roll && <span style={{ ...why, fontSize: 11 }}>No rolls yet. A system without any rolls has no die buttons on its sheet.</span>}
            {roll && <div><button type="button" className="utility-btn" style={btn} onClick={() => setAdding(false)}>CANCEL</button></div>}
          </div>
        ) : (
          <RollEditor key={`edit:${roll.id}`} definition={definition} edit={edit} roll={roll} api={api} onRemoved={() => setPicked(null)} />
        )}
        {roll && !adding ? <TestRoll key={`test:${roll.id}`} definition={definition} api={api} roll={roll} /> : <span />}
      </div>
    </div>
  );
}
