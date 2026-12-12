import React, { useState } from 'react';
import { TerminalWindow, useFolder, type TerminalFolder } from './TerminalWindow';
import { bookFolders, bookFound, bookMeter, type BookSpell } from '../sheets/spellbook';
import { levelWord } from '../sheets/casting';
import type { ItemAction, ItemsShown, ItemWorked, SlotWorked } from '../sheets/gearItems';

// SPELLBOOK.EXE (9d3d; approved mockup docs/mockups/spells-at-the-table.html, 2026-12-09): a character's book of spells, a
// folder per spell level, FIND across them all, and PREPARE / UNPREPARE, changed at any time (the user: the GM judges whether
// it is right). The GM opens it from a player's sheet and has PREPARE ANYWAY past the count. Opened from GEAR's SPELLBOOK ▸
// (InventorySection), portalled out of the sheet. Only draws: what each spell says and asks is sheets/spellbook.ts's.

const small: React.CSSProperties = { fontSize: '0.6rem', letterSpacing: '1px' };
const button = (on?: true, hot?: true): React.CSSProperties => ({
  fontSize: '0.6rem', padding: '1px 6px', whiteSpace: 'nowrap',
  ...(on ? { background: 'color-mix(in srgb, var(--green) 25%, transparent)' } : {}),
  ...(hot ? { borderColor: 'var(--warning)', color: 'var(--warning)' } : {}),
});

export function SpellbookWindow({ who, spells, shown, worked, gm, onItem, pos, setPos, onClose }: {
  /** Whose book: the character's name, for the title (none, SPELLBOOK.EXE alone). */
  who: string;
  spells: BookSpell[];
  shown: ItemsShown | undefined;
  worked: { items: ItemWorked[]; slots: SlotWorked[] };
  gm: boolean;
  /** PREPARE and UNPREPARE (the itemAction socket); none, read only. */
  onItem?: (action: ItemAction) => void;
  pos: { x: number; y: number };
  setPos: (p: { x: number; y: number }) => void;
  onClose: () => void;
}) {
  const [find, setFind] = useState('');
  const folders: TerminalFolder[] = bookFolders(spells).map((f) => ({ id: f.id, label: `${f.label} · ${f.count}`, name: f.label }));
  const [open, setOpen] = useFolder(folders, who);
  const finding = find.trim() !== '';
  const rows = finding ? bookFound(spells, find) : spells.filter((s) => String(s.level) === open);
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
        </span>
      )}
      footer={<span role="note" aria-label="Spellbook note" style={{ ...small, color: meter.full && !gm ? 'var(--warning)' : 'var(--green)', opacity: 0.8 }}>{note}</span>}
    >
      <div className="crt-scroll" style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        {rows.length ? rows.map((s) => (
          <div key={s.index} data-testid={`book-spell-${s.item.id}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '4px 0', borderBottom: '1px solid var(--dark-green)', ...(s.row.high ? { opacity: 0.6 } : {}) }}>
            <span style={{ minWidth: 0 }}>
              <span style={{ color: 'var(--cyan)' }}>{s.item.label.toUpperCase()}</span>{' '}
              {/* Its MARKs (9d6c1): RITUAL, CONCENTRATION. */}
              {s.marks.map((m) => <span key={m} role="note" aria-label={`${s.item.label} is ${m}`} style={{ ...small, border: '1px solid var(--warning)', color: 'var(--warning)', padding: '0 4px', marginRight: 4 }}>{m}</span>)}
              <span style={{ ...small, opacity: 0.75 }}>{finding ? `${levelWord(s.level)}${s.words ? ' · ' : ''}` : ''}{s.words}</span>
            </span>
            <span style={{ display: 'flex', gap: 4 }}>
              {s.row.tag && <span style={{ ...small, border: '1px solid var(--cyan)', color: 'var(--cyan)', padding: '0 4px' }}>{s.row.tag}</span>}
              {s.row.buttons.map((b) => (
                <button key={b.label} type="button" className="utility-btn" aria-label={`${b.label} ${s.item.label}`} aria-pressed={b.on ? true : undefined}
                  disabled={!b.action || !onItem} title={b.title} onClick={() => { if (b.action) onItem?.(b.action); }} style={button(b.on, b.hot)}>{b.label}</button>
              ))}
            </span>
          </div>
        )) : <span style={{ ...small, opacity: 0.7 }}>{finding ? 'Nothing in the book matches.' : 'No spells in the book yet: + SPELL on GEAR writes one in, or your GM gives them.'}</span>}
      </div>
    </TerminalWindow>
  );
}
