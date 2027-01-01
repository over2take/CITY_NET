import React, { useState } from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import {
  featureList, levelOf, kindsOf, withNewFeature, withFeature, withoutFeature, modifierTargets, tokenMaxTarget, withHow, withCap, refillRests, rollChoices, choiceLists, onlyNamed, optionsToName, pickedOf, unlocksByLevel, hasLevels, increaseGroups, levelNames, LIMITS, NEW_INCREASE,
  type ChoiceList, type ChoiceOption, type Feature, type FeatureKind, type FeaturePatch,
} from '../sheets/choices';
import { HINTS } from '../sheets/builderHelp';
import { FieldName } from './HelpHint';
import { NamedPicks } from './NamedPicks';
import { ToggleSwitch } from './ToggleSwitch';
import { HEALS, THEMSELVES, takesTemp } from '../sheets/healTo';
import { useFormulaBox } from '../hooks/useFormulaBox';
import { RollChangeRow } from './RollChangeRow';
import { itemFeatures, withNewItemFeature, withItemFeature, withoutItemFeature, LIMITS as ITEM_LIMITS, type Item } from '../sheets/items';
import { ResistanceRows } from './ResistanceRows';
import { IncreaseRows } from './IncreaseRows';
import { TurnIntoImprovement } from './TurnIntoImprovement';
import { CastingPoolEditor } from './CastingPoolEditor';
import { LearnsSpellsEditor } from './LearnsSpellsEditor';
import { hasSpells, newLearns } from '../sheets/learnsSpells';
import { newPool } from '../sheets/castingPools';
import { kindsOffered } from '../sheets/actionKinds';
import { TakesPicker } from './TakesPicker';
import { SpendsPicker } from './SpendsPicker';
import { AlsoAt } from './AlsoAt';
import { PutsOnPicker } from './PutsOnPicker';
import { WordsBox } from './WordsBox';

// An option's features on the CHOICES page (7a2b2; approved mockup docs/mockups/builder-choices.html,
// 2026-10-27): what a pick gives, grouped by the level each unlocks at in a levelled list. Each row
// names a feature and tags what it does; the open one shows its name, words, level and every kind
// of thing it can do, several at once: modifiers on a stat, formula or health field, uses a rest
// refills, (9d2a) a CASTING POOL its magic is cast from, rolls it gives, changes it lets a roll take, a list it opens, (8b3b) RESISTANCES, and (7d6a) an INCREASE, points
// the player spreads on stats as it unlocks. A modifier ADDs, stopping where it says (STOPS AT), or (7e1) sets AT LEAST
// that much. What it reads and writes is
// sheets/choices.ts; every change goes through the builder's `edit`.
//
// An item's features (7e2b, ItemFeaturesEditor) are the same form, on ITEMS: never at a level, opening a list or giving
// an increase, as an item's feature counts while it is worn (backend items.js). Where the features live is a FeaturePlace.

interface Props {
  definition: Definition;
  edit: (next: Definition) => void;
  list: ChoiceList;
  option: ChoiceOption;
  /** The server, for the formula boxes' words and sample values; none when looking at an example. */
  api?: ReturnType<typeof systemsApi>;
}

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const why: React.CSSProperties = { fontSize: 12, lineHeight: 1.45, opacity: 0.85, margin: 0 };
const btn: React.CSSProperties = { fontFamily: 'monospace', fontSize: 11, letterSpacing: 1, padding: '4px 9px' };
const xBtn: React.CSSProperties = { ...btn, padding: '2px 7px' };
const input: React.CSSProperties = {
  background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', fontFamily: 'monospace', fontSize: 12, padding: '4px 6px', minWidth: 0, boxSizing: 'border-box',
};
const row: React.CSSProperties = { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' };
const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: '150px minmax(0, 1fr)', gap: '8px 10px', alignItems: 'start' };
const choice = (on: boolean): React.CSSProperties => ({
  background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : 'var(--green)', border: '1px solid var(--dark-green)', fontFamily: 'monospace', fontSize: 11, padding: '2px 8px', cursor: 'pointer',
});

