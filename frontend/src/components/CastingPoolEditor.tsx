import React from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import {
  PRESETS, SHAPES, HOWS, POOL_LIMITS, withPreset, withShape, levelsOf, withNextLevel, withoutLevel, withRefill, withRest, refillWords, withPrepares, withCasting,
  type CastingPool,
} from '../sheets/castingPools';
import { POINT_SHARES, SHARES, sharedOn, sharesOf, withShares } from '../sheets/sharedSlots';
import { ToggleSwitch } from './ToggleSwitch';
import { refillRests } from '../sheets/choices';
import { HINTS } from '../sheets/builderHelp';
import { FieldName } from './HelpHint';
import { useFormulaBox } from '../hooks/useFormulaBox';

// A feature's CASTING POOL (9d2a; approved mockup docs/mockups/magic-pools.html, 2026-12-08): PRESETS that write one for the
// class's level, its name, its SHAPE (BY SPELL LEVEL, ONE LEVEL or POINTS) and the size that shape takes, each a formula box,
// then which rests refill it and how much; and (9d6e2a; approved mockup class-spell-hit) what the class's spells roll to hit and
// what their saves are against. What it reads and writes is sheets/castingPools.ts.

interface Props {
  definition: Definition;
  api?: Pick<ReturnType<typeof systemsApi>, 'previewFormulas'>;
  pool: CastingPool;
  /** The class's level name its presets are sized by: `@wizard_level`. */
  level: string;
  /** For the boxes' ids: the feature's. */
  idOf: (part: string) => string;
  onChange: (pool: CastingPool) => void;
  input: React.CSSProperties;
}

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const words: React.CSSProperties = { fontSize: 11, lineHeight: 1.45, opacity: 0.85 };
const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: '110px minmax(0, 1fr)', gap: '8px 10px', alignItems: 'start' };
const seg = (on: boolean): React.CSSProperties => ({
  background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : 'var(--green)', border: '1px solid var(--dark-green)', fontFamily: 'monospace', fontSize: 11, padding: '2px 8px', cursor: 'pointer',
});
const xBtn: React.CSSProperties = { fontFamily: 'monospace', fontSize: 11, padding: '2px 7px', color: 'var(--danger)', borderColor: 'var(--danger)' };

/** One formula box with its words under it, for a size or an amount. */
export function PoolFormula({ definition, api, value, label, placeholder, input, onChange, kind = 'formula', after, maxLength }: {
  definition: Definition; api?: Props['api']; value: string; label: string; placeholder: string; input: React.CSSProperties; onChange: (text: string) => void;
  kind?: 'formula' | 'refill' | 'dc'; after?: React.ReactNode; maxLength?: number;
}) {
  const box = useFormulaBox({ definition, api, kind, value, onChange, label, placeholder, maxLength, inputStyle: input });
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
      <span style={{ display: 'grid', gridTemplateColumns: after ? 'minmax(0, 1fr) auto' : 'minmax(0, 1fr)', gap: 6, alignItems: 'center' }}>{box.field}{after}</span>
      {box.help}
    </span>
  );
}

