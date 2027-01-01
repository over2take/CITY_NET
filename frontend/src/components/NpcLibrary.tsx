import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TerminalWindow, TERMINAL_PREVIEW, useFolder, type TerminalAction, type TerminalFolder } from './TerminalWindow';
import { HeaderBar, NpcFace, NpcList } from './NpcList';
import { NameBox } from './NameBox';
import { WindowMenu } from './WindowMenu';
import { menuFor, type MenuOn } from '../utils/npcMenu';
import type { NpcMapDrag } from '../hooks/useNpcMapDrop';
import { useKeepFocus } from '../hooks/useKeepFocus';
import { useNpcs } from '../hooks/useNpcs';
import { usePlayerCharacters } from '../hooks/usePlayerCharacters';
import { askCharacter, canExport } from '../sheets/characterFile';
import { PLAYERS, byPlayer, characterName, removeWords, type PlayerCharacter } from '../utils/playerCharacters';
import {
  ALL, UNFILED, PLACE_MOST, manyOf, placedWords, deleteFolderWords, deleteWords, folderIdOf, folderNamed, foldersOf, groupsOf, listed, named, orderWith, pickedAfter, placeWords, samePlace, sorted, underHeaders,
  type KeptFolder, type LibraryFolder, type LibraryGroup, type LibraryHeader, type LibrarySort, type NpcRow, type Place, type PlaceAs,
} from '../utils/npcLibrary';

// NPC_LIBRARY.EXE. The user, 2026-11-24 ("a way of selecting a specific generated or created NPC on demand"): FIND across
// the library by name, folder or header, every word matching; PLACE AS ENEMY or FRIENDLY, a new token in the middle of the view
// linked to that NPC's sheet; and ATTACH, with a token selected. Since 2026-12-22 in the shared window (approved mockup
// docs/mockups/npc-library.html, "something more windows like experience"): its folders down the left, ALL and UNFILED first; the
// open one's NPCs as a list that sorts or as pictures, one or several picked; what is done to them along the bottom, and what it
// needs typed or confirmed asked in the window. Its folders are the GM's own (backend/sheets/npcFolders.js): made empty, renamed, put
// in order and deleted, NPCs dragged onto them, and the last such change taken back by UNDO. A folder's headers, such as a building's
// floors, are the same inside it ("collapsible headers with in folders"): closed and opened, + for an NPC right there, and shown under
// the folder on the left to be dropped on. Right-clicks and the usual keys do what the buttons do. Its rules are utils/npcLibrary.ts.

interface NpcLibraryProps {
  token: string;
  pos: { x: number; y: number };
  setPos: (p: { x: number; y: number }) => void;
  onClose: () => void;
  /** The token selected on the map: ATTACH gives it the picked NPC's sheet. */
  attachLocationId?: number | null;
  /** Open the full NPC sheet for viewing/editing. */
  onOpenNpc?: (npc: { id: number; npc_label: string }) => void;
  /**
   * A new token for this NPC, the `n`th placed at once, linked to its sheet; resolves once placed, with what went wrong if not. In the
   * middle of the view, or `at` where it was dropped.
   */
  onPlace?: (npc: NpcRow, as: PlaceAs, n: number, at?: { tx: number; tz: number }) => Promise<string | null>;
  /** NPCs being dragged, which the map takes too (hooks/useNpcMapDrop.ts); null once they aren't. */
  onMapDrag?: (what: NpcMapDrag | null) => void;
  /** The main GM: PLAYER CHARACTERS is theirs, not a player's given editing. */
  mainAdmin?: boolean;
  /** The app's socket, for PLAY and to hear of characters changing; and a player's character's sheet opened. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the app's socket is untyped throughout
  socket?: any;
  onOpenCharacter?: (character: PlayerCharacter) => void;
  /** The game running: only one made in the builder saves its characters to files. */
  system?: string | null;
  /** How many NPC tokens are on the map: one more or fewer, and ON THE MAP is asked again. */
  tokensOnMap?: number;
}

type Strip = 'new' | 'move' | 'delete' | 'folder' | 'header' | 'rename' | 'deleteFolder' | 'swap' | null;
/** A name being typed in place: an NPC's, a header's, or a new NPC's under a header. */
type Naming = { what: 'npc' | 'header' | 'add'; id: number } | null;
type Mark = 'over' | 'before' | 'after';
interface Menu { label: string; at: { x: number; y: number }; on: 'npc' | 'character' | 'folder' | 'space' | LibraryHeader }
/** What is being dragged, and where it would land. */
type Drag = { npcs: NpcRow[] } | { characters: NpcRow[] } | { folder: LibraryFolder } | { header: LibraryHeader };
type Landing = { id: string; mark: Mark };
/** Puts the last change back; `open`, the folder to look at after. */
interface Undo { url: string; method: string; body: object; open?: string }

