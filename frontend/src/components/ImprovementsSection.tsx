import React, { useState } from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import type { BuilderPage } from '../sheets/builderSession';
import { HINTS } from '../sheets/builderHelp';
import { increaseGroups, NEW_INCREASE } from '../sheets/choices';
import { levelsSet } from '../sheets/levels';
import {
  LIMITS, improvementsOf, onOf, givesOf, givesWords, eachClassWords, pickLists, picksHere, withNewImprovement, withImprovement, withGives, withoutImprovement,
  type Gives, type Improvement,
} from '../sheets/improvements';
import { FieldName } from './HelpHint';
import { IncreaseRows } from './IncreaseRows';
import { LevelsAtField } from './LevelsAtField';
import { ToggleSwitch } from './ToggleSwitch';
import { WordsBox } from './WordsBox';
import { LearnsSpellsEditor } from './LearnsSpellsEditor';
import { hasSpells, newLearns } from '../sheets/learnsSpells';

// IMPROVEMENTS on LEVELS (8L2a; approved mockup docs/mockups/feature-at-levels.html, 2026-12-02; the user: "we should be
// defining ASI sooner in the system process and they can just add it to the level under a class level they want ASIs").
// Each made once: its name, words, what it GIVES (POINTS, A PICK, POINTS OR A PICK) and ITS LEVELS, ON EACH CLASS (each
// class's row on CHOICES, under HIT DIE) or ONE FOR ALL by character level, here. Each row opens with its ✎.

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const why: React.CSSProperties = { fontSize: 12, lineHeight: 1.45, opacity: 0.85, margin: 0 };
const btn: React.CSSProperties = { fontFamily: 'monospace', fontSize: 11, letterSpacing: 1, padding: '4px 9px' };
const input: React.CSSProperties = {
  background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', fontFamily: 'monospace', fontSize: 12, padding: '4px 6px', minWidth: 0, boxSizing: 'border-box',
};
const panel: React.CSSProperties = { border: '1px solid var(--dark-green)', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 };
const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: '130px minmax(0, 1fr)', gap: '8px 12px', alignItems: 'center' };
const row: React.CSSProperties = { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' };
const segGroup: React.CSSProperties = { display: 'inline-flex', flexWrap: 'wrap', border: '1px solid var(--green)', justifySelf: 'start' };
const seg = (on: boolean): React.CSSProperties => ({
  background: on ? 'var(--green)' : 'none', color: on ? 'var(--black)' : 'var(--green)', border: 0, fontFamily: 'monospace', fontSize: 11, padding: '3px 10px', cursor: 'pointer',
});
const note: React.CSSProperties = { ...why, fontSize: 11, color: 'var(--warning)', opacity: 1 };

const GIVES: [Gives, string][] = [['points', 'POINTS'], ['pick', 'A PICK'], ['either', 'POINTS OR A PICK']];

type Api = Pick<ReturnType<typeof systemsApi>, 'previewFormulas'>;

function ImprovementForm({ definition, edit, imp, onGoTo, api }: { definition: Definition; edit: (next: Definition) => void; imp: Improvement; api?: Api; onGoTo?: (page: BuilderPage) => void }) {
  const [asking, setAsking] = useState(false);
  const set = (patch: Partial<Omit<Improvement, 'id'>>) => edit(withImprovement(definition, imp.id, patch));
  const id = (part: string) => `improvement-${imp.id}-${part}`;
  const gives = givesOf(imp);
  const lists = pickLists(definition);
  const listId = gives === 'pick' ? imp.choice : imp.increase?.instead;
  const picked = lists.find((c) => c.id === listId);
  const top = levelsSet(definition).top;
  const name = imp.label.trim() || 'this improvement';
  const setList = (next: string) => (gives === 'pick' ? set({ choice: next }) : set({ increase: { ...(imp.increase ?? NEW_INCREASE), instead: next } }));
  return (
    <div role="group" aria-label={`Improvement ${imp.label || imp.id}`} style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '10px 12px', border: '1px solid var(--green)', background: 'color-mix(in srgb, var(--green) 4%, transparent)' }}>
      <div style={grid}>
        <FieldName beside htmlFor={id('name')} hint={HINTS['levels.impName']} style={small}>NAME</FieldName>
        <input id={id('name')} type="text" maxLength={LIMITS.label} value={imp.label} style={input}
          aria-invalid={!imp.label.trim() ? true : undefined} onChange={(e) => set({ label: e.target.value })} />
        <FieldName beside htmlFor={id('text')} hint={HINTS['choices.text']} style={small}>WORDS</FieldName>
        <WordsBox definition={definition} api={api} id={id('text')} label={`${imp.label.trim() || imp.id} words`} maxLength={1000} value={imp.text ?? ''} inputStyle={input}
          onChange={(text) => set({ text })} />
        <FieldName beside hint={HINTS['levels.impGives']} style={small}>GIVES</FieldName>
        <span role="group" aria-label={`${name}: gives`} style={segGroup}>
          {GIVES.map(([g, words]) => <button key={g} type="button" aria-pressed={gives === g} style={seg(gives === g)} onClick={() => edit(withGives(definition, imp.id, g))}>{words}</button>)}
        </span>
        {gives !== 'pick' && <IncreaseRows definition={definition} inc={imp.increase ?? NEW_INCREASE} onChange={(increase) => set({ increase })} idOf={id} input={input} />}
        {gives !== 'points' && <>
          <FieldName beside htmlFor={id('list')} hint={HINTS['levels.impPick']} style={small}>{gives === 'pick' ? 'PICKS' : 'OR INSTEAD'}</FieldName>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
            <span style={row}>
              {lists.length > 0 && (
                <select id={id('list')} value={listId ?? ''} style={input} onChange={(e) => setList(e.target.value)}>
                  {!picked && <option value={listId ?? ''}>PICK ONE</option>}
                  {lists.map((c) => <option key={c.id} value={c.id}>A {(c.one || c.id).toUpperCase()}</option>)}
                </select>
              )}
              {onGoTo && <button type="button" className="utility-btn" style={btn} onClick={() => onGoTo('choices')}>MAKE A LIST ON CHOICES</button>}
            </span>
            {!lists.length && <span style={{ ...why, fontSize: 11 }}>No list to pick from yet: make one on CHOICES, like Feats or Talents.</span>}
            {picked && !picksHere(picked) && (
              <span style={note}>{(picked.many || picked.id).toUpperCase()} is picked on its own, so there is nothing to pick here. Set it to THROUGH FEATURES or BOTH on its page.</span>
            )}
          </span>
        </>}
        <FieldName beside hint={HINTS['levels.impOn']} style={small}>ITS LEVELS</FieldName>
        <span role="group" aria-label={`${name}: where its levels are set`} style={segGroup}>
          <button type="button" aria-pressed={onOf(imp) === 'class'} style={seg(onOf(imp) === 'class')} onClick={() => set({ on: 'class' })}>ON EACH CLASS</button>
          <button type="button" aria-pressed={onOf(imp) === 'all'} style={seg(onOf(imp) === 'all')} onClick={() => set({ on: 'all' })}>ONE FOR ALL</button>
        </span>
        {onOf(imp) === 'all' && <>
          <FieldName beside hint={HINTS['levels.impAt']} style={small}>AT CHARACTER LEVEL</FieldName>
          <LevelsAtField name={name} value={imp.at ?? null} top={top} onChange={(at) => { if (at) set({ at }); }} />
        </>}
        {/* LEARNS SPELLS (9d4c), on each time it comes, as a feature's: 2 more spells at each Mage level. */}
        <FieldName beside hint={HINTS['choices.learns']} style={small}>LEARNS SPELLS</FieldName>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
          <ToggleSwitch label="TEACHES SPELLS" on={!!imp.learns} disabled={!imp.learns && !hasSpells(definition)} style={{ alignSelf: 'start' }}
            onChange={(has) => set({ learns: has ? newLearns('@level') : undefined })} />
          {!imp.learns && !hasSpells(definition) && <span style={{ ...why, fontSize: 11 }}>No spells yet to learn: set a type CAST FROM THE CASTING POOLS on ITEMS.</span>}
          {imp.learns && <LearnsSpellsEditor definition={definition} api={api} learns={imp.learns} own={onOf(imp) === 'class' ? 'each class\'s own list' : 'every list'} idOf={id} input={input}
            onChange={(learns) => set({ learns })} />}
        </span>
      </div>
      <p aria-label={`${name} in words`} style={{ ...why, fontSize: 11, color: 'var(--cyan)', opacity: 1 }}>
        {givesWords(definition, imp, increaseGroups(definition))} {onOf(imp) === 'class' ? eachClassWords(definition, imp, top) : 'By character level, whatever the class.'}
      </p>
      <div style={{ ...row, justifyContent: 'flex-end' }}>
        {asking
          ? <span role="group" aria-label={`Delete ${name}`} style={row}>
              <span style={{ ...why, color: 'var(--danger)' }}>Delete {name}{onOf(imp) === 'class' ? ', and every class\'s levels for it' : ''}?</span>
              <button type="button" className="utility-btn danger-btn" style={btn} onClick={() => edit(withoutImprovement(definition, imp.id))}>DELETE</button>
              <button type="button" className="utility-btn" style={btn} onClick={() => setAsking(false)}>KEEP</button>
            </span>
          : <button type="button" className="utility-btn danger-btn" style={btn} onClick={() => setAsking(true)}>DELETE IMPROVEMENT</button>}
      </div>
    </div>
  );
}

