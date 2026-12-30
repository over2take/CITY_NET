import React, { useState } from 'react';
import type { Definition, systemsApi } from '../sheets/systemsApi';
import {
  itemTypes, ownTypes, typeOf, itemValues, withNewType, withType, withoutType, withDefaultType, withNewColumn, withColumn, withoutColumn,
  withItemType, withItemValue, withHeals, withBuyBack, withItemTakes, withItemAttacks, withItemAnimation, withItemCritical, withItemArmorCounts, typeBuysBack, wordsFrom, KINDS, kindsFor, PRESETS, LIMITS, type ItemColumn, type ItemType, type ColumnKind,
  priceColumnOf, itemPriceOf, inShopsOf, priceNeeded, withItemPrice, withInShops, MOST_PRICE, BANDS, bandOf, PRESET_NEW_SHOP, classesOf,
  needsOf, needChoices, needsWords, type Need, nameOf, columnName,
} from '../sheets/itemTypes';
import { itemSlots } from '../sheets/items';
import { shopChoices, soldAtOf, withSoldAtToggled, withNewShop, soldAtWords, ownShopsOf, SHOPS_MOST } from '../sheets/gameShops';
import { BUILDING_NAME_LIMIT } from '../sheets/wordsFeatures';
import { ToggleSwitch } from './ToggleSwitch';
import { itemList, withMadeNeed, withoutItem, type Item } from '../sheets/items';
import { restsOf } from '../sheets/rests';
import { useFormulaBox } from '../hooks/useFormulaBox';
import { useFormulaReads } from '../hooks/useFormulaReads';
import { damageList } from '../sheets/damageTypes';
import { healsOf, takesTemp } from '../sheets/healTo';
import { EveryLevels, TargetsField, TempPicker } from './CastHigherFields';
import { dcOf, dcWords, hitOf, hitWords, isHitColumn, isSaveColumn, isSpell, modFrom, withDc, withHit, withSave, SPELL_LIMITS } from '../sheets/spellCasting';
import { damageParts } from '../sheets/damageRows';
import { DamageRows } from './DamageRows';
import { kindsOffered } from '../sheets/actionKinds';
import { TakesPicker } from './TakesPicker';
import { canAttack } from '../sheets/attackWays';
import { criticalOf, itemsSay, MOST_TEXT as CRITICAL_TEXT, START as CRITICAL_START } from '../sheets/criticals';
import { AnimationPicker, ItemAttacks, TypeAttacks } from './AttacksPicker';
import { armorTakes, countsWords, COUNTS_WORDS, type ArmorCounts } from '../sheets/armorTakes';
import { HitWays, SkillHitPicker } from './SkillHitPicker';
import { firstSkillHit, HIT_BY_TOKEN, isSkillHit } from '../sheets/skillHit';
import { insertName } from '../sheets/gearDice';
import { HealsPicker } from './HealsPicker';
import { NeedsPicker } from './NeedsPicker';
import { useBuilderPlace } from '../hooks/useBuilderPlace';
import { HINTS } from '../sheets/builderHelp';
import { ColumnHead, FieldName } from './HelpHint';

// ITEM TYPES on the builder's ITEMS page (8a2; approved mockup docs/mockups/item-types.html, 2026-11-14): the types,
// each a name, what one is called and its columns, started from a preset or blank; and, on an item, its type and a
// field for each of that type's columns. What it reads and writes is sheets/itemTypes.ts; every change goes through
// the builder's `edit`.

interface Props {
  definition: Definition;
  edit: (next: Definition) => void;
}

const small: React.CSSProperties = { fontSize: 10, letterSpacing: 2, opacity: 0.75 };
const why: React.CSSProperties = { fontSize: 12, lineHeight: 1.45, opacity: 0.85, margin: 0 };
const btn: React.CSSProperties = { fontFamily: 'monospace', fontSize: 11, letterSpacing: 1, padding: '4px 9px' };
const input: React.CSSProperties = {
  background: 'var(--black)', color: 'var(--green)', border: '1px solid var(--green)', fontFamily: 'monospace', fontSize: 12, padding: '4px 6px', minWidth: 0, boxSizing: 'border-box',
};
const row: React.CSSProperties = { display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' };
const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: '170px minmax(0, 1fr)', gap: '8px 12px', alignItems: 'center' };
const th: React.CSSProperties = { textAlign: 'left', fontSize: 10, letterSpacing: 2, opacity: 0.75, fontWeight: 'normal', padding: '4px 6px' };
const td: React.CSSProperties = { padding: '3px 6px', verticalAlign: 'top' };
const tag: React.CSSProperties = { fontSize: 9, letterSpacing: 1, border: '1px solid currentColor', padding: '0 4px', color: 'var(--cyan)', whiteSpace: 'nowrap' };