const mono: React.CSSProperties = { fontFamily: 'monospace', letterSpacing: 1 };
const field: React.CSSProperties = { ...mono, fontSize: 12, background: 'var(--black)', border: '1px solid var(--green)', color: 'var(--green)', padding: '6px 8px', minWidth: 0 };
const small: React.CSSProperties = { ...mono, fontSize: 11, padding: '4px 10px', border: '1px solid var(--green)', background: 'none', color: 'var(--green)', cursor: 'pointer' };
const pressed = (on: boolean): React.CSSProperties => (on ? { ...small, background: 'var(--green)', color: 'var(--black)' } : small);
const line: React.CSSProperties = { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' };
const HEIGHT = 'min(52vh, 440px)';
/** Dragged NPCs held over a folder this long open its headers under it. */
const SPRING_MS = 500;
const PLAYERS_KEYS = 'RIGHT-CLICK: menu · DEL: remove · CTRL+A';
const KEYS = 'RIGHT-CLICK: menu · F2: rename · DEL: delete · CTRL+A, C, X, V, Z';

/** The top or the bottom half of what is dragged over: above it or below. */
const half = (e: React.DragEvent): Mark => {
  const box = e.currentTarget.getBoundingClientRect();
  return e.clientY < box.top + box.height / 2 ? 'before' : 'after';
};

/** LIST or ICONS, kept in this browser. */
const VIEW_KEY = 'npc_library_view';
/** The headers closed, by id, kept the same way. */
const SHUT_KEY = 'npc_library_shut';
const keptShut = (): number[] => { try { const ids = JSON.parse(localStorage.getItem(SHUT_KEY) ?? '[]'); return Array.isArray(ids) ? ids : []; } catch { return []; } };
const keptView = (): 'list' | 'icons' => { try { return localStorage.getItem(VIEW_KEY) === 'icons' ? 'icons' : 'list'; } catch { return 'list'; } };

export function NpcLibrary({ token, pos, setPos, onClose, attachLocationId, onOpenNpc, onPlace, tokensOnMap, mainAdmin, socket, onOpenCharacter, system, onMapDrag }: NpcLibraryProps) {
  const { npcs, kept, failed, load, send } = useNpcs(token, tokensOnMap, socket);
  const { characters, load: loadCharacters } = usePlayerCharacters(token, socket, !!mainAdmin);
  const [find, setFind] = useState('');
  const [picked, setPicked] = useState<number[]>([]);
  const [last, setLast] = useState<number | null>(null);
  const [view, setView] = useState(keptView);
  const [sort, setSort] = useState<{ by: LibrarySort; down: boolean }>({ by: 'name', down: false });
  const [placeAs, setPlaceAs] = useState<PlaceAs>('enemy');
  const [many, setMany] = useState('1');
  const [strip, setStrip] = useState<Strip>(null);
  /** A token about to change sheets, asked first: whose it uses now, and whose it would. */
  const [swapping, setSwapping] = useState<{ token: number; from: string; to: NpcRow } | null>(null);
  const [name, setName] = useState('');
  const [folder, setFolder] = useState('');
  const [said, setSaid] = useState('');
  const [undo, setUndo] = useState<Undo | null>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [landing, setLanding] = useState<Landing | null>(null);
  const [naming, setNaming] = useState<Naming>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [clip, setClip] = useState<{ ids: number[]; cut: boolean } | null>(null);
  const [shut, setShutTo] = useState(keptShut);
  /** The folders whose headers show under them on the left. */
  const [spread, setSpread] = useState<string[]>([]);
  const [jump, setJump] = useState<{ id: number } | null>(null);
  /** The folder dragged NPCs are held over. */
  const [over, setOver] = useState<string | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const claim = useKeepFocus(content, '[role="option"][aria-selected="true"]');

  const setShut = (ids: number[]) => {
    setShutTo(ids);
    try { localStorage.setItem(SHUT_KEY, JSON.stringify(ids)); } catch { /* Not kept: this time only. */ }
  };
  const all = underHeaders(npcs ?? [], kept);
  const folders = foldersOf(all, kept);
  /**
   * Something that can be dropped on, `id` while it is marked: what `takes` says would land where, and what that does. One taken
   * goes no further out, so a header's bar comes before the group it is in.
   */
  const target = (id: string, takes: (what: Drag, e: React.DragEvent) => Mark | null, drop: (what: Drag, mark: Mark) => void) => ({
    onDragOver: (e: React.DragEvent) => {
      const mark = drag && !busy && takes(drag, e);
      if (!mark) return;
      e.preventDefault();
      e.stopPropagation();
      if (landing?.id !== id || landing.mark !== mark) setLanding({ id, mark });
    },
    // Not for its own parts, which a drag passes over inside it.
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setLanding((l) => (l?.id === id ? null : l)); },
    onDrop: (e: React.DragEvent) => {
      const mark = drag && !busy && takes(drag, e);
      if (!mark) return;
      e.preventDefault();
      e.stopPropagation();
      letGo();
      drop(drag, mark);
    },
  });
  const markOf = (id: string) => (landing?.id === id ? landing.mark : undefined);
  /** NPCs land anywhere but where all of them already are; players' characters anywhere, as copies. */
  const lands = (what: Drag, to: Place) => ('characters' in what || ('npcs' in what && !what.npcs.every((n) => samePlace(n, to))) ? 'over' : null);
  const land = (what: Drag, to: Place) => { void ('characters' in what ? toNpcs(what.characters, to) : move(to)); };
  /** Dropped on a folder, UNFILED or a header. */
  const takesNpcs = (id: string, to: Place) => target(id, (what) => lands(what, to), (what) => land(what, to));
  const held = (e: React.DragEvent, words: string, what: Drag) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', words); setDrag(what); };
  const letGo = () => { setDrag(null); setLanding(null); setOver(null); onMapDrag?.(null); };
  const tabDrag = (id: string): React.ButtonHTMLAttributes<HTMLButtonElement> => {
    if (id === ALL || id === PLAYERS) return {};
    const own = folders.find((f) => f.id === id);
    const to: Place = { folder: own?.name ?? null, header_id: null };
    const on = target(id,
      (what, e) => ('folder' in what ? (own && own.id !== what.folder.id ? half(e) : null) : lands(what, to)),
      (what, mark) => { if ('folder' in what && own) void order(what.folder, own, mark); else land(what, to); });
    return {
      draggable: own?.row !== undefined,
      onDragStart: (e) => { if (own) held(e, own.name, { folder: own }); },
      onDragEnd: letGo,
      ...on,
      onDragOver: (e) => {
        on.onDragOver(e);
        if (drag && ('npcs' in drag || 'characters' in drag) && over !== id) setOver(id);
      },
      onDragLeave: (e) => { on.onDragLeave(e); if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((was) => (was === id ? null : was)); },
    };
  };
  /** A folder's headers under its tab, and the button that shows them. */
  const parts = (f: LibraryFolder): Pick<TerminalFolder, 'beside' | 'under'> => {
    if (!f.headers.length) return {};
    const on = spread.includes(f.id);
    return {
      beside: (
        <button type="button" aria-expanded={on} aria-label={`Headers in ${f.name.toUpperCase()}`} onClick={() => setSpread((was) => (on ? was.filter((x) => x !== f.id) : [...was, f.id]))}
          style={{ ...small, width: 26, padding: 0, borderLeft: 0, background: 'var(--black)' }}>{on ? '▼' : '▶'}</button>
      ),
      under: on && (
        <div role="group" aria-label={`${f.name.toUpperCase()}'s headers`} style={{ display: 'flex', flexDirection: 'column', gap: 4, paddingTop: 4, paddingLeft: 14 }}>
          {f.headers.map((h) => {
            const count = all.filter((n) => n.header_id === h.id).length;
            const lit = markOf(`s:${h.id}`);
            return (
              <button key={h.id} type="button" aria-label={`${h.name.toUpperCase()}, ${count}, in ${f.name.toUpperCase()}`} onClick={() => openHeader(f.id, h.id)}
                onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); openHeader(f.id, h.id); setMenu({ label: h.name.toUpperCase(), at: { x: e.clientX, y: e.clientY }, on: h }); }}
                {...takesNpcs(`s:${h.id}`, { folder: f.name, header_id: h.id })}
                style={{ ...small, display: 'flex', gap: 6, textAlign: 'left', minHeight: 26, padding: '3px 8px', borderColor: 'var(--grid-section)', overflowWrap: 'anywhere', ...(lit ? { background: 'var(--green)', color: 'var(--black)' } : { background: 'var(--black)' }) }}>
                <span style={{ minWidth: 0 }}>{h.name.toUpperCase()}</span><span style={{ marginLeft: 'auto', opacity: 0.75 }}>{count}</span>
              </button>
            );
          })}
        </div>
      ),
    };
  };
  const tabs: TerminalFolder[] = [
    ...(mainAdmin ? [{ id: PLAYERS, name: 'PLAYER CHARACTERS', count: characters?.length ?? 0, headers: [] }] : []),
    { id: ALL, name: 'ALL', count: all.length, headers: [] },
    { id: UNFILED, name: 'UNFILED', count: all.filter((n) => folderIdOf(n) === UNFILED).length, headers: [] },
    ...folders,
  ].map((f) => ({
    id: f.id, mark: markOf(f.id), name: `${f.name.toUpperCase()}, ${f.count}`, ...parts(f),
    tab: { ...tabDrag(f.id), onContextMenu: (e) => { e.preventDefault(); e.stopPropagation(); openFolder(f.id); setMenu({ label: f.name.toUpperCase(), at: { x: e.clientX, y: e.clientY }, on: folders.some((x) => x.id === f.id) ? 'folder' : 'space' }); } },
    label: <span style={{ display: 'flex', gap: 6 }}><span style={{ minWidth: 0 }}>{f.name.toUpperCase()}</span><span style={{ marginLeft: 'auto', opacity: 0.75 }}>{f.count}</span></span>,
  }));
  const [open, setOpen] = useFolder(tabs, 'library', ALL);

  const finding = !!find.trim();
  /** The GM's folder open, if one is. */
  const here = finding ? undefined : folders.find((f) => f.id === open);
  /** PLAYER CHARACTERS open: FIND looks through the NPCs. */
  const inPlayers = open === PLAYERS && !finding;
  const inOpen = inPlayers ? [] : sorted(listed(all, open, find), sort.by, sort.down);
  const groups = inPlayers ? (characters?.length ? byPlayer(characters) : null) : here?.headers.length ? groupsOf(inOpen, here.headers) : null;
  const isShut = (g: LibraryGroup) => !!g.header && shut.includes(g.header.id);
  const rows = groups ? groups.flatMap((g) => (isShut(g) ? [] : g.rows)) : inOpen;
  // Only what can be seen is ever acted on.
  const chosen = rows.filter((n) => picked.includes(n.id));
  const one = chosen.length === 1 ? chosen[0] : null;
  const character = (inPlayers && one && characters?.find((c) => c.id === one.id)) || null;
  const away = character && !character.playing ? character : null;
  const at = here ? folders.indexOf(here) : -1;

  useEffect(() => {
    if (!over) return undefined;
    const timer = window.setTimeout(() => setSpread((was) => (was.includes(over) ? was : [...was, over])), SPRING_MS);
    return () => window.clearTimeout(timer);
  }, [over]);

  /** What was done, in words, and what puts it back where something can. */
  const say = (words: string, back: Undo | null = null) => { setSaid(words); setUndo(back); };
  // What can be put back stays said, and its UNDO there, while the GM looks around.
  const quiet = () => { if (!undo) setSaid(''); };
  const close = () => { setStrip(null); setName(''); setFolder(''); setNaming(null); };
  const openFolder = (id: string) => { setOpen(id); setFind(''); setPicked([]); setLast(null); quiet(); close(); };
  /** A folder opened at one of its headers. */
  const openHeader = (id: string, header: number) => {
    openFolder(id);
    setShut(shut.filter((x) => x !== header));
    setJump({ id: header });
  };
  const ask = (what: Strip) => { close(); quiet(); setStrip(what); if (what === 'rename') setFolder(here?.name ?? ''); if (what === 'new') setFolder(folders.find((f) => f.id === open)?.name ?? ''); };
  const pick = (id: number, how: { add?: boolean; range?: boolean }) => {
    setPicked(pickedAfter(chosen.map((n) => n.id), rows.map((n) => n.id), last, id, how));
    if (!how.range) setLast(id);
    quiet();
    if (strip !== 'new') close();
  };

  /** Each of `who` in turn; how many it was done to. It stops where one goes wrong, `why` in words. */
  const each = async (who: NpcRow[], act: (npc: NpcRow, i: number) => Promise<string | null>) => {
    setBusy(true);
    let done = 0;
    let why: string | null = null;
    for (const npc of who) {
      try { why = await act(npc, done); } catch { why = 'NO CONNECTION'; }
      if (why) break;
      done += 1;
    }
    await load();
    setBusy(false);
    return { done, why };
  };
  const how = (who: NpcRow[], { done, why }: { done: number; why: string | null }, did: string) =>
    say(!why ? did : who.length > 1 ? `${done} OF ${who.length} DONE. ${why}` : why);
  const ok = async (res: Promise<Response>, wrong: string) => ((await res).ok ? null : wrong);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const called = name.trim();
    if (!called || busy) return;
    const into = folderNamed(folders, folder);
    setBusy(true);
    let made: { id: number } | null = null;
    try {
      const res = await send('/api/sheets/npcs', 'POST', { npc_label: called, folder: into });
      if (res.ok) made = await res.json();
    } catch { /* No connection: said below. */ }
    if (made) {
      await load();
      openFolder(folderIdOf({ folder: into }));
      setPicked([made.id]);
      setLast(made.id);
    }
    say(made ? `${called.toUpperCase()} CREATED` : 'NOT CREATED: TRY AGAIN');
    setBusy(false);
  };
  /** One change to the folders; `then` with the server's answer, or what went wrong said. The list is asked again first, so what is said is there to see. */
  const change = async <T,>(url: string, method: string, body: object | undefined, then: (answer: T) => void) => {
    setBusy(true);
    let answer: T | null = null;
    let wrong = 'NOT DONE: NO CONNECTION';
    try {
      const res = await send(url, method, body);
      const told = await res.json();
      if (res.ok) answer = told; else wrong = String(told?.error ?? 'NOT DONE: TRY AGAIN').toUpperCase();
    } catch { /* No connection: said below. */ }
    if (answer) { await Promise.all([load(), loadCharacters()]); close(); then(answer); } else say(wrong);
    setBusy(false);
  };
  const FOLDERS = '/api/sheets/npc-folders';
  const move = async (to: Place, who = chosen) => {
    const going = who.filter((n) => !samePlace(n, to));
    if (!going.length) { close(); say('ALREADY THERE'); return; }
    const words = placeWords({ folder: to.folder, header: folders.flatMap((f) => f.headers).find((h) => h.id === to.header_id)?.name });
    await change<{ was: (Place & { id: number })[] }>('/api/sheets/npcs/move', 'POST', { moves: going.map((n) => ({ id: n.id, ...to })) },
      ({ was }) => say(`${named(going)} MOVED TO ${words}`, { url: '/api/sheets/npcs/move', method: 'POST', body: { moves: was } }));
  };
  const makeFolder = () => change<KeptFolder>(FOLDERS, 'POST', { name: folder }, (made) => {
    openFolder(folderIdOf({ folder: made.name }));
    say(`FOLDER ${made.name.toUpperCase()} MADE`);
  });
  const rename = async () => {
    if (!here || folder.trim() === here.name) { close(); return; }
    await change<KeptFolder & { was: string }>(`${FOLDERS}/${here.row}`, 'PUT', { name: folder }, (now) => {
      setOpen(folderIdOf({ folder: now.name }));
      say(`FOLDER IS NOW ${now.name.toUpperCase()}`, { url: `${FOLDERS}/${now.id}`, method: 'PUT', body: { name: now.was }, open: folderIdOf({ folder: now.was }) });
    });
  };
  const order = async (moving: LibraryFolder, by: LibraryFolder, where: Mark) => {
    const ids = moving.row !== undefined && by.row !== undefined && orderWith(kept.map((f) => f.id), moving.row, by.row, where === 'before' ? 'before' : 'after');
    if (!ids) return;
    await change<{ was: number[] }>(`${FOLDERS}/order`, 'PUT', { ids },
      ({ was }) => say(`${moving.name.toUpperCase()} PUT ${where === 'before' ? 'ABOVE' : 'BELOW'} ${by.name.toUpperCase()}`, { url: `${FOLDERS}/order`, method: 'PUT', body: { ids: was } }));
  };
  const removeFolder = async () => {
    if (!here) return;
    await change<{ name: string; at: number; npcs: number[]; headers: object[] }>(`${FOLDERS}/${here.row}`, 'DELETE', undefined, (gone) => {
      setOpen(UNFILED);
      setPicked([]);
      say(`FOLDER ${gone.name.toUpperCase()} DELETED`, { url: FOLDERS, method: 'POST', body: gone, open: folderIdOf({ folder: gone.name }) });
    });
  };
  // ---- the headers of the folder open
  const makeHeader = () => here && change<LibraryHeader>(`${FOLDERS}/${here.row}/headers`, 'POST', { name: folder }, (made) => {
    setJump({ id: made.id });
    say(`HEADER ${made.name.toUpperCase()} MADE`);
  });
  const HEADERS = '/api/sheets/npc-headers';
  const renameHeader = (header: LibraryHeader, to: string) => change<LibraryHeader & { was: string }>(`${HEADERS}/${header.id}`, 'PUT', { name: to },
    (now) => say(`HEADER IS NOW ${now.name.toUpperCase()}`, { url: `${HEADERS}/${header.id}`, method: 'PUT', body: { name: now.was } }));
  const orderHeader = async (moving: LibraryHeader, by: LibraryHeader, where: Mark) => {
    const ids = here && orderWith(here.headers.map((h) => h.id), moving.id, by.id, where === 'before' ? 'before' : 'after');
    if (!ids) return;
    await change<{ was: number[] }>(`${FOLDERS}/${here.row}/headers`, 'PUT', { ids },
      ({ was }) => say(`${moving.name.toUpperCase()} PUT ${where === 'before' ? 'ABOVE' : 'BELOW'} ${by.name.toUpperCase()}`, { url: `${FOLDERS}/${here.row}/headers`, method: 'PUT', body: { ids: was } }));
  };
  // Nobody in it is deleted, and UNDO is right there: it doesn't ask first.
  const removeHeader = (header: LibraryHeader) => here && change<{ name: string; at: number; npcs: number[] }>(`${HEADERS}/${header.id}`, 'DELETE', undefined,
    (gone) => say(`HEADER ${gone.name.toUpperCase()} DELETED${gone.npcs.length ? `. ITS NPCS ARE STILL IN ${here.name.toUpperCase()}` : ''}`, { url: `${FOLDERS}/${here.row}/headers`, method: 'POST', body: gone }));
  /** A new NPC under a header; the box stays for the next, so they are made one after another however fast they are typed. */
  const adding = useRef<Promise<void>>(Promise.resolve());
  const addUnder = (header: LibraryHeader, called: string) => {
    if (!here) return;
    adding.current = adding.current.then(async () => {
      let made: { id: number } | null = null;
      try {
        const res = await send('/api/sheets/npcs', 'POST', { npc_label: called, folder: here.name, header_id: header.id });
        if (res.ok) made = await res.json();
      } catch { /* No connection: said below. */ }
      if (made) { await load(); setPicked([made.id]); setLast(made.id); }
      say(made ? `${called.toUpperCase()} CREATED IN ${header.name.toUpperCase()}` : `${called.toUpperCase()} NOT CREATED: TRY AGAIN`);
    });
  };
  const pickUnder = (header: LibraryHeader) => {
    const its = (groups ?? []).filter((g) => g.header?.id === header.id).flatMap((g) => g.rows).map((n) => n.id);
    const on = chosen.map((n) => n.id);
    // Closed, it opens: only what can be seen is ever picked.
    setShut(shut.filter((x) => x !== header.id));
    setPicked(its.every((id) => on.includes(id)) ? on.filter((id) => !its.includes(id)) : [...new Set([...on, ...its])]);
    quiet();
    close();
  };

  // ---- an NPC's name, and COPY, CUT and PASTE
  const renameNpc = (npc: NpcRow, to: string) => change<object>(`/api/sheets/npcs/${npc.id}`, 'PUT', { npc_label: to },
    () => say(`NPC IS NOW ${to.toUpperCase()}`, { url: `/api/sheets/npcs/${npc.id}`, method: 'PUT', body: { npc_label: npc.npc_label } }));
  /** No UNDO: a copy may have been worked on since. They are picked, for DELETE. */
  const copy = (ids: number[], to: Place | null) => change<{ made: { id: number; npc_label: string }[] }>('/api/sheets/npcs/copy', 'POST', { ids, ...to }, ({ made }) => {
    setPicked(made.map((m) => m.id));
    setLast(made[0].id);
    say(made.length === 1 ? `${made[0].npc_label.toUpperCase()} MADE, WITH ITS OWN SHEET` : `${made.length} COPIES MADE, EACH WITH ITS OWN SHEET`);
  });
  const toClip = (cut: boolean) => { setClip({ ids: chosen.map((n) => n.id), cut }); say(`${named(chosen)} ${cut ? 'CUT' : 'COPIED'}. OPEN A FOLDER AND PASTE`); };
  /** Into the folder open, or a header of it. Copies of what is there already, or in ALL, go beside each. */
  const paste = async (header: LibraryHeader | null = null) => {
    const who = all.filter((n) => clip?.ids.includes(n.id));
    if (!clip || !who.length || busy) return;
    const to: Place | null = here ? { folder: here.name, header_id: header?.id ?? null } : open === UNFILED && !finding ? { folder: null, header_id: null } : null;
    if (!clip.cut) { await copy(who.map((n) => n.id), header || !who.every((n) => to && folderIdOf(n) === folderIdOf(to)) ? to : null); return; }
    if (!to) { say('OPEN A FOLDER TO PASTE INTO'); return; }
    setClip(null);
    await move(to, who);
  };
  // ---- players' characters
  /** Another character on their player's token, over the socket; `id`, one put away, or a new one. */
  const swap = async (username: string, id: number | undefined, done: string, not: string) => {
    if (busy) return;
    setBusy(true);
    const answer = await askCharacter<{ ok: true } | { ok: false; error: string }>(socket, id === undefined ? 'newCharacter' : 'playCharacter', { username, id });
    await loadCharacters();
    close();
    say(answer.ok ? done : `${not}: ${answer.error.toUpperCase()}`);
    setBusy(false);
  };
  const play = async () => { if (away) await swap(away.username, away.id, `${characterName(away)} IS NOW PLAYED BY ${away.username.toUpperCase()}`, 'NOT PLAYED'); };
  const begin = (username: string) => swap(username, undefined, `A NEW CHARACTER FOR ${username.toUpperCase()}. THE LAST ONE IS PUT AWAY`, 'NOT BEGUN');
  const bringBack = () => character && change<object>(`/api/sheets/characters/${character.id}/back`, 'POST', {},
    () => say(`${characterName(character)} IS BACK${away ? ', PUT AWAY UNTIL PLAYED' : ''}`));
  /** No UNDO, as for a copy: DELETE takes one away. */
  const toNpcs = (who: NpcRow[], to: Place) => change<{ made: { npc_label: string }[] }>('/api/sheets/characters/to-npc', 'POST', { ids: who.map((c) => c.id), ...to }, ({ made }) => {
    const words = placeWords({ folder: to.folder, header: folders.flatMap((f) => f.headers).find((h) => h.id === to.header_id)?.name });
    say(`${made.length === 1 ? `${made[0].npc_label.toUpperCase()} IS NOW AN NPC TOO` : `${made.length} NPCS MADE OF THEM`}, IN ${words}`);
  });
  const removeCharacter = () => away && change<object>(`/api/sheets/characters/${away.id}`, 'DELETE', undefined, () => say(`${characterName(away)} REMOVED`));
  const takeBack = async () => {
    if (!undo) return;
    await change(undo.url, undo.method, undo.body, () => {
      if (undo.open) setOpen(undo.open);
      say('PUT BACK');
    });
  };
  const remove = async () => {
    const going = chosen;
    close();
    how(going, await each(going, (n) => ok(send(`/api/sheets/npcs/${n.id}`, 'DELETE'), 'NOT DELETED: TRY AGAIN')), `${named(going)} DELETED`);
  };
  /** HOW MANY of each, all on that NPC's one sheet, each token with its own health. Where the view is, or `at` where they were dropped. */
  const ofEach = manyOf(many);
  const place = async (who = chosen, at?: { tx: number; tz: number }) => {
    if (!onPlace) return;
    const going = who.flatMap((n) => Array<NpcRow>(ofEach).fill(n));
    close();
    if (going.length > PLACE_MOST) { say(`${PLACE_MOST} AT A TIME`); return; }
    say('');
    how(going, await each(going, (n, i) => (at ? onPlace(n, placeAs, i, at) : onPlace(n, placeAs, i))), `${placedWords(who, ofEach, placeAs)}${at ? '' : ' IN THE MIDDLE OF YOUR VIEW'}`);
  };
  const link = async (onto: number, npc: NpcRow) => {
    close();
    how([npc], await each([npc], (n) => ok(send(`/api/sheets/npcs/${n.id}/link`, 'POST', { location_id: onto }), 'NOT ATTACHED: TRY AGAIN')), `THE TOKEN NOW USES ${named([npc])}'S SHEET`);
  };
  /** A token given an NPC's sheet: asked first where it uses another's. */
  const attach = async (onto: number | null | undefined = attachLocationId, npc = one) => {
    if (!npc || !onto || busy) return;
    close();
    say('');
    setBusy(true);
    let now: { sheet_id: number | null; npc_label?: string | null } | null = null;
    try {
      const res = await send(`/api/sheets/npcs/link/${onto}`, 'GET');
      if (res.ok) now = await res.json();
    } catch { /* No connection: said below. */ }
    setBusy(false);
    if (!now) { say('NOT ATTACHED: TRY AGAIN'); return; }
    if (now.sheet_id === npc.id) { say(`THE TOKEN USES ${named([npc])}'S SHEET ALREADY`); return; }
    if (!now.sheet_id) { await link(onto, npc); return; }
    const from = all.find((n) => n.id === now.sheet_id)?.npc_label || now.npc_label || 'another NPC';
    setSwapping({ token: onto, from: from.toUpperCase(), to: npc });
    setStrip('swap');
  };
  /** What the map does with NPCs let go on it: one on a token gives it the sheet; the rest are placed there. */
  const onMap = (going: NpcRow[]): NpcMapDrag => {
    const gives = (onToken: boolean) => onToken && going.length === 1;
    return {
      words: (onToken) => (gives(onToken) ? `GIVE THIS TOKEN ${named(going)}'S SHEET` : going.length * ofEach > PLACE_MOST ? `${PLACE_MOST} AT A TIME` : `PLACE ${ofEach > 1 ? `${going.length * ofEach} TOKENS` : named(going)} AS ${placeAs.toUpperCase()}`),
      drop: ({ at, token: on }) => { letGo(); if (busy) return; if (gives(on !== null)) void attach(on, going[0]); else void place(going, at); },
    };
  };

  /** All MOVE TO offers: each folder, and each header of it. */
  const places = folders.flatMap((f) => [{ folder: f.name, header_id: null, header: null }, ...f.headers.map((h) => ({ folder: f.name, header_id: h.id, header: h.name }))]);
  const none = busy || !chosen.length;
  const actions: TerminalAction[] = inPlayers ? [
    { key: 'open', label: 'OPEN', onClick: () => character && onOpenCharacter?.(character), disabled: busy || !character, title: 'Open their sheet' },
    { key: 'play', label: 'PLAY', onClick: () => { void play(); }, disabled: busy || !away, tone: 'primary', title: 'Their player plays this one, and the one being played is put away' },
    ...(character?.state === 'dead' ? [{ key: 'back', label: 'BRING BACK', onClick: () => { void bringBack(); }, disabled: busy, title: 'Healed by 1: dead no longer' }] : []),
    { key: 'npc', label: 'TURN INTO AN NPC', onClick: () => { void toNpcs(chosen, { folder: null, header_id: null }); }, disabled: none, title: 'An NPC like each one picked, with its own sheet. Their player keeps theirs' },
    { key: 'delete', label: 'REMOVE', onClick: () => ask('delete'), disabled: busy || !away, tone: 'danger', title: 'For good. One being played can\'t be' },
  ] : [
    ...(onOpenNpc ? [{ key: 'open', label: 'OPEN', onClick: () => one && onOpenNpc(one), disabled: busy || !one, title: "Open this NPC's full character sheet" }] : []),
    ...(onPlace ? [{ key: 'place', label: 'PLACE', onClick: () => { void place(); }, disabled: none || chosen.length * ofEach > PLACE_MOST, tone: 'primary' as const, title: chosen.length * ofEach > PLACE_MOST ? `${PLACE_MOST} at a time` : 'A new token for each one picked in the middle of your view, using its sheet' }] : []),
    ...(attachLocationId ? [{ key: 'attach', label: 'ATTACH', onClick: () => { void attach(); }, disabled: busy || !one, tone: 'accent' as const, title: 'Give this NPC\'s sheet to the token selected on the map' }] : []),
    { key: 'copy', label: 'COPY', onClick: () => { void copy(chosen.map((n) => n.id), null); }, disabled: none, title: 'Another like each one picked, with its own sheet' },
    { key: 'move', label: 'MOVE TO', onClick: () => ask('move'), disabled: none, title: 'Move to another folder or header' },
    { key: 'delete', label: 'DELETE', onClick: () => ask('delete'), disabled: none, tone: 'danger' },
    { key: 'new', label: '+ NEW NPC', onClick: () => ask('new'), disabled: busy },
  ];

  // ---- right-clicks, and the keys
  const fold = (ids: number[], closed: boolean) => setShut(closed ? [...new Set([...shut, ...ids])] : shut.filter((x) => !ids.includes(x)));
  const its = here?.headers ?? [];
  const menuOn = (on: Menu['on']): MenuOn => {
    if (on === 'npc') return { on, picked: chosen.length, many: ofEach, open: !!onOpenNpc, place: onPlace ? placeAs : null, token: !!attachLocationId };
    if (on === 'character') return { on, picked: chosen.length, open: !!onOpenCharacter, away: !!away, dead: character?.state === 'dead' };
    if (on === 'folder') return { on, at, of: folders.length };
    if (on === 'space') return { on, folder: !!here, headers: its.length, rows: rows.length };
    return { on: 'header', at: its.findIndex((h) => h.id === on.id), of: its.length, count: all.filter((n) => n.header_id === on.id).length };
  };
  const pickAll = () => { setPicked(rows.map((n) => n.id)); quiet(); close(); };
  const startNaming = (what: 'npc' | 'header', id: number) => { close(); setNaming({ what, id }); };
  const startUnder = (header: LibraryHeader) => { close(); quiet(); fold([header.id], false); setNaming({ what: 'add', id: header.id }); };
  /** What was picked in the menu of `on`, done. */
  const doPicked = (on: Menu['on'], key: string) => {
    if (busy) return;
    if (on === 'character') { actions.find((a) => a.key === key)?.onClick(); return; }
    const header = typeof on === 'object' ? on : null;
    const i = header ? its.findIndex((h) => h.id === header.id) : at;
    const step = key === 'up' ? -1 : 1;
    const acts: Record<string, () => void> = {
      open: () => { if (one) onOpenNpc?.(one); }, place: () => { void place(); }, attach: () => { void attach(); }, cut: () => toClip(true), copy: () => toClip(false), move: () => ask('move'),
      new: () => ask('new'), header: () => ask('header'), folder: () => ask('folder'), all: pickAll, shut: () => fold(its.map((h) => h.id), true), unshut: () => fold(its.map((h) => h.id), false),
      paste: () => { void paste(header); }, add: () => { if (header) startUnder(header); }, pick: () => { if (header) pickUnder(header); },
      rename: () => { if (header) startNaming('header', header.id); else if (on === 'npc') { if (one) startNaming('npc', one.id); } else ask('rename'); },
      delete: () => { if (header) void removeHeader(header); else ask(on === 'npc' ? 'delete' : 'deleteFolder'); },
    };
    acts.up = () => { const where = step < 0 ? 'before' : 'after'; if (header) void orderHeader(header, its[i + step], where); else if (here) void order(here, folders[at + step], where); };
    acts.down = acts.up;
    acts[key]();
  };
  const closeMenu = useCallback(() => { claim(); setMenu(null); }, [claim]);
  const onKeys = (e: React.KeyboardEvent) => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return;
    const key = e.key.toLowerCase();
    const act = inPlayers ? { a: (e.ctrlKey || e.metaKey) && pickAll, delete: away && (() => ask('delete')), escape: strip && close }[key]
      : e.ctrlKey || e.metaKey
      ? { z: undo && (() => { void takeBack(); }), a: pickAll, c: chosen.length > 0 && (() => toClip(false)), x: chosen.length > 0 && (() => toClip(true)), v: clip && (() => { void paste(); }) }[key]
      : { delete: chosen.length > 0 && (() => ask('delete')), escape: strip && close,
        f2: one ? () => startNaming('npc', one.id) : !chosen.length && here?.row !== undefined && (() => ask('rename')) }[key];
    if (!act) return;
    e.preventDefault();
    if (!busy) act();
  };

  const bar = (g: LibraryGroup) => {
    const header = g.header;
    if (!header) return null;
    const closed = isShut(g);
    const everyone = g.rows.length > 0 && !closed && g.rows.every((n) => picked.includes(n.id));
    // A player's: theirs while they have any character.
    if (inPlayers) return <HeaderBar header={header} count={g.rows.length} shut={closed} all={everyone} onFold={() => fold([header.id], !closed)} onPickAll={() => pickUnder(header)}
      onAdd={() => { void begin(header.name); }} adds={{ name: `New character for ${header.name.toUpperCase()}`, title: 'A new character for this player. The one being played is put away' }} />;
    return (
      <>
        <HeaderBar header={header} count={g.rows.length} shut={closed} all={everyone}
          mark={markOf(`h:${header.id}`) as 'before' | 'after' | undefined}
          onFold={() => fold([header.id], !closed)} onPickAll={() => pickUnder(header)} onAdd={() => startUnder(header)}
          onRename={() => startNaming('header', header.id)}
          onMenu={(spot) => setMenu({ label: header.name.toUpperCase(), at: spot, on: header })}
          naming={naming?.what === 'header' && naming.id === header.id
            ? <NameBox label="Header's name" value={header.name} most={40} onSave={(to) => { void renameHeader(header, to); }} onDone={() => setNaming(null)} /> : undefined}
          drag={{
            onDragStart: (e) => held(e, header.name, { header }), onDragEnd: letGo,
            ...target(`h:${header.id}`, (what, e) => ('header' in what && what.header.id !== header.id ? half(e) : null), (what, mark) => { if ('header' in what) void orderHeader(what.header, header, mark); }),
          }} />
        {naming?.what === 'add' && naming.id === header.id && (
          <div style={{ padding: '6px 4px' }}>
            <NameBox again label="New NPC's name" placeholder="NAME, THEN ENTER. ESC WHEN DONE" most={60} onSave={(called) => addUnder(header, called)} onDone={() => setNaming(null)} />
          </div>
        )}
        {!closed && !g.rows.length && <div style={{ ...mono, fontSize: 11, opacity: 0.7, padding: '8px 4px' }}>EMPTY. DRAG NPCS HERE, OR PRESS +.</div>}
      </>
    );
  };
  const groupProps = (g: LibraryGroup): React.HTMLAttributes<HTMLDivElement> => {
    if (inPlayers) return { style: { marginBottom: 8 } };
    const id = `g:${g.header?.id ?? ''}`;
    return {
      ...takesNpcs(id, { folder: here?.name ?? null, header_id: g.header?.id ?? null }),
      style: { marginBottom: 8, ...(markOf(id) ? { outline: '2px dashed var(--warning)', outlineOffset: -2 } : {}) },
    };
  };

  const title = inPlayers ? 'PLAYER CHARACTERS · KEPT UNTIL YOU REMOVE THEM' : `${finding ? 'FOUND IN EVERY FOLDER' : here ? here.name.toUpperCase() : open === UNFILED ? 'UNFILED' : 'ALL'} · ${rows.length} NPC${rows.length === 1 ? '' : 'S'}`;
  const fixed = busy || here?.row === undefined;
  const tiny: React.CSSProperties = { ...small, padding: '2px 8px' };
  // As tall with its buttons as without, so nothing under it moves from folder to folder.
  const header = (
    <div style={{ display: 'flex', gap: 6, alignItems: 'center', minHeight: 26 }}>
      {here && strip === 'rename' ? (
        <form aria-label="Rename folder" onSubmit={(e) => { e.preventDefault(); void rename(); }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }} style={{ display: 'flex', gap: 6, flex: 1 }}>
          <input autoFocus aria-label="Folder name" value={folder} maxLength={40} onChange={(e) => setFolder(e.target.value)} onFocus={(e) => e.target.select()} style={{ ...field, flex: 1, padding: '2px 8px' }} />
          <button type="submit" disabled={busy || !folder.trim()} style={{ ...pressed(true), padding: '2px 8px' }}>SAVE</button>
          <button type="button" onClick={close} style={tiny}>CANCEL</button>
        </form>
      ) : (
        <>
          <span style={{ marginRight: 'auto', overflowWrap: 'anywhere' }}>{title}</span>
          {here && (
            <>
              <button type="button" disabled={fixed} onClick={() => ask('header')} title="A header inside this folder, such as a building's floor" style={tiny}>+ HEADER</button>
              <button type="button" aria-label="Rename this folder" title="Rename this folder" disabled={fixed} onClick={() => ask('rename')} style={tiny}>✎</button>
              <button type="button" aria-label="Move this folder up" title="Move this folder up" disabled={fixed || at < 1} onClick={() => { void order(here, folders[at - 1], 'before'); }} style={tiny}>▲</button>
              <button type="button" aria-label="Move this folder down" title="Move this folder down" disabled={fixed || at >= folders.length - 1} onClick={() => { void order(here, folders[at + 1], 'after'); }} style={tiny}>▼</button>
              <button type="button" disabled={fixed} onClick={() => ask('deleteFolder')} style={{ ...tiny, borderColor: 'var(--danger)', color: 'var(--danger)' }}>DELETE FOLDER</button>
            </>
          )}
        </>
      )}
    </div>
  );
  const empty = inPlayers ? (characters ? 'NO PLAYER HAS A CHARACTER IN THIS GAME YET.' : 'LOADING…') : failed ? 'THE LIBRARY COULDN\'T BE READ' : !npcs ? 'LOADING…' : finding ? `NO NPC MATCHES “${find.trim()}”` : here ? 'EMPTY. DRAG NPCS HERE, OR PRESS + NEW NPC.' : !all.length ? 'NO NPC SHEETS YET. PRESS + NEW NPC.' : 'EMPTY.';
  const hint = inPlayers ? 'Drag one onto a folder to make an NPC like them. Their player keeps theirs.'
    : attachLocationId ? 'A TOKEN IS SELECTED: PICK AN NPC AND PRESS ATTACH TO GIVE IT THAT SHEET.'
    : 'Drag NPCs onto a folder or a header, onto the map to place them, or onto a token to attach one.';

  return (
    <>
    <TerminalWindow
      title="NPC_LIBRARY.EXE" pos={pos} setPos={setPos} onClose={onClose} width={760}
      panelMode="list" panelHeight={HEIGHT} foldersHeight={`calc(${HEIGHT} - ${TERMINAL_PREVIEW.height + 16}px)`}
      underFolders={(
        <button type="button" disabled={busy} onClick={() => ask('folder')} style={{ ...small, borderStyle: 'dashed', background: 'var(--black)', textAlign: 'left', minHeight: 30, padding: '4px 12px' }}>+ NEW FOLDER</button>
      )}
      preview={(
        <div data-testid="npc-picked" style={{ ...mono, ...TERMINAL_PREVIEW, boxSizing: 'border-box', border: '1px solid var(--green)', color: 'var(--green)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 11, lineHeight: 1.3, textAlign: 'center', padding: 6, overflow: 'hidden' }}>
          {one ? <><NpcFace npc={one} size={64} /><span style={{ overflowWrap: 'anywhere' }}>{one.npc_label.toUpperCase()}</span></>
            : chosen.length ? <><span style={{ fontSize: 36, lineHeight: 1 }}>{chosen.length}</span><span>PICKED</span></>
              : <span style={{ opacity: 0.75 }}>PICK AN NPC</span>}
        </div>
      )}
      folders={tabs} open={finding ? ALL : open} onOpen={openFolder}
      header={header}
      actions={actions} actionWidth={84}
      contentRef={content} onKeys={onKeys} keysHint={inPlayers ? PLAYERS_KEYS : KEYS}
      footer={(
        <>
          {onPlace && (
            // Its room kept in PLAYER CHARACTERS, so the window is as tall there.
            <div role="group" aria-label="Place as" style={{ ...line, gap: 6, ...(inPlayers ? { visibility: 'hidden' } : {}) }}>
              <span style={{ ...mono, fontSize: 11, color: 'var(--green)', opacity: 0.8 }}>PLACE AS</span>
              {(['enemy', 'friendly'] as const).map((as) => (
                <button key={as} type="button" aria-pressed={placeAs === as} onClick={() => setPlaceAs(as)} style={pressed(placeAs === as)}>{as.toUpperCase()}</button>
              ))}
              <label style={{ ...line, gap: 6, flexWrap: 'nowrap', ...mono, fontSize: 11, color: 'var(--green)', marginLeft: 8 }} title={`Tokens made of each NPC, up to ${PLACE_MOST} at once. They share its one sheet, and each has its own health`}>
                HOW MANY
                <input type="number" min={1} max={PLACE_MOST} value={many} onChange={(e) => setMany(e.target.value)} onBlur={() => setMany(String(ofEach))} style={{ ...field, width: 56, padding: '3px 6px' }} />
              </label>
            </div>
          )}
          {/* One line, whichever it says, so the window keeps its height: the hint short enough for a wide font (Linux's wrapped it, 2026-12-22). */}
          {said ? (
            <div style={{ ...line, minHeight: 24 }}>
              <span role="status" aria-label="Library" style={{ ...mono, fontSize: 11, color: 'var(--green)' }}>{said}</span>
              {undo && <button type="button" disabled={busy} onClick={() => { void takeBack(); }} style={tiny}>UNDO</button>}
            </div>
          )
            : <div role="note" style={{ ...mono, letterSpacing: 0, fontSize: 11, minHeight: 24, display: 'flex', alignItems: 'center', color: 'var(--green)', opacity: 0.8 }}>{hint}</div>}
        </>
      )}
    >
      <div style={{ ...line, flexWrap: 'nowrap', marginBottom: 8 }}>
        <input aria-label="Find an NPC" value={find} onChange={(e) => { setFind(e.target.value); if (strip !== 'new') close(); }} placeholder="FIND: name, folder or header"
          onKeyDown={(e) => { if (e.key === 'Escape' && find) { e.stopPropagation(); setFind(''); } }} style={{ ...field, flex: 1 }} />
        {chosen.length > 1 && <button type="button" onClick={() => { setPicked([]); close(); }} style={{ ...small, whiteSpace: 'nowrap' }}>CLEAR {chosen.length} PICKED</button>}
        <span role="group" aria-label="View" style={{ display: 'flex', gap: 4 }}>
          {(['list', 'icons'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} style={pressed(view === v)}
              onClick={() => { setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* Not kept: this time only. */ } }}>{v.toUpperCase()}</button>
          ))}
        </span>
      </div>
      {/* The empty space under the list is part of it to a right-click. */}
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
        onContextMenu={(e) => { e.preventDefault(); if (!inPlayers) setMenu({ label: 'NPC library', at: { x: e.clientX, y: e.clientY }, on: 'space' }); }}>
      <NpcList rows={rows} groups={groups} bar={bar} groupProps={groupProps} jump={jump}
        naming={naming?.what === 'npc' ? { id: naming.id, onDone: () => setNaming(null), onSave: (to) => { const npc = all.find((n) => n.id === naming.id); if (npc) void renameNpc(npc, to); } } : null}
        onMenu={(npc, spot) => {
          if (!chosen.includes(npc)) { setPicked([npc.id]); setLast(npc.id); }
          close();
          setMenu({ label: npc.npc_label.toUpperCase(), at: spot, on: inPlayers ? 'character' : 'npc' });
        }}
        picked={chosen.map((n) => n.id)} view={view} sort={sort.by} down={sort.down} withFolder={open === ALL || finding || inPlayers} characters={inPlayers}
        onSort={(by) => setSort((s) => ({ by, down: s.by === by && !s.down }))}
        onPick={pick} empty={empty}
        onOpen={inPlayers ? (row) => { const c = characters?.find((x) => x.id === row.id); if (c) onOpenCharacter?.(c); } : onOpenNpc && ((npc) => onOpenNpc(npc))}
        dragged={drag && 'npcs' in drag ? drag.npcs.map((n) => n.id) : drag && 'characters' in drag ? drag.characters.map((n) => n.id) : clip?.cut ? clip.ids : []} onDragEnd={letGo}
        onDrag={(npc) => {
          // One not picked goes alone, and is picked, as Windows does it.
          const going = chosen.includes(npc) ? chosen : [npc];
          if (going.length === 1) { setPicked([npc.id]); setLast(npc.id); }
          setDrag(inPlayers ? { characters: going } : { npcs: going });
          if (!inPlayers && onPlace) onMapDrag?.(onMap(going));
        }} />
      </div>
      {/* What a button asks for, in the list's box: the window keeps its height, its buttons on the screen. */}
      {strip === 'new' && (
        <form onSubmit={(e) => { void create(e); }} aria-label="New NPC" style={{ ...line, border: '1px solid var(--green)', padding: 8, marginTop: 8 }}>
          <input autoFocus aria-label="New NPC's name" value={name} onChange={(e) => setName(e.target.value)} placeholder="NAME (e.g. GANG MEMBER)" style={{ ...field, flex: '2 1 180px' }} />
          <input aria-label="In folder" list="npc-library-folders" value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="FOLDER (OPTIONAL)" style={{ ...field, flex: '1 1 140px' }} />
          <datalist id="npc-library-folders">{folders.map((f) => <option key={f.id} value={f.name} />)}</datalist>
          <button type="submit" disabled={busy || !name.trim()} style={pressed(true)}>CREATE NPC</button>
          <button type="button" onClick={close} style={small}>CANCEL</button>
        </form>
      )}
      {strip === 'folder' && (
        <form onSubmit={(e) => { e.preventDefault(); if (folder.trim() && !busy) void makeFolder(); }} aria-label="New folder" style={{ ...line, border: '1px solid var(--green)', padding: 8, marginTop: 8 }}>
          <input autoFocus aria-label="New folder's name" maxLength={40} value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="FOLDER NAME" style={{ ...field, flex: '1 1 200px' }} />
          <button type="submit" disabled={busy || !folder.trim()} style={pressed(true)}>MAKE FOLDER</button>
          <button type="button" onClick={close} style={small}>CANCEL</button>
        </form>
      )}
      {strip === 'header' && here && (
        <form onSubmit={(e) => { e.preventDefault(); if (folder.trim() && !busy) void makeHeader(); }} aria-label="New header" style={{ ...line, border: '1px solid var(--green)', padding: 8, marginTop: 8 }}>
          <input autoFocus aria-label="New header's name" maxLength={40} value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="HEADER NAME (e.g. FIRST FLOOR)" style={{ ...field, flex: '1 1 200px' }} />
          <button type="submit" disabled={busy || !folder.trim()} style={pressed(true)}>MAKE HEADER</button>
          <button type="button" onClick={close} style={small}>CANCEL</button>
        </form>
      )}
      {strip === 'deleteFolder' && here && (
        <div role="alertdialog" aria-label="Delete folder" style={{ ...line, border: '1px solid var(--danger)', color: 'var(--danger)', padding: 8, marginTop: 8 }}>
          <span style={{ ...mono, fontSize: 11, flex: '1 1 260px' }}>{deleteFolderWords(here)}</span>
          <button type="button" disabled={busy} onClick={() => { void removeFolder(); }} style={{ ...small, borderColor: 'var(--danger)', color: 'var(--danger)' }}>YES, DELETE FOLDER</button>
          <button type="button" autoFocus onClick={close} style={small}>CANCEL</button>
        </div>
      )}
      {strip === 'move' && (
        <form onSubmit={(e) => { e.preventDefault(); const to = folderNamed(folders, folder); if (to) void move({ folder: to, header_id: null }); }} aria-label="Move to folder" style={{ ...line, border: '1px solid var(--green)', padding: 8, marginTop: 8 }}>
          <span style={{ ...mono, fontSize: 11, color: 'var(--green)', flexBasis: '100%' }}>MOVE {named(chosen)} TO</span>
          <div className="cyber-scroll" style={{ ...line, flexBasis: '100%', maxHeight: 96, overflowY: 'auto' }}>
            <button type="button" onClick={() => { void move({ folder: null, header_id: null }); }} style={small}>UNFILED</button>
            {places.map((p) => (
              <button key={`${p.folder}/${p.header_id}`} type="button" onClick={() => { void move({ folder: p.folder, header_id: p.header_id }); }} style={small}>{placeWords(p)}</button>
            ))}
          </div>
          <input aria-label="New folder's name" value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="OR A NEW FOLDER" style={{ ...field, flex: '1 1 160px' }} />
          <button type="submit" disabled={!folder.trim()} style={small}>MOVE THERE</button>
          <button type="button" onClick={close} style={small}>CANCEL</button>
        </form>
      )}
      {strip === 'swap' && swapping && (
        <div role="alertdialog" aria-label="Change sheet" style={{ ...line, border: '1px solid var(--warning)', color: 'var(--warning)', padding: 8, marginTop: 8 }}>
          <span style={{ ...mono, fontSize: 11, flex: '1 1 260px' }}>THIS TOKEN ALREADY USES {swapping.from}. GIVE IT {named([swapping.to])} INSTEAD?</span>
          <button type="button" disabled={busy} onClick={() => { void link(swapping.token, swapping.to); }} style={pressed(true)}>YES, CHANGE IT</button>
          <button type="button" autoFocus onClick={close} style={small}>CANCEL</button>
        </div>
      )}
      {strip === 'delete' && away && (
        <div role="alertdialog" aria-label="Remove" style={{ ...line, border: '1px solid var(--danger)', color: 'var(--danger)', padding: 8, marginTop: 8 }}>
          <span style={{ ...mono, fontSize: 11, flex: '1 1 260px' }}>{removeWords(away, canExport(system))}</span>
          <button type="button" disabled={busy} onClick={() => { void removeCharacter(); }} style={{ ...small, borderColor: 'var(--danger)', color: 'var(--danger)' }}>YES, REMOVE</button>
          <button type="button" autoFocus onClick={close} style={small}>CANCEL</button>
        </div>
      )}
      {strip === 'delete' && !inPlayers && (
        <div role="alertdialog" aria-label="Delete" style={{ ...line, border: '1px solid var(--danger)', color: 'var(--danger)', padding: 8, marginTop: 8 }}>
          <span style={{ ...mono, fontSize: 11, flex: '1 1 260px' }}>{deleteWords(chosen)}</span>
          <button type="button" onClick={() => { void remove(); }} style={{ ...small, borderColor: 'var(--danger)', color: 'var(--danger)' }}>YES, DELETE</button>
          <button type="button" autoFocus onClick={close} style={small}>CANCEL</button>
        </div>
      )}
    </TerminalWindow>
    {menu && <WindowMenu label={menu.label} at={menu.at} items={menuFor(menuOn(menu.on), !!clip && !finding)} onPick={(key) => doPicked(menu.on, key)} onClose={closeMenu} />}
    </>
  );
}
