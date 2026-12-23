import React, { useState } from 'react';
import { DraggableWindow } from './DraggableWindow';
import { ImportPreviewWindow, type ImportPreview } from './ImportPreviewWindow';
import { hasJsonTemplate } from '../sheets/importable';
import { getTemplate } from '../sheets';
import { isCustomSystem } from '../sheets/customTemplates';
import { BringCharacterIn } from './BringCharacterIn';
import { askCharacter, isCharacterFile, type AsksSocket, type CharacterPreview, type PreviewAnswer } from '../sheets/characterFile';

// Sheet import dialog. Three inputs, one preview, one APPLY:
//   - a fillable character-sheet PDF (form fields extracted server-side)
//   - pasted JSON ({ "ref": 7, "handgun": 5, ... } or an exported sheet)
//   - pasted plain text (stat-block style: 'REF 7', 'Handgun: 5')
// The server maps candidates onto the active system's fields and reports
// what it could not place - nothing is applied until APPLY is clicked.
//
// Applying *replaces* the sheet rather than merging into it, so a skill dropped at the
// source does not linger and a weapon row that no longer exists does not keep its damage.
// That is destructive, so it goes through a confirmation that names what will be lost by
// field, and a player can cancel and write those down first.

// A fourth, in a game made in the builder: a character saved with EXPORT (Phase 9), by the same two JSON ways in. It is the
// whole character, so it has its own box and its own button here (BringCharacterIn) rather than the preview of fields.

interface ImportSheetDialogProps {
  pos: { x: number; y: number };
  setPos: (pos: { x: number; y: number }) => void;
  onClose: () => void;
  /** The active system. The dialog otherwise only learns it from a preview coming back,
   *  which is too late to decide what to offer. */
  gameSystem?: string;
  /** The sheet as it stands. Only read to work out what a replace would erase — the
   *  dialog cannot warn about losing something it cannot see. */
  currentData?: Record<string, unknown>;
  /** Apply the mapped fields to the target sheet (socket or admin REST). */
  onApply: (
    fields: Record<string, string | number>,
    opts?: { replace?: boolean; cyberware?: unknown[]; picks?: unknown },
  ) => Promise<void> | void;
  /** Whose character a file made by EXPORT goes over: the caller's own, or for the GM the player named. */
  character?: { socket: AsksSocket | null | undefined; username?: string; onDone?: () => void };
  /** Only a character saved with EXPORT, from MY_CHARACTERS.EXE: the other ways fill in the sheet being played. */
  whole?: boolean;
}

const label9: React.CSSProperties = { fontFamily: 'monospace', fontSize: 9, letterSpacing: 0.5 };
const download: React.CSSProperties = { ...label9, color: 'var(--green)', opacity: 0.8, textAlign: 'center', textDecoration: 'none', border: '1px dashed var(--green)', padding: '4px 8px' };
/** Shown where it can be seen, as the window scrolls: under the last button, an error could be missed. */
const intoView = (el: HTMLElement | null) => el?.scrollIntoView?.({ block: 'nearest' });
/** The boxes typed into: the theme's own colors, so they follow it rather than staying Classic green. */
const boxColors: React.CSSProperties = { background: 'color-mix(in srgb, var(--green) 6%, var(--black))', border: '1px solid var(--dark-green)', color: 'var(--green)' };

/**
 * The fields a replace leaves as they are, so the preview doesn't list them as lost: worked-out values
 * (the game works them out again) and GM-only fields (kept by the server, 4h2c; no upload sets them). A custom
 * system's inventory stays too: an upload adds to it (7c6).
 */
export const keptFields = (system: string | null | undefined): string[] => (system
  ? [...getTemplate(system).sections.flatMap((s) => s.fields).filter((f) => f.derived || f.gmOnly).map((f) => f.id), ...(isCustomSystem(system) ? ['inventory'] : [])]
  : []);

