import React from 'react';
import type { LibrarySort, NpcRow } from '../utils/npcLibrary';

// NPC_LIBRARY.EXE's list (2026-12-22, approved mockup docs/mockups/npc-library.html): the open folder's NPCs as rows under columns
// that sort, or as pictures. A click picks one, Ctrl or its box adds one, Shift picks through to it; the arrows walk it, Space
// picks, Enter or a double-click opens the sheet. What a click picks is utils/npcLibrary.ts pickedAfter.

const mono: React.CSSProperties = { fontFamily: 'monospace', letterSpacing: 1 };
const FACE: React.CSSProperties = { border: '1px solid var(--grid-section)', flexShrink: 0, objectFit: 'cover', display: 'flex', alignItems: 'center', justifyContent: 'center' };

/** An NPC's picture, or the first letter of its name. */
export function NpcFace({ npc, size }: { npc: Pick<NpcRow, 'npc_label' | 'portrait_url'>; size: number }) {
  const box = { ...FACE, width: size, height: size };
  return npc.portrait_url
    ? <img src={npc.portrait_url} alt="" draggable={false} style={box} />
    : <span aria-hidden style={{ ...box, fontSize: Math.round(size * 0.55) }}>{(npc.npc_label[0] ?? '?').toUpperCase()}</span>;
}

interface Props {
  rows: NpcRow[];
  picked: number[];
  view: 'list' | 'icons';
  sort: LibrarySort;
  down: boolean;
  onSort: (by: LibrarySort) => void;
  /** The FOLDER column: only where the rows are from more than one. */
  withFolder: boolean;
  onPick: (id: number, how: { add?: boolean; range?: boolean }) => void;
  onOpen?: (npc: NpcRow) => void;
  /** A row taken hold of, to drag it and all picked with it; and let go, wherever that was. */
  onDrag?: (npc: NpcRow) => void;
  onDragEnd?: () => void;
  /** Those being dragged, drawn faint. */
  dragged?: number[];
  /** Said in place of the rows when there are none. */
  empty: React.ReactNode;
}

