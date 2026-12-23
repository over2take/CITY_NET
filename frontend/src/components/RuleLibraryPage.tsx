import React, { useState } from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import {
  dyingOn, dyingOf, withDyingOn, withPreset, presetNow, withDying, withSave, withNpcs, wholeTyped, withNaturalAdded, withNatural, withoutNatural,
  asks, startsWhen, LIMITS, WAYS, HURTS, NATURAL_THENS, PRESETS, type NaturalThen,
  helperFields, stabilizeConditions, stabilizeOf, withStabilizePart, STABILIZE_THENS, meansOf, withMeans, STABLE_SAID, DEAD_SAID,
} from '../sheets/dying';
import * as L from '../sheets/luck';
import * as S from '../sheets/sharedSlots';
import * as A from '../sheets/actionKinds';
import * as M from '../sheets/moves';
import { TakesPicker } from './TakesPicker';
import { WordsBox } from './WordsBox';
import { GaugesCard } from './GaugesCard';
import { levelWord } from '../sheets/casting';
import { useFormulaBox } from '../hooks/useFormulaBox';
import { HINTS } from '../sheets/builderHelp';
import { ColumnHead, FieldName, HelpHint } from './HelpHint';
import { ToggleSwitch } from './ToggleSwitch';
import { kindCountExamples } from '../sheets/kindExamples';

// The builder's RULE LIBRARY page (8c2; approved mockup docs/mockups/rule-library.html, 2026-11-26, every recommended answer):
// rules the app already knows, a card each, for the GM to switch on and fill in, never wire. Its first, WHEN HEALTH RUNS OUT:
// death saves in one of four ways, picked from a preset named after a game and then changed as the GM likes. The card's switch
// is the PARTS row DEATH SAVES'. STABILIZE (8c4b1): what someone else rolls to bring them back, under its own line. LUCK (8c5b):
// points spent on a roll before it is thrown, its switch the PARTS row LUCK's (sheets/luck.ts). SHARED SPELL SLOTS (2026-12-16): one set of
// slots for a character's casting classes (sheets/sharedSlots.ts). KINDS OF ACTION (2026-12-16): what doing things takes of a turn
// (sheets/actionKinds.ts). STRESS, SANITY AND THE LIKE (2026-12-23) is components/GaugesCard.tsx. MOVES: what anyone can do without a weapon or a spell, in words (sheets/moves.ts). What it reads and writes is sheets/dying.ts; every
// change goes through the builder's `edit`.

interface Props {
  definition: Definition;
  edit: (next: Definition) => void;
  /** For the formula boxes' live reading; without it they are plain text boxes. */
  api?: ReturnType<typeof systemsApi>;
}

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const why: React.CSSProperties = { fontSize: 12, lineHeight: 1.45, opacity: 0.85, margin: 0 };
const input: React.CSSProperties = {
  background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', fontFamily: 'monospace', fontSize: 12, padding: '4px 6px', minWidth: 0, boxSizing: 'border-box',
};
const row: React.CSSProperties = { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', minWidth: 0 };
const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: '160px minmax(0, 1fr)', gap: '10px 12px', alignItems: 'center' };
const seg = (on: boolean): React.CSSProperties => ({
  background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : 'var(--green)', border: 0, fontFamily: 'monospace', fontSize: 11, padding: '3px 10px', cursor: 'pointer',
});
const segs: React.CSSProperties = { display: 'inline-flex', flexWrap: 'wrap', border: '1px solid var(--green)', justifySelf: 'start', alignSelf: 'flex-start' };
const btn: React.CSSProperties = { fontFamily: 'monospace', fontSize: 11, letterSpacing: 1, padding: '4px 9px' };
const num: React.CSSProperties = { ...input, width: '5em' };

/**
 * A whole number's box: what is typed shown as typed while it is being written (a box cleared to type 4 holds nothing, not the
 * old number), written once it is a whole number, held to its range; back to the number when left.
 */
function NumberBox({ id, label, value, lo, hi, onChange }: { id?: string; label?: string; value: number; lo: number; hi: number; onChange: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input id={id} aria-label={label} type="text" inputMode="numeric" value={draft ?? String(value)} style={num}
      onChange={(e) => {
        setDraft(e.target.value);
        if (/^\s*-?\d+\s*$/.test(e.target.value)) onChange(wholeTyped(e.target.value, lo, hi, value));
      }}
      onBlur={() => setDraft(null)} />
  );
}

/** A group of buttons, one pressed. */
function Segs<T extends string>({ name, of, value, onPick }: { name: string; of: readonly { id: T; label: string }[]; value: T; onPick: (id: T) => void }) {
  return (
    <span role="group" aria-label={name} style={segs}>
      {of.map((o) => <button key={o.id} type="button" aria-pressed={value === o.id} style={seg(value === o.id)} onClick={() => onPick(o.id)}>{o.label}</button>)}
    </span>
  );
}