export function ImportSheetDialog({ pos, setPos, onClose, onApply, gameSystem, currentData, character, whole = false }: ImportSheetDialogProps) {
  const [pasted, setPasted] = useState('');
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** A character's own file, and who the server says is in it. */
  const [inFile, setInFile] = useState<{ file: unknown; preview: CharacterPreview } | null>(null);
  const [applied, setApplied] = useState(false);
  const [previewPos, setPreviewPos] = useState({ x: pos.x + 60, y: pos.y + 60 });


  const previewCharacter = async (file: Record<string, unknown>) => {
    setPreview(null);
    setInFile(null);
    setError(null);
    if (!character || !isCustomSystem(gameSystem)) return setError('That is a whole character. Bring it in with IMPORT on a character sheet of its own game.');
    setBusy(true);
    const answer = await askCharacter<PreviewAnswer>(character.socket, 'previewCharacter', { username: character.username, file });
    setBusy(false);
    if (answer.ok) setInFile({ file, preview: answer }); else setError(answer.error);
  };

  const runPreview = async (body: FormData | string, isForm: boolean) => {
    if (whole) { setInFile(null); setError('That is not a character saved with EXPORT. IMPORT on a character sheet reads other files.'); return; }
    setBusy(true);
    setError(null);
    setPreview(null);
    setInFile(null);
    setApplied(false);
    try {
      const res = await fetch('/api/sheets/import/preview', {
        method: 'POST',
        headers: isForm ? undefined : { 'Content-Type': 'application/json' },
        body,
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || 'Import failed');
      else setPreview(data);
    } catch {
      setError('Could not reach server');
    }
    setBusy(false);
  };

  const handlePdf = (file: File) => {
    const form = new FormData();
    form.append('pdf', file);
    runPreview(form, true);
  };

  /**
   * A Characters Without Number export, which is a file rather than something anyone would
   * paste - theirs run to a thousand lines. Read here rather than uploaded so the existing
   * JSON route handles it: the server recognises their format and flattens it, and an
   * ordinary JSON export still goes the way it always did.
   */
  const handleJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '').trim();
      if (!text) return setError('That file was empty');
      let read: unknown;
      try { read = JSON.parse(text); } catch { return setError('That file is not valid JSON'); }
      if (isCharacterFile(read)) return previewCharacter(read);
      runPreview(JSON.stringify({ json: text }), false);
    };
    reader.onerror = () => setError('Could not read that file');
    reader.readAsText(file);
  };

  const handlePaste = () => {
    const text = pasted.trim();
    if (!text) return;
    // JSON if it parses, otherwise treat as a stat block
    try {
      const read: unknown = JSON.parse(text);
      if (isCharacterFile(read)) { previewCharacter(read); return; }
      runPreview(JSON.stringify({ json: text }), false);
    } catch {
      runPreview(JSON.stringify({ text }), false);
    }
  };

  /**
   * A Companion code, fetched server-side and previewed like the other two sources.
   *
   * Its own request rather than `runPreview`, because this is the one source that can fail
   * for reasons outside the app — their service being down is a different thing to say than
   * "could not read that", and a player can act on the difference.
   */
  const handleCode = async () => {
    const clean = code.trim().toUpperCase();
    if (clean.length !== 6) return setError('A Companion code is six characters.');
    setBusy(true);
    setError(null);
    setPreview(null);
    setApplied(false);
    try {
      const res = await fetch('/api/sheets/import/companion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: clean }),
      });
      // An unknown route falls through to the single-page app, so the body is HTML rather
      // than JSON. Parsing that throws, and reporting it as "could not reach server" sends
      // someone hunting a network problem when the real answer is a backend that has not
      // been restarted since this route was added.
      let data: any = null;
      try {
        data = await res.json();
      } catch {
        return setError('The server did not answer with data. If it was just updated, it needs restarting.');
      }
      if (!res.ok) setError(data.error || 'Could not read that code');
      else setPreview(data);
    } catch {
      setError('Could not reach server');
    }
    setBusy(false);
  };

  const handleApply = async () => {
    if (!preview) return;
    setBusy(true);
    await onApply(preview.mapped, { replace: true, cyberware: preview.cyberware, picks: preview.picks });
    setBusy(false);
    setApplied(true);
  };



  return (
    <>
    <DraggableWindow
      title="IMPORT.EXE"
      pos={pos}
      setPos={setPos}
      onClose={onClose}
      windowStyle={{ width: '340px' }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 8 }}>
        {/* On top, and brought into view: the window scrolls, and this is what the file was picked for. */}
        {inFile && character && (
          <BringCharacterIn key={JSON.stringify(inFile.preview)} socket={character.socket} username={character.username} preview={inFile.preview} file={inFile.file} onDone={character.onDone} />
        )}
        {!whole && <label style={{ ...label9, color: 'var(--green)', border: '1px solid var(--green)', padding: '6px 8px', textAlign: 'center', cursor: 'pointer' }}>
          <input
            type="file"
            accept="application/pdf"
            style={{ display: 'none' }}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handlePdf(f); e.target.value = ''; }}
          />
          UPLOAD FILLABLE PDF
        </label>}
        {/* The blank form the upload above expects. Without it, "upload a fillable PDF"
            assumed you already had one whose field names matched — which players did not.
            Generated per system, so it always asks for what the importer reads. A custom system
            hands out its JSON template beside it (4h2c), both made from its own sheet. */}
        {whole ? null : hasJsonTemplate(gameSystem) ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <a href="/api/sheets/import/template.pdf" download style={download}>↓ BLANK FORM (PDF)</a>
            <a href="/api/sheets/import/template.json" download style={download}>↓ JSON TEMPLATE</a>
          </div>
        ) : (
          <a href="/api/sheets/import/template.pdf" download style={download}>↓ DOWNLOAD BLANK FORM</a>
        )}
        {hasJsonTemplate(gameSystem) && (
          <label style={{ ...label9, color: 'var(--green)', border: '1px solid var(--green)', padding: '6px 8px', textAlign: 'center', cursor: 'pointer' }}>
            <input
              type="file"
              accept="application/json,.json"
              aria-label="Upload a JSON file"
              style={{ display: 'none' }}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleJson(f); e.target.value = ''; }}
            />
            UPLOAD JSON FILE
          </label>
        )}
        {hasJsonTemplate(gameSystem) && character && (
          <div style={{ ...label9, opacity: 0.6, textAlign: 'center', lineHeight: 1.4 }}>{whole ? 'A character saved with EXPORT.' : 'The template filled in, or a character saved with EXPORT.'}</div>
        )}
        {/* CWN only: Characters Without Number builds Cities Without Number characters, so
            offering it under another system would be a button that could only ever fail -
            the same reasoning as the Companion below. An ADDITION rather than a
            replacement: the PDF above, the Companion below and a plain JSON or stat-block
            paste all work exactly as they did. */}
        {gameSystem === 'cities_without_number' && (
          <>
            <div style={{ ...label9, opacity: 0.5, textAlign: 'center' }}>— OR A CharWN EXPORT —</div>
            <label style={{ ...label9, color: 'var(--cyan)', border: '1px solid var(--cyan)', padding: '6px 8px', textAlign: 'center', cursor: 'pointer' }}>
              <input
                type="file"
                accept="application/json,.json"
                style={{ display: 'none' }}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleJson(f); e.target.value = ''; }}
              />
              UPLOAD CharWN JSON
            </label>
            <div style={{ ...label9, opacity: 0.5, textAlign: 'center', lineHeight: 1.5 }}>
              Build one at{' '}
              <a
                href="https://characterswithoutnumber.app/"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: 'var(--cyan)', textDecoration: 'underline' }}
              >characterswithoutnumber.app</a>
              {' '}and export it, then upload the file here.
              <br />
              Brings attributes, skills, weapons, chrome and inventory. Hit points, AC and
              cash live elsewhere in this app and are reported rather than written.
            </div>
          </>
        )}
        {/* Cyberpunk only: the Companion is a Cyberpunk tool, and offering this under
            another system would be a button that could only ever fail. */}
        {gameSystem === 'cyberpunk_red' && (
          <>
            <div style={{ ...label9, opacity: 0.5, textAlign: 'center' }}>— OR ENTER A COMPANION CODE —</div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'stretch' }}>
              <input
                aria-label="Companion code"
                value={code}
                maxLength={6}
                placeholder="000000"
                onChange={(e) => setCode(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase())}
                onKeyDown={(e) => { if (e.key === 'Enter') handleCode(); }}
                style={{
                  ...boxColors, flex: 1, minWidth: 0, boxSizing: 'border-box', textAlign: 'center',
                  fontFamily: 'monospace', fontSize: 11, letterSpacing: 3, padding: '0 8px',
                }}
              />
              <button
                className="upload-btn"
                style={{ flex: 1, minWidth: 0, marginTop: 0, fontSize: 9 }}
                disabled={busy || code.trim().length !== 6}
                onClick={handleCode}
              >
                {busy ? 'FETCHING…' : 'FETCH'}
              </button>
            </div>
            <div style={{ ...label9, opacity: 0.4, textAlign: 'center' }}>
              from cyberpunkred.com — export your character to get a code
            </div>
          </>
        )}
        <div style={{ ...label9, opacity: 0.5, textAlign: 'center' }}>{whole ? '— OR PASTE IT —' : '— OR PASTE JSON / STAT BLOCK —'}</div>
        <textarea
          value={pasted}
          onChange={(e) => setPasted(e.target.value)}
          placeholder={whole ? '' : '{ "ref": 7, "handgun": 5 }  or  REF 7  Handgun 5 ...'}
          aria-label={whole ? 'Paste a character' : 'Paste JSON or a stat block'}
          style={{ ...boxColors, fontFamily: 'monospace', fontSize: 9, minHeight: 70, padding: 6, resize: 'vertical' }}
        />
        <button className="upload-btn" disabled={busy || !pasted.trim()} onClick={handlePaste} style={{ padding: '5px' }}>
          {busy ? 'READING…' : 'PREVIEW'}
        </button>

        {error && <div role="alert" ref={intoView} style={{ ...label9, color: 'var(--danger)', border: '1px solid var(--danger)', padding: '4px 8px' }}>{error}</div>}

      </div>
    </DraggableWindow>

    {/* Its own window rather than a block under three inputs: this is the thing a player
        has to read before a destructive choice, and it was the thing they could not see. */}
    {preview && (
      <ImportPreviewWindow
        pos={previewPos}
        setPos={setPreviewPos}
        preview={preview}
        currentData={currentData}
        keeps={keptFields(gameSystem)}
        busy={busy}
        applied={applied}
        onApply={handleApply}
        onCancel={() => { setPreview(null); setApplied(false); }}
      />
    )}
    </>
  );
}