export function NpcList({ rows, picked, view, sort, down, onSort, withFolder, onPick, onOpen, onDrag, onDragEnd, dragged = [], empty }: Props) {
  const grid: React.CSSProperties = {
    display: 'grid', gap: 8, alignItems: 'center',
    gridTemplateColumns: `16px 28px minmax(0, 1fr) 44px ${withFolder ? '112px ' : ''}88px`,
  };
  const columns: [LibrarySort, string][] = [['name', 'NAME'], ['hp', 'HP'], ...(withFolder ? [['folder', 'FOLDER'] as [LibrarySort, string]] : []), ['map', 'ON THE MAP']];
  // One row takes the Tab key, the first picked or the first there; the arrows go on from it.
  const tabStop = rows.find((n) => picked.includes(n.id))?.id ?? rows[0]?.id;

  const onKeyDown = (e: React.KeyboardEvent, npc: NpcRow) => {
    const by = { ArrowDown: 1, ArrowUp: -1, ...(view === 'icons' ? { ArrowRight: 1, ArrowLeft: -1 } : {}) }[e.key as 'ArrowDown'];
    if (by) {
      // Kept from the window, whose arrows walk its folders.
      e.preventDefault();
      e.stopPropagation();
      const to = rows[rows.indexOf(npc) + by];
      if (!to) return;
      onPick(to.id, { range: e.shiftKey });
      e.currentTarget.parentElement?.querySelector<HTMLElement>(`[data-npc="${to.id}"]`)?.focus();
    } else if (e.key === ' ') {
      e.preventDefault();
      onPick(npc.id, { add: true });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      onOpen?.(npc);
    }
  };

  // The heads scroll with the rows and stay at the top, so each is over its column whatever width the scrollbar takes.
  return (
    <div className="cyber-scroll" style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
      {view === 'list' && rows.length > 0 && (
        <div role="group" aria-label="Sort by" style={{ ...grid, padding: '0 4px 4px', borderBottom: '1px solid var(--green)', position: 'sticky', top: 0, zIndex: 1, background: 'var(--black)' }}>
          <span /><span />
          {columns.map(([by, words]) => (
            <button key={by} type="button" aria-pressed={sort === by} onClick={() => onSort(by)}
              style={{ ...mono, fontSize: 10, background: 'none', border: 'none', padding: '2px 0', textAlign: 'left', whiteSpace: 'nowrap', cursor: 'pointer', color: 'var(--green)', opacity: sort === by ? 1 : 0.7 }}>
              {words}{sort === by && <span aria-hidden>{down ? ' ▲' : ' ▼'}</span>}
            </button>
          ))}
        </div>
      )}
      <div role="listbox" aria-multiselectable aria-label="NPCs"
        style={{
          userSelect: 'none',
          ...(view === 'icons' && rows.length ? { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))', gap: 8, alignContent: 'start', padding: 2 } : {}),
        }}>
        {rows.length === 0 && <div style={{ ...mono, fontSize: 11, opacity: 0.8, padding: '12px 4px' }}>{empty}</div>}
        {rows.map((npc) => {
          const on = picked.includes(npc.id);
          const uses = npc.on_map ?? 0;
          const box = (
            <span data-testid={`pick-${npc.id}`} aria-hidden title="Pick this one too"
              onClick={(e) => { e.stopPropagation(); onPick(npc.id, { add: true }); }}
              onDoubleClick={(e) => e.stopPropagation()}
              style={{ width: 14, height: 14, border: '1px solid var(--green)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, lineHeight: 1, cursor: 'pointer', background: on ? 'var(--green)' : 'none', color: 'var(--black)' }}>
              {on ? '✓' : ''}
            </span>
          );
          const row = {
            role: 'option', 'aria-selected': on, 'data-npc': npc.id, tabIndex: npc.id === tabStop ? 0 : -1,
            onClick: (e: React.MouseEvent) => onPick(npc.id, { add: e.ctrlKey || e.metaKey, range: e.shiftKey }),
            onDoubleClick: () => onOpen?.(npc),
            onKeyDown: (e: React.KeyboardEvent) => onKeyDown(e, npc),
            draggable: !!onDrag,
            // Firefox drags nothing that carries no data.
            onDragStart: (e: React.DragEvent) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', npc.npc_label); onDrag?.(npc); },
            onDragEnd,
          };
          const faint = dragged.includes(npc.id) ? 0.4 : 1;
          const lit = on ? 'color-mix(in srgb, var(--green) 14%, var(--black))' : 'none';
          if (view === 'icons') {
            return (
              <div key={npc.id} {...row} style={{ ...mono, position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '10px 6px', fontSize: 11, lineHeight: 1.3, textAlign: 'center', cursor: 'pointer', opacity: faint, background: lit, border: `1px solid ${on ? 'var(--green)' : 'var(--grid-section)'}` }}>
                <span style={{ position: 'absolute', top: 4, left: 4 }}>{box}</span>
                <NpcFace npc={npc} size={56} />
                <span style={{ overflowWrap: 'anywhere' }}>{npc.npc_label.toUpperCase()}</span>
              </div>
            );
          }
          return (
            <div key={npc.id} {...row} style={{ ...mono, ...grid, fontSize: 12, padding: 4, borderBottom: '1px solid var(--dark-green)', cursor: 'pointer', opacity: faint, background: lit }}>
              {box}
              <NpcFace npc={npc} size={28} />
              <span style={{ overflowWrap: 'anywhere' }}>{npc.npc_label.toUpperCase()}</span>
              <span style={{ fontSize: 11, opacity: 0.8 }}>{npc.hp_max ?? '—'}</span>
              {withFolder && <span style={{ fontSize: 11, opacity: 0.8, overflowWrap: 'anywhere' }}>{(npc.folder ?? '').trim().toUpperCase() || 'UNFILED'}</span>}
              <span style={{ fontSize: 11, opacity: 0.8 }}>{uses ? `${uses} TOKEN${uses === 1 ? '' : 'S'}` : ''}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