/** Each kind as a tag: its word and its color, as the mockup has them. */
const TAGS: Record<FeatureKind, [string, string]> = {
  modifier: ['MODIFIER', 'var(--green)'], resistance: ['RESISTANCE', 'var(--cyan)'], increase: ['INCREASE', 'var(--green)'], uses: ['USES', 'var(--cyan)'], putsOn: ['PUTS ON', 'var(--cyan)'], spends: ['SPENDS', 'var(--cyan)'], healing: ['HEALS', 'var(--cyan)'], pool: ['CASTING POOL', 'var(--cyan)'], learns: ['LEARNS SPELLS', 'var(--cyan)'], roll: ['ROLL', 'var(--warning)'],
  change: ['CHANGE', 'var(--warning)'], choice: ['CHOICE', 'var(--warning)'], text: ['TEXT', 'color-mix(in srgb, var(--green) 60%, transparent)'],
};
const Tag = ({ kind }: { kind: FeatureKind }) => (
  <span style={{ fontSize: 9, letterSpacing: 1, border: '1px solid currentColor', padding: '0 4px', color: TAGS[kind][1], whiteSpace: 'nowrap' }}>{TAGS[kind][0]}</span>
);

type Modifier = NonNullable<Feature['modifiers']>[number];

/** Where a feature lives, and how it is changed there: an option's on CHOICES, or an item's on ITEMS (7e2b). */
interface FeaturePlace {
  /** Its features unlock by level: a levelled list's, one everyone has, or one those open. */
  levelled: boolean;
  /** A class's, an option of a levelled list: what the list calls one, for ONLY FOR THEIR FIRST CLASS (2026-12-28). */
  classOf?: string;
  /** An item's: no level, list or increase. */
  item: boolean;
  /** The list it is in, which it can't open: none for an item. */
  ownList: string | null;
  /** How many features it may have. */
  most: number;
  /** The level name a CASTING POOL's presets are sized by (9d2a): the option's own in a levelled list, `@wizard_level`. */
  level: string;
  /** What LEARNS SPELLS teaches with no class ticked (9d4c): "its own class's list (MAGE)", or "every list". */
  own: string;
  patch: (def: Definition, featureId: string, patch: FeaturePatch) => Definition;
  remove: (def: Definition, featureId: string) => Definition;
}

/** One modifier: what it changes, by how much (a formula box), and × in red; the box's words and help under the row. */
function ModifierRow({ definition, api, i, m, targets, onChange, onRemove }: {
  definition: Definition; api?: Props['api']; i: number; m: Modifier; targets: ReturnType<typeof modifierTargets>;
  onChange: (next: Modifier) => void; onRemove: () => void;
}) {
  // The token's maximum is only added to (7e1).
  const onToken = m.target === tokenMaxTarget(definition);
  const least = m.how === 'least';
  const amount = useFormulaBox({
    definition, api, kind: m.how === 'least' ? 'least' : 'amount', value: m.amount, onChange: (text) => onChange({ ...m, amount: text }),
    label: `Modifier ${i + 1}: by`, placeholder: '1 · @mage_level', inputStyle: input,
  });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {/* Its amount goes under where there isn't room for both: in a window 1280 wide it had 24 pixels (2026-12-28). */}
      <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <select aria-label={`Modifier ${i + 1}: changes`} value={m.target} style={{ ...input, flex: '2 1 120px', minWidth: 0 }}
          onChange={(e) => {
            const next = { ...m, target: e.target.value };
            // The token's maximum takes neither AT LEAST nor STOPS AT.
            onChange(e.target.value === tokenMaxTarget(definition) ? withCap(withHow(next, false), null) : next);
          }}>
          {!targets.some((g) => g.items.some((t) => t.id === m.target)) && <option value={m.target}>{m.target || 'PICK ONE'}</option>}
          {targets.map((g) => <optgroup key={g.group} label={g.group}>{g.items.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</optgroup>)}
        </select>
        <span role="group" aria-label={`Modifier ${i + 1}: how`} style={{ display: 'inline-flex' }}>
          <button type="button" aria-pressed={!least} style={choice(!least)} onClick={() => onChange(withHow(m, false))}>ADD</button>
          <button type="button" aria-pressed={least} disabled={onToken} title={onToken ? 'The token\'s maximum is only added to' : undefined}
            style={{ ...choice(least), ...(onToken ? { opacity: 0.45, cursor: 'not-allowed' } : {}) }} onClick={() => onChange(withHow(m, true))}>AT LEAST</button>
        </span>
        <span style={{ flex: '3 1 180px', minWidth: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 6, alignItems: 'center' }}>
          {amount.field}
          <button type="button" className="utility-btn" style={{ ...xBtn, color: 'var(--danger)', borderColor: 'var(--danger)' }} aria-label={`Remove modifier ${i + 1}`} onClick={onRemove}>×</button>
        </span>
      </span>
      {!least && !onToken && (
        <span style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 11 }}>
          {/* Named by its modifier: an INCREASE on the same feature has a STOPS AT of its own. */}
          <span aria-hidden style={{ fontSize: 9, letterSpacing: 1, opacity: 0.75 }}>STOPS AT</span>
          <input type="number" aria-label={`Modifier ${i + 1}: stops at`} value={m.cap ?? ''} placeholder="none" style={{ ...input, width: 64 }}
            onChange={(e) => { const n = Math.trunc(Number(e.target.value)); onChange(withCap(m, e.target.value.trim() && Number.isFinite(n) ? n : null)); }} />
          <span style={{ opacity: 0.6 }}>{m.cap === undefined ? 'NO LIMIT' : `NEVER TAKES IT PAST ${m.cap}`}</span>
        </span>
      )}
      {amount.help}
    </div>
  );
}

