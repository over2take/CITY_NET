import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TerminalWindow, TERMINAL_PREVIEW, useFolder, type TerminalAction, type TerminalFolder } from './TerminalWindow';
import { NpcFace, NpcList } from './NpcList';
import {
  ALL, UNFILED, PLACE_MOST, deleteFolderWords, deleteWords, folderIdOf, folderNamed, foldersOf, listed, named, orderWith, pickedAfter, sorted,
  type KeptFolder, type LibraryFolder, type LibrarySort, type NpcRow, type PlaceAs,
} from '../utils/npcLibrary';

// NPC_LIBRARY.EXE. The user, 2026-11-24 ("a way of selecting a specific generated or created NPC on demand"): FIND across
// the library by name or folder, every word matching; PLACE AS ENEMY or FRIENDLY, a new token in the middle of the view
// linked to that NPC's sheet; and ATTACH, with a token selected. Since 2026-12-22 in the shared window (approved mockup
// docs/mockups/npc-library.html, "something more windows like experience"): its folders down the left, ALL and UNFILED first; the
// open one's NPCs as a list that sorts or as pictures, one or several picked; what is done to them along the bottom, and what it
// needs typed or confirmed asked in the window. Its folders are the GM's own (backend/sheets/npcFolders.js): made empty, renamed, put
// in order and deleted, NPCs dragged onto them, and the last such change taken back by UNDO. Its rules are utils/npcLibrary.ts.

interface NpcLibraryProps {
  token: string;
  pos: { x: number; y: number };
  setPos: (p: { x: number; y: number }) => void;
  onClose: () => void;
  /** The token selected on the map: ATTACH gives it the picked NPC's sheet. */
  attachLocationId?: number | null;
  /** Open the full NPC sheet for viewing/editing. */
  onOpenNpc?: (npc: { id: number; npc_label: string }) => void;
  /** A new token for this NPC, the `n`th placed at once, linked to its sheet; resolves once placed, with what went wrong if not. */
  onPlace?: (npc: NpcRow, as: PlaceAs, n: number) => Promise<string | null>;
  /** How many NPC tokens are on the map: one more or fewer, and ON THE MAP is asked again. */
  tokensOnMap?: number;
}

type Strip = 'new' | 'move' | 'delete' | 'folder' | 'rename' | 'deleteFolder' | null;
/** What is being dragged, and where it would land. */
type Drag = { npcs: NpcRow[] } | { folder: LibraryFolder };
type Landing = { id: string; mark: 'over' | 'before' | 'after' };
/** Puts the last change back; `open`, the folder to look at after. */
interface Undo { url: string; method: string; body: object; open?: string }

