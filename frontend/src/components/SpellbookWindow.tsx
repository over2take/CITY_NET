import React, { useState } from 'react';
import { TerminalWindow, useFolder, type TerminalFolder } from './TerminalWindow';
import { bookFolders, bookFound, bookMeter, type BookSpell } from '../sheets/spellbook';
import { levelWord } from '../sheets/casting';
import type { ItemAction, ItemsShown, ItemWorked, SlotWorked } from '../sheets/gearItems';
import { lineColumns, newLineOf, typesOf } from '../sheets/gearTypes';
import type { GearDiceRead } from '../sheets/gearDice';
import type { InventoryItem } from '../sheets/inventory';
import { GearCard } from './GearCard';
import { ReadWords } from './ReadWords';

// SPELLBOOK.EXE (9d3d; approved mockup docs/mockups/spells-at-the-table.html, 2026-12-09): a character's book of spells, a
// folder per spell level, FIND across them all, and PREPARE / UNPREPARE, changed at any time (the user: the GM judges whether
// it is right). The GM opens it from a player's sheet and has PREPARE ANYWAY past the count. Opened from GEAR's SPELLBOOK ▸
// (InventorySection), portalled out of the sheet. Only draws: what each spell says and asks is sheets/spellbook.ts's.
// Since 2026-12-17 + SPELL writes one in here, and each spell's ✎ opens its card, GEAR's own (GearCard): one changed from its item is
// UNIQUE, its hover what it was and who changed it.

/** What changing the book needs: the gear it is lines of, how to write it, and how its dice are read. */
export interface BookEdit { lines: InventoryItem[]; write: (next: InventoryItem[]) => void; columnsLocked?: boolean; onReadDice?: (text: string) => Promise<GearDiceRead | null> }

const small: React.CSSProperties = { fontSize: '0.6rem', letterSpacing: '1px' };
const button = (on?: true, hot?: true): React.CSSProperties => ({
  fontSize: '0.6rem', padding: '1px 6px', whiteSpace: 'nowrap',
  ...(on ? { background: 'color-mix(in srgb, var(--green) 25%, transparent)' } : {}),
  ...(hot ? { borderColor: 'var(--warning)', color: 'var(--warning)' } : {}),
});