export function ImprovementsSection({ definition, edit, onGoTo, api }: { definition: Definition; edit: (next: Definition) => void; api?: Api; onGoTo?: (page: BuilderPage) => void }) {
  const imps = improvementsOf(definition);
  const [open, setOpen] = useState<string | null>(null);
  const add = () => {
    const made = withNewImprovement(definition);
    if (!made) return;
    edit(made.definition);
    setOpen(made.id);
  };
  return (
    <section aria-label="Improvements" style={panel}>
      <div style={{ ...row, justifyContent: 'space-between' }}>
        <FieldName hint={HINTS['levels.imps']} style={small}>IMPROVEMENTS · {imps.length} OF {LIMITS.improvements}</FieldName>
        <button type="button" className="utility-btn" style={btn} disabled={imps.length >= LIMITS.improvements} onClick={add}>+ IMPROVEMENT</button>
      </div>
      {!imps.length && <p style={{ ...why, fontSize: 11 }}>None yet. An improvement comes again and again as characters go up: an Ability Score Improvement, boosts, a talent every few levels.</p>}
      {imps.map((imp) => (
        <React.Fragment key={imp.id}>
          <div style={{ ...row, justifyContent: 'space-between' }}>
            <span style={{ fontFamily: 'monospace', fontSize: 12, color: imp.label.trim() ? 'var(--green)' : 'var(--danger)' }}>
              {(imp.label.trim() || 'NEEDS A NAME').toUpperCase()} <span style={{ ...small, opacity: 0.6 }}>· {onOf(imp) === 'class' ? 'ON EACH CLASS' : 'ONE FOR ALL'}</span>
            </span>
            <button type="button" className="utility-btn" style={{ ...btn, padding: '2px 8px' }} aria-expanded={open === imp.id}
              aria-label={`Edit ${imp.label || imp.id}`} onClick={() => setOpen(open === imp.id ? null : imp.id)}>✎</button>
          </div>
          {open === imp.id && <ImprovementForm key={`form:${imp.id}`} definition={definition} edit={edit} imp={imp} onGoTo={onGoTo} api={api} />}
        </React.Fragment>
      ))}
    </section>
  );
}
