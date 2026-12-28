import React, { useLayoutEffect, useRef } from 'react';
import { NameBox } from './NameBox';
import { PortraitFace } from './PortraitFace';
import { placeWords, type LibraryGroup, type LibraryHeader, type LibrarySort, type NpcRow } from '../utils/npcLibrary';

// NPC_LIBRARY.EXE's list (2026-12-22, approved mockup docs/mockups/npc-library.html): the open folder's NPCs as rows under columns
// that sort, or as pictures. A click picks one, Ctrl or its box adds one, Shift picks through to it; the arrows walk it, Space
// picks, Enter or a double-click opens the sheet. What a click picks is utils/npcLibrary.ts pickedAfter. A folder with headers is drawn
// as groups, each under its header's bar, closed ones by their bar alone.

const mono: React.CSSProperties = { fontFamily: 'monospace', letterSpacing: 1 };
const FACE: React.CSSProperties = { border: '1px solid var(--grid-section)', flexShrink: 0, objectFit: 'cover', display: 'flex', alignItems: 'center', justifyContent: 'center' };

/** An NPC's picture, or the first letter of its name. */
export function NpcFace({ npc, size }: { npc: Pick<NpcRow, 'npc_label' | 'portrait_url' | 'portrait_crop'>; size: number }) {
  const box = { ...FACE, width: size, height: size };
  return npc.portrait_url
    ? <PortraitFace src={npc.portrait_url} crop={npc.portrait_crop} style={box} />
    : <span aria-hidden style={{ ...box, fontSize: Math.round(size * 0.55) }}>{(npc.npc_label[0] ?? '?').toUpperCase()}</span>;
}

const tiny: React.CSSProperties = { ...mono, fontSize: 11, padding: '1px 7px', border: '1px solid var(--green)', background: 'none', color: 'var(--green)', cursor: 'pointer' };

/** The box beside an NPC or a header: ticked where it is, or all under it are, picked. */
function Tick({ on }: { on: boolean }) {
  return (
    <span aria-hidden style={{ width: 16, height: 16, boxSizing: 'border-box', flexShrink: 0, border: '1px solid var(--green)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, lineHeight: 1, background: on ? 'var(--green)' : 'none', color: 'var(--black)' }}>
      {on ? '✓' : ''}
    </span>
  );
}

interface BarProps {
  header: LibraryHeader;
  count: number;
  /** Closed: its NPCs aren't shown. */
  shut: boolean;
  /** Everyone under it is picked. */
  all: boolean;
  mark?: 'before' | 'after';
  onFold: () => void;
  onPickAll: () => void;
  onAdd: () => void;
  /** What + does, where it isn't an NPC. */
  adds?: { name: string; title: string };
  /** Neither on a player's, over their characters: it is there while they have any. */
  onRename?: () => void;
  onMenu?: (at: { x: number; y: number }) => void;
  /** Its name being typed, in place of it. */
  naming?: React.ReactNode;
  /** Being dragged, and what is dragged over it. */
  drag?: React.HTMLAttributes<HTMLDivElement>;
}

/** A header's bar: pick all under it, open or close it, + a new NPC in it, ✎ its name, ⋯ the menu a right-click opens. */
export function HeaderBar({ header, count, shut, all, mark, onFold, onPickAll, onAdd, adds, onRename, onMenu, naming, drag }: BarProps) {
  const name = header.name.toUpperCase();
  return (
    <div {...drag} data-header={header.id} draggable={!!drag && !naming}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onMenu?.({ x: e.clientX, y: e.clientY }); }}
      style={{
        ...mono, display: 'flex', alignItems: 'center', gap: 8, padding: '4px', fontSize: 12, borderBottom: '1px solid var(--green)', cursor: drag ? 'grab' : 'default',
        background: 'color-mix(in srgb, var(--green) 8%, var(--black))',
        ...(mark ? { boxShadow: `inset 0 ${mark === 'before' ? 4 : -4}px 0 0 var(--warning)` } : {}),
      }}>
      <button type="button" role="checkbox" aria-checked={all} aria-label={`Pick everyone in ${name}`} disabled={!count} onClick={onPickAll}
        style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }}><Tick on={all} /></button>
      {naming ?? (
        <button type="button" aria-expanded={!shut} onClick={onFold}
          style={{ ...mono, flex: 1, minWidth: 0, fontSize: 12, background: 'none', border: 0, padding: '2px 0', color: 'var(--green)', textAlign: 'left', cursor: 'pointer', overflowWrap: 'anywhere' }}>
          <span aria-hidden>{shut ? '▶' : '▼'} </span>{name} · {count}
        </button>
      )}
      {!naming && <button type="button" aria-label={adds?.name ?? `New NPC in ${name}`} title={adds?.title ?? 'New NPC here'} onClick={onAdd} style={tiny}>+</button>}
      {!naming && onMenu && (
        <>
          <button type="button" aria-label={`Rename ${name}`} title="Rename this header" onClick={onRename} style={tiny}>✎</button>
          <button type="button" aria-label={`More for ${name}`} title="More" aria-haspopup="menu" style={tiny}
            onClick={(e) => { const box = e.currentTarget.getBoundingClientRect(); onMenu({ x: box.left, y: box.bottom }); }}>⋯</button>
        </>
      )}
    </div>
  );
}

