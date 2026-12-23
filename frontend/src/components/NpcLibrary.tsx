import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TerminalWindow, TERMINAL_PREVIEW, useFolder, type TerminalAction, type TerminalFolder } from './TerminalWindow';
import { NpcFace, NpcList } from './NpcList';
import {
  ALL, UNFILED, PLACE_MOST, deleteWords, folderIdOf, folderNamed, foldersOf, listed, named, pickedAfter, sorted,
  type LibrarySort, type NpcRow, type PlaceAs,
} from '../utils/npcLibrary';

// NPC_LIBRARY.EXE. The user, 2026-11-24 ("a way of selecting a specific generated or created NPC on demand"): FIND across
// the library by name or folder, every word matching; PLACE AS ENEMY or FRIENDLY, a new token in the middle of the view
// linked to that NPC's sheet; and ATTACH, with a token selected. Since 2026-12-22 in the shared window (approved mockup
// docs/mockups/npc-library.html, "something more windows like experience"): its folders down the left, ALL and UNFILED first; the
// open one's NPCs as a list that sorts or as pictures, one or several picked; what is done to them along the bottom, and what it
// needs typed or confirmed asked in the window. Its rules are utils/npcLibrary.ts.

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

type Strip = 'new' | 'move' | 'delete' | null;

const mono: React.CSSProperties = { fontFamily: 'monospace', letterSpacing: 1 };
const field: React.CSSProperties = { ...mono, fontSize: 12, background: 'var(--black)', border: '1px solid var(--green)', color: 'var(--green)', padding: '6px 8px', minWidth: 0 };
const small: React.CSSProperties = { ...mono, fontSize: 11, padding: '4px 10px', border: '1px solid var(--green)', background: 'none', color: 'var(--green)', cursor: 'pointer' };
const pressed = (on: boolean): React.CSSProperties => (on ? { ...small, background: 'var(--green)', color: 'var(--black)' } : small);
const line: React.CSSProperties = { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' };
const HEIGHT = 'min(52vh, 440px)';

/** The library as the server has it; null when it couldn't be read. */
const readNpcs = async (token: string): Promise<NpcRow[] | null> => {
  try {
    const res = await fetch('/api/sheets/npcs', { headers: { Authorization: `Bearer ${token}` } });
    return res.ok ? await res.json() : null;
  } catch { return null; }
};

/** LIST or ICONS, kept in this browser. */
const VIEW_KEY = 'npc_library_view';
const keptView = (): 'list' | 'icons' => { try { return localStorage.getItem(VIEW_KEY) === 'icons' ? 'icons' : 'list'; } catch { return 'list'; } };

export function NpcLibrary({ token, pos, setPos, onClose, attachLocationId, onOpenNpc, onPlace, tokensOnMap }: NpcLibraryProps) {
  const [npcs, setNpcs] = useState<NpcRow[] | null>(null);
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
  const [busy, setBusy] = useState(false);

  const all = npcs ?? [];
  const folders = foldersOf(all);
  const tabs: TerminalFolder[] = [
    { id: ALL, name: 'ALL', count: all.length },
    { id: UNFILED, name: 'UNFILED', count: all.filter((n) => folderIdOf(n) === UNFILED).length },
    ...folders,
  ].map(({ id, name: called, count }) => ({
    id, name: `${called.toUpperCase()}, ${count}`,
    label: <span style={{ display: 'flex', gap: 6 }}><span style={{ minWidth: 0 }}>{called.toUpperCase()}</span><span style={{ marginLeft: 'auto', opacity: 0.75 }}>{count}</span></span>,
  }));
  const [open, setOpen] = useFolder(tabs, 'library');

  const finding = !!find.trim();
  const rows = sorted(listed(all, open, find), sort.by, sort.down);
  // Only what can be seen is ever acted on.
  const chosen = rows.filter((n) => picked.includes(n.id));
  const one = chosen.length === 1 ? chosen[0] : null;

  const asked = useRef(0);
  const send = useCallback((url: string, method: string, body?: object) => fetch(url, {
    method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}),
  }), [token]);
  /** The list asked again. Asked twice at once, only the later answer counts; unread, what was there stays. */
  const load = useCallback(() => {
    const mine = ++asked.current;
    return readNpcs(token).then((list) => {
      if (mine !== asked.current) return;
      if (list) setNpcs(list);
      setFailed(!list);
    });
  }, [token]);
  useEffect(() => { void load(); }, [load, tokensOnMap]);

  const close = () => { setStrip(null); setName(''); setFolder(''); };
  const openFolder = (id: string) => { setOpen(id); setFind(''); setPicked([]); setLast(null); setSaid(''); close(); };
  const ask = (what: Strip) => { close(); setSaid(''); setStrip(what); if (what === 'new') setFolder(folders.find((f) => f.id === open)?.name ?? ''); };
  const pick = (id: number, how: { add?: boolean; range?: boolean }) => {
    setPicked(pickedAfter(chosen.map((n) => n.id), rows.map((n) => n.id), last, id, how));
    if (!how.range) setLast(id);
    setSaid('');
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
    setSaid(!why ? did : who.length > 1 ? `${done} OF ${who.length} DONE. ${why}` : why);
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
    setSaid(made ? `${called.toUpperCase()} CREATED` : 'NOT CREATED: TRY AGAIN');
    setBusy(false);
  };
  const move = async (to: string | null) => {
    const going = chosen.filter((n) => folderIdOf(n) !== folderIdOf({ folder: to }));
    close();
    if (!going.length) { setSaid('ALREADY THERE'); return; }
    how(going, await each(going, (n) => ok(send(`/api/sheets/npcs/${n.id}`, 'PUT', { folder: to }), 'NOT MOVED: TRY AGAIN')), `${named(going)} MOVED TO ${(to ?? 'UNFILED').toUpperCase()}`);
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
    setSaid('');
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

  const header = finding ? `FOUND IN EVERY FOLDER · ${rows.length} NPC${rows.length === 1 ? '' : 'S'}`
    : `${open === ALL ? 'ALL' : open === UNFILED ? 'UNFILED' : folders.find((f) => f.id === open)?.name.toUpperCase()} · ${rows.length} NPC${rows.length === 1 ? '' : 'S'}`;
  const empty = failed ? 'THE LIBRARY COULDN\'T BE READ' : !npcs ? 'LOADING…' : finding ? `NO NPC MATCHES “${find.trim()}”` : !all.length ? 'NO NPC SHEETS YET. PRESS + NEW NPC.' : 'EMPTY.';
  const hint = attachLocationId ? 'A TOKEN IS SELECTED: PICK AN NPC AND PRESS ATTACH TO GIVE IT THAT SHEET.'
    : 'To give an NPC to a token already on the map, select the token: ATTACH then shows here.';

  return (
    <TerminalWindow
      title="NPC_LIBRARY.EXE" pos={pos} setPos={setPos} onClose={onClose} width={760}
      panelMode="list" panelHeight={HEIGHT} foldersHeight={`calc(${HEIGHT} - ${TERMINAL_PREVIEW.height - 10}px)`}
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
          {said ? <div role="status" aria-label="Library" style={{ ...mono, fontSize: 11, color: 'var(--green)' }}>{said}</div>
            : <div role="note" style={{ ...mono, letterSpacing: 0, fontSize: 11, color: 'var(--green)', opacity: 0.8 }}>{hint}</div>}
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
        onPick={pick} onOpen={onOpenNpc && ((npc) => onOpenNpc(npc))} empty={empty} />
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
