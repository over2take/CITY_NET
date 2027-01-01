import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom';
import { DraggableWindow } from './DraggableWindow';
import { askCharacter, canExport, type ExportAnswer } from '../sheets/characterFile';
import { downloadText } from '../utils/downloadText';
import { themeRoot } from '../utils/themeRoot';

// EXPORT beside IMPORT on a character's sheet, and the EXPORT.EXE it opens (Phase 9; approved mockup
// docs/mockups/dead-characters.html, section 4): the character saved to a file at the level they are now, with full health
// and fully rested, any time. One component for SHEET.EXE, the standalone tab and the GM's view of a player's sheet, as
// IMPORT's is. The window shows what the file has that differs from right now; nothing changes at the table.

interface Props {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the app's socket is untyped throughout
  socket: any;
  system: string | null | undefined;
  /** The GM on this player's character; none for one's own. */
  username?: string;
  /** One of theirs put away, rather than the one being played. */
  id?: number;
  /** Where EXPORT.EXE first opens. */
  at: { x: number; y: number };
  className?: string;
  style?: React.CSSProperties;
}

const cell: React.CSSProperties = { padding: '2px 10px 2px 0', textAlign: 'left', verticalAlign: 'top', overflowWrap: 'anywhere' };
const head: React.CSSProperties = { ...cell, opacity: 0.7, fontWeight: 'normal' };

function ExportWindow({ socket, username, id, at, onClose }: Pick<Props, 'socket' | 'username' | 'id' | 'at'> & { onClose: () => void }) {
  const [pos, setPos] = useState(at);
  const [made, setMade] = useState<ExportAnswer | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let gone = false;
    askCharacter<ExportAnswer>(socket, 'exportCharacter', { username, id }).then((answer) => { if (!gone) setMade(answer); });
    return () => { gone = true; };
  }, [socket, username, id]);

  return (
    <DraggableWindow title={`EXPORT.EXE${made?.ok ? ` · ${made.name.toUpperCase()}` : ''}`} pos={pos} setPos={setPos} onClose={onClose}
      windowStyle={{ width: '380px', maxWidth: '96vw' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 8, fontFamily: 'monospace', fontSize: 11, color: 'var(--green)' }}>
        {!made && <div role="status">READING…</div>}
        {made && !made.ok && <div role="alert" style={{ color: 'var(--danger)', border: '1px solid var(--danger)', padding: '4px 8px' }}>{made.error}</div>}
        {made?.ok && (
          <>
            {made.rows.length > 0 ? (
              <table style={{ borderCollapse: 'collapse', width: '100%' }}>
                <thead><tr><th style={head}>{made.name.toUpperCase()}</th><th style={head}>RIGHT NOW</th><th style={head}>IN THE FILE</th></tr></thead>
                <tbody>
                  {made.rows.map((r, i) => (
                    <tr key={i}><td style={cell}>{r.label}</td><td style={cell}>{r.now}</td><td style={{ ...cell, color: 'var(--cyan)' }}>{r.file}</td></tr>
                  ))}
                </tbody>
              </table>
            ) : <div>{made.name.toUpperCase()} is rested already. The file has them just as they are.</div>}
            <button type="button" className="upload-btn" style={{ padding: 5 }}
              onClick={() => { downloadText(made.filename, JSON.stringify(made.file, null, 2), 'application/json;charset=utf-8'); setSaved(true); }}>
              SAVE {made.filename.toUpperCase()}
            </button>
            {saved && <div role="status">Saved with your downloads. IMPORT on a sheet of this game reads it back.</div>}
            <div style={{ opacity: 0.7, lineHeight: 1.5 }}>The sheet at the table doesn&apos;t change. Portrait pictures aren&apos;t in the file.</div>
          </>
        )}
      </div>
    </DraggableWindow>
  );
}

export function SheetExportButton({ socket, system, username, id, at, className = 'win95-close-btn', style }: Props) {
  const [open, setOpen] = useState(false);
  if (!canExport(system)) return null;
  return (
    <>
      <button type="button" title="Save this character to a file" className={className}
        style={style ?? { fontSize: '9px', width: 'auto', padding: '0 5px' }} onClick={() => setOpen(true)}>
        EXPORT
      </button>
      {/* Inside the theme, so EXPORT.EXE takes the theme's colors rather than Classic's. */}
      {open && ReactDOM.createPortal(<ExportWindow socket={socket} username={username} id={id} at={at} onClose={() => setOpen(false)} />, themeRoot())}
    </>
  );
}