/** WHEN HEALTH RUNS OUT: its switch, its presets, and the rule's numbers once it is on. */
function DyingCard({ definition, edit, api }: Props) {
  const on = dyingOn(definition);
  const d = dyingOf(definition);
  const preset = presetNow(definition);
  const shows = asks(d.way);
  const dice = useFormulaBox({
    definition, api, kind: 'refill', value: d.save.dice, label: 'The save\'s dice', id: 'dying-dice', inputStyle: input, maxLength: LIMITS.text,
    placeholder: '1d20', onChange: (text) => edit(withSave(definition, { dice: text })),
  });
  const target = useFormulaBox({
    definition, api, kind: 'formula', value: d.save.target, label: 'The save\'s target', id: 'dying-target', inputStyle: input, maxLength: LIMITS.text,
    placeholder: '10, @body', onChange: (text) => edit(withSave(definition, { target: text })),
  });
  const way = WAYS.find((w) => w.id === d.way)!;

  return (
    <section aria-label="When health runs out" style={{ border: '1px solid var(--dark-green)', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 1000 }}>
      <div style={{ ...row, justifyContent: 'space-between' }}>
        <h3 style={{ ...small, margin: 0, color: 'var(--green)', opacity: 1, fontSize: 12 }}>WHEN HEALTH RUNS OUT</h3>
        <span style={row}>
          <ToggleSwitch on={on} name="When health runs out" onChange={(next) => edit(withDyingOn(definition, next))} />
          <span style={{ ...small, opacity: 1 }}>{on ? 'ON' : 'OFF'}</span>
        </span>
      </div>
      <p style={why}>
        Like death saves in D&amp;D 5e, Cyberpunk RED&apos;s death save, and the turns a Cities Without Number character has before dying.
        It starts when this game&apos;s health runs out: <b>{startsWhen(definition)}</b>. The same switch as DEATH SAVES on PARTS.
      </p>
      {on && <>
        <div style={row}>
          <FieldName hint={HINTS['library.presets']} style={small}>PRESETS</FieldName>
          <span role="group" aria-label="Presets" style={row}>
            {PRESETS.map((p) => (
              <button key={p.id} type="button" className="utility-btn" aria-pressed={preset === p.id} onClick={() => edit(withPreset(definition, p.id))}
                style={{ ...btn, background: preset === p.id ? 'var(--green)' : 'none', color: preset === p.id ? 'var(--black)' : 'var(--green)' }}>
                {p.label}
              </button>
            ))}
          </span>
        </div>
        <div style={grid}>
          <FieldName beside htmlFor="dying-word" hint={HINTS['library.word']} style={small}>THE SHEET SAYS</FieldName>
          <input id="dying-word" type="text" maxLength={LIMITS.word} value={d.word} placeholder="DYING" style={{ ...input, width: '16em', maxWidth: '100%' }}
            aria-invalid={!d.word.trim() ? true : undefined} onChange={(e) => edit(withDying(definition, { word: e.target.value }))} />

          <FieldName beside hint={HINTS['library.way']} style={small}>HOW IT GOES</FieldName>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
            <Segs name="How it goes" of={WAYS} value={d.way} onPick={(w) => edit(withDying(definition, { way: w }))} />
            <span style={{ ...why, fontSize: 11 }}>{way.means}</span>
          </span>

          {shows.save && <>
            <FieldName beside htmlFor="dying-dice" hint={HINTS['library.save']} style={small}>THE SAVE</FieldName>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
              <span style={row}>
                <span style={{ width: '10em', minWidth: 0 }}>{dice.field}</span>
                <Segs name="The save is" of={[{ id: 'at_least', label: 'AT LEAST' }, { id: 'under', label: 'UNDER' }] as const} value={d.save.way}
                  onPick={(w) => edit(withSave(definition, { way: w }))} />
                <span style={{ width: '10em', minWidth: 0 }}>{target.field}</span>
              </span>
              {dice.help}
              {target.help}
            </span>
          </>}

          {shows.count && <>
            <FieldName beside htmlFor="dying-live" hint={HINTS['library.count']} style={small}>SUCCESSES TO LIVE</FieldName>
            <span style={row}>
              <NumberBox id="dying-live" value={d.to_live} lo={1} hi={LIMITS.count} onChange={(n) => edit(withDying(definition, { to_live: n }))} />
              <span style={{ ...why, fontSize: 11 }}>stable, at 0</span>
            </span>
            <FieldName beside htmlFor="dying-die" hint={HINTS['library.count']} style={small}>FAILURES TO DIE</FieldName>
            <NumberBox id="dying-die" value={d.to_die} lo={1} hi={LIMITS.count} onChange={(n) => edit(withDying(definition, { to_die: n }))} />
          </>}

          {shows.harder && <>
            <FieldName beside htmlFor="dying-harder" hint={HINTS['library.harder']} style={small}>GETS HARDER</FieldName>
            <span style={row}>
              <NumberBox id="dying-harder" value={d.harder} lo={-LIMITS.harder} hi={LIMITS.harder} onChange={(n) => edit(withDying(definition, { harder: n }))} />
              <span style={{ ...why, fontSize: 11 }}>added to the roll after each save made</span>
            </span>
          </>}

          {shows.save && <>
            <FieldName beside hint={HINTS['library.naturals']} style={small}>ON A NATURAL</FieldName>
            <span role="group" aria-label="On a natural" style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
              {d.naturals.map((n, i) => (
                <span key={i} style={row}>
                  <NumberBox label={`Natural ${i + 1}`} value={n.face} lo={1} hi={LIMITS.face} onChange={(face) => edit(withNatural(definition, i, { face }))} />
                  <select aria-label={`Natural ${i + 1} does`} value={n.then} style={input} onChange={(e) => edit(withNatural(definition, i, { then: e.target.value as NaturalThen }))}>
                    {NATURAL_THENS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </select>
                  <button type="button" className="utility-btn" aria-label={`Take off natural ${i + 1}`} style={btn} onClick={() => edit(withoutNatural(definition, i))}>✕</button>
                </span>
              ))}
              <span>
                <button type="button" className="utility-btn" style={{ ...btn, borderStyle: 'dashed' }} disabled={d.naturals.length >= LIMITS.naturals}
                  onClick={() => edit(withNaturalAdded(definition))}>+ NATURAL</button>
              </span>
            </span>
          </>}

          {shows.turns && <>
            <FieldName beside htmlFor="dying-turns" hint={HINTS['library.turns']} style={small}>TURNS LEFT</FieldName>
            <span style={row}>
              <NumberBox id="dying-turns" value={d.turns} lo={1} hi={LIMITS.turns} onChange={(n) => edit(withDying(definition, { turns: n }))} />
              <span style={{ ...why, fontSize: 11 }}>then dead, unless stabilized</span>
            </span>
          </>}

          <FieldName beside hint={HINTS['library.hurt']} style={small}>HURT WHILE DOWN</FieldName>
          <Segs name="Hurt while down" of={HURTS} value={d.hurt} onPick={(h) => edit(withDying(definition, { hurt: h }))} />

          <FieldName beside htmlFor="dying-stable" hint={HINTS['library.stable']} style={small}>STABLE MEANS</FieldName>
          <input id="dying-stable" type="text" maxLength={LIMITS.text} value={meansOf(definition, 'stable_means')} placeholder={STABLE_SAID}
            style={{ ...input, width: '100%', boxSizing: 'border-box' }} onChange={(e) => edit(withMeans(definition, 'stable_means', e.target.value))} />

          <FieldName beside htmlFor="dying-dead" hint={HINTS['library.dead']} style={small}>DEAD MEANS</FieldName>
          <input id="dying-dead" type="text" maxLength={LIMITS.text} value={meansOf(definition, 'dead_means')} placeholder={DEAD_SAID}
            style={{ ...input, width: '100%', boxSizing: 'border-box' }} onChange={(e) => edit(withMeans(definition, 'dead_means', e.target.value))} />

          <FieldName beside hint={HINTS['library.who']} style={small}>WHO GOES DOWN</FieldName>
          <span style={row}>
            <span style={{ ...why, fontSize: 11 }}>players&apos; characters, and</span>
            {([['friendly', 'FRIENDLY NPCS'], ['enemy', 'ENEMY NPCS']] as const).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={d.npcs[k]} onClick={() => edit(withNpcs(definition, { [k]: !d.npcs[k] }))}
                style={{ ...btn, border: '1px solid var(--green)', background: d.npcs[k] ? 'var(--green)' : 'none', color: d.npcs[k] ? 'var(--black)' : 'var(--green)', cursor: 'pointer' }}>
                {label}
              </button>
            ))}
            <span style={{ ...why, fontSize: 11 }}>an NPC left out is out at 0, as today</span>
          </span>
        </div>
        <StabilizePart definition={definition} edit={edit} />
        <p style={{ ...why, fontSize: 11 }}>
          Healed above 0 at any time, by anyone (a potion, a spell, a rest): all of it is cleared, DEAD too. No roll or turn undoes DEAD.
          The save is rolled on the character&apos;s sheet, and in a fight on their turn.
        </p>
      </>}
    </section>
  );
}