export function SpellbookWindow({ who, spells, shown, worked, gm, onItem, edit, pos, setPos, onClose }: {
  /** Whose book: the character's name, for the title (none, SPELLBOOK.EXE alone). */
  who: string;
  spells: BookSpell[];
  shown: ItemsShown | undefined;
  worked: { items: ItemWorked[]; slots: SlotWorked[] };
  gm: boolean;
  /** PREPARE and UNPREPARE (the itemAction socket); none, read only. */
  onItem?: (action: ItemAction) => void;
  /** + SPELL and ✎; none, the book is only read. */
  edit?: BookEdit;
  pos: { x: number; y: number };
  setPos: (p: { x: number; y: number }) => void;
  onClose: () => void;
}) {
  const [find, setFind] = useState('');
  const folders: TerminalFolder[] = bookFolders(spells).map((f) => ({ id: f.id, label: `${f.label} · ${f.count}`, name: f.label }));
  const [open, setOpen] = useFolder(folders, who);
  // The one spell open under ✎, by its line; a new one starts at its NAME. Kept in sight while it is open, whatever its LEVEL is made.
  const [card, setCard] = useState<{ index: number; focus: string | null } | null>(null);
  const finding = find.trim() !== '';
  const matched = finding ? bookFound(spells, find) : spells.filter((s) => String(s.level) === open);
  const rows = spells.filter((s) => matched.includes(s) || s.index === card?.index);
  // Closed, its folder is the one shown.
  const shut = () => { const s = spells.find((x) => x.index === card?.index); setCard(null); if (s && !finding) setOpen(String(s.level)); };
  const patch = (index: number, next: InventoryItem) => edit?.write(edit.lines.map((l, i) => (i === index ? next : l)));
  const meter = bookMeter(shown, spells, worked);
  const note = meter.full && !gm && meter.verb
    ? `Every slot is taken: UN${meter.verb} one to ${meter.verb.toLowerCase()} another.`
    : 'Change what is prepared at any time.';

  return (
    <TerminalWindow title={who ? `SPELLBOOK.EXE · ${who.toUpperCase()}` : 'SPELLBOOK.EXE'} pos={pos} setPos={setPos} onClose={onClose} label="Spellbook"
      folders={folders} open={open} onOpen={(id) => { setFind(''); setOpen(id); }} panelMode="list"
      header={(
        <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span role="status" aria-label="Prepared" style={{ color: meter.full ? 'var(--warning)' : 'var(--green)' }}>{meter.text}</span>
          <input type="search" aria-label="Find a spell" placeholder="find a spell" value={find} onChange={(e) => setFind(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape' && find) { e.preventDefault(); setFind(''); } }}
            style={{ background: 'color-mix(in srgb, var(--black) 50%, transparent)', border: '1px solid var(--green)', color: 'var(--green)', fontFamily: 'inherit', fontSize: '0.7rem', padding: '1px 4px' }} />
          {edit && (
            <span role="group" aria-label="Write a spell in" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {typesOf(shown).filter((t) => t.cast === 'pools').map((t) => (
                <button key={t.id} type="button" className="utility-btn" aria-label={`Write a ${t.one} in`} title="One of your own, or type a spell's name to have its values" style={button()}
                  onClick={() => { edit.write([...edit.lines, newLineOf(t)]); setFind(''); setCard({ index: edit.lines.length, focus: 'name' }); }}>+ {t.one.toUpperCase()}</button>
              ))}
            </span>
          )}
        </span>
      )}
      footer={<span role="note" aria-label="Spellbook note" style={{ ...small, color: meter.full && !gm ? 'var(--warning)' : 'var(--green)', opacity: 0.8 }}>{note}</span>}
    >
      <div className="crt-scroll" style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        {rows.length ? rows.map((s) => {
          const columns = edit && card?.index === s.index ? lineColumns(shown, edit.lines[s.index]) : null;
          return (
          <div key={s.index} data-testid={`book-spell-${s.item?.id ?? `line-${s.index}`}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '4px 0', borderBottom: '1px solid var(--dark-green)', ...(s.row.high ? { opacity: 0.6 } : {}) }}>
            <span style={{ minWidth: 0 }}>
              <span style={{ color: 'var(--cyan)' }}>{s.name.toUpperCase()}</span>{' '}
              {s.byHand && <span style={{ ...small, border: '1px solid var(--green)', padding: '0 4px', marginRight: 4 }} title="No spell of the game's: one of their own">WRITTEN BY HAND</span>}
              {s.unique && <span role="note" aria-label={`${s.name} is unique`} title={s.unique} style={{ ...small, border: '1px solid var(--warning)', color: 'var(--warning)', padding: '0 4px', marginRight: 4, cursor: 'help' }}>UNIQUE</span>}
              {/* Its MARKs (9d6c1): RITUAL, CONCENTRATION. */}
              {s.marks.map((m) => <span key={m} role="note" aria-label={`${s.name} is ${m}`} style={{ ...small, border: '1px solid var(--warning)', color: 'var(--warning)', padding: '0 4px', marginRight: 4 }}>{m}</span>)}
              <span style={{ ...small, opacity: 0.75 }}>{finding ? `${levelWord(s.level)}${s.words ? ' · ' : ''}` : ''}<ReadWords text={s.words} /></span>
            </span>
            <span style={{ display: 'flex', gap: 4 }}>
              {s.row.tag && <span style={{ ...small, border: '1px solid var(--cyan)', color: 'var(--cyan)', padding: '0 4px' }}>{s.row.tag}</span>}
              {s.row.buttons.map((b) => (
                <button key={b.label} type="button" className="utility-btn" aria-label={`${b.label} ${s.name}`} aria-pressed={b.on ? true : undefined}
                  disabled={!b.action || !onItem} title={b.title} onClick={() => { if (b.action) onItem?.(b.action); }} style={button(b.on, b.hot)}>{b.label}</button>
              ))}
              {edit && (
                <button type="button" aria-label={`Edit ${s.name}`} aria-expanded={!!columns} title={columns ? 'Close its card' : 'Every column, to change'} onClick={() => (columns ? shut() : setCard({ index: s.index, focus: null }))}
                  style={{ background: columns ? 'var(--green)' : 'none', color: columns ? 'var(--black)' : 'var(--green)', border: '1px solid var(--green)', cursor: 'pointer', padding: '0 4px', fontSize: '0.7rem', lineHeight: 1.2, fontFamily: 'inherit' }}>✎</button>
              )}
            </span>
            {columns && (
              <GearCard line={edit!.lines[s.index]} index={s.index} columns={columns} itemsShown={shown!} lines={edit!.lines} columnsLocked={edit!.columnsLocked} focusAt={card!.focus} where style={{ flexBasis: '100%' }}
                onLine={(next) => patch(s.index, next)} onRemove={() => { setCard(null); edit!.write(edit!.lines.filter((_, i) => i !== s.index)); }} onClose={shut} onReadDice={edit!.onReadDice} />
            )}
          </div>
          );
        }) : <span style={{ ...small, opacity: 0.7 }}>{finding ? 'Nothing in the book matches.' : `No spells in the book yet: ${edit ? '+ SPELL writes one in, or your GM gives them.' : 'the GM gives them.'}`}</span>}
      </div>
    </TerminalWindow>
  );
}