/** PICK ONE's words as one box, commas between: what is typed is kept while it is being typed, the words written each time. */
function WordsBox({ words, label, onWords }: { words: string[]; label: string; onWords: (words: string[]) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? words.join(', ');
  return (
    <input type="text" aria-label={label} value={value} placeholder="LIGHT, MEDIUM, HEAVY" style={{ ...input, width: 220 }}
      aria-invalid={!words.length ? true : undefined}
      onFocus={() => setDraft(value)} onBlur={() => setDraft(null)}
      onChange={(e) => { setDraft(e.target.value); onWords(wordsFrom(e.target.value)); }} />
  );
}

/** What a column's kind has besides: a NUMBER's unit, a COUNT's button, rest and reloads, PICK ONE's words; CLASSES says whose. */
function ColumnAnd({ definition, edit, type, c }: Props & { type: ItemType; c: ItemColumn }) {
  // A spell's details (9d6b): nothing to set on the column, its words say what it does.
  if (c.kind === 'per_level') {
    return type.cast === 'pools'
      ? <span style={{ ...why, fontSize: 11 }}>ADDED TO DAMAGE AND HEALING FOR EACH LEVEL CAST ABOVE</span>
      : <span role="alert" style={{ ...why, fontSize: 11, color: 'var(--warning)', opacity: 1 }}>Only on a type of spells: turn on CAST FROM THE CASTING POOLS</span>;
  }
  if (c.kind === 'heal') return <span style={{ ...why, fontSize: 11 }}>WHO IT HEALS IS SET ON EACH</span>;
  if (c.kind === 'mark') return <span style={{ ...why, fontSize: 11 }}>ON OR OFF ON EACH · ITS NAME A TAG</span>;
  // ITEMS NEEDED (9d6d2a): picked on each item, nothing set here.
  if (c.kind === 'items') return <span style={{ ...why, fontSize: 11 }}>PICKED ON EACH · CARRIED OR NOT, SHOWN · NEVER STOPS ANYTHING</span>;
  if (c.kind === 'classes') {
    const classes = classesOf(definition);
    return classes.length
      ? <span style={{ ...why, fontSize: 11 }}>FROM {classes.map((k) => k.label.toUpperCase()).join(', ')}</span>
      : <span role="alert" style={{ ...why, fontSize: 11, color: 'var(--warning)', opacity: 1 }}>No classes yet: a list with levels on CHOICES</span>;
  }
  const name = columnName(c);
  const set = (patch: Parameters<typeof withColumn>[3]) => edit(withColumn(definition, type.id, c.id, patch));
  if (c.kind === 'number') {
    return (
      <span style={row}>
        <input type="text" aria-label={`${name} unit`} maxLength={LIMITS.unit} value={c.unit ?? ''} style={{ ...input, width: 70 }}
          onChange={(e) => set({ unit: e.target.value })} />
        <span style={{ ...why, fontSize: 11 }}>UNIT</span>
      </span>
    );
  }
  if (c.kind === 'pick') return <WordsBox words={c.options ?? []} label={`${name} words`} onWords={(options) => set({ options })} />;
  // MOST LINES ARE (8b2b): the damage type a new item's DAMAGE starts as; an item keeps its own.
  if (c.kind === 'damage') {
    const types = damageList(definition).filter((t) => t.on);
    return (
      // The picker first, its words after, as a NUMBER's UNIT: in line with the column's head.
      <span style={row}>
        <select aria-label={`${name} most lines are`} value={c.usual ?? ''} style={input} onChange={(e) => set({ usual: e.target.value })}>
          <option value="">NO TYPE</option>
          {c.usual && !types.some((t) => t.id === c.usual) && <option value={c.usual}>{c.usual.toUpperCase()} (OFF)</option>}
          {types.map((t) => <option key={t.id} value={t.id}>{t.name.toUpperCase()}</option>)}
        </select>
        <span style={{ ...why, fontSize: 11 }}>MOST LINES ARE</span>
      </span>
    );
  }
  if (c.kind !== 'count') return <span style={{ ...why, fontSize: 11 }}>—</span>;
  const rests = restsOf(definition);
  const items = itemList(definition);
  const reload = c.reload ?? [];
  const label = (id: string) => items.find((i) => i.id === id)?.label.trim() || id;
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={row}>
        <input type="text" aria-label={`${name} button`} maxLength={LIMITS.word} value={c.button ?? ''} placeholder="USE" style={{ ...input, width: 80 }}
          onChange={(e) => set({ button: e.target.value })} />
        <span style={{ ...why, fontSize: 11 }}>SPENDS ONE · REFILLED BY</span>
        <select aria-label={`${name} refilled by`} value={c.refill ?? ''} style={input} onChange={(e) => set({ refill: e.target.value })}>
          <option value="">NO REST</option>
          {c.refill && !rests.some((r) => r.id === c.refill) && <option value={c.refill}>{c.refill.toUpperCase()}</option>}
          {rests.map((r) => <option key={r.id} value={r.id}>{r.name.toUpperCase()}</option>)}
        </select>
      </span>
      <span role="group" aria-label={`${name} reloads from`} style={row}>
        <span style={{ ...why, fontSize: 11 }}>RELOADS FROM</span>
        {reload.map((id) => (
          <span key={id} style={{ ...tag, display: 'inline-flex', gap: 4, alignItems: 'center' }}>
            {label(id)}
            <button type="button" aria-label={`${name} no longer reloads from ${label(id)}`} style={{ background: 'none', border: 0, color: 'inherit', cursor: 'pointer', padding: 0, fontFamily: 'monospace' }}
              onClick={() => set({ reload: reload.filter((r) => r !== id) })}>×</button>
          </span>
        ))}
        <select aria-label={`${name}: reload from an item`} value="" style={input} disabled={reload.length >= LIMITS.reload || items.every((i) => reload.includes(i.id))}
          onChange={(e) => { if (e.target.value) set({ reload: [...reload, e.target.value] }); }}>
          <option value="">{items.length ? '+ AN ITEM' : 'NO ITEMS YET'}</option>
          {items.filter((i) => !reload.includes(i.id)).map((i) => <option key={i.id} value={i.id}>{i.label.trim() || i.id}</option>)}
        </select>
      </span>
      {/* RELOAD TAKES (approved mockup actions-tab, answer 12A): for the whole type, where it reloads and the game has kinds on. */}
      {reload.length > 0 && kindsOffered(definition).length > 0 && (
        <span style={row}>
          <span style={{ ...why, fontSize: 11 }}>RELOAD TAKES</span>
          <TakesPicker definition={definition} takes={c.reload_takes} name={`${name} reload`} label={`${name}: reload takes`} onChange={(takes) => set({ reload_takes: takes })} />
        </span>
      )}
    </span>
  );
}

