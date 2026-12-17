import React, { useState } from 'react';
import type { ItemAction } from '../sheets/gearItems';
import { saveParts, uniqueCells, uniqueTitle, type Cell } from '../sheets/gearTypes';
import { levelWord, type CastAction, type PayWay } from '../sheets/casting';
import { materialWords, type Material, type UseBox } from '../sheets/materials';
import { ROW_LINE, type ActionSpell } from '../sheets/actionsTab';
import { useCasting } from '../hooks/useCasting';
import { CastButton, PayWith, UseMaterials } from './CastControls';

// One spell on the ACTIONS tab (approved mockup docs/mockups/actions-tab.html, 2026-12-16), a row of its SPELLS band: its name, level and
// tags; its HIT, and its SAVE as a button that says it in the log, the rest of its words (HALF) beside; what else it rolls; CAST. Under it, PAY WITH, its other words
// (RANGE, DURATION), its materials, and what it does: two lines, a click for the rest.

const small: React.CSSProperties = { fontSize: '0.55rem', letterSpacing: '1px', opacity: 0.7 };
const tag: React.CSSProperties = { fontSize: '0.5rem', letterSpacing: '1px', padding: '0 4px', lineHeight: 1.5, border: '1px solid currentColor', whiteSpace: 'nowrap' };
// Every cell starts at the row's top, its first line as tall as any button, so they all stand in line however much is under them.
const box: React.CSSProperties = { padding: '5px 0 3px', minWidth: 0, fontSize: '0.7rem', textAlign: 'left', alignSelf: 'start' };
const first: React.CSSProperties = { display: 'flex', alignItems: 'center', minHeight: ROW_LINE, minWidth: 0 };
const stack: React.CSSProperties = { ...box, display: 'flex', flexDirection: 'column', gap: '3px', alignItems: 'flex-start' };
const none = <span style={{ ...small, opacity: 0.4 }}>—</span>;

export function ActionSpellLine({ spell, name, takes, cell, pay, onCast, onSave, materials, use, onItem, says, pencil, card }: {
  spell: ActionSpell;
  name: string;
  /** What casting it takes of a turn, as its tag. */
  takes: React.ReactNode;
  /** One of its columns, as its button or words (GearCell). */
  cell: (c: Cell, withWord: boolean) => React.ReactNode;
  /** Its ways to pay; null where it can't be cast from here. */
  pay: { free: boolean; ways: PayWay[] } | null;
  onCast?: (action: CastAction) => void;
  /** Its SAVE and DC said in the log; none, they are words. */
  onSave?: () => void;
  materials: Material[];
  use: UseBox | null;
  onItem?: (action: ItemAction) => void;
  /** What a COUNT of its was told by the server. */
  says: React.ReactNode;
  /** Its ✎ and, opened, its card (2026-12-17), for whoever may change the gear. */
  pencil?: React.ReactNode;
  card?: React.ReactNode;
}) {
  const { item, hit, save, rolls, words, level, high } = spell;
  const [open, setOpen] = useState(false);
  const casting = useCasting(item?.id ?? '', pay, onCast);
  const full: React.CSSProperties = { gridColumn: '1 / -1' };
  const saving = save && saveParts(String(save.value), save.dc);
  const saves = saving && `SAVE ${saving.roll}`;
  return (
    <div data-testid={`action-line-${spell.row.index}`} style={{ display: 'contents' }}>
      <div style={{ ...box, display: 'flex', gap: '0 6px', alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ ...first, overflowWrap: 'anywhere' }}>{name}</span>
        <span style={{ ...tag, color: 'var(--cyan)' }}>{levelWord(level)}</span>
        {!spell.row.columns.item && <span style={{ ...tag, color: 'var(--green)' }} title="Written by hand: no spell of the game's">BY HAND</span>}
        {uniqueCells(spell.row.columns).length > 0 && <span role="note" aria-label={`${name} is unique`} title={uniqueTitle(spell.row)} style={{ ...tag, color: 'var(--warning)', cursor: 'help' }}>UNIQUE</span>}
        {spell.row.columns.marks.map((m) => <span key={m} style={{ ...tag, color: 'var(--warning)' }}>{m}</span>)}
        {takes}
      </div>
      <div style={stack}>
        {hit && <div style={first}>{cell(hit, false)}</div>}
        {saves && <div style={first}>{onSave
          ? <button type="button" className="utility-btn" aria-label={`Say the save of ${name}: ${saves}`} title="Say the save in the log, for the table to roll" onClick={onSave}
              style={{ background: 'none', border: '1px solid var(--cyan)', color: 'var(--cyan)', fontWeight: 'bold', fontSize: '0.65rem', padding: '1px 6px', textAlign: 'left', overflowWrap: 'anywhere' }}>{saves}</button>
          : <span>{saves}</span>}</div>}
        {saving?.rest && <span style={small}>{saving.rest}</span>}
        {!hit && !saves && <div style={first}>{none}</div>}
      </div>
      <div style={stack}>{rolls.length ? rolls.map((c) => <div key={c.column.id} style={first}>{cell(c, rolls.length > 1 || c.column.kind === 'dice' || c.column.kind === 'count')}</div>) : <div style={first}>{none}</div>}</div>
      <div style={{ ...stack, alignItems: 'flex-end' }}>{(item || pencil) && <div style={{ ...first, gap: '5px' }}>{item && <CastButton item={item} casting={casting} />}{pencil}</div>}</div>
      <div style={{ ...full, display: 'flex', flexDirection: 'column', gap: '3px', paddingBottom: '4px', textAlign: 'left', minWidth: 0 }}>
        {item && <PayWith item={item} casting={casting} high={high} />}
        {words.length > 0 && <span style={{ display: 'flex', gap: '2px 12px', flexWrap: 'wrap', fontSize: '0.65rem' }}>{words.map((c) => cell(c, true))}</span>}
        {materials.length > 0 && <div style={{ display: 'flex', gap: '2px 12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span role="note" aria-label={`${name} MATERIALS: ${materials.map(materialWords).join('; ')}`} style={{ display: 'flex', gap: '2px 8px', flexWrap: 'wrap', fontSize: '0.65rem' }}>
            <b style={{ ...small, fontWeight: 'normal' }}>MATERIALS</b>
            {materials.map((m) => <span key={m.item} style={{ color: m.has >= m.count ? 'var(--cyan)' : 'var(--danger)' }}>{materialWords(m)}</span>)}
          </span>
          {item && <UseMaterials item={item} casting={casting} use={use} onItem={onItem} />}
        </div>}
        {spell.row.columns.item?.description?.trim() && (
          <button type="button" aria-expanded={open} aria-label={`What ${name} does`} title={open ? 'Less' : 'Read all of it'} onClick={() => setOpen((o) => !o)}
            style={{ background: 'none', border: 0, padding: 0, color: 'var(--green)', opacity: 0.75, fontFamily: 'inherit', fontSize: '0.62rem', lineHeight: 1.45, textAlign: 'left', cursor: 'pointer', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
              ...(open ? {} : { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }) }}>{spell.row.columns.item.description.trim()}</button>
        )}
      </div>
      {card}
      {says}
      <div aria-hidden style={{ ...full, borderBottom: '1px solid color-mix(in srgb, var(--dark-green) 70%, transparent)' }} />
    </div>
  );
}