/** FROM LEVEL: the character's level a feature waits for, set when the box is left; blank, or 1, from the start. */
function FromLevel({ id, value, input: box, onChange }: { id: string; value?: number; input: React.CSSProperties; onChange: (n: number | null) => void }) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  const commit = () => {
    const n = Math.trunc(Number(text));
    const to = text.trim() && Number.isFinite(n) && n > 1 ? n : null;
    if (to === null) setText('');
    if (to !== (value ?? null)) onChange(to);
  };
  return <input id={id} type="number" min={1} max={LIMITS.level} step={1} placeholder="1" value={text} style={{ ...box, width: 64 }} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} />;
}

function FeatureForm({ definition, edit, place, feature, api }: { definition: Definition; edit: (next: Definition) => void; place: FeaturePlace; feature: Feature; api?: Props['api'] }) {
  const [asking, setAsking] = useState(false);
  const set = (patch: FeaturePatch) => edit(place.patch(definition, feature.id, patch));
  // The level is set when the box is left (or on Enter), not as it is typed: a new level moves the
  // feature to its group, and typing 12 would otherwise move it to 1 and lose the box after the 1.
  const [levelText, setLevelText] = useState(String(levelOf(feature)));
  const commitLevel = () => {
    const n = Math.trunc(Number(levelText));
    if (Number.isFinite(n) && n >= 1) { if (n !== levelOf(feature)) set({ at: n }); } else setLevelText(String(levelOf(feature)));
  };
  const targets = modifierTargets(definition);
  const rests = refillRests(definition);
  const rolls = rollChoices(definition);
  const withChanges = rolls.filter((r) => r.changes.length);
  // A list everyone has is never picked, so no feature opens it.
  const otherLists = choiceLists(definition).filter((c) => c.id !== place.ownList && pickedOf(c) !== 'everyone');
  const opened = otherLists.find((c) => c.id === feature.choice);
  // OR A FEAT INSTEAD (7d6c): the list an increase offers in place of its points.
  const instead = otherLists.find((c) => c.id === feature.increase?.instead);
  const mods = feature.modifiers ?? [];
  const changes = feature.changes ?? [];
  const given = new Set(feature.rolls ?? []);
  const id = (part: string) => `feature-${feature.id}-${part}`;
  const groups = increaseGroups(definition);
  const spells = hasSpells(definition);
  const inc = feature.increase;
  const name = feature.label.trim() || 'this feature';
  // Made whether or not it has uses (a hook can't wait behind HAS USES); shown only when it does.
  const usesBox = useFormulaBox({
    definition, api, kind: 'uses', value: feature.uses?.count ?? '', onChange: (text) => { if (feature.uses) set({ uses: { ...feature.uses, count: text } }); },
    label: 'How many uses', placeholder: '1 · @level', inputStyle: input,
  });
  // GIVES BACK SOME: made whether or not it does, as the one above.
  const backBox = useFormulaBox({
    definition, api, kind: 'refill', value: feature.uses?.back ?? '', onChange: (text) => { if (feature.uses) set({ uses: { ...feature.uses, back: text } }); },
    label: 'How many come back', placeholder: '1d6 + 1', inputStyle: input,
  });
  const some = !!feature.uses?.refill && feature.uses.back !== undefined;
  const healing = feature.healing;
  const healBox = useFormulaBox({
    definition, api, kind: 'refill', value: healing?.dice ?? '', onChange: (text) => { if (healing && !healing.points) set({ healing: { ...healing, dice: text } }); },
    label: 'What it heals', placeholder: '1d10 + @level', inputStyle: input, ...(feature.spends && 'slot' in feature.spends ? { slot: feature.spends.slot } : {}),
    ...(feature.spends && 'upto' in feature.spends && feature.spends.upto !== undefined ? { spent: feature.spends.count ?? 1 } : {}),
  });
  return (
    <div role="group" aria-label={`Feature ${feature.label || feature.id}`} style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '10px 12px', border: '1px solid var(--green)', background: 'color-mix(in srgb, var(--green) 4%, transparent)' }}>
      <div style={grid}>
        <FieldName beside htmlFor={id('name')} hint={HINTS['choices.featureName']} style={small}>NAME</FieldName>
        <input id={id('name')} type="text" maxLength={LIMITS.label} value={feature.label} style={input}
          aria-invalid={!feature.label.trim() ? true : undefined} onChange={(e) => set({ label: e.target.value })} />
        {place.levelled && <>
          <FieldName beside htmlFor={id('at')} hint={HINTS['choices.at']} style={small}>AT LEVEL</FieldName>
          <input id={id('at')} type="number" min={1} max={LIMITS.level} step={1} value={levelText} style={{ ...input, width: 64 }}
            onChange={(e) => setLevelText(e.target.value)} onBlur={commitLevel} onKeyDown={(e) => { if (e.key === 'Enter') commitLevel(); }} />
        </>}
        {place.classOf && <>
          <FieldName beside hint={HINTS['choices.first']} style={small}>GIVEN</FieldName>
          <span style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px' }}>
            <ToggleSwitch label={`ONLY FOR THEIR FIRST ${place.classOf.toUpperCase()}`} on={feature.first === true} onChange={(on) => set({ first: on ? true : null })} />
            <ToggleSwitch label={`ONLY FOR A LATER ${place.classOf.toUpperCase()}`} on={feature.later === true} onChange={(on) => set({ later: on ? true : null })} />
          </span>
        </>}
        {!place.item && !place.levelled && (hasLevels(definition) || feature.from_level !== undefined) && <>
          <FieldName beside htmlFor={id('from-level')} hint={HINTS['choices.fromLevel']} style={small}>FROM LEVEL</FieldName>
          <FromLevel key={feature.from_level ?? 0} id={id('from-level')} value={feature.from_level} input={input} onChange={(n) => set({ from_level: n })} />
        </>}
        <FieldName beside htmlFor={id('text')} hint={HINTS['choices.text']} style={small}>WORDS</FieldName>
        <WordsBox definition={definition} api={api} id={id('text')} label={`${feature.label.trim() || feature.id} words`} maxLength={LIMITS.description} value={feature.text ?? ''} inputStyle={input}
          onChange={(text) => set({ text })} />

        <FieldName beside hint={HINTS['choices.modifiers']} style={small}>MODIFIERS</FieldName>
        <div role="group" aria-label="Modifiers" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {mods.map((m, i) => (
            <ModifierRow key={i} definition={definition} api={api} i={i} m={m} targets={targets}
              onChange={(next) => set({ modifiers: mods.map((x, j) => (j === i ? next : x)) })}
              onRemove={() => set({ modifiers: mods.filter((_, j) => j !== i) })} />
          ))}
          <div><button type="button" className="utility-btn" style={btn} disabled={mods.length >= LIMITS.modifiers || !targets.length}
            onClick={() => set({ modifiers: [...mods, { target: targets[0].items[0].id, amount: '1' }] })}>+ MODIFIER</button></div>
          {!targets.length && <span style={{ ...why, fontSize: 11 }}>No stats or formulas yet to change: make them on STATS &amp; RULES.</span>}
        </div>

        {/* RESISTANCES (8b3b): while the pick's feature is unlocked, or the item counts. */}
        <FieldName beside hint={HINTS['choices.resistances']} style={small}>RESISTANCES</FieldName>
        <ResistanceRows definition={definition} rows={feature.resistances ?? []} inputStyle={input} onChange={(rows) => set({ resistances: rows })}
          when={place.item ? 'while the item counts: worn, attuned or installed' : place.levelled ? `from level ${levelOf(feature)}` : 'while it is held'} />

        {/* An item's feature counts while it is worn (7e2b): no increase, and below, no list. */}
        {!place.item && <>
        <FieldName beside hint={HINTS['choices.increase']} style={small}>INCREASE</FieldName>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <ToggleSwitch label="RAISES STATS" on={!!inc} disabled={!inc && !groups.length} style={{ alignSelf: 'start' }}
            onChange={(has) => set({ increase: has ? NEW_INCREASE : null })} />
          {!groups.length && <span style={{ ...why, fontSize: 11 }}>No stats yet to raise: make them on STATS &amp; RULES.</span>}
        </div>
        {inc && <>
          <IncreaseRows definition={definition} inc={inc} onChange={(increase) => set({ increase })} idOf={id} input={input} />
          <FieldName beside htmlFor={id('instead')} hint={HINTS['choices.increaseInstead']} style={small}>OR INSTEAD</FieldName>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <select id={id('instead')} value={inc.instead ?? ''} style={{ ...input, justifySelf: 'start', alignSelf: 'start' }} onChange={(e) => set({ increase: { ...inc, instead: e.target.value } })}>
              <option value="">NOTHING: THE POINTS ONLY</option>
              {otherLists.map((c) => <option key={c.id} value={c.id}>A {(c.one || c.id).toUpperCase()}</option>)}
            </select>
            {instead && pickedOf(instead) === 'own' && (
              <span style={{ ...why, fontSize: 11, color: 'var(--warning)' }}>
                {(instead.many || instead.id).toUpperCase()} is picked on its own, so there is nothing to pick here. Set it to THROUGH FEATURES or BOTH on its page.
              </span>
            )}
          </span>
        </>}
        </>}

        <FieldName beside hint={HINTS['choices.uses']} style={small}>USES</FieldName>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <ToggleSwitch label="HAS USES" on={!!feature.uses} style={{ alignSelf: 'start' }}
            onChange={(has) => set({ uses: has ? { count: '1', refill: rests[0]?.id } : null })} />
          {feature.uses && (
            <span style={row}>
              <span style={{ width: 170 }}>{usesBox.field}</span>
              <span style={small}>REFILLED BY</span>
              <select aria-label="Refilled by" value={feature.uses.refill ?? ''} style={input}
                onChange={(e) => set({ uses: { ...feature.uses!, refill: e.target.value } })}>
                <option value="">NOTHING: THE GM REFILLS</option>
                {rests.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </span>
          )}
          {feature.uses && usesBox.help}
          {feature.uses?.refill && (
            <span role="group" aria-label="Gives back" style={row}>
              <FieldName hint={HINTS['choices.usesBack']} style={small}>GIVES BACK</FieldName>
              <button type="button" aria-pressed={!some} style={choice(!some)} onClick={() => set({ uses: { ...feature.uses!, back: undefined } })}>ALL</button>
              <button type="button" aria-pressed={some} style={choice(some)} onClick={() => { if (!some) set({ uses: { ...feature.uses!, back: '1' } }); }}>SOME</button>
              {some && <span style={{ width: 170 }}>{backBox.field}</span>}
            </span>
          )}
          {some && backBox.help}
          {feature.uses?.refill && <AlsoAt definition={definition} api={api} uses={feature.uses} rests={rests} small={small} row={row} choice={choice} input={input} onChange={(uses) => set({ uses })} />}
          <SpendsPicker definition={definition} api={api} feature={feature} input={input} onChange={(spends) => set({ spends })} />
        </div>

        {/* TAKES (approved mockup actions-tab, section 2), where the game has KINDS OF ACTION on. */}
        {kindsOffered(definition).length > 0 && <>
          <FieldName beside htmlFor={id('takes')} hint={HINTS['choices.takes']} style={small}>TAKES</FieldName>
          <TakesPicker definition={definition} takes={feature.takes} id={id('takes')} name={feature.label.trim() || feature.id} onChange={(takes) => set({ takes })} />
        </>}

        {/* PUTS ON (2026-12-28; approved mockup features-and-dice, part 3). */}
        <FieldName beside htmlFor={id('puts-on')} hint={HINTS['choices.putsOn']} style={small}>PUTS ON</FieldName>
        <PutsOnPicker definition={definition} puts={feature.puts_on} id={id('puts-on')} input={input} onChange={(puts_on) => set({ puts_on })} />

        {/* HEALS (2026-12-15; approved mockup healing-spells, answer 5A): HEAL on the sheet, then who, from the dice tray. */}
        <FieldName beside hint={HINTS['choices.healing']} style={small}>HEALING</FieldName>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
          <ToggleSwitch label="HEALS" on={!!healing} style={{ alignSelf: 'start' }} onChange={(has) => set({ healing: has ? { dice: '1d8' } : null })} />
          {healing && <>
            {!healing.points && <>{healBox.field}{healBox.help}</>}
            <ToggleSwitch label="ITS USES ARE THE HEALING" on={!!healing.points} disabled={!healing.points && !feature.uses} style={{ alignSelf: 'start' }}
              onChange={(on) => set({ healing: { ...(on ? { points: true as const } : { dice: '1d8' }), ...(healing.how ? { how: healing.how } : {}), ...(healing.temp ? { temp: true as const } : {}) } })} />
            <span style={{ ...why, fontSize: 11 }}>{healing.points ? 'HEAL asks how many of its uses to give, one for one: a pool of healing, shared as they like.'
              : feature.uses ? 'HEAL rolls this and spends one use.' : feature.spends ? `HEAL rolls this and spends what it says above.${'slot' in feature.spends ? ' @slot reads as the level of the slot spent: 1d8 + @slot d8.' : ''}` : 'HEAL rolls this, as often as they like: give it USES to limit it.'}</span>
            <span role="group" aria-label="Who it heals" style={row}>
              <span style={small}>HEALS</span>
              {[...HEALS, THEMSELVES].map((h) => (
                <button key={h.id} type="button" aria-pressed={h.id === (healing.how ?? 'one')} style={choice(h.id === (healing.how ?? 'one'))}
                  onClick={() => set({ healing: { ...(healing.points ? { points: true as const } : { dice: healing.dice ?? '' }), ...(h.id === 'one' ? {} : { how: h.id }), ...(healing.temp ? { temp: true as const } : {}) } })}>{h.label}</button>
              ))}
            </span>
            {(takesTemp(definition) || healing.temp) && (
              <span role="group" aria-label="What it gives" style={row}>
                <span style={small}>AS</span>
                {([['HEALTH', false], ['TEMPORARY HEALTH', true]] as const).map(([label, temp]) => (
                  <button key={label} type="button" aria-pressed={temp === !!healing.temp} style={choice(temp === !!healing.temp)}
                    onClick={() => { const next = { ...healing }; if (temp) next.temp = true; else delete next.temp; set({ healing: next }); }}>{label}</button>
                ))}
              </span>
            )}
          </>}
        </div>

        {/* A CASTING POOL (9d2a): what this class's magic is cast from, only on a feature given one. */}
        <FieldName beside hint={HINTS['choices.pool']} style={small}>CASTING POOL</FieldName>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
          <ToggleSwitch label="HAS A CASTING POOL" on={!!feature.pool} style={{ alignSelf: 'start' }}
            onChange={(has) => set({ pool: has ? newPool(place.level, rests.map((r) => r.id)) : null })} />
          {feature.pool && <CastingPoolEditor definition={definition} api={api} pool={feature.pool} level={place.level} idOf={id} input={input} onChange={(pool) => set({ pool })} />}
        </div>

        {/* LEARNS SPELLS (9d4c): how a class's spells are learned, on a pick's feature (an item's teaches none). */}
        {!place.item && <>
        <FieldName beside hint={HINTS['choices.learns']} style={small}>LEARNS SPELLS</FieldName>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
          <ToggleSwitch label="TEACHES SPELLS" on={!!feature.learns} disabled={!feature.learns && !spells} style={{ alignSelf: 'start' }}
            onChange={(has) => set({ learns: has ? newLearns(place.level) : null })} />
          {!spells && <span style={{ ...why, fontSize: 11 }}>No spells yet to learn: set a type CAST FROM THE CASTING POOLS on ITEMS.</span>}
          {feature.learns && <LearnsSpellsEditor definition={definition} api={api} learns={feature.learns} own={place.own} idOf={id} input={input} uses={!!feature.uses} onChange={(learns) => set({ learns })} />}
        </div>
        </>}

        <FieldName beside hint={HINTS['choices.rolls']} style={small}>GIVES ROLLS</FieldName>
        {rolls.length
          ? <div role="group" aria-label="Gives rolls" style={row}>
              {rolls.map((r) => (
                <button key={r.id} type="button" aria-pressed={given.has(r.id)} style={choice(given.has(r.id))}
                  disabled={!given.has(r.id) && given.size >= LIMITS.rolls}
                  onClick={() => set({ rolls: given.has(r.id) ? (feature.rolls ?? []).filter((x) => x !== r.id) : [...(feature.rolls ?? []), r.id] })}>{r.label}</button>
              ))}
            </div>
          : <span style={{ ...why, fontSize: 11 }}>No rolls yet: make them on STATS &amp; RULES&apos; ROLLS tab.</span>}
        {/* Pressing one on the sheet (2026-12-28; approved mockup hits-and-defense, part 3): only a question where it has something to spend. */}
        {given.size > 0 && (feature.uses || feature.spends) && <>
          <FieldName beside hint={HINTS['choices.rollFree']} style={small}>ROLLING IT</FieldName>
          <div role="group" aria-label="Rolling it" style={row}>
            <button type="button" aria-pressed={!feature.roll_free} style={choice(!feature.roll_free)} onClick={() => set({ roll_free: undefined })}>{feature.uses ? 'SPENDS A USE' : 'SPENDS WHAT USING IT DOES'}</button>
            <button type="button" aria-pressed={!!feature.roll_free} style={choice(!!feature.roll_free)} onClick={() => set({ roll_free: true })}>SPENDS NOTHING</button>
          </div>
        </>}

        <FieldName beside hint={HINTS['choices.changes']} style={small}>CHANGES A ROLL</FieldName>
        <div role="group" aria-label="Changes a roll" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {changes.map((ch, i) => (
            <RollChangeRow key={i} definition={definition} api={api} i={i} change={ch} rolls={rolls} spends={!!(feature.uses || feature.spends)} input={input} button={choice} xBtn={xBtn} small={small}
              onChange={(next) => set({ changes: changes.map((x, j) => (j === i ? next : x)) })} onRemove={() => set({ changes: changes.filter((_, j) => j !== i) })} />
          ))}
          <div><button type="button" className="utility-btn" style={btn} disabled={!rolls.length || changes.length >= LIMITS.changes}
            onClick={() => set({ changes: [...changes, withChanges.length ? { roll: withChanges[0].id, change: withChanges[0].changes[0].id } : { roll: rolls[0].id, least: '' }] })}>+ CHANGE</button></div>
          {!rolls.length && <span style={{ ...why, fontSize: 11 }}>No rolls yet: make them on STATS &amp; RULES&apos; ROLLS tab.</span>}
        </div>

        {!place.item && <>
        <FieldName beside htmlFor={id('choice')} hint={HINTS['choices.choice']} style={small}>OPENS A LIST</FieldName>
        <select id={id('choice')} value={feature.choice ?? ''} style={{ ...input, justifySelf: 'start' }} onChange={(e) => set({ choice: e.target.value || null })}>
          <option value="">NOTHING</option>
          {otherLists.map((c) => <option key={c.id} value={c.id}>{(c.one || c.id).toUpperCase()}</option>)}
        </select>
        {feature.choice && <>
          <FieldName beside htmlFor={id('count')} hint={HINTS['choices.opensCount']} style={small}>HOW MANY</FieldName>
          <span style={row}>
            <input id={id('count')} type="number" min={1} max={LIMITS.opens} step={1} value={feature.choice_count ?? 1} style={{ ...input, width: 64 }}
              onChange={(e) => { const n = Math.trunc(Number(e.target.value)); if (Number.isFinite(n) && n >= 1) set({ choice_count: n }); }} />
            {opened && pickedOf(opened) === 'own' && (
              <span style={{ ...why, fontSize: 11, color: 'var(--warning)' }}>
                {(opened.many || opened.id).toUpperCase()} is picked on its own, so this only names it. Set it to THROUGH FEATURES or BOTH on its page for a pick here.
              </span>
            )}
          </span>
          {opened && <>
            <FieldName beside hint={HINTS['choices.only']} style={small}>ONLY</FieldName>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
              <NamedPicks one="option" label="Only" named={onlyNamed(opened, feature.only)} most={opened.options.length} found={(find) => optionsToName(opened, feature.only, find)} input={input}
                onName={(x) => set({ only: [...(feature.only ?? []), x] })} onDrop={(x) => set({ only: (feature.only ?? []).filter((o) => o !== x) })} />
              {!feature.only?.length && <span style={{ ...why, fontSize: 11 }}>None chosen: the whole list.</span>}
            </span>
          </>}
        </>}
        </>}
      </div>
      <div style={{ ...row, justifyContent: 'flex-end' }}>
        {/* A class's INCREASE (8L4): the button shows itself only there. */}
        {inc && <TurnIntoImprovement definition={definition} edit={edit} featureId={feature.id} name={name} />}
        {asking
          ? <span role="group" aria-label={`Delete ${name}`} style={row}>
              <span style={{ ...why, color: 'var(--danger)' }}>Delete {name}?</span>
              <button type="button" className="utility-btn danger-btn" style={btn} onClick={() => edit(place.remove(definition, feature.id))}>DELETE</button>
              <button type="button" className="utility-btn" style={btn} onClick={() => setAsking(false)}>KEEP</button>
            </span>
          : <button type="button" className="utility-btn danger-btn" style={btn} onClick={() => setAsking(true)}>DELETE FEATURE</button>}
      </div>
    </div>
  );
}

