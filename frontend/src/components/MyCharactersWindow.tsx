import React, { useState } from 'react';
import { DraggableWindow } from './DraggableWindow';
import { PortraitFace } from './PortraitFace';
import { SheetExportButton } from './SheetExportButton';
import { SheetImportButton } from './SheetImportButton';
import { getTemplate } from '../sheets';
import { askCharacter } from '../sheets/characterFile';
import { useTokenHealth } from '../sheets/parts';
import { healthOn, nameOn, setBackdrop, stateOn, wordsOn, type MyCharacter } from '../sheets/myCharacters';
import { useMyCharacters } from '../hooks/useMyCharacters';

// MY_CHARACTERS.EXE (Phase 9; approved mockup docs/mockups/dead-characters.html, section 1, 2026-12-22): a player's characters in the
// game running, a card each, the one being played first. PLAY puts that one away and plays another; VIEW opens one put away to look at.
// DELETE asks for their name, typed exactly, on the card itself; one with no name yet is only asked about (the user, 2026-12-22).

interface Props {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the app's socket is untyped throughout
  socket: any;
  system: string;
  /** The sign-in a card's picture is sent with; with none, there is no way to set one. */
  authToken: string | null | undefined;
  pos: { x: number; y: number };
  setPos: (pos: { x: number; y: number }) => void;
  onClose: () => void;
  onOpenSheet: () => void;
  onView: (c: MyCharacter) => void;
  /** A new one is being played, blank: what makes them opens. */
  onBegun: () => void;
}

const MOST_MB = 8;