interface Props {
  /** All that is shown, in the order it is: none under a closed header. */
  rows: NpcRow[];
  /** The folder's headers and what is under each; none where it has none. */
  groups?: LibraryGroup[] | null;
  /** A group's bar, above its NPCs; and more of the group's own, such as being dropped on. */
  bar?: (group: LibraryGroup) => React.ReactNode;
  groupProps?: (group: LibraryGroup) => React.HTMLAttributes<HTMLDivElement>;
  /** The header to bring to the top, each time this changes. */
  jump?: { id: number } | null;
  picked: number[];
  view: 'list' | 'icons';
  sort: LibrarySort;
  down: boolean;
  onSort: (by: LibrarySort) => void;
  /** The FOLDER column: only where the rows are from more than one. */
  withFolder: boolean;
  /** Players' characters: the folder is their player, the last column their state, and they keep the server's order. */
  characters?: boolean;
  onPick: (id: number, how: { add?: boolean; range?: boolean }) => void;
  onOpen?: (npc: NpcRow) => void;
  /** A row taken hold of, to drag it and all picked with it; and let go, wherever that was. */
  onDrag?: (npc: NpcRow) => void;
  onDragEnd?: () => void;
  /** Those being dragged, or cut, drawn faint. */
  dragged?: number[];
  /** Right-clicked. */
  onMenu?: (npc: NpcRow, at: { x: number; y: number }) => void;
  /** The one whose name is being typed over, and what then. */
  naming?: { id: number; onSave: (name: string) => void; onDone: () => void } | null;
  /** Said in place of the rows when there are none. */
  empty: React.ReactNode;
}

