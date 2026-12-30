import React from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import { allStats } from '../sheets/statsRules';
import { MOST_PLUS, plusWords, readsTie, rolledOnes, rollOf, skillHitOf, skillHitText, skillHitWords, type SkillHit } from '../sheets/skillHit';
import { useFormulaReads } from '../hooks/useFormulaReads';
import { HINTS } from '../sheets/builderHelp';
import { HelpHint } from './HelpHint';

// A weapon's HIT as one of the game's own rolls, on its card in ITEMS (approved mockup docs/mockups/weapon-rolls.html, part 1, 2026-12-29):
// TYPED DICE or A SKILL'S ROLL, and for a skill's, ROLLS which, WITH which stat, PLUS a number, and an example of what it comes to. What it
// offers and writes is sheets/skillHit.ts.

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const btn: React.CSSProperties = { fontFamily: 'monospace', fontSize: 11, letterSpacing: 1, padding: '3px 9px' };
const input: React.CSSProperties = {
  background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', fontFamily: 'monospace', fontSize: 12, padding: '4px 6px', minWidth: 0, maxWidth: '100%', boxSizing: 'border-box',
};
const row: React.CSSProperties = { display: 'flex', gap: '6px 12px', flexWrap: 'wrap', alignItems: 'center' };
const pair: React.CSSProperties = { display: 'inline-flex', gap: 6, alignItems: 'center', minWidth: 0 };

/** Which way it rolls. A game with no roll of its own yet has only the first, and says why. */
export function HitWays({ definition, name, skill, onPick, disabled = false }: { definition: Definition; name: string; skill: boolean; onPick: (skill: boolean) => void; disabled?: boolean }) {
  const none = !rolledOnes(definition).length;
  return (
    <span role="group" aria-label={`${name} rolls`} style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', ...(disabled ? { opacity: 0.4 } : {}) }}>
      {([['TYPED DICE', false], ['A SKILL\'S ROLL', true]] as [string, boolean][]).map(([label, on]) => (
        <button key={label} type="button" className={`utility-btn${skill === on ? ' active' : ''}`} aria-pressed={skill === on} disabled={disabled || (on && !skill && none)} style={btn}
          title={on && none ? 'Make a roll on ROLLS first, and say what it is ROLLED BY' : undefined} onClick={() => { if (skill !== on) onPick(on); }}>{label}</button>
      ))}
      <HelpHint text={HINTS['items.hitRolls']} />
    </span>
  );
}

export function SkillHitPicker({ definition, api, name, value, onChange, id, disabled = false }: {
  definition: Definition; api?: ReturnType<typeof systemsApi>;
  /** What its boxes are called, for a screen reader: "Pistol HIT". */
  name: string;
  value: string; onChange: (text: string) => void; id?: string; disabled?: boolean;
}) {
  const ones = rolledOnes(definition);
  const hit = skillHitOf(definition, value);
  const one = ones.find((o) => o.id === hit?.field);
  const roll = hit ? rollOf(definition, hit) : undefined;
  const read = useFormulaReads(definition, api, disabled ? [] : [{ key: 'hit', text: value, kind: 'hit' }]).hit;
  const { words, bad } = skillHitWords(definition, hit, read);
  const set = (patch: Partial<SkillHit>) => onChange(skillHitText(definition, { field: '', plus: 0, ...hit, ...patch }));
  const stats = allStats(definition);
  const tied = stats.find((s) => s.id === one?.tie);
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, ...(disabled ? { opacity: 0.4 } : {}) }}>
      <span style={row}>
        <label style={pair}>
          <span style={small}>ROLLS</span>
          <select id={id} aria-label={`${name} rolls which`} value={one?.id ?? ''} disabled={disabled} style={input} onChange={(e) => onChange(skillHitText(definition, { field: e.target.value, plus: hit?.plus ?? 0 }))}>
            {!one && <option value="" disabled>PICK ONE</option>}
            {ones.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </label>
        {/* Only a skill with more than one roll of its own is asked which. */}
        {one && one.rolls.length > 1 && (
          <label style={pair}>
            <span style={small}>AS</span>
            <select aria-label={`${name} as which roll`} value={roll!.id} disabled={disabled} style={input} onChange={(e) => set({ roll: e.target.value })}>
              {one.rolls.map((r) => <option key={r.id} value={r.id}>{(r.label || r.id).toUpperCase()}</option>)}
            </select>
          </label>
        )}
        {roll && readsTie(roll) && (
          <label style={pair}>
            <span style={small}>WITH</span>
            <select aria-label={`${name} with which stat`} value={hit!.with ?? tied?.id ?? ''} disabled={disabled} style={input} onChange={(e) => set({ with: e.target.value || undefined })}>
              {!tied && <option value="">NONE (AS ALWAYS)</option>}
              {stats.map((s) => <option key={s.id} value={s.id}>{(s.label || s.id).toUpperCase()}{s.id === tied?.id ? ' (AS ALWAYS)' : ''}</option>)}
            </select>
          </label>
        )}
        {roll && (
          <label style={pair}>
            <span style={small}>PLUS</span>
            <input type="number" aria-label={`${name} plus`} min={-MOST_PLUS} max={MOST_PLUS} step={1} placeholder="0" value={hit!.plus || ''} disabled={disabled} style={{ ...input, width: 64 }}
              onChange={(e) => set({ plus: Number(e.target.value) || 0 })} />
            <span style={{ fontSize: 11, opacity: 0.85 }}>{plusWords(roll)}</span>
          </label>
        )}
      </span>
      {!disabled && words && <span role="status" aria-label={`${name} in words`} style={{ fontSize: 12, lineHeight: 1.45, color: bad ? 'var(--danger)' : 'var(--cyan)' }}>{words}</span>}
    </span>
  );
}
