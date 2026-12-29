import React, { useMemo, useState } from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import { LIMITS, bringsOf, withTierList, type Brought, type Tier } from '../sheets/npcs';
import { itemTypes, ownTypes, nameOf, typeOf } from '../sheets/itemTypes';
import { itemList } from '../sheets/items';
import { resistancesIn } from '../sheets/resistances';
import { asItem, newThing, thingAs, thingColumns, thingFrom, thingPlays, thingWords, withThing } from '../sheets/tierThings';
import { HINTS } from '../sheets/builderHelp';
import { canAttack } from '../sheets/attackWays';
import { AnimationPicker, ItemAttacks } from './AttacksPicker';
import { FieldName } from './HelpHint';
import { ThingValues } from './ItemTypesSection';
import { ResistanceRows } from './ResistanceRows';
import { NameBox, blankProblem } from './SheetPage';

// What an NPC tier brings beside its numbers (approved mockup docs/mockups/features-and-dice.html, 2026-12-28), under STARTS WITH on the
// NPCS page: items of the game's, found by name, and things of its own (WRITE ONE), a line of any of ITEMS' types on no list, opened
// with its ✎; and what it resists, as a feature's. What it reads and writes is sheets/npcs.ts and sheets/tierThings.ts.

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const why: React.CSSProperties = { fontSize: 12, lineHeight: 1.45, opacity: 0.85 };
const btn: React.CSSProperties = { fontFamily: 'monospace', fontSize: 11, letterSpacing: 1, padding: '4px 9px' };
const tag: React.CSSProperties = { fontSize: 9, letterSpacing: 1, border: '1px solid currentColor', padding: '0 4px', color: 'var(--cyan)', whiteSpace: 'nowrap' };
const input: React.CSSProperties = { background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', fontFamily: 'monospace', fontSize: 12, padding: '4px 6px', minWidth: 0, boxSizing: 'border-box' };
const row: React.CSSProperties = { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' };

interface Props {
  definition: Definition;
  edit: (next: Definition) => void;
  api?: ReturnType<typeof systemsApi>;
  tier: Tier;
}

/** A thing of its own opened: its name, its type, and a field for each of the type's columns. */
function ThingForm({ definition, api, thing, onChange, onDone }: { definition: Definition; api?: Props['api']; thing: Brought; onChange: (thing: Brought) => void; onDone: () => void }) {
  // The same draft until something changes, so its formulas are asked about only then.
  const draft = useMemo(() => withThing(definition, thing), [definition, thing]);
  const types = ownTypes(definition) ? itemTypes(definition) : [];
  const type = typeOf(definition, thing.type);
  return (
    <div role="region" aria-label={`${thing.name || 'Thing'}, opened`} style={{ border: '1px solid var(--cyan)', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'max-content minmax(0, 1fr)', gap: '8px 10px', alignItems: 'start' }}>
        <FieldName beside style={small}>NAME</FieldName>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2, justifySelf: 'start' }}>
          <NameBox value={thing.name ?? ''} aria="Thing name" max={LIMITS.thing} problem={blankProblem('thing')} onChange={(name) => { if (name.trim()) onChange({ ...thing, name }); }} />
        </span>
        {types.length > 0 && <>
          <FieldName beside htmlFor="thing-type" style={small}>TYPE</FieldName>
          <select id="thing-type" value={thing.type ?? types[0].id} style={{ ...input, justifySelf: 'start' }} onChange={(e) => onChange(thingAs(definition, thing, e.target.value))}>
            {types.map((t) => <option key={t.id} value={t.id}>{nameOf(t).toUpperCase()}</option>)}
          </select>
        </>}
        {/* As an item's (2026-12-29): a rock thrown by a game's melee weapons is RANGED. */}
        {types.length > 0 && canAttack(type) && <>
          <FieldName beside htmlFor="thing-attacks" hint={HINTS['npcs.attacks']} style={small}>ATTACKS</FieldName>
          <ItemAttacks type={type} attacks={thing.attacks} id="thing-attacks" style={input} onChange={(attacks) => onChange(thingPlays(thing, { attacks }))} />
          <FieldName beside htmlFor="thing-animation" hint={HINTS['items.animation']} style={small}>ANIMATION</FieldName>
          <AnimationPicker definition={definition} type={type} item={asItem(thing)} name={thing.name || 'Thing'} id="thing-animation" style={input} onChange={(animation) => onChange(thingPlays(thing, { animation }))} />
        </>}
        <ThingValues definition={draft} edit={(next) => onChange(thingFrom(next, thing))} api={api} item={asItem(thing)} columns={thingColumns(definition, thing)} />
      </div>
      <span style={{ ...row, justifyContent: 'flex-end' }}><button type="button" className="utility-btn active" style={btn} onClick={onDone}>DONE</button></span>
    </div>
  );
}

