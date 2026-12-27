import React, { useEffect, useState } from 'react';
import { DraggableWindow } from './DraggableWindow';
import { SheetExportButton } from './SheetExportButton';
import { SheetRenderer } from './SheetRenderer';
import { getTemplate, hiddenTabsFor, type CharacterSheet } from '../sheets';
import { askCharacter } from '../sheets/characterFile';
import type { PlayerCharacter } from '../utils/playerCharacters';

// A player's character that is put away, opened by the GM from PLAYER CHARACTERS in NPC_LIBRARY.EXE, or by their own player from
// MY_CHARACTERS.EXE (Phase 9, 2026-12-22), asked over the socket, as a player may have no sign-in: the
// whole sheet as it was left, to look at and EXPORT. Nothing on it changes until they are played again, so it rolls nothing either.

interface Props {
  /** The GM's sign-in; null for one's own character. */
  token: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the app's socket is untyped throughout
  socket: any;
  character: Pick<PlayerCharacter, 'id' | 'username' | 'name'>;
  pos: { x: number; y: number };
  setPos: (pos: { x: number; y: number }) => void;
  onClose: () => void;
}

export function PutAwaySheetWindow({ token, socket, character: { id, username, name }, pos, setPos, onClose }: Props) {
  const [sheet, setSheet] = useState<CharacterSheet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rules, setRules] = useState<{ key: string; value: string }[]>([]);

  useEffect(() => {
    fetch('/api/settings').then((r) => r.json()).then((rows) => { if (Array.isArray(rows)) setRules(rows); }).catch(() => {});
  }, []);
  useEffect(() => {
    let gone = false;
    const load = async () => {
      if (!token) {
        const told = await askCharacter<{ ok: true; sheet: CharacterSheet }>(socket, 'readCharacter', { id });
        if (gone) return;
        setSheet(told.ok ? told.sheet : null);
        setError(told.ok ? null : told.error);
        return;
      }
      try {
        const res = await fetch(`/api/sheets/characters/${id}`, { headers: { Authorization: `Bearer ${token}` } });
        const told = await res.json();
        if (gone) return;
        setSheet(res.ok ? told : null);
        setError(res.ok ? null : String(told?.error ?? 'Could not be read'));
      } catch { if (!gone) setError('Could not reach the server'); }
    };
    void load();
    const changed = (info: { username?: string }) => { if (info?.username === username) void load(); };
    socket?.on('sheetUpdated', changed);
    return () => { gone = true; socket?.off('sheetUpdated', changed); };
  }, [id, username, token, socket]);

  const template = sheet ? getTemplate(sheet.system) : null;
  return (
    <DraggableWindow title={`SHEET.EXE · ${(name || username).toUpperCase()} · PUT AWAY`} pos={pos} setPos={setPos} onClose={onClose}
      titleControls={<SheetExportButton key={id} socket={socket} system={sheet?.system} username={token ? username : undefined} id={id} at={{ x: pos.x + 90, y: pos.y + 90 }} />}
      windowStyle={{
        width: '520px', height: '74vh', minWidth: '360px', maxWidth: '520px', minHeight: '320px', maxHeight: '92vh',
        resize: 'both', overflow: 'hidden', display: 'flex', flexDirection: 'column',
      }}
      contentStyle={{ flex: 1, minHeight: 0, maxHeight: 'none', display: 'flex', flexDirection: 'column', padding: '4px 10px 0' }}>
      <div role="note" style={{ fontSize: '0.6rem', opacity: 0.7, letterSpacing: '1px', padding: '2px 0 6px' }}>
        {token ? `${username.toUpperCase()}'S · ` : ''}PLAY THEM TO CHANGE ANYTHING
      </div>
      {sheet && template ? (
        <SheetRenderer template={template} data={sheet.data} portraitUrl={sheet.portrait_url} portraitCrop={sheet.portrait_crop} readOnly onFieldChange={() => undefined}
          conditionsOn={sheet.conditions} hiddenTabs={hiddenTabsFor(sheet.system, rules)} />
      ) : (
        <div role={error ? 'alert' : undefined} style={{ fontSize: '0.7rem', opacity: 0.7, padding: 10 }}>{error ? error.toUpperCase() : 'ACCESSING RECORD...'}</div>
      )}
    </DraggableWindow>
  );
}