/** What a CASTING POOL's presets are sized by: the option's own level, or the first levelled list's (every class level), or @level. */
const poolLevel = (definition: Definition, own?: string): string => {
  if (own) return own;
  const levelled = choiceLists(definition).find((c) => c.levelled === true);
  return levelled ? levelNames(levelled).list : '@level';
};

export function FeaturesEditor({ definition, edit, list, option, api }: Props) {
  const levelled = unlocksByLevel(definition, list);
  const features = featureList(option);
  const place: FeaturePlace = {
    levelled, item: false, ownList: list.id, most: LIMITS.features, level: poolLevel(definition, list.levelled === true ? levelNames(list).options[option.id] : undefined),
    ...(list.levelled === true ? { classOf: list.one || list.id } : {}),
    // A class's, or a subclass's with its own spells (backend learning.js): its own list; any other pick's, every list.
    own: list.levelled === true || (list as { spell_lists?: unknown }).spell_lists === true ? `its own class's list (${(option.label || option.id).toUpperCase()})` : 'every list',
    patch: (def, featureId, patch) => withFeature(def, list.id, option.id, featureId, patch),
    remove: (def, featureId) => withoutFeature(def, list.id, option.id, featureId),
  };
  return (
    <FeaturesPanel definition={definition} edit={edit} features={features} place={place} api={api}
      onAdd={() => withNewFeature(definition, list.id, option.id, levelled && features.length ? Math.max(...features.map(levelOf)) : undefined)}
      none="None yet. A feature is what this pick gives a character: a bonus, uses a rest refills, a roll, another list to pick from, or words for the table." />
  );
}