const mono: React.CSSProperties = { fontFamily: 'monospace', letterSpacing: 1 };
const field: React.CSSProperties = { ...mono, fontSize: 12, background: 'var(--black)', border: '1px solid var(--green)', color: 'var(--green)', padding: '6px 8px', minWidth: 0 };
const small: React.CSSProperties = { ...mono, fontSize: 11, padding: '4px 10px', border: '1px solid var(--green)', background: 'none', color: 'var(--green)', cursor: 'pointer' };
const pressed = (on: boolean): React.CSSProperties => (on ? { ...small, background: 'var(--green)', color: 'var(--black)' } : small);
const line: React.CSSProperties = { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' };
const HEIGHT = 'min(52vh, 440px)';

/** One of the library's lists as the server has it; null when it couldn't be read. */
const read = async <T,>(token: string, what: 'npcs' | 'npc-folders'): Promise<T[] | null> => {
  try {
    const res = await fetch(`/api/sheets/${what}`, { headers: { Authorization: `Bearer ${token}` } });
    return res.ok ? await res.json() : null;
  } catch { return null; }
};

/** LIST or ICONS, kept in this browser. */
const VIEW_KEY = 'npc_library_view';
const keptView = (): 'list' | 'icons' => { try { return localStorage.getItem(VIEW_KEY) === 'icons' ? 'icons' : 'list'; } catch { return 'list'; } };

export function NpcLibrary({ token, pos, setPos, onClose, attachLocationId, onOpenNpc, onPlace, tokensOnMap }: NpcLibraryProps) {
  const [npcs, setNpcs] = useState<NpcRow[] | null>(null);
  const [kept, setKept] = useState<KeptFolder[]>([]);
  const [failed, setFailed] = useState(false);
  const [find, setFind] = useState('');
  const [picked, setPicked] = useState<number[]>([]);
  const [last, setLast] = useState<number | null>(null);
  const [view, setView] = useState(keptView);
  const [sort, setSort] = useState<{ by: LibrarySort; down: boolean }>({ by: 'name', down: false });
  const [placeAs, setPlaceAs] = useState<PlaceAs>('enemy');
  const [strip, setStrip] = useState<Strip>(null);
  const [name, setName] = useState('');
  const [folder, setFolder] = useState('');
  const [said, setSaid] = useState('');
  const [undo, setUndo] = useState<Undo | null>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [landing, setLanding] = useState<Landing | null>(null);

  const all = npcs ?? [];
  const folders = foldersOf(all, kept);
  const letGo = () => { setDrag(null); setLanding(null); };
  /** Where what is dragged would land on this tab: NPCs in a folder or UNFILED, a folder above or below another. */
  const landingOn = (id: string, e: React.DragEvent): Landing | null => {
    if (!drag || busy || id === ALL) return null;
    if ('npcs' in drag) return { id, mark: 'over' };
    if (id === UNFILED || id === drag.folder.id) return null;
    const box = e.currentTarget.getBoundingClientRect();
    return { id, mark: e.clientY < box.top + box.height / 2 ? 'before' : 'after' };
  };
  const tabDrag = (id: string): React.ButtonHTMLAttributes<HTMLButtonElement> => {
    const own = folders.find((f) => f.id === id);
    return {
      draggable: own?.row !== undefined,
      onDragStart: (e) => { if (!own) return; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', own.name); setDrag({ folder: own }); },
      onDragEnd: letGo,
      onDragOver: (e) => {
        const l = landingOn(id, e);
        if (l) e.preventDefault();
        if (l?.id !== landing?.id || l?.mark !== landing?.mark) setLanding(l);
      },
      // Not for its own words, which a drag passes over inside it.
      onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setLanding(null); },
      onDrop: (e) => {
        const l = landingOn(id, e);
        const what = drag;
        letGo();
        if (!l || !what) return;
        e.preventDefault();
        if ('npcs' in what) void move(own?.name ?? null);
        else if (own) void order(what.folder, own, l.mark === 'before' ? 'before' : 'after');
      },
    };
  };
  const tabs: TerminalFolder[] = [
    { id: ALL, name: 'ALL', count: all.length },
    { id: UNFILED, name: 'UNFILED', count: all.filter((n) => folderIdOf(n) === UNFILED).length },
    ...folders,
  ].map(({ id, name: called, count }) => ({
    id, tab: tabDrag(id), mark: landing?.id === id ? landing.mark : undefined, name: `${called.toUpperCase()}, ${count}`,
    label: <span style={{ display: 'flex', gap: 6 }}><span style={{ minWidth: 0 }}>{called.toUpperCase()}</span><span style={{ marginLeft: 'auto', opacity: 0.75 }}>{count}</span></span>,
  }));
  const [open, setOpen] = useFolder(tabs, 'library');

  const finding = !!find.trim();
  const rows = sorted(listed(all, open, find), sort.by, sort.down);
  // Only what can be seen is ever acted on.
  const chosen = rows.filter((n) => picked.includes(n.id));
  const one = chosen.length === 1 ? chosen[0] : null;
  /** The GM's folder open, if one is. */
  const here = finding ? undefined : folders.find((f) => f.id === open);
  const at = here ? folders.indexOf(here) : -1;

  const asked = useRef(0);
  const send = useCallback((url: string, method: string, body?: object) => fetch(url, {
    method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}),
  }), [token]);
  /** The list asked again. Asked twice at once, only the later answer counts; unread, what was there stays. */
  const load = useCallback(() => {
    const mine = ++asked.current;
    return Promise.all([read<NpcRow>(token, 'npcs'), read<KeptFolder>(token, 'npc-folders')]).then(([list, its]) => {
      if (mine !== asked.current) return;
      if (its) setKept(its);
      if (list) setNpcs(list);
      setFailed(!list);
    });
  }, [token]);
  useEffect(() => { void load(); }, [load, tokensOnMap]);

  /** What was done, in words, and what puts it back where something can. */
  const say = (words: string, back: Undo | null = null) => { setSaid(words); setUndo(back); };
  // What can be put back stays said, and its UNDO there, while the GM looks around.
  const quiet = () => { if (!undo) setSaid(''); };
  const close = () => { setStrip(null); setName(''); setFolder(''); };
  const openFolder = (id: string) => { setOpen(id); setFind(''); setPicked([]); setLast(null); quiet(); close(); };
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
    if (answer) { await load(); close(); then(answer); } else say(wrong);
    setBusy(false);
  };
  const FOLDERS = '/api/sheets/npc-folders';
  const move = async (to: string | null) => {
    const going = chosen.filter((n) => folderIdOf(n) !== folderIdOf({ folder: to }));
    if (!going.length) { close(); say('ALREADY THERE'); return; }
    await change<{ was: { id: number; folder: string | null }[] }>('/api/sheets/npcs/move', 'POST', { moves: going.map((n) => ({ id: n.id, folder: to })) },
      ({ was }) => say(`${named(going)} MOVED TO ${(to ?? 'UNFILED').toUpperCase()}`, { url: '/api/sheets/npcs/move', method: 'POST', body: { moves: was } }));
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
  const order = async (moving: LibraryFolder, by: LibraryFolder, where: 'before' | 'after') => {
    const ids = moving.row !== undefined && by.row !== undefined && orderWith(kept.map((f) => f.id), moving.row, by.row, where);
    if (!ids) return;
    await change<{ was: number[] }>(`${FOLDERS}/order`, 'PUT', { ids },
      ({ was }) => say(`${moving.name.toUpperCase()} PUT ${where === 'before' ? 'ABOVE' : 'BELOW'} ${by.name.toUpperCase()}`, { url: `${FOLDERS}/order`, method: 'PUT', body: { ids: was } }));
  };
  const removeFolder = async () => {
    if (!here) return;
    await change<{ name: string; at: number; npcs: number[] }>(`${FOLDERS}/${here.row}`, 'DELETE', undefined, (gone) => {
      setOpen(UNFILED);
      setPicked([]);
      say(`FOLDER ${gone.name.toUpperCase()} DELETED`, { url: FOLDERS, method: 'POST', body: gone, open: folderIdOf({ folder: gone.name }) });
    });
  };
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
  const place = async () => {
    if (!onPlace) return;
    const going = chosen;
    close();
    say('');
    const what = placeAs === 'enemy' ? (going.length === 1 ? 'AN ENEMY' : 'ENEMIES') : going.length === 1 ? 'A FRIENDLY' : 'FRIENDLIES';
    how(going, await each(going, (n, i) => onPlace(n, placeAs, i)), `${named(going)} PLACED AS ${what} IN THE MIDDLE OF YOUR VIEW`);
  };
  const attach = async () => {
    if (!one || !attachLocationId) return;
    close();
    how([one], await each([one], (n) => ok(send(`/api/sheets/npcs/${n.id}/link`, 'POST', { location_id: attachLocationId }), 'NOT ATTACHED: TRY AGAIN')), `THE TOKEN NOW USES ${named([one])}'S SHEET`);
  };

  const none = busy || !chosen.length;
  const actions: TerminalAction[] = [
    ...(onOpenNpc ? [{ key: 'open', label: 'OPEN', onClick: () => one && onOpenNpc(one), disabled: busy || !one, title: "Open this NPC's full character sheet" }] : []),
    ...(onPlace ? [{ key: 'place', label: 'PLACE', onClick: () => { void place(); }, disabled: none || chosen.length > PLACE_MOST, tone: 'primary' as const, title: chosen.length > PLACE_MOST ? `${PLACE_MOST} at a time` : 'A new token for each one picked in the middle of your view, using its sheet' }] : []),
    ...(attachLocationId ? [{ key: 'attach', label: 'ATTACH', onClick: () => { void attach(); }, disabled: busy || !one, tone: 'accent' as const, title: 'Give this NPC\'s sheet to the token selected on the map' }] : []),
    { key: 'move', label: 'MOVE TO', onClick: () => ask('move'), disabled: none, title: 'Move to another folder' },
    { key: 'delete', label: 'DELETE', onClick: () => ask('delete'), disabled: none, tone: 'danger' },
    { key: 'new', label: '+ NEW NPC', onClick: () => ask('new'), disabled: busy },
  ];

  const title = `${finding ? 'FOUND IN EVERY FOLDER' : here ? here.name.toUpperCase() : open === UNFILED ? 'UNFILED' : 'ALL'} · ${rows.length} NPC${rows.length === 1 ? '' : 'S'}`;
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
  const empty = failed ? 'THE LIBRARY COULDN\'T BE READ' : !npcs ? 'LOADING…' : finding ? `NO NPC MATCHES “${find.trim()}”` : here ? 'EMPTY. DRAG NPCS HERE, OR PRESS + NEW NPC.' : !all.length ? 'NO NPC SHEETS YET. PRESS + NEW NPC.' : 'EMPTY.';
  const hint = attachLocationId ? 'A TOKEN IS SELECTED: PICK AN NPC AND PRESS ATTACH TO GIVE IT THAT SHEET.'
    : 'Drag NPCs onto a folder, or folders into order. To give an NPC to a token, select the token: ATTACH shows here.';

  return (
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
      actions={actions}
      footer={(
        <>
          {onPlace && (
            <div role="group" aria-label="Place as" style={{ ...line, gap: 6 }}>
              <span style={{ ...mono, fontSize: 11, color: 'var(--green)', opacity: 0.8 }}>PLACE AS</span>
              {(['enemy', 'friendly'] as const).map((as) => (
                <button key={as} type="button" aria-pressed={placeAs === as} onClick={() => setPlaceAs(as)} style={pressed(placeAs === as)}>{as.toUpperCase()}</button>
              ))}
            </div>
          )}
          {/* One line, whichever it says, so the window keeps its height. */}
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
        <input aria-label="Find an NPC" value={find} onChange={(e) => { setFind(e.target.value); if (strip !== 'new') close(); }} placeholder="FIND: name or folder"
          onKeyDown={(e) => { if (e.key === 'Escape' && find) { e.stopPropagation(); setFind(''); } }} style={{ ...field, flex: 1 }} />
        {chosen.length > 1 && <button type="button" onClick={() => { setPicked([]); close(); }} style={{ ...small, whiteSpace: 'nowrap' }}>CLEAR {chosen.length} PICKED</button>}
        <span role="group" aria-label="View" style={{ display: 'flex', gap: 4 }}>
          {(['list', 'icons'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} style={pressed(view === v)}
              onClick={() => { setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* Not kept: this time only. */ } }}>{v.toUpperCase()}</button>
          ))}
        </span>
      </div>
      <NpcList rows={rows} picked={chosen.map((n) => n.id)} view={view} sort={sort.by} down={sort.down} withFolder={open === ALL || finding}
        onSort={(by) => setSort((s) => ({ by, down: s.by === by && !s.down }))}
        onPick={pick} onOpen={onOpenNpc && ((npc) => onOpenNpc(npc))} empty={empty}
        dragged={drag && 'npcs' in drag ? drag.npcs.map((n) => n.id) : []} onDragEnd={letGo}
        onDrag={(npc) => {
          // One not picked goes alone, and is picked, as Windows does it.
          const going = chosen.includes(npc) ? chosen : [npc];
          if (going.length === 1) { setPicked([npc.id]); setLast(npc.id); }
          setDrag({ npcs: going });
        }} />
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
      {strip === 'deleteFolder' && here && (
        <div role="alertdialog" aria-label="Delete folder" style={{ ...line, border: '1px solid var(--danger)', color: 'var(--danger)', padding: 8, marginTop: 8 }}>
          <span style={{ ...mono, fontSize: 11, flex: '1 1 260px' }}>{deleteFolderWords(here)}</span>
          <button type="button" disabled={busy} onClick={() => { void removeFolder(); }} style={{ ...small, borderColor: 'var(--danger)', color: 'var(--danger)' }}>YES, DELETE FOLDER</button>
          <button type="button" autoFocus onClick={close} style={small}>CANCEL</button>
        </div>
      )}
      {strip === 'move' && (
        <form onSubmit={(e) => { e.preventDefault(); const to = folderNamed(folders, folder); if (to) void move(to); }} aria-label="Move to folder" style={{ ...line, border: '1px solid var(--green)', padding: 8, marginTop: 8 }}>
          <span style={{ ...mono, fontSize: 11, color: 'var(--green)', flexBasis: '100%' }}>MOVE {named(chosen)} TO</span>
          <div className="cyber-scroll" style={{ ...line, flexBasis: '100%', maxHeight: 96, overflowY: 'auto' }}>
            <button type="button" onClick={() => { void move(null); }} style={small}>UNFILED</button>
            {folders.map((f) => <button key={f.id} type="button" onClick={() => { void move(f.name); }} style={small}>{f.name.toUpperCase()}</button>)}
          </div>
          <input aria-label="New folder's name" value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="OR A NEW FOLDER" style={{ ...field, flex: '1 1 160px' }} />
          <button type="submit" disabled={!folder.trim()} style={small}>MOVE THERE</button>
          <button type="button" onClick={close} style={small}>CANCEL</button>
        </form>
      )}
      {strip === 'delete' && (
        <div role="alertdialog" aria-label="Delete" style={{ ...line, border: '1px solid var(--danger)', color: 'var(--danger)', padding: 8, marginTop: 8 }}>
          <span style={{ ...mono, fontSize: 11, flex: '1 1 260px' }}>{deleteWords(chosen)}</span>
          <button type="button" onClick={() => { void remove(); }} style={{ ...small, borderColor: 'var(--danger)', color: 'var(--danger)' }}>YES, DELETE</button>
          <button type="button" autoFocus onClick={close} style={small}>CANCEL</button>
        </div>
      )}
    </TerminalWindow>
  );
}