export function MyCharactersWindow({ socket, system, authToken, pos, setPos, onClose, onOpenSheet, onView, onBegun }: Props) {
  const { mine, error, load } = useMyCharacters(socket);
  const tokenHealth = useTokenHealth(system);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  /** What was done, for as long as the one it made the played one is. */
  const [said, setSaid] = useState<{ words: string; id: number } | null>(null);

  /** The one DELETE asks about, and what is typed. */
  const [deleting, setDeleting] = useState<{ id: number; typed: string } | null>(null);

  /** Something done and the list read again: why not, or null. */
  const act = async (job: () => Promise<string | null>) => {
    setBusy(true); setRefused(null); setSaid(null);
    const no = await job();
    setBusy(false); setRefused(no);
    await load();
    return !no;
  };
  const ask = async (event: 'playCharacter' | 'newCharacter', payload: { id?: number }, words: string) => {
    const told = await askCharacter<{ ok: true; id: number }>(socket, event, payload);
    if (told.ok) setSaid({ words, id: told.id });
    return told.ok ? null : told.error;
  };
  const play = (c: MyCharacter) => act(() => ask('playCharacter', { id: c.id }, `${nameOn(c)} IS BEING PLAYED`));
  const begin = async () => {
    const words = mine?.characters.some((c) => c.playing) ? 'A NEW CHARACTER. THE LAST ONE IS PUT AWAY' : 'A NEW CHARACTER';
    if (await act(() => ask('newCharacter', {}, words))) onBegun();
  };
  const remove = async (c: MyCharacter, typed: string) => {
    await act(async () => {
      const told = await askCharacter<{ ok: true }>(socket, 'deleteCharacter', { id: c.id, name: typed });
      return told.ok ? null : told.error;
    });
    setDeleting(null);
  };
  const picture = (c: MyCharacter, file: File | null) => {
    if (file && file.size > MOST_MB * 1024 * 1024) { setSaid(null); setRefused(`A picture can be up to ${MOST_MB} MB`); return; }
    void act(() => setBackdrop(authToken as string, c.id, file));
  };

  /** In place of what the card does, till answered. */
  const asking = (c: MyCharacter, typed: string) => (
    <form role="alertdialog" aria-label={`Delete ${nameOn(c)}`} className="my-card-delete"
      onSubmit={(e) => { e.preventDefault(); void remove(c, typed); }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setDeleting(null); } }}>
      <p>{c.name ? <>Gone for good, gear and money too. Type <b>{c.name}</b> to delete them.</> : 'Gone for good. Delete this one?'}</p>
      {c.name && <input autoFocus autoComplete="off" spellCheck={false} aria-label="Their name, exactly" value={typed} onChange={(e) => setDeleting({ id: c.id, typed: e.target.value })} />}
      <div>
        <button type="submit" className="red" disabled={busy || typed !== c.name}>{c.name ? 'DELETE' : 'YES, DELETE'}</button>
        <button type="button" autoFocus={!c.name} onClick={() => setDeleting(null)}>CANCEL</button>
      </div>
    </form>
  );

  const card = (c: MyCharacter) => {
    const name = nameOn(c);
    const dead = c.state === 'dead';
    return (
      <article key={c.id} aria-label={name} className={`my-card${c.playing ? ' playing' : ''}${dead ? ' dead' : ''}`}>
        <div className={`my-card-top${c.backdrop ? ' has' : ''}`} style={c.backdrop ? { backgroundImage: `url("${c.backdrop}")` } : undefined}>
          {authToken && (
            <div className="my-card-drop">
              <label title="A picture behind this card">
                {c.backdrop ? '✎' : '+ BACKDROP'}
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label={`Backdrop for ${name}`} disabled={busy}
                  onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) picture(c, f); }} />
              </label>
              {c.backdrop && <button type="button" aria-label={`Remove ${name}'s backdrop`} disabled={busy} onClick={() => picture(c, null)}>×</button>}
            </div>
          )}
          <div className="my-card-face">
            {c.portrait ? <PortraitFace src={c.portrait} crop={c.crop} /> : (
              <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M6 64c2-15 12-19 26-19s24 4 26 19z" /><path d="M32 10c8 0 12 6 12 14s-5 17-12 17-12-9-12-17 4-14 12-14z" /></svg>
            )}
          </div>
          <div className="my-card-who"><b>{name}</b><span>{wordsOn(c)}</span></div>
        </div>
        <div className="my-card-state"><span>{stateOn(c)}</span><span>{tokenHealth ? healthOn(c, mine?.hp ?? 'HP') : ''}</span></div>
        {deleting?.id === c.id && !c.playing ? asking(c, deleting.typed) : <div className="my-card-does">
          {c.playing ? <button type="button" onClick={onOpenSheet}>OPEN SHEET</button> : (
            <>
              <button type="button" disabled={busy || !!mine?.held} title={mine?.held ?? undefined} onClick={() => play(c)}>PLAY</button>
              <button type="button" onClick={() => onView(c)}>VIEW</button>
            </>
          )}
          {!c.making && <SheetExportButton socket={socket} system={system} id={c.playing ? undefined : c.id} at={{ x: pos.x + 60, y: pos.y + 60 }} className="" style={{}} />}
          {!c.playing && <button type="button" className="red" disabled={busy || !!mine?.noDelete} title={mine?.noDelete ?? 'Delete for good'} onClick={() => { setRefused(null); setDeleting({ id: c.id, typed: '' }); }}>DELETE</button>}
        </div>}
      </article>
    );
  };

  return (
    <DraggableWindow title="MY_CHARACTERS.EXE" pos={pos} setPos={setPos} onClose={onClose}
      windowStyle={{ width: '840px', height: '70vh', minWidth: '320px', maxWidth: '96vw', minHeight: '300px', maxHeight: '92vh', resize: 'both', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}
      contentStyle={{ flex: 1, minHeight: 0, maxHeight: 'none', overflowY: 'auto', padding: '12px' }}>
      <div className="my-cards-head">
        <span>{getTemplate(system).name.toUpperCase()}{mine ? ` · ${mine.characters.length} OF ${mine.most} CHARACTERS` : ''}</span>
        {mine?.held && <span className="held">{mine.held}</span>}
        <SheetImportButton whole socket={socket} system={system} data={undefined} at={{ x: pos.x + 80, y: pos.y + 80 }} className="utility-btn" style={{ fontSize: '0.65rem' }} />
      </div>
      {(refused || error) && <div role="alert" className="my-cards-no">{refused ?? error}</div>}
      <div role="status" className="my-cards-said">{mine?.characters.some((c) => c.playing && c.id === said?.id) ? said?.words : ''}</div>
      {!mine && !error && <div style={{ fontSize: '0.7rem', opacity: 0.7 }}>ACCESSING RECORDS...</div>}
      {mine && (
        <div className="my-cards">
          {mine.characters.map(card)}
          <button type="button" className="my-card plus" disabled={busy || !!mine.noNew} title={mine.noNew ?? undefined} onClick={begin}>
            <i aria-hidden="true">+</i>NEW CHARACTER<span>{mine.noNew && mine.noNew !== mine.held ? mine.noNew.toUpperCase() : 'STARTS AT LEVEL 1'}</span>
          </button>
        </div>
      )}
      <p className="my-cards-note">Only you and your GM can see that a character is dead. Healing them above 0 {mine?.hp ?? 'HP'} brings them back. DELETE is for good; to delete the one you are playing, play another first.</p>
    </DraggableWindow>
  );
}
