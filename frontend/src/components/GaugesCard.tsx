import React, { useState } from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import * as G from '../sheets/gauges';
import { wholeTyped } from '../sheets/dying';
import { useFormulaBox } from '../hooks/useFormulaBox';
import { HINTS } from '../sheets/builderHelp';
import { FieldName } from './HelpHint';
import { ToggleSwitch } from './ToggleSwitch';

// The RULE LIBRARY's STRESS, SANITY AND THE LIKE card (approved mockup docs/mockups/stress.html, 2026-12-23, every recommended answer): up to three
// numbers a game gives each character that build up or wear down, each from a preset and then changed as the GM likes: what it is called,
// which way it goes, its most, what happens AT THESE POINTS, what A REST GIVES BACK, and whether NPCS HAVE IT TOO. What it reads and
// writes is sheets/gauges.ts; every change goes through the builder's `edit`.

interface Props { definition: Definition; edit: (next: Definition) => void; api?: ReturnType<typeof systemsApi> }

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const why: React.CSSProperties = { fontSize: 12, lineHeight: 1.45, opacity: 0.85, margin: 0 };
const note: React.CSSProperties = { ...why, fontSize: 11 };
const input: React.CSSProperties = {
  background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', fontFamily: 'monospace', fontSize: 12, padding: '4px 6px', minWidth: 0, boxSizing: 'border-box',
};
const row: React.CSSProperties = { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', minWidth: 0 };
const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: '160px minmax(0, 1fr)', gap: '10px 12px', alignItems: 'center' };
const btn: React.CSSProperties = { fontFamily: 'monospace', fontSize: 11, letterSpacing: 1, padding: '4px 9px' };
const pressed = (on: boolean): React.CSSProperties => ({ background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : 'var(--green)' });
// A line down its side and no padding above, so its first box is level with AT THESE POINTS beside it.
const point: React.CSSProperties = { borderLeft: '2px solid var(--dark-green)', padding: '0 0 4px 10px', display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 };

/** Two buttons, one pressed. */
function Segs<T extends string>({ name, of, value, onPick }: { name: string; of: readonly { id: T; label: string }[]; value: T; onPick: (id: T) => void }) {
  return (
    <span role="group" aria-label={name} style={{ display: 'inline-flex', flexWrap: 'wrap', border: '1px solid var(--green)', justifySelf: 'start' }}>
      {of.map((o) => <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onPick(o.id)}
        style={{ ...pressed(value === o.id), border: 0, fontFamily: 'monospace', fontSize: 11, padding: '3px 10px', cursor: 'pointer' }}>{o.label}</button>)}
    </span>
  );
}

/** One thing ticked or not. */
function Tick({ on, onTick, children }: { on: boolean; onTick: (on: boolean) => void; children: React.ReactNode }) {
  return <button type="button" aria-pressed={on} onClick={() => onTick(!on)} style={{ ...btn, ...pressed(on), border: '1px solid var(--green)', cursor: 'pointer' }}>{children}</button>;
}

/** The number a point is at: what is typed shown as typed, written once it is a whole number in its range. */
function AtBox({ label, value, least, onChange }: { label: string; value: number; least: number; onChange: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input aria-label={label} type="text" inputMode="numeric" value={draft ?? String(value)} style={{ ...input, width: '5em' }} onBlur={() => setDraft(null)}
      onChange={(e) => { setDraft(e.target.value); if (/^\s*\d+\s*$/.test(e.target.value)) onChange(wholeTyped(e.target.value, least, G.LIMITS.most, value)); }} />
  );
}