export function NpcList({ rows, groups, bar, groupProps, jump, onMenu, naming, picked, view, sort, down, onSort, withFolder, characters = false, onPick, onOpen, onDrag, onDragEnd, dragged = [], empty }: Props) {
  const grid: React.CSSProperties = {
    display: 'grid', gap: 8, alignItems: 'center',
    gridTemplateColumns: characters ? '16px 28px minmax(0, 1fr) 64px 96px 128px' : `16px 28px minmax(0, 1fr) 44px ${withFolder ? '112px ' : ''}88px`,
  };
  const columns: [LibrarySort, string][] = [['name', 'NAME'], ['hp', 'HP'], ...(withFolder ? [['folder', 'FOLDER'] as [LibrarySort, string]] : []), ['map', 'ON THE MAP']];
  const heads = characters ? ['NAME', 'HP', 'PLAYER', ''] : [];
  // One row takes the Tab key, the first picked or the first there; the arrows go on from it.
  const tabStop = rows.find((n) => picked.includes(n.id))?.id ?? rows[0]?.id;

  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = scroller.current;
    const to = jump && box?.querySelector(`[data-header="${jump.id}"]`);
    if (!box || !to) return;
    // Under the column heads, which stay at the top.
    const heads = box.querySelector('[data-heads]')?.getBoundingClientRect().height ?? 0;
    box.scrollTop += to.getBoundingClientRect().top - box.getBoundingClientRect().top - heads;
  }, [jump]);

  const onKeyDown = (e: React.KeyboardEvent, npc: NpcRow) => {
    const by = { ArrowDown: 1, ArrowUp: -1, ...(view === 'icons' ? { ArrowRight: 1, ArrowLeft: -1 } : {}) }[e.key as 'ArrowDown'];
    if (by) {
      // Kept from the window, whose arrows walk its folders.
      e.preventDefault();
      e.stopPropagation();
      const to = rows[rows.indexOf(npc) + by];
      if (!to) return;
      onPick(to.id, { range: e.shiftKey });
      e.currentTarget.closest('[role="listbox"]')?.querySelector<HTMLElement>(`[data-npc="${to.id}"]`)?.focus();
    } else if (e.key === ' ') {
      e.preventDefault();
      onPick(npc.id, { add: true });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      onOpen?.(npc);
    }
  };

  const icons: React.CSSProperties = view === 'icons' ? { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))', gap: 8, alignContent: 'start', padding: 2 } : {};
  const draw = (npc: NpcRow) => {
    const on = picked.includes(npc.id);
    const uses = npc.on_map ?? 0;
    const box = (
      <span data-testid={`pick-${npc.id}`} title="Pick this one too" style={{ cursor: 'pointer' }}
        onClick={(e) => { e.stopPropagation(); onPick(npc.id, { add: true }); }}
        onDoubleClick={(e) => e.stopPropagation()}><Tick on={on} /></span>
    );
    const row = {
      role: 'option', 'aria-selected': on, 'data-npc': npc.id, tabIndex: npc.id === tabStop ? 0 : -1,
      onClick: (e: React.MouseEvent) => onPick(npc.id, { add: e.ctrlKey || e.metaKey, range: e.shiftKey }),
      onDoubleClick: () => onOpen?.(npc),
      onKeyDown: (e: React.KeyboardEvent) => onKeyDown(e, npc),
      onContextMenu: (e: React.MouseEvent) => { if (!onMenu) return; e.preventDefault(); e.stopPropagation(); onMenu(npc, { x: e.clientX, y: e.clientY }); },
      draggable: !!onDrag && naming?.id !== npc.id,
      // Firefox drags nothing that carries no data.
      onDragStart: (e: React.DragEvent) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', npc.npc_label); onDrag?.(npc); },
      onDragEnd,
    };
    const name = naming?.id === npc.id
      ? <NameBox label="NPC's name" value={npc.npc_label} most={60} onSave={naming.onSave} onDone={naming.onDone} />
      : <span style={{ overflowWrap: 'anywhere' }}>{npc.npc_label.toUpperCase()}{view === 'icons' && npc.shown && <span style={{ display: 'block', fontSize: 10, ...(npc.shown.dead ? { color: 'var(--danger)' } : { opacity: 0.8 }) }}>{npc.shown.state}</span>}</span>;
    const faint = dragged.includes(npc.id) ? 0.4 : 1;
    const lit = on ? 'color-mix(in srgb, var(--green) 14%, var(--black))' : 'none';
    if (view === 'icons') {
      return (
        <div key={npc.id} {...row} style={{ ...mono, position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '10px 6px', fontSize: 11, lineHeight: 1.3, textAlign: 'center', cursor: 'pointer', opacity: faint, background: lit, border: `1px solid ${on ? 'var(--green)' : 'var(--grid-section)'}` }}>
          <span style={{ position: 'absolute', top: 4, left: 4 }}>{box}</span>
          <NpcFace npc={npc} size={56} />
          {name}
        </div>
      );
    }
    return (
      <div key={npc.id} {...row} style={{ ...mono, ...grid, fontSize: 12, padding: 4, borderBottom: '1px solid var(--dark-green)', cursor: 'pointer', opacity: faint, background: lit }}>
        {box}
        <NpcFace npc={npc} size={28} />
        {name}
        <span style={{ fontSize: 11, opacity: 0.8 }}>{npc.shown?.hp ?? npc.hp_max ?? '—'}</span>
        {withFolder && <span style={{ fontSize: 11, opacity: 0.8, overflowWrap: 'anywhere' }}>{placeWords(npc)}</span>}
        <span style={{ fontSize: 11, ...(npc.shown?.dead ? { color: 'var(--danger)' } : { opacity: 0.8 }) }}>{npc.shown?.state ?? (uses ? `${uses} TOKEN${uses === 1 ? '' : 'S'}` : '')}</span>
      </div>
    );
  };

  // The heads scroll with the rows and stay at the top, so each is over its column whatever width the scrollbar takes.
  return (
    <div ref={scroller} className="cyber-scroll" style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
      {view === 'list' && (rows.length > 0 || !!groups) && (
        <div role="group" aria-label={characters ? 'Columns' : 'Sort by'} data-heads style={{ ...grid, padding: '0 4px 4px', borderBottom: '1px solid var(--green)', position: 'sticky', top: 0, zIndex: 1, background: 'var(--black)' }}>
          <span /><span />
          {characters ? heads.map((words) => <span key={words} style={{ ...mono, fontSize: 10, padding: '2px 0', opacity: 0.7 }}>{words}</span>) : columns.map(([by, words]) => (
            <button key={by} type="button" aria-pressed={sort === by} onClick={() => onSort(by)}
              style={{ ...mono, fontSize: 10, background: 'none', border: 'none', padding: '2px 0', textAlign: 'left', whiteSpace: 'nowrap', cursor: 'pointer', color: 'var(--green)', opacity: sort === by ? 1 : 0.7 }}>
              {words}{sort === by && <span aria-hidden>{down ? ' ▲' : ' ▼'}</span>}
            </button>
          ))}
        </div>
      )}
      <div role="listbox" aria-multiselectable aria-label={characters ? 'Player characters' : 'NPCs'} style={{ userSelect: 'none', ...(!groups && rows.length ? icons : {}) }}>
        {groups ? groups.map((g) => (
          <div key={g.header?.id ?? 'none'} role="group" aria-label={g.header?.name.toUpperCase() ?? 'Under no header'} {...groupProps?.(g)}>
            {bar?.(g)}
            <div role="presentation" style={icons}>{g.rows.filter((n) => rows.includes(n)).map(draw)}</div>
          </div>
        )) : rows.length ? rows.map(draw) : <div style={{ ...mono, fontSize: 11, opacity: 0.8, padding: '12px 4px' }}>{empty}</div>}
      </div>
    </div>
  );
}