/** What the open type's table looks like on a sheet: its heads, its first item as the line (8aL1). */
function OnTheSheet({ definition, type }: Props & { type: ItemType }) {
  const first = itemList(definition).find((i) => typeOf(definition, i.type).id === type.id);
  const values = first ? itemValues(definition, first) : {};
  const cellStyle: React.CSSProperties = { padding: '2px 6px', color: 'var(--cyan)', whiteSpace: 'nowrap' };
  const headStyle: React.CSSProperties = { ...th, padding: '2px 6px', fontSize: 9, letterSpacing: 1, borderBottom: '1px solid var(--dark-green)' };
  return (
    <div role="group" aria-label={`${nameOf(type)} on the sheet`} style={{ border: '1px dashed var(--cyan)', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
      <span style={small}>ON THE SHEET · {nameOf(type).toUpperCase()}</span>
      <div className="crt-scroll" style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', fontSize: 11 }}>
          <thead><tr>
            <th style={headStyle}>NAME</th><th style={headStyle}>QTY</th>
            {type.columns.map((c) => <th key={c.id} style={headStyle}>{columnName(c).toUpperCase()}{c.kind === 'number' && c.unit?.trim() ? ` (${c.unit})` : ''}</th>)}
            <th style={headStyle}>WHERE</th>
          </tr></thead>
          <tbody><tr>
            <td style={cellStyle}>{first ? first.label.trim() || first.id : 'A line by hand'}</td><td style={cellStyle}>1</td>
            {/* ITEMS NEEDED (9d6d2a) by name, not as the ids it keeps. */}
            {type.columns.map((c) => <td key={c.id} style={cellStyle}>{values[c.id] === undefined ? '—' : c.kind === 'items' && first ? needsWords(definition, needsOf(definition, first, c.id)) || '—' : String(values[c.id])}</td>)}
            <td style={cellStyle}>STOWED</td>
          </tr></tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * SOLD AT (8a7b2; approved mockup docs/mockups/types-in-shops.html, section 2): the game's shops by their names here, each a
 * button to tick, the shops the game made dashed; and + NEW SHOP, a name typed and ADDed (or Enter) making one of its own,
 * ticked. A name that is already a shop ticks that one. `shopName` is what the box holds, kept by the section so a SPELL
 * made from its preset can start it as "Magic Shop".
 */
function SoldAt({ definition, edit, type, shopName, setShopName }: Props & { type: ItemType; shopName: string; setShopName: (name: string) => void }) {
  const ticked = soldAtOf(type);
  // A shop turned off on FEATURES is left out, unless the type is still sold at it.
  const choices = shopChoices(definition).filter((c) => c.on || ticked.includes(c.id));
  const full = ownShopsOf(definition).length >= SHOPS_MOST;
  const add = () => {
    const made = withNewShop(definition, shopName);
    if (!made) return;
    edit(ticked.includes(made.id) ? made.definition : withSoldAtToggled(made.definition, type.id, made.id));
    setShopName('');
  };
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start', minWidth: 0 }}>
      <span role="group" aria-label={`${nameOf(type)} sold at`} style={row}>
        {choices.map((c) => {
          const on = ticked.includes(c.id);
          return (
            <button key={c.id} type="button" className={`utility-btn${on ? ' active' : ''}`} aria-pressed={on}
              // The app's solid, the game's own dashed; ticked, filled, a dashed line inside it keeps the difference.
              style={{ ...btn, padding: '3px 9px', borderStyle: c.own ? 'dashed' : 'solid', ...(c.own && on ? { outline: '1px dashed var(--black)', outlineOffset: -4 } : {}) }}
              title={c.on ? undefined : 'Turned off on FEATURES: no building is one'}
              onClick={() => edit(withSoldAtToggled(definition, type.id, c.id))}>{c.name}{c.on ? '' : ' (OFF)'}</button>
          );
        })}
      </span>
      <span style={row}>
        <input type="text" aria-label="New shop name" maxLength={BUILDING_NAME_LIMIT} value={shopName} placeholder="+ NEW SHOP: a name, like Apothecary"
          style={{ ...input, width: 280 }} disabled={full && !shopName}
          onChange={(e) => setShopName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <button type="button" className="utility-btn" style={btn} disabled={!shopName.trim()} onClick={add}>ADD</button>
        {full && <span style={{ ...why, fontSize: 11 }}>{SHOPS_MOST} OF {SHOPS_MOST}: a name already a shop still ticks it.</span>}
      </span>
      <span role="note" style={{ ...why, fontSize: 11 }}>{soldAtWords(definition, type)}</span>
    </span>
  );
}

/**
 * ITEM TYPES (8aL1; approved mockup docs/mockups/items-layout.html, 2026-11-14): the types listed, the DEFAULT first,
 * with the presets and BLANK under them; beside them the open type's name, ONE, columns and how it looks on a sheet.
 * `place` keeps which type is open while the builder is open.
 */
export function ItemTypesSection({ definition, edit, place = 'items' }: Props & { place?: string }) {
  const types = itemTypes(definition);
  const [openId, setOpenId] = useBuilderPlace<string | null>(`${place}:type`, null);
  const [lastKind, setLastKind] = useState<ColumnKind | null>(null);
  const [asking, setAsking] = useState(false);
  // What + NEW SHOP holds (8a7b2): a SPELL from its preset starts it as a Magic Shop, ready to ADD.
  const [shopName, setShopName] = useState('');
  const type = types.find((t) => t.id === openId) ?? types[0];
  const isDefault = type.id === types[0].id;
  const full = types.length >= LIMITS.types;
  const add = (preset?: string) => {
    const made = withNewType(definition, preset);
    if (made) { edit(made.definition); setOpenId(made.id); setAsking(false); setLastKind(null); setShopName((preset && PRESET_NEW_SHOP[preset]) || ''); }
  };
  const shownKind = lastKind ?? type.columns[type.columns.length - 1]?.kind ?? 'number';
  const items = itemList(definition);
  const countOf = (id: string) => items.filter((i) => typeOf(definition, i.type).id === id).length;
  const count = countOf(type.id);
  return (
    <section aria-label="Item types" style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, 250px) minmax(0, 1fr)', gap: 14, alignItems: 'start' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
        <div style={{ border: '1px solid var(--dark-green)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '6px 8px', borderBottom: '1px solid var(--dark-green)' }}>
            <FieldName hint={HINTS['items.types']} style={small}>ITEM TYPES · {types.length} OF {LIMITS.types}</FieldName>
          </div>
          <div role="group" aria-label="The item types" style={{ display: 'flex', flexDirection: 'column' }}>
            {types.map((t, i) => {
              const on = t.id === type.id;
              return (
                <button key={t.id} type="button" aria-label={nameOf(t).toUpperCase()} aria-pressed={on}
                  onClick={() => { setOpenId(t.id); setAsking(false); setLastKind(null); if (t.id !== type.id) setShopName(''); }}
                  style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'space-between', background: on ? 'color-mix(in srgb, var(--green) 14%, transparent)' : 'none',
                    border: 0, borderLeft: `2px solid ${on ? 'var(--green)' : 'transparent'}`, color: 'var(--green)', fontFamily: 'monospace', fontSize: 12, padding: '5px 8px', cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>{nameOf(t).toUpperCase()}{i === 0 && <span style={tag}>DEFAULT</span>}</span>
                  <span style={{ ...small, letterSpacing: 1 }}>{countOf(t.id)}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div role="group" aria-label="Add an item type" style={row}>
          <span style={{ ...why, fontSize: 11, flexBasis: '100%' }}>+ FROM A PRESET</span>
          {PRESETS.map((p) => <button key={p.id} type="button" className="utility-btn" style={btn} disabled={full} onClick={() => add(p.id)}>{p.label}</button>)}
          <button type="button" className="utility-btn" style={btn} disabled={full} onClick={() => add()}>+ BLANK</button>
        </div>
        {!ownTypes(definition) && <p style={{ ...why, fontSize: 11 }}>Every system starts with GEAR, a WEIGHT and a PRICE: change it, or add a type beside it.</p>}
      </div>

      <div role="region" aria-label={`${nameOf(type)} type`} style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '10px 12px', border: '1px solid var(--green)', minWidth: 0 }}>
        <div style={grid}>
          <FieldName beside htmlFor={`type-${type.id}-name`} hint={HINTS['items.typeName']} style={small}>NAME</FieldName>
          <input id={`type-${type.id}-name`} type="text" maxLength={LIMITS.label} value={type.label} style={{ ...input, width: 200, justifySelf: 'start' }}
            aria-invalid={!type.label.trim() ? true : undefined} onChange={(e) => edit(withType(definition, type.id, { label: e.target.value }))} />
          <FieldName beside htmlFor={`type-${type.id}-one`} hint={HINTS['items.one']} style={small}>ONE</FieldName>
          <input id={`type-${type.id}-one`} type="text" maxLength={LIMITS.label} value={type.one ?? ''} placeholder={type.label} style={{ ...input, width: 200, justifySelf: 'start' }}
            onChange={(e) => edit(withType(definition, type.id, { one: e.target.value }))} />
          {/* Its band on the sheet's GEAR tab (G1; approved mockup sheet-gear-layout.html, 2026-11-20). */}
          <FieldName beside hint={HINTS['items.onSheet']} style={small}>ON THE SHEET</FieldName>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
            <span role="group" aria-label={`${nameOf(type)} band`} style={row}>
              {BANDS.map((b) => (
                <button key={b.id} type="button" className={`utility-btn${bandOf(type) === b.id ? ' active' : ''}`} style={{ ...btn, padding: '3px 9px' }} aria-pressed={bandOf(type) === b.id}
                  onClick={() => edit(withType(definition, type.id, { on_sheet: b.id }))}>{b.label}</button>
              ))}
            </span>
            <span style={{ ...why, fontSize: 11 }}>{BANDS.find((b) => b.id === bandOf(type))!.why}</span>
          </span>
          {/* A type of spells (9d3b1; approved mockup spells-at-the-table, answer 1A). */}
          <FieldName beside hint={HINTS['items.cast']} style={small}>CAST FROM</FieldName>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-start' }}>
            <ToggleSwitch label="THE CASTING POOLS" on={type.cast === 'pools'} onChange={(on) => edit(withType(definition, type.id, { cast: on ? 'pools' : null }))} />
            <span style={{ ...why, fontSize: 11 }}>{type.cast === 'pools'
              ? 'A type of spells: each line\'s button is CAST, paid from a casting pool by its LEVEL, or its COST in points.'
              : 'Off: its lines are things, not spells.'}</span>
          </span>
          {type.cast === 'pools' && <>
            <FieldName beside htmlFor={`type-${type.id}-prepared`} hint={HINTS['items.prepared']} style={small}>PREPARED IN</FieldName>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-start' }}>
              <select id={`type-${type.id}-prepared`} value={type.prepared ?? ''} style={input} onChange={(e) => edit(withType(definition, type.id, { prepared: e.target.value }))}>
                <option value="">NOT PREPARED: ALWAYS READY</option>
                {itemSlots(definition).map((s) => <option key={s.id} value={s.id}>{(s.label || s.id).toUpperCase()}</option>)}
              </select>
              <span style={{ ...why, fontSize: 11 }}>{type.prepared
                ? 'Each waits in the book until PREPARED, a cantrip (LEVEL 0) never; only a class that prepares (on CHOICES) prepares them.'
                : itemSlots(definition).length ? 'Every spell is ready once known.' : 'Every spell is ready once known. To prepare them, add a slot like PREPARED on SLOTS & INSTALLS.'}</span>
            </span>
          </>}
        </div>
        <div className="crt-scroll" style={{ overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', fontSize: 12 }}>
            <thead><tr>
              <ColumnHead style={th} hint={HINTS['items.column']}>COLUMN</ColumnHead>
              <ColumnHead style={th} hint={HINTS['items.kind']}>KIND</ColumnHead>
              <ColumnHead style={th} hint={HINTS['items.and']}>AND</ColumnHead>
              <ColumnHead style={th} />
            </tr></thead>
            <tbody>
              {type.columns.map((c) => (
                <tr key={c.id} data-testid={`column-${type.id}-${c.id}`}>
                  <td style={td}><input type="text" aria-label={`${columnName(c)} column name`} maxLength={LIMITS.label} value={c.label} style={{ ...input, width: 150 }}
                    aria-invalid={!c.label.trim() ? true : undefined} onChange={(e) => edit(withColumn(definition, type.id, c.id, { label: e.target.value }))} /></td>
                  <td style={td}>
                    <select aria-label={`${columnName(c)} kind`} value={c.kind} style={input}
                      onChange={(e) => { const kind = e.target.value as ColumnKind; setLastKind(kind); edit(withColumn(definition, type.id, c.id, { kind })); }}>
                      {kindsFor(type, c.kind).map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
                    </select>
                  </td>
                  <td style={td}><ColumnAnd definition={definition} edit={edit} type={type} c={c} /></td>
                  <td style={td}><button type="button" className="utility-btn" style={{ ...btn, padding: '2px 7px' }} aria-label={`Remove the ${columnName(c)} column`}
                    onClick={() => edit(withoutColumn(definition, type.id, c.id))}>×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!type.columns.length && <p style={{ ...why, fontSize: 11 }}>No columns: its items have only a name and how many.</p>}
        <div style={row}>
          <button type="button" className="utility-btn" style={btn} disabled={type.columns.length >= LIMITS.columns}
            onClick={() => { const made = withNewColumn(definition, type.id); if (made) { edit(made.definition); setLastKind('number'); } }}>+ COLUMN</button>
          {isDefault
            ? <span style={{ ...why, fontSize: 11 }}>THE DEFAULT: a line that is no item lands here, and a new item starts as one.</span>
            : <button type="button" className="utility-btn" style={btn} title="Lines that are no item land here, and new items start as one"
                onClick={() => edit(withDefaultType(definition, type.id))}>MAKE DEFAULT</button>}
          <span style={{ flex: 1 }} />
          {types.length > 1 && (asking
            ? <span role="group" aria-label={`Delete ${nameOf(type)}`} style={row}>
                <span style={{ ...why, color: 'var(--danger)' }}>
                  Delete {nameOf(type)}? {count ? `Its ${count === 1 ? 'item becomes' : `${count} items become`} ${nameOf(types.find((t) => t.id !== type.id)!)}, with nothing filled in.` : 'No item is one.'}
                </span>
                <button type="button" className="utility-btn danger-btn" style={btn} onClick={() => { edit(withoutType(definition, type.id)); setOpenId(null); setAsking(false); }}>DELETE</button>
                <button type="button" className="utility-btn" style={btn} onClick={() => setAsking(false)}>KEEP</button>
              </span>
            : <button type="button" className="utility-btn danger-btn" style={btn} onClick={() => setAsking(true)}>DELETE TYPE</button>)}
        </div>
        <p role="status" style={{ ...why, fontSize: 11 }}>{KINDS.find((k) => k.id === shownKind)?.why}</p>
        <div style={grid}>
          <FieldName beside hint={HINTS['items.soldAt']} style={small}>SOLD AT</FieldName>
          <SoldAt definition={definition} edit={edit} type={type} shopName={shopName} setShopName={setShopName} />
          {/* BUY BACK (9d3e; approved mockup spells-in-shops, section 1). */}
          <FieldName beside hint={HINTS['items.buyBack']} style={small}>BUY BACK</FieldName>
          <span style={row}>
            <ToggleSwitch label="SHOPS BUY THESE BACK" name={`Shops buy ${nameOf(type)} back`} on={typeBuysBack(type)} onChange={(on) => edit(withType(definition, type.id, { buy_back: on }))} />
            <span style={{ ...why, fontSize: 11 }}>{typeBuysBack(type) ? 'A shop selling these, or buying anything, pays its usual rate for one' : 'No shop buys one, not even one that buys anything'}</span>
          </span>
          {/* TAKES (approved mockup actions-tab, section 2), where the game has KINDS OF ACTION on. */}
          {kindsOffered(definition).length > 0 && <>
            <FieldName beside htmlFor={`type-${type.id}-takes`} hint={HINTS['items.typeTakes']} style={small}>TAKES</FieldName>
            <TakesPicker definition={definition} takes={type.takes} id={`type-${type.id}-takes`} name={nameOf(type)} onChange={(takes) => edit(withType(definition, type.id, { takes }))} />
          </>}
          {/* MELEE or RANGED (approved mockup weapon-animations, section 3), where its things can attack. */}
          {canAttack(type) && <>
            <FieldName beside hint={HINTS['items.typeAttacks']} style={small}>ATTACKS</FieldName>
            <TypeAttacks type={type} name={nameOf(type)} onChange={(attacks) => edit(withType(definition, type.id, { attacks }))} />
            <FieldName beside htmlFor={`type-${type.id}-animation`} hint={HINTS['items.typeAnimation']} style={small}>ANIMATION</FieldName>
            <AnimationPicker definition={definition} type={type} name={nameOf(type)} id={`type-${type.id}-animation`} style={input} onChange={(animation) => edit(withType(definition, type.id, { animation }))} />
          </>}
        </div>
        <OnTheSheet definition={definition} edit={edit} type={type} />
      </div>
    </section>
  );
}

// ─── AN ITEM'S TYPE AND VALUES ──────────────────────────────────────────────

/** Puts how much its hit beat the target by in a DAMAGE (2026-12-29; mockup weapon-rolls): gone while it is there. */
function HitByButton({ text, label, onChange }: { text: string; label: string; onChange: (text: string) => void }) {
  if (text.includes(HIT_BY_TOKEN)) return null;
  return (
    <button type="button" className="utility-btn" aria-label={`Add how much it hit by to ${label}`} title={HINTS['items.hitBy']} style={{ ...btn, alignSelf: 'flex-start', fontSize: 10, padding: '2px 8px' }}
      onClick={() => onChange(insertName(text, text.length, HIT_BY_TOKEN).text)}>+ HOW MUCH IT HIT BY</button>
  );
}

/** One part of a DAMAGE (8b2b): its dice in a formula box with eˣ, read as a rest's amount is, its sample under it. */
function PartBox({ definition, api, dice, onDice, label, id, place, first = false }: { first?: boolean; definition: Definition; api?: ReturnType<typeof systemsApi>; dice: string; onDice: (dice: string) => void; label: string; id?: string; place: (field: React.ReactNode, help: React.ReactNode) => React.ReactElement }) {
  const box = useFormulaBox({ definition, api, kind: 'refill', cast: true, won: true, value: dice, id, onChange: onDice, label, placeholder: '1d8 + @might_mod', maxLength: LIMITS.text, inputStyle: { ...input, width: '100%' } });
  // Once, on the first part: it adds to any of them by its eˣ.
  return place(box.field, <>{box.help}{first && <HitByButton text={dice} label={label} onChange={onDice} />}</>);
}

/**
 * An item's DAMAGE as rows (8b2b): each part its dice with eˣ and its TYPE, + PART, and under them what it all comes to; one
 * box (DiceValue) where the rows can't say it the same.
 */
function DamageValue({ definition, edit, api, item, c, id }: Props & { api?: ReturnType<typeof systemsApi>; item: Item; c: ItemColumn; id: string }) {
  const value = itemValues(definition, item)[c.id];
  const text = typeof value === 'string' ? value : '';
  const types = damageList(definition).filter((t) => t.on).map((t) => ({ id: t.id, name: t.name, icon: t.icon, drawn: t.drawn }));
  const several = text.trim() !== '' && damageParts(text).length > 1;
  const all = useFormulaReads(definition, api, several ? [{ key: 'all', text, kind: 'damage' }] : []).all;
  const label = `${item.label || item.id} ${columnName(c)}`;
  return (
    <DamageRows value={text} onChange={(next) => edit(withItemValue(definition, item.id, c.id, next))} types={types} usual={c.usual ?? null} label={label}
      renderDice={({ i, dice, onDice, label: partLabel, place }) => <PartBox definition={definition} api={api} dice={dice} onDice={onDice} label={partLabel} id={i === 0 ? id : undefined} place={place} first={i === 0 && !text.includes(HIT_BY_TOKEN)} />}
      fallback={<DiceValue definition={definition} edit={edit} api={api} item={item} c={c} id={id} />}
      whole={several && all && all.ok ? <span role="status" aria-label={`${label} in all`} style={{ ...why, fontSize: 11, color: 'var(--cyan)' }}>IN ALL: {all.most !== undefined && all.most !== all.value ? `${all.value} to ${all.most}` : all.value}</span> : null} />
  );
}

/** A DAMAGE or DICE value: a formula box reading the sheet, as a rest's amount is, its sample under it. */
function DiceValue({ definition, edit, api, item, c, id }: Props & { api?: ReturnType<typeof systemsApi>; item: Item; c: ItemColumn; id: string }) {
  const value = itemValues(definition, item)[c.id];
  const box = useFormulaBox({
    // A DAMAGE names its types after its dice (8b2a): read part by part, each with its type.
    definition, api, kind: c.kind === 'damage' ? 'damage' : 'refill', cast: true, value: typeof value === 'string' ? value : '', id,
    onChange: (text) => edit(withItemValue(definition, item.id, c.id, text)),
    label: `${item.label || item.id} ${columnName(c)}`, placeholder: c.kind === 'damage' ? '1d8 + @might_mod' : c.kind === 'per_level' ? '1d6' : '2d4 + 2', maxLength: LIMITS.dice,
    inputStyle: { ...input, width: '100%' },
  });
  return <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>{box.field}{box.help}
    {c.kind === 'damage' && <HitByButton text={typeof value === 'string' ? value : ''} label={`${item.label || item.id} ${columnName(c)}`} onChange={(text) => edit(withItemValue(definition, item.id, c.id, text))} />}</span>;
}

/** A HIT (2026-12-29; mockup weapon-rolls): the dice typed for it, as ever, or a skill's own roll. What the way not used had is kept till the item is left. */
function HitValue(props: Props & { api?: ReturnType<typeof systemsApi>; item: Item; c: ItemColumn; id: string }) {
  const { definition, edit, api, item, c, id } = props;
  const value = itemValues(definition, item)[c.id];
  const skill = isSkillHit(value);
  const [held, setHeld] = useState('');
  const name = `${item.label || item.id} ${columnName(c)}`;
  const set = (text: string) => edit(withItemValue(definition, item.id, c.id, text));
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <HitWays definition={definition} name={name} skill={skill} onPick={(on) => { setHeld(typeof value === 'string' ? value : ''); set(held || (on ? firstSkillHit(definition) : '')); }} />
      {skill ? <SkillHitPicker definition={definition} api={api} name={name} value={value} onChange={set} id={id} /> : <DiceValue {...props} />}
    </span>
  );
}

/**
 * A HEALING value (2026-12-15; approved mockup docs/mockups/healing-spells.html): its dice, and who the item heals under them, once for
 * the item.
 */
function HealValue({ definition, edit, api, item, c, id }: Props & { api?: ReturnType<typeof systemsApi>; item: Item; c: ItemColumn; id: string }) {
  const first = typeOf(definition, item.type).columns.find((x) => x.kind === 'heal')?.id === c.id;
  const heals = healsOf(item.heals);
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <DiceValue definition={definition} edit={edit} api={api} item={item} c={c} id={id} />
      {first && <>
        <HealsPicker name={item.label || item.id} heals={heals.id} onPick={(h) => edit(withHeals(definition, item.id, h))} label={<span style={small}>HEALS</span>} style={btn} />
        <span style={{ ...why, fontSize: 11 }}>{heals.why}</span>
        {(takesTemp(definition) || item.temp) && <TempPicker definition={definition} edit={edit} item={item} />}
      </>}
    </span>
  );
}

/** One of an item's values, by its column's kind. */
/**
 * ITEMS NEEDED on an item (9d6d2a; approved mockup docs/mockups/material-components.html, 2026-12-12): each item it needs a chip,
 * with how many, USED (whether using it takes them) and × to take it off; under them a box that finds the game's other items as
 * it is typed into, one picked added once. At most 10.
 *
 * (9d6d2b, answer 4 as asked: make it and fill it in on the spell's own page) A name that is no item: + MAKE IT makes it, needed
 * x1, and opens it under here with every field ITEMS has (`inline`, the ITEMS page's own item); DONE folds it, TAKE IT BACK
 * unmakes it. ✎ on a chip opens that item here too, a change to it a change everywhere. One open at a time. An item opened
 * here is given no `inline` of its own: nothing opens inside it.
 */
function NeedsValue({ definition, edit, item, c, id, inline }: Props & { item: Item; c: ItemColumn; id: string; inline?: InlineItem }) {
  const [find, setFind] = useState('');
  const [opened, setOpened] = useState<{ id: string; fresh: boolean } | null>(null);
  const shown = opened ? itemList(definition).find((i) => i.id === opened.id) : undefined;
  const needs = needsOf(definition, item, c.id);
  const name = item.label.trim() || item.id;
  const setNeeds = (next: Need[]) => edit(withItemValue(definition, item.id, c.id, next));
  const choices = needChoices(definition, item.id, needs);
  const q = find.trim().toLowerCase();
  const found = choices.filter((k) => !q || k.label.toLowerCase().includes(q)).slice(0, 8);
  // + MAKE IT, for a name no item has (itself included: it is never made twice).
  const typed = find.trim();
  const makeable = !!inline && !!typed && !itemList(definition).some((i) => i.label.trim().toLowerCase() === typed.toLowerCase());
  const make = () => {
    const made = withMadeNeed(definition, item.id, c.id, typed);
    if (!made) return;
    edit(made.definition);
    setFind('');
    setOpened({ id: made.id, fresh: true });
  };
  const labelOf = (itemId: string) => needChoices(definition, '', []).find((k) => k.id === itemId)?.label ?? itemId;
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <NeedsPicker name={name} id={id} needs={needs} onChange={setNeeds} labelOf={labelOf} find={find} onFind={setFind} found={found} empty={choices.length ? null : inline ? '+ AN ITEM: type a name to make it' : 'NO OTHER ITEMS YET'}
        blocked={!choices.length && !inline} make={makeable ? { name: typed, onMake: make } : undefined} onOpen={inline && ((itemId) => setOpened({ id: itemId, fresh: false }))} />
      {opened && shown && inline && (
        <div role="region" aria-label={`${shown.label.trim() || shown.id}, opened here`} style={{ border: '1px solid var(--cyan)', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
          <span style={{ ...small, color: 'var(--cyan)', opacity: 1 }}>{opened.fresh ? `NEW ITEM · MADE AND NEEDED BY ${name.toUpperCase()}` : `${(shown.label.trim() || shown.id).toUpperCase()} · A CHANGE HERE IS A CHANGE WHEREVER IT IS USED`}</span>
          {inline(shown, opened.fresh)}
          <span style={{ ...row, justifyContent: 'flex-end' }}>
            {opened.fresh && <button type="button" className="utility-btn" style={btn} title="Unmake it: gone from ITEMS and from this spell"
              onClick={() => { edit(withoutItem(definition, opened.id)); setOpened(null); }}>TAKE IT BACK</button>}
            <button type="button" className="utility-btn active" style={btn} onClick={() => setOpened(null)}>DONE</button>
          </span>
        </div>
      )}
    </span>
  );
}

/** An item opened under another's ITEMS NEEDED (9d6d2b): the ITEMS page's own, drawn by it; `fresh` just made, its name to type over. */
export type InlineItem = (item: Item, fresh: boolean) => React.ReactNode;

function ValueField({ definition, edit, api, item, c, id, inline }: Props & { api?: ReturnType<typeof systemsApi>; item: Item; c: ItemColumn; id: string; inline?: InlineItem }) {
  const value = itemValues(definition, item)[c.id];
  const set = (v: string | number | undefined) => edit(withItemValue(definition, item.id, c.id, v));
  if (c.kind === 'damage') return <DamageValue definition={definition} edit={edit} api={api} item={item} c={c} id={id} />;
  if (c.kind === 'heal') return <HealValue definition={definition} edit={edit} api={api} item={item} c={c} id={id} />;
  if (c.kind === 'per_level') {
    return <span style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}><DiceValue definition={definition} edit={edit} api={api} item={item} c={c} id={id} /><EveryLevels definition={definition} edit={edit} item={item} input={input} /></span>;
  }
  if (isHitColumn(c)) return <HitValue key={item.id} definition={definition} edit={edit} api={api} item={item} c={c} id={id} />;
  if (c.kind === 'dice') return <DiceValue definition={definition} edit={edit} api={api} item={item} c={c} id={id} />;
  if (c.kind === 'items') return <NeedsValue definition={definition} edit={edit} item={item} c={c} id={id} inline={inline} />;
  // A MARK (9d6b): on or off, its name beside it.
  if (c.kind === 'mark') {
    return <ToggleSwitch id={id} label={columnName(c).toUpperCase()} name={`${item.label || item.id} ${columnName(c)}`} on={value === true} style={{ justifySelf: 'start' }}
      onChange={(on) => edit(withItemValue(definition, item.id, c.id, on))} />;
  }
  if (c.kind === 'text') {
    return <input id={id} type="text" maxLength={LIMITS.text} value={typeof value === 'string' ? value : ''} placeholder="empty: it has none" style={{ ...input, width: 220, justifySelf: 'start' }} onChange={(e) => set(e.target.value)} />;
  }
  if (c.kind === 'classes') {
    // Several of the game's classes (9d3b1), ticked: in the game's order, whatever order they were ticked in.
    const classes = classesOf(definition);
    const held = Array.isArray(value) ? value as string[] : [];
    return (
      <span id={id} role="group" aria-label={`${item.label || item.id} ${columnName(c)}`} style={{ ...row, gap: '4px 12px' }}>
        {classes.map((k) => (
          <label key={k.id} style={{ display: 'inline-flex', gap: 5, alignItems: 'center', fontSize: 11 }}>
            <input type="checkbox" checked={held.includes(k.id)}
              onChange={(e) => edit(withItemValue(definition, item.id, c.id, classes.map((x) => x.id).filter((x) => (x === k.id ? e.target.checked : held.includes(x)))))} /> {k.label.toUpperCase()}
          </label>
        ))}
        {!classes.length && <span style={{ ...why, fontSize: 11 }}>No classes yet: a list with levels on CHOICES.</span>}
      </span>
    );
  }
  if (c.kind === 'pick') {
    return (
      <select id={id} value={typeof value === 'string' ? value : ''} style={{ ...input, justifySelf: 'start' }} onChange={(e) => set(e.target.value || undefined)}>
        <option value="">— (it has none)</option>
        {(c.options ?? []).map((w) => <option key={w} value={w}>{w}</option>)}
      </select>
    );
  }
  const count = c.kind === 'count';
  return (
    <span style={row}>
      <input id={id} type="number" min={count ? 0 : undefined} max={count ? LIMITS.count : undefined} step={count ? 1 : 'any'} value={typeof value === 'number' ? value : ''} placeholder="none" style={{ ...input, width: 90 }}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (!e.target.value.trim()) set(undefined);
          else if (Number.isFinite(n)) set(count ? Math.min(LIMITS.count, Math.max(0, Math.trunc(n))) : n);
        }} />
      <span style={{ ...why, fontSize: 11 }}>{count ? `IT HOLDS · ${(c.button?.trim() || 'USE').toUpperCase()} SPENDS ONE` : (c.unit ?? '')}</span>
    </span>
  );
}

/** A spell's hit or DC in words under its fields, and in amber what it still needs (9d6e2b). */
function SpellWords({ words: { said, missing }, label }: { words: { said: string; missing: string | null }; label: string }) {
  return (
    <span role="status" aria-label={label} style={{ ...why, fontSize: 11, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span>{said}</span>
      {missing && <span style={{ color: 'var(--warning)' }}>{missing}</span>}
    </span>
  );
}

/** A MODIFIER added to what its caster's class says: a whole number typed +8, 8 or -2 (words, as a number box refuses the +); held while it isn't used. */
function SpellMod({ name, label, value, disabled, onChange }: { name: string; label: string; value: number | undefined; disabled: boolean; onChange: (mod: number | undefined) => void }) {
  // As typed until the box is left: a lone + or - on the way to a number.
  const [typing, setTyping] = useState<string | null>(null);
  return (
    <label style={{ ...row, gap: 6, ...(disabled ? { opacity: 0.4 } : {}) }}>
      <span style={small}>{label}</span>
      <input type="text" inputMode="numeric" aria-label={`${name} ${label}`} placeholder="+0" disabled={disabled} value={typing ?? (value ? `${value > 0 ? '+' : ''}${value}` : '')}
        style={{ ...input, width: 70 }} onBlur={() => setTyping(null)}
        onChange={(e) => { const t = e.target.value.trim(); if (!/^[+-]?\d{0,3}$/.test(t)) return; setTyping(t); onChange(modFrom(t)); }} />
    </label>
  );
}

const spellStack: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 };
const ownRow: React.CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: '4px 10px', alignItems: 'center' };
type SpellField = Props & { api?: ReturnType<typeof systemsApi>; item: Item; c: ItemColumn; id: string };

/**
 * A spell's HIT (9d6e2b; approved mockup docs/mockups/class-spell-hit.html, all A; the two switches the user's, 2026-12-15):
 * CLASS HIT or OWN HIT, one on at a time, neither for no attack. CLASS HIT rolls its caster's class's
 * SPELL HIT and a MODIFIER, or its OWN HIT, the box it always had, held with what is in it until switched on.
 */
function SpellHitValue({ definition, edit, api, item, c, id }: SpellField) {
  const hit = hitOf(definition, item);
  // The MODIFIER while OWN HIT is on, so switching back brings it back.
  const [held, setHeld] = useState<number | undefined>(undefined);
  const name = item.label || item.id;
  const value = itemValues(definition, item)[c.id];
  const own = hit.from === 'own';
  // OWN HIT is dice, or a skill's roll as a weapon's may be; what the way not used had is kept.
  const skill = isSkillHit(value);
  const [other, setOther] = useState('');
  const say = (text: string) => edit(withHit(withItemValue(definition, item.id, c.id, text), item.id, { from: 'own' }));
  const mod = hit.from === 'class' ? hit.mod : held;
  const set = (from: 'class' | 'own' | 'none') => { setHeld(mod); edit(withHit(definition, item.id, { from, mod })); };
  const box = useFormulaBox({
    definition, api, kind: 'refill', value: typeof value === 'string' && !skill ? value : '', id, disabled: !own,
    onChange: say,
    label: `${name} ${columnName(c)}`, placeholder: '1d20 + @might_mod', maxLength: LIMITS.text, inputStyle: { ...input, width: '100%' },
  });
  return (
    <span role="group" aria-label={`${name} to hit`} style={spellStack}>
      <span style={ownRow}>
        <ToggleSwitch label="CLASS HIT" name={`${name} CLASS HIT`} on={hit.from === 'class'} onChange={(on) => set(on ? 'class' : 'none')} />
        <SpellMod name={name} label="MODIFIER" value={mod} disabled={hit.from !== 'class'} onChange={(m) => edit(withHit(definition, item.id, { from: 'class', mod: m }))} />
      </span>
      <span style={ownRow}>
        <ToggleSwitch label="OWN HIT" name={`${name} OWN HIT`} on={own} onChange={(on) => set(on ? 'own' : 'none')} />
        <HitWays definition={definition} name={`${name} OWN HIT`} skill={skill} disabled={!own} onPick={(on) => { setOther(typeof value === 'string' ? value : ''); say(other || (on ? firstSkillHit(definition) : '')); }} />
        {!skill && <span style={{ flex: '1 1 160px', minWidth: 0 }}>{box.field}</span>}
      </span>
      {skill ? <SkillHitPicker definition={definition} api={api} name={`${name} OWN HIT`} value={value} onChange={say} id={id} disabled={!own} /> : box.help}
      <SpellWords words={hitWords(definition, item)} label={`${name}: its hit in words`} />
    </span>
  );
}

/** A spell's SAVE (9d6e2b): the words it always had, and under them, once there are some, CLASS DC or OWN DC, one on at a time, neither for the words alone. */
function SpellSaveValue({ definition, edit, api, item, c, id }: SpellField) {
  const dc = dcOf(item);
  // What the way not used had: the DC MODIFIER, the OWN DC's formula.
  const [held, setHeld] = useState<{ mod?: number; formula?: string }>({});
  const name = item.label || item.id;
  const value = itemValues(definition, item)[c.id];
  const text = typeof value === 'string' ? value : '';
  const own = dc?.from === 'own';
  const mod = dc?.from === 'class' ? dc.mod : held.mod;
  const formula = own ? dc.formula ?? '' : held.formula ?? '';
  const set = (from: 'class' | 'own' | null) => { setHeld({ mod, formula }); edit(withDc(definition, item.id, from && { from, mod, formula })); };
  const box = useFormulaBox({
    definition, api, kind: 'dc', value: formula, disabled: !own, onChange: (t) => edit(withDc(definition, item.id, { from: 'own', formula: t })),
    label: `${name} own DC`, placeholder: '8 + @might_mod', maxLength: SPELL_LIMITS.formula, inputStyle: { ...input, width: '100%' },
  });
  return (
    <span role="group" aria-label={`${name} save`} style={spellStack}>
      <input id={id} type="text" maxLength={LIMITS.text} value={text} placeholder="empty: it has none" style={{ ...input, width: 220, alignSelf: 'start' }}
        onChange={(e) => edit(withSave(definition, item, c.id, e.target.value))} />
      {(!!text.trim() || !!dc) && <>
        <span style={ownRow}>
          <ToggleSwitch label="CLASS DC" name={`${name} CLASS DC`} on={dc?.from === 'class'} onChange={(on) => set(on ? 'class' : null)} />
          <SpellMod name={name} label="DC MODIFIER" value={mod} disabled={dc?.from !== 'class'} onChange={(m) => edit(withDc(definition, item.id, { from: 'class', mod: m }))} />
        </span>
        <span style={ownRow}>
          <ToggleSwitch label="OWN DC" name={`${name} OWN DC`} on={own} onChange={(on) => set(on ? 'own' : null)} />
          <span style={{ flex: '1 1 160px', minWidth: 0 }}>{box.field}</span>
        </span>
        {box.help}
        <SpellWords words={dcWords(definition, item)} label={`${name}: its DC in words`} />
      </>}
    </span>
  );
}

/** An item's own THIS OR HIGHER for a critical, a number or a formula; blank, the game's. */
function ItemCritical({ definition, edit, api, item, id }: Props & { api?: ReturnType<typeof systemsApi>; item: Item; id: string }) {
  const box = useFormulaBox({
    definition, api, kind: 'formula', value: item.critical ?? '', id, onChange: (text) => edit(withItemCritical(definition, item.id, text)),
    label: `${item.label || item.id} critical on`, placeholder: `the game's: ${criticalOf(definition).at.trim() || CRITICAL_START.at}`, maxLength: CRITICAL_TEXT, inputStyle: { ...input, width: '100%' },
  });
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, maxWidth: 420 }}>{box.field}{box.help}</div>;
}

/** An item's TYPE and a field for each of its type's columns, as rows of the item's grid of names beside fields. */
export function ItemValues({ definition, edit, api, item, inline }: Props & { api?: ReturnType<typeof systemsApi>; item: Item; inline?: InlineItem }) {
  const types = itemTypes(definition);
  const type = typeOf(definition, item.type);
  const id = (part: string) => `item-${item.id}-${part}`;
  // A spell's first HIT and SAVE column have their switches with them (9d6e2b).
  const spell = isSpell(definition, item);
  const spellPart = (c: ItemColumn) => (!spell ? null : c.id === type.columns.find(isHitColumn)?.id ? 'hit' : c.id === type.columns.find(isSaveColumn)?.id ? 'save' : null);
  return (
    <>
      <FieldName beside htmlFor={id('type')} hint={HINTS['items.type']} style={small}>TYPE</FieldName>
      <select id={id('type')} value={type.id} style={{ ...input, justifySelf: 'start' }} onChange={(e) => edit(withItemType(definition, item.id, e.target.value))}>
        {types.map((t) => <option key={t.id} value={t.id}>{nameOf(t).toUpperCase()}</option>)}
      </select>
      {ownTypes(definition) && <ItemPrice definition={definition} edit={edit} item={item} id={id} />}
      {kindsOffered(definition).length > 0 && <>
        <FieldName beside htmlFor={id('takes')} hint={HINTS['items.takes']} style={small}>TAKES</FieldName>
        <TakesPicker definition={definition} takes={item.takes} type={type} id={id('takes')} name={item.label.trim() || item.id} onChange={(takes) => edit(withItemTakes(definition, item.id, takes))} />
      </>}
      {canAttack(type) && <>
        <FieldName beside htmlFor={id('attacks')} hint={HINTS['items.attacks']} style={small}>ATTACKS</FieldName>
        <ItemAttacks type={type} attacks={item.attacks} id={id('attacks')} style={input} onChange={(attacks) => edit(withItemAttacks(definition, item.id, attacks))} />
        <FieldName beside htmlFor={id('animation')} hint={HINTS['items.animation']} style={small}>ANIMATION</FieldName>
        <AnimationPicker definition={definition} type={type} item={item} name={item.label.trim() || item.id} id={id('animation')} style={input} onChange={(animation) => edit(withItemAnimation(definition, item.id, animation))} />
        {/* Read only where the game's critical is a face; shown too where one was left, to be cleared. */}
        {(itemsSay(definition) || item.critical !== undefined) && <>
          <FieldName beside htmlFor={id('critical')} hint={HINTS['items.critical']} style={small}>CRITICAL ON</FieldName>
          <ItemCritical key={item.id} definition={definition} edit={edit} api={api} item={item} id={id('critical')} />
        </>}
      </>}
      {/* Only where the game's armor takes something off a hit (2026-12-29); shown too where one was left, to be cleared. */}
      {((armorTakes(definition) && type.columns.some((c) => c.kind === 'damage')) || item.armor_counts !== undefined) && <>
        <FieldName beside htmlFor={id('armor')} hint={HINTS['items.armorCounts']} style={small}>ARMOR COUNTS</FieldName>
        <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select id={id('armor')} value={item.armor_counts ?? ''} style={input} onChange={(e) => edit(withItemArmorCounts(definition, item.id, (e.target.value || undefined) as ArmorCounts | undefined))}>
            {COUNTS_WORDS.map(([v, words]) => <option key={words} value={v ?? ''}>{words}</option>)}
          </select>
          <span style={{ fontSize: 11, lineHeight: 1.45, opacity: 0.85 }}>{countsWords(item.armor_counts)}</span>
        </span>
      </>}
      {type.cast === 'pools' && <>
        <FieldName beside htmlFor={id('targets')} hint={HINTS['items.targets']} style={small}>TARGETS</FieldName>
        <TargetsField definition={definition} edit={edit} item={item} id={id('targets')} input={input} />
      </>}
      {/* Its type's PRICE column is the PRICE above (8a7a3b1), so it isn't listed again. */}
      {type.columns.filter((c) => !ownTypes(definition) || c.id !== priceColumnOf(definition, item)?.id).map((c) => (
        <React.Fragment key={c.id}>
          <FieldName beside htmlFor={id(`value-${c.id}`)} hint={spellPart(c) === 'hit' ? HINTS['items.spellHit'] : spellPart(c) === 'save' ? HINTS['items.spellDc'] : undefined} style={small}>{columnName(c).toUpperCase()}</FieldName>
          {spellPart(c) === 'hit' ? <SpellHitValue key={item.id} definition={definition} edit={edit} api={api} item={item} c={c} id={id(`value-${c.id}`)} />
            : spellPart(c) === 'save' ? <SpellSaveValue key={item.id} definition={definition} edit={edit} api={api} item={item} c={c} id={id(`value-${c.id}`)} />
            : <ValueField definition={definition} edit={edit} api={api} item={item} c={c} id={id(`value-${c.id}`)} inline={inline} />}
        </React.Fragment>
      ))}
    </>
  );
}

/**
 * The columns of a thing of an NPC tier's own (sheets/tierThings.ts), as names beside fields: `definition` is the draft with the
 * thing among its items, as `item`.
 */
export function ThingValues({ definition, edit, api, item, columns }: Props & { api?: ReturnType<typeof systemsApi>; item: Item; columns: ItemColumn[] }) {
  return (
    <>
      {columns.map((c) => (
        <React.Fragment key={c.id}>
          <FieldName beside htmlFor={`thing-${c.id}`} style={small}>{columnName(c).toUpperCase()}</FieldName>
          <ValueField definition={definition} edit={edit} api={api} item={item} c={c} id={`thing-${c.id}`} />
        </React.Fragment>
      ))}
    </>
  );
}

/**
 * An item's PRICE and IN SHOPS (8a7a3b1; decided 2026-11-21, mockup docs/mockups/types-in-shops.html), under TYPE, in a game
 * with types of its own, whose shops sell its items by themselves: the price kept in its type's PRICE column where it has
 * one, else its own; IN SHOPS on, it needs one, and says so here as the server lists it with the problems.
 */
function ItemPrice({ definition, edit, item, id }: Props & { item: Item; id: (part: string) => string }) {
  const price = itemPriceOf(definition, item);
  const on = inShopsOf(definition, item);
  const needed = priceNeeded(definition, item);
  return (
    <>
      <FieldName beside htmlFor={id('price')} hint={HINTS['items.price']} style={small}>PRICE</FieldName>
      <input id={id('price')} type="number" min={0} max={MOST_PRICE} step="any" value={price ?? ''} style={{ ...input, width: 80, justifySelf: 'start', ...(needed ? { border: '1px solid var(--warning)' } : {}) }}
        aria-invalid={needed ? true : undefined} aria-describedby={needed ? id('price-needed') : undefined}
        onChange={(e) => { const n = Number(e.target.value); if (!e.target.value.trim()) edit(withItemPrice(definition, item.id, undefined)); else if (Number.isFinite(n) && n >= 0 && n <= MOST_PRICE) edit(withItemPrice(definition, item.id, n)); }} />
      <FieldName beside hint={HINTS['items.inShops']} style={small}>IN SHOPS</FieldName>
      <span style={row}>
        <ToggleSwitch on={on} name={`${item.label.trim() || item.id} in shops`} onChange={(next) => edit(withInShops(definition, item.id, next))} />
        <span style={{ ...why, fontSize: 11 }}>{on ? 'Sold at its price, in the shops its type is sold at' : 'Never sold in any shop; only given, from GIVE.EXE'}</span>
      </span>
      {/* BUY BACK (9d3e): as its type, or its own. */}
      <FieldName beside hint={HINTS['items.buyBack']} style={small}>BUY BACK</FieldName>
      <span style={row}>
        <span role="group" aria-label={`${item.label.trim() || item.id} bought back`} style={row}>
          {([['AS ITS TYPE', undefined], ['YES', true], ['NO', false]] as [string, boolean | undefined][]).map(([label, value]) => (
            <button key={label} type="button" className={`utility-btn${item.buy_back === value ? ' active' : ''}`} aria-pressed={item.buy_back === value} style={btn}
              onClick={() => edit(withBuyBack(definition, item.id, value))}>{label}</button>
          ))}
        </span>
        <span style={{ ...why, fontSize: 11 }}>{item.buy_back === undefined ? `${nameOf(typeOf(definition, item.type)).toUpperCase()}: ${typeBuysBack(typeOf(definition, item.type)) ? 'bought back' : 'not bought back'}` : item.buy_back ? 'Shops buy it back, whatever its type says' : 'Never bought back, whatever its type says'}</span>
      </span>
      {needed && <>
        <span />
        <span id={id('price-needed')} style={{ ...why, fontSize: 11, color: 'var(--warning)' }}>A PRICE IS NEEDED: it&apos;s IN SHOPS. Give it a price, or turn IN SHOPS off.</span>
      </>}
    </>
  );
}