/** One of AT THESE POINTS: when, then what it does. */
function PointRow({ definition, edit, gauge, at }: Omit<Props, 'api'> & { gauge: G.Gauge; at: number }) {
  const p = gauge.points[at];
  const name = `Point ${at + 1}`;
  const set = (patch: Partial<G.Point>) => edit(G.withPoint(definition, gauge.id, at, patch));
  const picks = G.putChoices(definition, p);
  return (
    <div role="group" aria-label={name} style={point}>
      <span style={row}>
        <span style={note}>WHEN IT</span>
        <Segs name={`${name} when it`} of={G.WHENS} value={p.when} onPick={(when) => set({ when })} />
        <AtBox label={`${name} at`} value={p.at} least={G.leastAt(gauge, p)} onChange={(n) => set({ at: n })} />
        {p.when === 'changes' && <span style={note}>or more at once, for the worse</span>}
        <button type="button" className="utility-btn" aria-label={`Take off point ${at + 1}`} style={{ ...btn, marginLeft: 'auto' }} onClick={() => edit(G.withoutPoint(definition, gauge.id, at))}>✕</button>
      </span>
      <span style={row}>
        <label style={{ ...row, gap: 6 }}><span style={note}>PUT ON</span>
          <select aria-label={`${name} puts on`} value={p.put ?? ''} style={{ ...input, maxWidth: '100%' }} onChange={(e) => set({ put: e.target.value || undefined })}>
            <option value="">— nothing</option>
            {picks.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        <label style={{ ...row, gap: 6, flex: '1 1 220px', flexWrap: 'nowrap' }}><span style={note}>SAY</span>
          <input type="text" aria-label={`${name} says`} value={p.say} maxLength={G.LIMITS.say} placeholder="nothing" style={{ ...input, flex: 1 }} onChange={(e) => set({ say: e.target.value })} />
        </label>
      </span>
      <span style={row}>
        {p.when === 'reaches' && p.put && <Tick on={p.off} onTick={(off) => set({ off })}>COMES OFF WHEN IT GOES BACK</Tick>}
        <Tick on={p.again} onTick={(again) => set({ again })}>THEN START OVER AT {gauge.way === 'down' ? 'THE MOST' : '0'}</Tick>
        {G.doesNothing(p) && <span role="status" style={{ ...note, color: 'var(--warning)' }}>Does nothing yet: pick a condition or write what to say.</span>}
      </span>
    </div>
  );
}

/** One of A REST GIVES BACK: which rest, and how much. */
function GivenRow({ definition, edit, api, gauge, at }: Props & { gauge: G.Gauge; at: number }) {
  const r = gauge.rests[at];
  const by = useFormulaBox({
    definition, api, kind: 'refill', value: r.by, label: `Rest ${at + 1} gives back`, inputStyle: input, maxLength: G.LIMITS.text,
    placeholder: 'all of it', onChange: (typed) => edit(G.withGiven(definition, gauge.id, at, { by: typed })),
  });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
      <span style={row}>
        <select aria-label={`Rest ${at + 1}`} value={r.rest} style={input} onChange={(e) => edit(G.withGiven(definition, gauge.id, at, { rest: e.target.value }))}>
          {G.restsFor(definition, gauge, r.rest).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
        <span style={note}>BY</span>
        <span style={{ width: '12em', minWidth: 0 }}>{by.field}</span>
        <button type="button" className="utility-btn" aria-label={`Take off rest ${at + 1}`} style={btn} onClick={() => edit(G.withoutGiven(definition, gauge.id, at))}>✕</button>
      </span>
      {r.by.trim() ? by.help : <span style={note}>blank: all of it, {gauge.way === 'down' ? 'back to the most' : 'down to 0'}</span>}
    </div>
  );
}

/** One of the game's: its presets, then everything they fill in. */
function OneGauge({ definition, edit, api, gauge, at }: Props & { gauge: G.Gauge; at: number }) {
  const called = (gauge.name.trim() || gauge.id).toUpperCase();
  const preset = G.gaugePresetNow(definition, gauge);
  const better = G.betterId(definition, gauge);
  const set = (patch: Partial<Omit<G.Gauge, 'id'>>) => edit(G.withGauge(definition, gauge.id, patch));
  const most = useFormulaBox({
    definition, api, kind: 'formula', value: gauge.most, label: `The most ${called}`, id: `gauge-most-${at}`, inputStyle: input, maxLength: G.LIMITS.text,
    placeholder: '10, @willpower * 5', onChange: (typed) => set({ most: typed }),
  });
  return (
    <section aria-label={called} style={{ borderTop: '1px dashed var(--dark-green)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={row}>
        <FieldName hint={HINTS['library.gaugePresets']} style={small}>PRESETS</FieldName>
        <span role="group" aria-label={`${called} presets`} style={row}>
          {G.PRESETS.map((p) => (
            <button key={p.id} type="button" className="utility-btn" aria-pressed={preset === p.id} style={{ ...btn, ...pressed(preset === p.id) }}
              onClick={() => edit(G.withGaugePreset(definition, gauge.id, p.id))}>{p.label}</button>
          ))}
        </span>
        <button type="button" className="utility-btn" aria-label={`Delete ${called}`} style={{ ...btn, marginLeft: 'auto' }} onClick={() => edit(G.withoutGauge(definition, gauge.id))}>✕ DELETE</button>
      </div>
      <div style={grid}>
        <FieldName beside htmlFor={`gauge-name-${at}`} hint={HINTS['library.gaugeName']} style={small}>CALLED</FieldName>
        <span style={row}>
          <input id={`gauge-name-${at}`} type="text" maxLength={G.LIMITS.name} value={gauge.name} placeholder="STRESS" style={{ ...input, width: '14em', maxWidth: '100%' }}
            aria-invalid={!gauge.name.trim() ? true : undefined} onChange={(e) => set({ name: e.target.value })} />
          <span style={note}>formulas read it as @{gauge.id}</span>
          {better && <button type="button" className="utility-btn" style={btn} onClick={() => edit(G.withBetterId(definition, gauge.id))}>READ IT AS @{better}</button>}
        </span>
        <FieldName beside hint={HINTS['library.gaugeWay']} style={small}>IT GOES</FieldName>
        <Segs name={`${called} goes`} of={G.WAYS} value={gauge.way} onPick={(way) => set({ way })} />
        <FieldName beside htmlFor={`gauge-most-${at}`} hint={HINTS['library.gaugeMost']} style={small}>THE MOST</FieldName>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
          <span style={{ width: '22em', maxWidth: '100%', minWidth: 0 }}>{most.field}</span>
          {most.help}
        </span>
        <FieldName beside hint={HINTS['library.gaugePoints']} style={small}>AT THESE POINTS</FieldName>
        <span role="group" aria-label={`${called} points`} style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
          {gauge.points.map((_, i) => <PointRow key={i} definition={definition} edit={edit} gauge={gauge} at={i} />)}
          <span><button type="button" className="utility-btn" style={{ ...btn, borderStyle: 'dashed' }} disabled={gauge.points.length >= G.LIMITS.points}
            onClick={() => edit(G.withNewPoint(definition, gauge.id))}>+ POINT</button></span>
        </span>
        <FieldName beside hint={HINTS['library.gaugeRests']} style={small}>A REST GIVES BACK</FieldName>
        <span role="group" aria-label={`${called} given back`} style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
          {gauge.rests.map((r, i) => <GivenRow key={r.rest} definition={definition} edit={edit} api={api} gauge={gauge} at={i} />)}
          <span><button type="button" className="utility-btn" style={{ ...btn, borderStyle: 'dashed' }} disabled={gauge.rests.length >= G.LIMITS.rests || !G.restsFor(definition, gauge).length}
            onClick={() => edit(G.withNewGiven(definition, gauge.id))}>+ REST</button></span>
        </span>
        <FieldName beside hint={HINTS['library.gaugeNpcs']} style={small}>NPCS</FieldName>
        <span style={row}>
          <Tick on={gauge.npcs} onTick={(npcs) => set({ npcs })}>NPCS HAVE IT TOO</Tick>
          <span style={note}>{gauge.npcs ? 'on every NPC\'s sheet as well' : 'players\' characters alone'}</span>
        </span>
      </div>
    </section>
  );
}

export function GaugesCard({ definition, edit, api }: Props) {
  const on = G.gaugesOn(definition);
  const gauges = G.gaugeList(definition);
  return (
    <section aria-label="Stress, sanity and the like" style={{ border: '1px solid var(--dark-green)', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 1000 }}>
      <div style={{ ...row, justifyContent: 'space-between' }}>
        <h3 style={{ ...small, margin: 0, color: 'var(--green)', opacity: 1, fontSize: 12 }}>STRESS, SANITY AND THE LIKE</h3>
        <span style={row}>
          <ToggleSwitch on={on} name="Stress, sanity and the like" onChange={(next) => edit(G.withGaugesOn(definition, next))} />
          <span style={{ ...small, opacity: 1 }}>{on ? 'ON' : 'OFF'}</span>
        </span>
      </div>
      <p style={why}>A number that builds up or wears down, with something happening at the points you set. PRESETS fill it in, conditions and all; every box is still yours to change.</p>
      {on && <>
        {gauges.map((g, i) => <OneGauge key={i} definition={definition} edit={edit} api={api} gauge={g} at={i} />)}
        <div style={{ ...row, borderTop: '1px dashed var(--dark-green)', paddingTop: 10 }}>
          <button type="button" className="utility-btn" style={{ ...btn, borderStyle: 'dashed' }} disabled={gauges.length >= G.LIMITS.gauges} onClick={() => edit(G.withNewGauge(definition))}>+ ADD ANOTHER</button>
          <span style={note}>up to three, for a game with both stress and corruption</span>
        </div>
      </>}
    </section>
  );
}