/** STABILIZE (8c4b1; the mockup's card): what someone else rolls, from their own sheet, to bring a character down back. */
function StabilizePart({ definition, edit }: Pick<Props, 'definition' | 'edit'>) {
  const s = stabilizeOf(definition);
  const fields = helperFields(definition);
  const field = s ? fields.find((f) => f.field === s.field) : undefined;
  const conditions = stabilizeConditions(definition);
  const set = (patch: Parameters<typeof withStabilizePart>[1]) => edit(withStabilizePart(definition, patch));
  return (
    <section aria-label="Stabilize" style={{ borderTop: '1px dashed var(--dark-green)', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <span style={small}>STABILIZE · someone else brings them back</span>
      <div style={grid}>
        <FieldName beside htmlFor="stabilize-field" hint={HINTS['library.helper']} style={small}>THE HELPER ROLLS</FieldName>
        <span style={row}>
          <select id="stabilize-field" value={s?.field ?? ''} style={input} onChange={(e) => set({ field: e.target.value })}>
            <option value="">— none: the GM says</option>
            {fields.map((f) => <option key={f.field} value={f.field}>{f.label}</option>)}
            {s && !field && <option value={s.field}>{s.field.toUpperCase()} (NO ROLL)</option>}
          </select>
          {field && field.rolls.length > 1 && (
            <select aria-label="Its roll" value={s?.roll ?? ''} style={input} onChange={(e) => set({ roll: e.target.value || undefined })}>
              <option value="">{field.rolls[0].label} (ITS FIRST)</option>
              {field.rolls.slice(1).map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          )}
          <span style={{ ...why, fontSize: 11 }}>{fields.length ? 'one of this game\'s rolls, on the helper\'s own sheet' : 'this game has no rolls yet: give a field one on STATS & RULES'}</span>
        </span>
        {s && <>
          <FieldName beside htmlFor="stabilize-vs" hint={HINTS['library.vs']} style={small}>VS</FieldName>
          <span style={row}>
            <input id="stabilize-vs" type="text" maxLength={LIMITS.text} value={s.vs} placeholder="10, 8 + @turns" style={{ ...input, width: '10em' }}
              aria-invalid={!s.vs.trim() ? true : undefined} onChange={(e) => set({ vs: e.target.value })} />
            <span style={{ ...why, fontSize: 11 }}>a number, or a formula: @turns is how long they&apos;ve been down</span>
          </span>
          <FieldName beside hint={HINTS['library.then']} style={small}>THEN THEY ARE</FieldName>
          <Segs name="Then they are" of={STABILIZE_THENS} value={s.then} onPick={(t) => set({ then: t })} />
          <FieldName beside htmlFor="stabilize-gets" hint={HINTS['library.gets']} style={small}>AND GET</FieldName>
          <select id="stabilize-gets" value={s.gets ?? ''} style={{ ...input, justifySelf: 'start' }} onChange={(e) => set({ gets: e.target.value || undefined })}>
            <option value="">— nothing</option>
            {conditions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {s.gets && <>
            <FieldName beside hint={HINTS['library.again']} style={small}>DOWN AGAIN WITH IT</FieldName>
            <span style={row}>
              <ToggleSwitch on={!!s.again} name="Dead at once down again with it" onChange={(on) => set({ again: on })} />
              <span style={{ ...why, fontSize: 11 }}>{s.again ? 'DEAD AT ONCE' : 'goes down as usual'}</span>
            </span>
          </>}
        </>}
      </div>
    </section>
  );
}

/** A row of toggles, each pressed or not. */
function Ticks({ name, of, ticked, onTick }: { name: string; of: { id: string; label: string; on?: boolean }[]; ticked: Set<string>; onTick: (id: string, on: boolean) => void }) {
  return (
    <span role="group" aria-label={name} style={row}>
      {of.map((o) => (
        <button key={o.id} type="button" aria-pressed={ticked.has(o.id)} onClick={() => onTick(o.id, !ticked.has(o.id))}
          style={{ ...btn, border: '1px solid var(--green)', cursor: 'pointer', background: ticked.has(o.id) ? 'var(--green)' : 'none', color: ticked.has(o.id) ? 'var(--black)' : 'var(--green)', opacity: o.on === false ? 0.6 : 1 }}>
          {o.label}{o.on === false ? ' (OFF)' : ''}
        </button>
      ))}
    </span>
  );
}

/** LUCK (8c5b; the mockup's LUCK card): what it is called, the most, what a point does, which rolls, which rests refill it. */
function LuckCard({ definition, edit, api }: Props) {
  const on = L.luckOn(definition);
  const l = L.luckOf(definition);
  const preset = L.luckPresetNow(definition);
  const rolls = L.luckRolls(definition);
  const rests = L.luckRests(definition);
  const most = useFormulaBox({
    definition, api, kind: 'formula', value: l.most, label: 'The most luck', id: 'luck-most', inputStyle: input, maxLength: L.LIMITS.text,
    placeholder: '3, @luck', onChange: (text) => edit(L.withLuck(definition, { most: text })),
  });
  return (
    <section aria-label="Luck" style={{ border: '1px solid var(--dark-green)', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 1000 }}>
      <div style={{ ...row, justifyContent: 'space-between' }}>
        <h3 style={{ ...small, margin: 0, color: 'var(--green)', opacity: 1, fontSize: 12 }}>LUCK</h3>
        <span style={row}>
          <ToggleSwitch on={on} name="Luck" onChange={(next) => edit(L.withLuckOn(definition, next))} />
          <span style={{ ...small, opacity: 1 }}>{on ? 'ON' : 'OFF'}</span>
        </span>
      </div>
      <p style={why}>Points spent on a roll before it is thrown, like Cyberpunk RED&apos;s LUCK, or Edge in a dice pool game. The same switch as LUCK on PARTS.</p>
      {on && <>
        <div style={row}>
          <FieldName hint={HINTS['library.luckPresets']} style={small}>PRESETS</FieldName>
          <span role="group" aria-label="Luck presets" style={row}>
            {L.PRESETS.map((p) => (
              <button key={p.id} type="button" className="utility-btn" aria-pressed={preset === p.id} onClick={() => edit(L.withLuckPreset(definition, p.id))}
                style={{ ...btn, background: preset === p.id ? 'var(--green)' : 'none', color: preset === p.id ? 'var(--black)' : 'var(--green)' }}>
                {p.label}
              </button>
            ))}
          </span>
        </div>
        <div style={grid}>
          <FieldName beside htmlFor="luck-name" hint={HINTS['library.luckName']} style={small}>CALLED</FieldName>
          <input id="luck-name" type="text" maxLength={L.LIMITS.name} value={l.name} placeholder="LUCK" style={{ ...input, width: '12em', maxWidth: '100%' }}
            aria-invalid={!l.name.trim() ? true : undefined} onChange={(e) => edit(L.withLuck(definition, { name: e.target.value }))} />
          <FieldName beside htmlFor="luck-most" hint={HINTS['library.luckMost']} style={small}>THE MOST</FieldName>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
            <span style={{ width: '10em', minWidth: 0 }}>{most.field}</span>
            {most.help}
          </span>
          <FieldName beside hint={HINTS['library.luckEach']} style={small}>EACH POINT</FieldName>
          <Segs name="Each point" of={L.EACHES} value={l.each} onPick={(each) => edit(L.withLuck(definition, { each }))} />
          <FieldName beside hint={HINTS['library.luckOn']} style={small}>ON</FieldName>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
            <Segs name="Luck is on" of={[{ id: 'all', label: 'EVERY ROLL' }, { id: 'some', label: 'ONLY THESE ROLLS' }] as const} value={l.on === 'all' ? 'all' : 'some'}
              onPick={(w) => edit(L.withLuck(definition, { on: w === 'all' ? 'all' : [] }))} />
            {l.on !== 'all' && (rolls.length
              ? <Ticks name="Luck's rolls" of={rolls} ticked={new Set(l.on)} onTick={(id, t) => edit(L.withLuckRoll(definition, id, t))} />
              : <span style={{ ...why, fontSize: 11 }}>this game has no rolls yet: give a field one on STATS &amp; RULES</span>)}
          </span>
          <FieldName beside hint={HINTS['library.luckRefills']} style={small}>REFILLED BY</FieldName>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
            <Ticks name="Refilled by" of={rests} ticked={new Set(l.refills)} onTick={(id, t) => edit(L.withLuckRefill(definition, id, t))} />
            <span style={{ ...why, fontSize: 11 }}>and REFILL LUCK on the GAME tab, the GM&apos;s, any time</span>
          </span>
        </div>
      </>}
    </section>
  );
}

const slotBox: React.CSSProperties = { ...input, width: '3em', padding: '2px 4px', textAlign: 'center' };
const SPELL_LEVELS = Array.from({ length: S.LIMITS.levels }, (_, i) => i + 1);

/** One number of the table: typed freely, written once it is one, 0 as a blank; held to its range. */
function SlotBox({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input type="text" inputMode="numeric" aria-label={label} value={draft ?? (value ? String(value) : '')} placeholder="–" style={slotBox}
      onChange={(e) => { const t = e.target.value.replace(/\D/g, '').slice(0, 2); setDraft(t); onChange(Number(t) || 0); }} onBlur={() => setDraft(null)} />
  );
}

/**
 * SHARED SPELL SLOTS (approved mockup docs/mockups/shared-slots.html, section 1): casting classes draw on one set of slots, sized by a table
 * of their casting levels added up. How much each class counts is on its CASTING POOL, on CHOICES.
 */
function SharedSlotsCard({ definition, edit }: Props) {
  const on = S.sharedOn(definition);
  const s = S.sharedOf(definition);
  const rests = S.sharedRests(definition);
  const classes = S.sharingClasses(definition);
  return (
    <section aria-label="Shared spell slots" style={{ border: '1px solid var(--dark-green)', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 1000 }}>
      <div style={{ ...row, justifyContent: 'space-between' }}>
        <h3 style={{ ...small, margin: 0, color: 'var(--green)', opacity: 1, fontSize: 12 }}>SHARED SPELL SLOTS</h3>
        <span style={row}>
          <ToggleSwitch on={on} name="Shared spell slots" onChange={(next) => edit(S.withSharedOn(definition, next))} />
          <span style={{ ...small, opacity: 1 }}>{on ? 'ON' : 'OFF'}</span>
        </span>
      </div>
      <p style={why}>A character with two casting classes or more draws on one set of slots, sized by their casting levels added up. With one, they keep its own.</p>
      {on && <>
        <p role="status" aria-label="Who shares" style={{ ...why, fontSize: 11, ...(classes.length > 1 ? {} : { color: 'var(--warning)' }) }}>
          {classes.length > 1 ? `Sharing: ${classes.join(', ')}. How much each counts is on its CASTING POOL, on CHOICES.`
            : 'Nothing to share yet: it takes two classes with a CASTING POOL, BY SPELL LEVEL or of POINTS, on CHOICES.'}
        </p>
        <div style={grid}>
          <FieldName beside htmlFor="shared-name" hint={HINTS['library.sharedName']} style={small}>CALLED</FieldName>
          <input id="shared-name" type="text" maxLength={S.LIMITS.name} value={s.name} placeholder={S.START.name} style={{ ...input, width: '16em', maxWidth: '100%' }}
            aria-invalid={!s.name.trim() ? true : undefined} onChange={(e) => edit(S.withSharedName(definition, e.target.value))} />
          <FieldName beside hint={HINTS['library.sharedRefills']} style={small}>REFILLED BY</FieldName>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
            <Ticks name="Shared slots refilled by" of={rests} ticked={new Set(s.refills)} onTick={(id, t) => edit(S.withSharedRefill(definition, id, t))} />
            <span style={{ ...why, fontSize: 11 }}>and REFILL POOLS on the GAME tab, the GM&apos;s, any time</span>
          </span>
          <FieldName beside hint={HINTS['library.sharedTable']} style={small}>THE SLOTS</FieldName>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
            <span style={row}>
              <span style={{ ...why, fontSize: 11 }}>How many at each spell level, by the casting levels added up.</span>
              <button type="button" className="utility-btn" style={btn} disabled={S.isFull(s.slots)} onClick={() => edit(S.withFullTable(definition))}>BACK TO A FULL CASTER&apos;S</button>
            </span>
            <div className="cyber-scroll" style={{ overflowX: 'auto', minWidth: 0 }}>
              <table aria-label="Shared slots by casting level" style={{ borderCollapse: 'collapse', fontSize: 11 }}>
                <thead><tr><th scope="col" style={{ ...small, fontWeight: 'normal', textAlign: 'left', padding: '2px 8px 2px 0', whiteSpace: 'nowrap' }}>CASTING LEVEL</th>
                  {SPELL_LEVELS.map((lv) => <th key={lv} scope="col" style={{ ...small, fontWeight: 'normal', padding: '2px 3px' }}>{levelWord(lv)}</th>)}</tr></thead>
                <tbody>{s.slots.map((r, i) => (
                  <tr key={i}><th scope="row" style={{ fontWeight: 'normal', textAlign: 'left', verticalAlign: 'middle', lineHeight: 1, padding: '1px 8px 1px 0' }}>{i + 1}</th>
                    {SPELL_LEVELS.map((lv) => <td key={lv} style={{ padding: '1px 3px' }}><SlotBox label={`Casting level ${i + 1}, ${levelWord(lv)}`} value={r[lv - 1] ?? 0} onChange={(n) => edit(S.withSlots(definition, i + 1, lv, n))} /></td>)}</tr>
                ))}</tbody>
              </table>
            </div>
          </span>
        </div>
      </>}
    </section>
  );
}

const kindHead: React.CSSProperties = { ...small, fontWeight: 'normal', textAlign: 'left', padding: '2px 10px 4px 0' };
const kindCell: React.CSSProperties = { padding: '3px 10px 3px 0', verticalAlign: 'top' };

/** One kind's row: its name, how many A TURN (a formula), when it COMES BACK, and its ×, which asks first where things take it. */
function KindRow({ definition, edit, api, kind }: Props & { kind: A.ActionKind }) {
  const [asking, setAsking] = useState(false);
  const name = A.kindName(kind);
  const takers = A.takersOf(definition, kind.id);
  const count = useFormulaBox({
    definition, api, kind: 'formula', value: kind.count ?? '1', label: `${name} a turn`, inputStyle: input, maxLength: A.LIMITS.count,
    placeholder: '1', onChange: (text) => edit(A.withKind(definition, kind.id, { count: text })),
  });
  const remove = () => edit(A.withoutKind(definition, kind.id));
  return (
    <>
      <tr>
        <td style={kindCell}><input type="color" aria-label={`${name} color`} value={A.kindColor(definition, kind)} onChange={(e) => edit(A.withKind(definition, kind.id, { color: e.target.value }))}
          style={{ width: 36, height: 25, padding: 1, background: 'none', border: '1px solid var(--green)', cursor: 'pointer', display: 'block', boxSizing: 'border-box' }} /></td>
        <td style={kindCell}><input type="text" aria-label={`${name} name`} maxLength={A.LIMITS.label} value={kind.label} style={{ ...input, width: 170 }}
          aria-invalid={!kind.label.trim() ? true : undefined} onChange={(e) => edit(A.withKind(definition, kind.id, { label: e.target.value }))} /></td>
        <td style={{ ...kindCell, width: 170 }}>{count.field}{count.help}</td>
        <td style={kindCell}><select aria-label={`${name} comes back`} value={kind.back ?? 'turn'} style={input} onChange={(e) => edit(A.withKind(definition, kind.id, { back: e.target.value as 'turn' | 'round' }))}>
          {A.BACKS.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
        </select></td>
        <td style={kindCell}><button type="button" className="utility-btn" style={{ ...btn, padding: '2px 7px' }} aria-label={`Delete ${name}`} onClick={() => (takers ? setAsking(true) : remove())}>×</button></td>
      </tr>
      {asking && (
        <tr><td colSpan={5} style={kindCell}>
          <span role="group" aria-label={`Delete ${name}?`} style={row}>
            <span style={{ ...why, color: 'var(--danger)' }}>Delete {name}? {takers === 1 ? '1 thing takes' : `${takers} things take`} it, and will go back to NONE, or to what its type takes.</span>
            <button type="button" className="utility-btn danger-btn" style={btn} onClick={remove}>DELETE</button>
            <button type="button" className="utility-btn" style={btn} onClick={() => setAsking(false)}>KEEP</button>
          </span>
        </td></tr>
      )}
    </>
  );
}

/**
 * KINDS OF ACTION (approved mockup docs/mockups/actions-tab.html, section 2): what a turn is made of, named by the GM. What each thing
 * TAKES is set on it: an item type, an item, a feature.
 */
function ActionKindsCard({ definition, edit, api }: Props) {
  const on = A.kindsOn(definition);
  const kinds = A.kindList(definition);
  return (
    <section aria-label="Kinds of action" style={{ border: '1px solid var(--dark-green)', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 1000 }}>
      <div style={{ ...row, justifyContent: 'space-between' }}>
        <h3 style={{ ...small, margin: 0, color: 'var(--green)', opacity: 1, fontSize: 12 }}>KINDS OF ACTION</h3>
        <span style={row}>
          <ToggleSwitch on={on} name="Kinds of action" onChange={(next) => edit(A.withKindsOn(definition, next))} />
          <span style={{ ...small, opacity: 1 }}>{on ? 'ON' : 'OFF'}</span>
        </span>
      </div>
      <p style={why}>What a turn is made of: an ACTION, a BONUS ACTION and a REACTION, or a PRIMARY and a SECONDARY. Name your game&apos;s, then say which one each thing takes.</p>
      {on && <>
        {kinds.length > 0 && (
          <div className="cyber-scroll" style={{ overflowX: 'auto', minWidth: 0 }}>
            <table aria-label="The kinds of action" style={{ borderCollapse: 'collapse', fontSize: 12 }}>
              <thead><tr>
                <ColumnHead style={kindHead} hint={HINTS['library.kindColor']}>COLOR</ColumnHead>
                <ColumnHead style={kindHead} hint={HINTS['library.kindName']}>NAME</ColumnHead>
                <ColumnHead style={kindHead} hint={HINTS['library.kindCount']}>A TURN</ColumnHead>
                <ColumnHead style={kindHead} hint={HINTS['library.kindBack']}>COMES BACK</ColumnHead>
                <ColumnHead style={kindHead} />
              </tr></thead>
              <tbody>{kinds.map((k) => <KindRow key={k.id} definition={definition} edit={edit} api={api} kind={k} />)}</tbody>
            </table>
          </div>
        )}
        <div style={row}>
          <button type="button" className="utility-btn" style={{ ...btn, borderStyle: 'dashed' }} disabled={kinds.length >= A.LIMITS.kinds} onClick={() => edit(A.withNewKind(definition))}>+ KIND</button>
          <span style={{ ...why, fontSize: 11 }}>Set what each thing TAKES on ITEMS (a type, or one item or spell), on a feature and on a move below. Everything starts at NONE.</span>
        </div>
        {/* Whose pips a player sees in INITIATIVE.EXE (the user, 2026-12-17): their own, or every character's. Never an NPC's; the GM's all. */}
        <div style={row}>
          <ToggleSwitch on={A.othersSee(definition)} name="Players see each other's pips" label="PLAYERS SEE EACH OTHER'S PIPS" onChange={(next) => edit(A.withOthersSee(definition, next))} />
          <HelpHint text={HINTS['library.kindOthers']} />
          <span style={{ ...why, fontSize: 11 }}>{A.othersSee(definition) ? 'In the initiative tracker every player sees what each character has left this turn.' : 'In the initiative tracker each player sees only what their own character has left this turn.'} You see everyone's, NPCs too.</span>
        </div>
        {/* A TURN takes a formula (the user, 2026-12-17): examples in the game's own names. */}
        {kinds.length > 0 && (
          <div role="group" aria-label="A TURN examples" style={{ display: 'flex', flexDirection: 'column', gap: 4, borderTop: '1px solid var(--dark-green)', paddingTop: 8 }}>
            <span style={small}>A TURN TAKES A FORMULA OF THE CHARACTER&apos;S OWN NUMBERS, SO IT CAN GROW</span>
            {kindCountExamples(definition).map((x) => (
              <span key={x.formula} style={{ display: 'grid', gridTemplateColumns: 'minmax(170px, auto) minmax(0, 1fr)', gap: 10, alignItems: 'baseline' }}>
                <code style={{ color: 'var(--cyan)', background: 'var(--black)', border: '1px solid var(--dark-green)', padding: '1px 6px', justifySelf: 'start', fontFamily: 'monospace', fontSize: 12, userSelect: 'all' }}>{x.formula}</code>
                <span style={{ ...why, fontSize: 11 }}>{x.says}</span>
              </span>
            ))}
          </div>
        )}
      </>}
    </section>
  );
}

/**
 * MOVES (approved mockup docs/mockups/actions-tab.html, section 3): what anyone can do without a weapon or a spell, words to read on the
 * sheet, each with the kind of action it TAKES where the game has kinds on.
 */
function MovesCard({ definition, edit, api }: Props) {
  const on = M.movesOn(definition);
  const moves = M.moveList(definition);
  const kinds = A.kindsOffered(definition).length > 0;
  return (
    <section aria-label="Moves" style={{ border: '1px solid var(--dark-green)', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 1000 }}>
      <div style={{ ...row, justifyContent: 'space-between' }}>
        <h3 style={{ ...small, margin: 0, color: 'var(--green)', opacity: 1, fontSize: 12 }}>MOVES</h3>
        <span style={row}>
          <ToggleSwitch on={on} name="Moves" onChange={(next) => edit(M.withMovesOn(definition, next))} />
          <span style={{ ...small, opacity: 1 }}>{on ? 'ON' : 'OFF'}</span>
        </span>
      </div>
      <p style={why}>What anyone can do without a weapon or a spell, in your game&apos;s words: DASH, DODGE, HELP. Every character has them, to read on their sheet.</p>
      {on && <>
        <div style={row}>
          <FieldName hint={HINTS['library.movePresets']} style={small}>PRESETS</FieldName>
          <span role="group" aria-label="Move presets" style={row}>
            <button type="button" className="utility-btn" style={btn} disabled={M.hasFantasy(definition) || moves.length >= M.LIMITS.moves} onClick={() => edit(M.withFantasy(definition))}>A FANTASY GAME</button>
          </span>
        </div>
        {moves.length > 0 && (
          <div className="cyber-scroll" style={{ overflowX: 'auto', minWidth: 0 }}>
            <table aria-label="The moves" style={{ borderCollapse: 'collapse', fontSize: 12, width: '100%' }}>
              <thead><tr>
                <ColumnHead style={kindHead} hint={HINTS['library.moveName']}>NAME</ColumnHead>
                <ColumnHead style={kindHead} hint={HINTS['library.moveWords']}>WORDS</ColumnHead>
                {kinds && <ColumnHead style={kindHead} hint={HINTS['library.moveTakes']}>TAKES</ColumnHead>}
                <ColumnHead style={kindHead} />
              </tr></thead>
              <tbody>{moves.map((m) => {
                const name = (m.label.trim() || m.id).toUpperCase();
                return (
                  <tr key={m.id}>
                    <td style={kindCell}><input type="text" aria-label={`${name} name`} maxLength={M.LIMITS.label} value={m.label} style={{ ...input, width: 150 }}
                      aria-invalid={!m.label.trim() ? true : undefined} onChange={(e) => edit(M.withMove(definition, m.id, { label: e.target.value }))} /></td>
                    <td style={{ ...kindCell, width: '100%' }}><div style={{ minWidth: 214 }}><WordsBox definition={definition} api={api} label={`${name} words`} maxLength={M.LIMITS.text} value={m.text ?? ''} inputStyle={input}
                      onChange={(text) => edit(M.withMove(definition, m.id, { text }))} /></div></td>
                    {kinds && <td style={{ ...kindCell, whiteSpace: 'nowrap' }}><TakesPicker definition={definition} takes={m.takes} name={name} label={`${name} takes`} onChange={(takes) => edit(M.withMove(definition, m.id, { takes }))} /></td>}
                    <td style={kindCell}><button type="button" className="utility-btn" style={{ ...btn, padding: '2px 7px' }} aria-label={`Delete ${name}`} onClick={() => edit(M.withoutMove(definition, m.id))}>×</button></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
        <div style={row}>
          <button type="button" className="utility-btn" style={{ ...btn, borderStyle: 'dashed' }} disabled={moves.length >= M.LIMITS.moves} onClick={() => edit(M.withNewMove(definition))}>+ MOVE</button>
          <span style={{ ...why, fontSize: 11 }}>{kinds ? 'A move rolls nothing itself: where it needs a roll, its words say which.' : 'Switch on KINDS OF ACTION, above, to say what each one takes of a turn.'}</span>
        </div>
      </>}
    </section>
  );
}

export function RuleLibraryPage({ definition, edit, api }: Props) {
  return (
    <div data-testid="rule-library-page" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <p style={{ ...why, maxWidth: '72ch' }}>Rules the app already knows, for you to switch on and fill in: pick a preset named after a game, then change anything.</p>
      <DyingCard definition={definition} edit={edit} api={api} />
      <LuckCard definition={definition} edit={edit} api={api} />
      <GaugesCard definition={definition} edit={edit} api={api} />
      <SharedSlotsCard definition={definition} edit={edit} />
      <ActionKindsCard definition={definition} edit={edit} api={api} />
      <MovesCard definition={definition} edit={edit} api={api} />
    </div>
  );
}