/** An item's features on ITEMS (7e2b): the same form, never at a level, opening a list or giving an increase. */
export function ItemFeaturesEditor({ definition, edit, item, api }: { definition: Definition; edit: (next: Definition) => void; item: Item; api?: Props['api'] }) {
  const place: FeaturePlace = {
    levelled: false, item: true, ownList: null, most: ITEM_LIMITS.features, level: poolLevel(definition), own: 'every list',
    patch: (def, featureId, patch) => withItemFeature(def, item.id, featureId, patch),
    remove: (def, featureId) => withoutItemFeature(def, item.id, featureId),
  };
  return (
    <FeaturesPanel definition={definition} edit={edit} features={itemFeatures(item)} place={place} api={api}
      onAdd={() => withNewItemFeature(definition, item.id)}
      none="None yet. A feature is what the item does while it counts: a bonus, uses a rest refills, a roll, or words for the table." />
  );
}

/** The features of one place, grouped by the level each unlocks at where they do, + FEATURE, and the open one's form. */
function FeaturesPanel({ definition, edit, features, place, api, onAdd, none }: {
  definition: Definition; edit: (next: Definition) => void; features: Feature[]; place: FeaturePlace; api?: Props['api'];
  onAdd: () => { definition: Definition; id: string } | null; none: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  // In a list with levels (levelled, everyone's, or opened from one of those), by the level each unlocks at; otherwise all together.
  const levels = place.levelled ? [...new Set(features.map(levelOf))].sort((a, b) => a - b) : [null];
  const add = () => {
    const made = onAdd();
    if (!made) return;
    edit(made.definition);
    setOpen(made.id);
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ ...row, justifyContent: 'space-between' }}>
        <FieldName hint={HINTS['choices.features']} style={small}>FEATURES · {features.length} OF {place.most}</FieldName>
        <button type="button" className="utility-btn" style={btn} disabled={features.length >= place.most} onClick={add}>+ FEATURE</button>
      </div>
      {!features.length && <p style={{ ...why, fontSize: 11 }}>{none}</p>}
      {features.length > 0 && levels.map((lv) => (
        <section key={lv ?? 'all'} aria-label={lv === null ? 'Features' : `Level ${lv}`} style={{ display: 'flex', flexDirection: 'column', gap: 4, borderLeft: '2px solid var(--dark-green)', paddingLeft: 8 }}>
          {lv !== null && <span style={small}>LEVEL {lv}</span>}
          {features.filter((f) => lv === null || levelOf(f) === lv).map((f) => (
            <React.Fragment key={f.id}>
              <button type="button" aria-expanded={open === f.id} onClick={() => setOpen(open === f.id ? null : f.id)}
                style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', background: 'none', border: 0, padding: '3px 0', textAlign: 'left', cursor: 'pointer', fontFamily: 'monospace', fontSize: 12,
                  color: f.label.trim() ? 'var(--green)' : 'var(--danger)' }}>
                <span>{open === f.id ? '▾' : '▸'} {(f.label.trim() || 'NEEDS A NAME').toUpperCase()}</span>
                {kindsOf(f).map((k) => <Tag key={k} kind={k} />)}
              </button>
              {open === f.id && <FeatureForm key={`form:${f.id}`} definition={definition} edit={edit} place={place} feature={f} api={api} />}
            </React.Fragment>
          ))}
        </section>
      ))}
    </div>
  );
}