export function CastingPoolEditor({ definition, api, pool, level, idOf, onChange, input }: Props) {
  const rests = refillRests(definition);
  const restIds = rests.map((r) => r.id);
  const shape = SHAPES.find((s) => s.id === pool.shape) ?? SHAPES[0];
  const how = pool.refill?.how ?? 'all';
  const ticked = new Set(pool.refill?.rests ?? []);
  const levels = levelsOf(pool);
  return (
    <div role="group" aria-label="Casting pool" style={{ ...grid, padding: '8px 10px', border: '1px solid var(--dark-green)' }}>
      <FieldName beside hint={HINTS['choices.poolPresets']} style={small}>PRESETS</FieldName>
      <span role="group" aria-label="Presets" style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {PRESETS.map((p) => (
          <button key={p.id} type="button" style={seg(false)} onClick={() => onChange(withPreset(pool, p.id, level, restIds))}>{p.label}</button>
        ))}
      </span>

      <FieldName beside htmlFor={idOf('pool-name')} hint={HINTS['choices.poolName']} style={small}>CALLED</FieldName>
      <input id={idOf('pool-name')} type="text" maxLength={POOL_LIMITS.name} value={pool.name} style={input}
        aria-invalid={!pool.name.trim() ? true : undefined} onChange={(e) => onChange({ ...pool, name: e.target.value })} />

      <FieldName beside hint={HINTS['choices.poolShape']} style={small}>SHAPE</FieldName>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span role="group" aria-label="Shape" style={{ display: 'inline-flex', flexWrap: 'wrap' }}>
          {SHAPES.map((s) => (
            <button key={s.id} type="button" aria-pressed={pool.shape === s.id} style={seg(pool.shape === s.id)} onClick={() => onChange(withShape(pool, s.id))}>{s.label}</button>
          ))}
        </span>
        <span style={words}>{shape.words}</span>
      </span>

      {pool.shape === 'level' && levels.map((lv) => (
        <React.Fragment key={lv}>
          <FieldName beside style={small}>LEVEL {lv}</FieldName>
          <PoolFormula definition={definition} api={api} value={pool.levels?.[String(lv)] ?? ''} label={`Slots at spell level ${lv}`} placeholder="2 · @wizard_level" input={input}
            onChange={(text) => onChange({ ...pool, levels: { ...pool.levels, [String(lv)]: text } })}
            after={levels.length > 1
              ? <button type="button" className="utility-btn" style={xBtn} aria-label={`Remove spell level ${lv}`} onClick={() => onChange(withoutLevel(pool, lv))}>×</button>
              : undefined} />
        </React.Fragment>
      ))}
      {pool.shape === 'level' && <>
        <span />
        <span><button type="button" className="utility-btn" style={{ fontFamily: 'monospace', fontSize: 11, padding: '4px 9px' }} disabled={(levels[levels.length - 1] ?? 0) >= POOL_LIMITS.levels}
          onClick={() => onChange(withNextLevel(pool))}>+ SPELL LEVEL</button></span>
      </>}
      {pool.shape !== 'level' && <>
        <FieldName beside hint={HINTS['choices.poolCount']} style={small}>HOW MANY</FieldName>
        <PoolFormula definition={definition} api={api} value={pool.count ?? ''} label={pool.shape === 'one' ? 'How many slots' : 'How many points'} placeholder="2 · @warlock_level" input={input}
          onChange={(text) => onChange({ ...pool, count: text })} />
      </>}
      {pool.shape === 'one' && <>
        <FieldName beside hint={HINTS['choices.poolAt']} style={small}>ALL CAST AT</FieldName>
        <PoolFormula definition={definition} api={api} value={pool.at ?? ''} label="The level every slot is cast at" placeholder="1 · ceil(@warlock_level / 2)" input={input}
          onChange={(text) => onChange({ ...pool, at: text })} />
      </>}

      {/* SHARES (approved mockup shared-slots, section 2): only while the game's casters share, and never PACT MAGIC's one level. */}
      {pool.shape !== 'one' && sharedOn(definition) && (() => {
        const of = pool.shape === 'points' ? POINT_SHARES : SHARES;
        const now = of.find((s) => s.id === sharesOf(pool)) ?? of[0];
        return (
          <>
            <FieldName beside hint={HINTS['choices.poolShares']} style={small}>SHARES</FieldName>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span role="group" aria-label="Shares" style={{ display: 'inline-flex', flexWrap: 'wrap' }}>
                {of.map((s) => <button key={s.id} type="button" aria-pressed={s.id === now.id} style={seg(s.id === now.id)} onClick={() => onChange(withShares(pool, s.id))}>{s.label}</button>)}
              </span>
              <span style={words}>{now.words}</span>
            </span>
          </>
        );
      })()}

      <FieldName beside hint={HINTS['choices.poolRefill']} style={small}>REFILLED BY</FieldName>
      <span role="group" aria-label="Refilled by" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px' }}>
        {rests.map((r) => (
          <label key={r.id} style={{ display: 'inline-flex', gap: 5, alignItems: 'center', fontSize: 11 }}>
            <input type="checkbox" checked={ticked.has(r.id)} onChange={(e) => onChange(withRest(pool, r.id, e.target.checked))} /> {r.label}
          </label>
        ))}
        {!rests.length && <span style={words}>No rests yet: make them on RESTS.</span>}
      </span>

      <FieldName beside style={small}>HOW MUCH</FieldName>
      <span role="group" aria-label="How much comes back" style={{ display: 'inline-flex', flexWrap: 'wrap' }}>
        {HOWS.map((h) => (
          <button key={h.id} type="button" aria-pressed={how === h.id} style={seg(how === h.id)} onClick={() => onChange(withRefill(pool, { how: h.id }))}>{h.label}</button>
        ))}
      </span>
      {how === 'by' && <>
        <FieldName beside style={small}>BY</FieldName>
        <PoolFormula definition={definition} api={api} kind="refill" value={pool.refill?.by ?? ''} label="How much comes back" placeholder="1d4 · @int_mod" input={input}
          onChange={(text) => onChange(withRefill(pool, { by: text }))} />
      </>}
      <span />
      <span role="status" aria-label="Refill in words" style={words}>{refillWords(pool, rests)}</span>

      {/* THIS CLASS PREPARES (9d3b1; approved mockup spells-at-the-table, answer 2A). */}
      <FieldName beside hint={HINTS['choices.poolPrepares']} style={small}>PREPARES SPELLS</FieldName>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <ToggleSwitch label="THIS CLASS PREPARES" on={!!pool.prepares} style={{ alignSelf: 'start' }} onChange={(on) => onChange(withPrepares(pool, on))} />
        <span style={words}>{pool.prepares
          ? 'Its spells wait in the book until PREPARED, in the slot their type says.'
          : 'Its spells are always ready once known, as a Warlock\'s or a Sorcerer\'s are.'}</span>
      </span>

      {/* What this class's spells roll to hit, and what their saves are against (9d6e2a). Dice for the one, a number for the other. */}
      <FieldName beside hint={HINTS['choices.poolHit']} style={small}>SPELL HIT</FieldName>
      <PoolFormula definition={definition} api={api} kind="refill" value={pool.hit ?? ''} label="Spell hit" placeholder="1d20 + @int_mod + @prof" maxLength={POOL_LIMITS.formula} input={input}
        onChange={(text) => onChange(withCasting(pool, { hit: text }))} />
      <FieldName beside hint={HINTS['choices.poolDc']} style={small}>SAVE DC</FieldName>
      <PoolFormula definition={definition} api={api} kind="dc" value={pool.dc ?? ''} label="Save DC" placeholder="8 + @int_mod + @prof" maxLength={POOL_LIMITS.formula} input={input}
        onChange={(text) => onChange(withCasting(pool, { dc: text }))} />
      <FieldName beside hint={HINTS['choices.poolMod']} style={small}>MODIFIER</FieldName>
      <PoolFormula definition={definition} api={api} value={pool.mod ?? ''} label="Modifier" placeholder="@int_mod" maxLength={POOL_LIMITS.formula} input={input}
        onChange={(text) => onChange(withCasting(pool, { mod: text }))} />
    </div>
  );
}
