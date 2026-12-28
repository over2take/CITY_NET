import React, { useState } from 'react';
import type { Definition } from '../sheets/systemsApi';
import { defenseRule, withDefenseRule, defenseChoices, defenseRuleWords } from '../sheets/sheetDefense';
import { HINTS } from '../sheets/builderHelp';
import { FieldName } from './HelpHint';

// WHAT AN ATTACK MUST BEAT, under CRITICAL HITS on the DAMAGE TYPES page (approved mockup docs/mockups/hits-and-defense.html, section 2, all
// A, 2026-12-28): a token's defense TYPED ON THE TOKEN, as ever, or FROM THE SHEET, a stat or formula of its, and another against ranged
// attacks. What it reads and writes is sheets/sheetDefense.ts.

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const why: React.CSSProperties = { fontSize: 11, lineHeight: 1.45, opacity: 0.85, margin: 0 };
const select: React.CSSProperties = {
  background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', fontFamily: 'monospace', fontSize: 12, padding: '4px 6px', justifySelf: 'start', maxWidth: '100%', minWidth: 0,
};
const choice = (on: boolean): React.CSSProperties => ({
  fontFamily: 'monospace', fontSize: 11, letterSpacing: 1, padding: '4px 9px', borderStyle: 'solid', background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : 'var(--green)',
});

export function AttackMustBeat({ definition, edit }: { definition: Definition; edit: (next: Definition) => void }) {
  const rule = defenseRule(definition);
  // What was picked, given back when FROM THE SHEET is picked again.
  const [held, setHeld] = useState({ is: '', ranged: '' });
  const groups = defenseChoices(definition);
  const has = (id: string) => groups.some((g) => g.items.some((i) => i.id === id));
  const options = groups.map((g) => (
    <optgroup key={g.group} label={g.group}>{g.items.map((i) => <option key={i.id} value={i.id}>{i.label.toUpperCase()}</option>)}</optgroup>
  ));
  // One that is gone from the draft still shows, for the problem said about it.
  const gone = (id: string) => (id && !has(id) ? <option value={id}>{id}</option> : null);
  return (
    <section aria-label="What an attack must beat" style={{ borderTop: '1px solid var(--dark-green)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={small}>WHAT AN ATTACK MUST BEAT</span>
      <div style={{ display: 'grid', gridTemplateColumns: '130px minmax(0, 1fr)', gap: '8px 12px', alignItems: 'center' }}>
        <FieldName beside hint={HINTS['damage.defense']} style={small}>DEFENSE</FieldName>
        <span role="group" aria-label="Defense" style={{ display: 'inline-flex', flexWrap: 'wrap' }}>
          <button type="button" className="utility-btn" aria-pressed={!rule} style={choice(!rule)}
            onClick={() => { if (rule) setHeld(rule); edit(withDefenseRule(definition, null)); }}>TYPED ON THE TOKEN</button>
          <button type="button" className="utility-btn" aria-pressed={!!rule} style={choice(!!rule)}
            onClick={() => { if (!rule) edit(withDefenseRule(definition, held)); }}>FROM THE SHEET</button>
        </span>
        {rule && <>
          <FieldName beside htmlFor="defense-is" hint={HINTS['damage.defenseIs']} style={small}>IT IS</FieldName>
          <select id="defense-is" value={rule.is} style={select} onChange={(e) => edit(withDefenseRule(definition, { ...rule, is: e.target.value }))}>
            {!rule.is && <option value="">PICK ONE</option>}{gone(rule.is)}{options}
          </select>
          <FieldName beside htmlFor="defense-ranged" hint={HINTS['damage.defenseRanged']} style={small}>AGAINST RANGED</FieldName>
          <select id="defense-ranged" value={rule.ranged} style={select} onChange={(e) => edit(withDefenseRule(definition, { ...rule, ranged: e.target.value }))}>
            <option value="">THE SAME</option>{gone(rule.ranged)}{options}
          </select>
        </>}
      </div>
      <p role="status" aria-label="What an attack must beat in words" style={why}>{defenseRuleWords(definition)}</p>
    </section>
  );
}