export function TierBrings({ definition, edit, api, tier }: Props) {
  const [opened, setOpened] = useState<number | null>(null);
  const [finding, setFinding] = useState(false);
  const [find, setFind] = useState('');
  const brings = bringsOf(tier);
  const items = itemList(definition);
  const set = (next: Brought[]) => edit(withTierList(definition, tier.id, 'brings', next));
  const change = (at: number, thing: Brought) => set(brings.map((b, i) => (i === at ? thing : b)));
  const full = brings.length >= LIMITS.brings;
  const typed = find.trim().toLowerCase();
  const found = items.filter((i) => !brings.some((b) => b.item === i.id) && (i.label || i.id).toLowerCase().includes(typed)).slice(0, 8);
  const add = (id: string) => { set([...brings, { item: id }]); setFinding(false); setFind(''); };
  const typeName = (id?: string) => { const t = ownTypes(definition) ? itemTypes(definition).find((x) => x.id === id) : undefined; return t ? (t.one?.trim() || nameOf(t)).toUpperCase() : null; };
  return (
    <>
      <div role="group" aria-label="Brings" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <FieldName hint={HINTS['npcs.brings']} style={small}>BRINGS</FieldName>
        {brings.map((b, i) => {
          const item = b.item === undefined ? null : items.find((x) => x.id === b.item);
          const name = (b.item === undefined ? b.name : item?.label || b.item) || 'Thing';
          const type = typeName(item ? item.type : b.type);
          return (
            // A thing has no id of its own: its place is what it is.
            <React.Fragment key={i}>
              <div data-testid={`brings-${i + 1}`} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', borderBottom: '1px solid color-mix(in srgb, var(--dark-green) 60%, transparent)', paddingBottom: 5 }}>
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ ...row, fontSize: 12 }}>{name}{type && <span style={tag}>{type}</span>}{b.item === undefined && <span style={tag}>ITS OWN</span>}</span>
                  <span style={{ ...why, fontSize: 11 }}>{b.item !== undefined ? 'From ITEMS, as it is there.' : thingWords(definition, b) || 'Nothing filled in yet.'}</span>
                </span>
                <span style={{ ...row, flexWrap: 'nowrap', gap: 5 }}>
                  <span style={small} aria-hidden="true">×</span>
                  <input type="number" min={1} max={LIMITS.qty} step={1} value={b.qty ?? 1} aria-label={`How many ${name}`} style={{ ...input, width: 54 }}
                    onChange={(e) => { const n = Math.trunc(Number(e.target.value)); if (n < 1 || n > LIMITS.qty) return; const next: Brought = { ...b, qty: n }; if (n === 1) delete next.qty; change(i, next); }} />
                  {b.item === undefined && <button type="button" className="utility-btn" style={btn} aria-expanded={opened === i} aria-label={`Edit ${name}`} onClick={() => setOpened(opened === i ? null : i)}>✎</button>}
                  <button type="button" className="utility-btn" style={{ ...btn, color: 'var(--danger)', borderColor: 'var(--danger)' }} aria-label={`Remove ${name}`}
                    onClick={() => { set(brings.filter((_, j) => j !== i)); setOpened(null); }}>×</button>
                </span>
              </div>
              {opened === i && b.item === undefined && <ThingForm definition={definition} api={api} thing={b} onChange={(thing) => change(i, thing)} onDone={() => setOpened(null)} />}
            </React.Fragment>
          );
        })}
        <span style={row}>
          <button type="button" className="utility-btn" style={btn} aria-expanded={finding} disabled={full || !items.length} title={items.length ? undefined : 'No items yet: ITEMS makes them'} onClick={() => { setFinding(!finding); setFind(''); }}>+ FROM ITEMS</button>
          <button type="button" className="utility-btn" style={btn} disabled={full} onClick={() => { set([...brings, newThing(definition)]); setOpened(brings.length); setFinding(false); }}>+ WRITE ONE</button>
          {full && <span style={why}>At most {LIMITS.brings}.</span>}
        </span>
        {finding && !full && (
          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
            <input type="text" autoFocus autoComplete="off" value={find} aria-label="Find an item it brings" placeholder="type to find" style={{ ...input, width: 240, maxWidth: '100%' }}
              onChange={(e) => setFind(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && found.length) { e.preventDefault(); add(found[0].id); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setFinding(false); } }} />
            {found.map((i) => <button key={i.id} type="button" className="utility-btn" style={btn} onClick={() => add(i.id)}>{(i.label || i.id).toUpperCase()}</button>)}
            {!found.length && <span style={why}>No other item is called that.</span>}
          </span>
        )}
      </div>
      <div role="group" aria-label="Resists" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <FieldName hint={HINTS['npcs.resistances']} style={small}>RESISTANCES</FieldName>
        <ResistanceRows definition={definition} rows={resistancesIn(tier.resistances)} when="from the start; the GM can change it on its sheet" inputStyle={input} onChange={(rows) => edit(withTierList(definition, tier.id, 'resistances', rows))} />
      </div>
    </>
  );
}
