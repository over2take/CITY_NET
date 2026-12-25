import React, { useRef, useState } from 'react';
import { BuildingExtrasEditor, type BuildingExtrasHandle } from './BuildingExtrasEditor';
import type { Bridge } from '../utils/bridges';

// What the GM says about a bridge, edited where a building is: in the admin panel. One form and one save, as
// a building's: UPDATE_BRIDGE sends what was changed, then the photo and the notes. Whatever fails is said
// here and the form stays open, so nothing typed is lost.

const field: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.7rem', textAlign: 'left', marginBottom: 8 };
const wide: React.CSSProperties = { width: '100%', boxSizing: 'border-box' };

export function BridgeEditor({ bridge, token, photoAndNotes, gameSystem, onClose, onSaved }: {
  bridge: Bridge;
  token: string;
  /** The main admin alone: the server refuses anyone else both. */
  photoAndNotes: boolean;
  gameSystem?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { row } = bridge;
  /** As it was when the form was opened, so only what is changed here is sent. */
  const [start] = useState({
    name: row.name ?? '', description: row.description ?? '', npcs: row.npcs ?? '', isFavorite: !!row.isFavorite, isDanger: !!row.isDanger,
  });
  const [draft, setDraft] = useState(start);
  const [saving, setSaving] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const extras = useRef<BuildingExtrasHandle>(null);
  const change = (part: Partial<typeof start>) => setDraft((d) => ({ ...d, ...part }));

  const send = async (): Promise<string[]> => {
    const changes = Object.fromEntries(Object.entries(draft).filter(([key, value]) => value !== start[key as keyof typeof start]));
    if (Object.keys(changes).length) {
      try {
        const r = await fetch(`/api/overpasses/${bridge.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(changes),
        });
        if (!r.ok) return [(await r.json().catch(() => ({}))).error || 'The bridge was not saved.'];
      } catch {
        return ['The bridge was not saved.'];
      }
    }
    return (await extras.current?.commit()) ?? [];
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const found = await send();
    setSaving(false);
    setProblems(found);
    if (!found.length) onSaved();
  };

  return (
    <>
      <header style={{ marginBottom: 10 }}>
        <h3>EDIT_BRIDGE</h3>
        <button type="button" onClick={onClose} className="close-btn" aria-label="Close" style={{ position: 'static' }}>X</button>
      </header>
      <form aria-label="Edit bridge" onSubmit={save}>
        <label style={field}>NAME
          <input value={draft.name} maxLength={80} placeholder={bridge.label} onChange={(e) => change({ name: e.target.value })} style={wide} />
        </label>
        <label style={field}>DESCRIPTION
          <textarea value={draft.description} onChange={(e) => change({ description: e.target.value })} style={{ ...wide, height: 90 }} />
        </label>
        <label style={field}>WHO'S HERE
          <textarea value={draft.npcs} onChange={(e) => change({ npcs: e.target.value })} style={{ ...wide, height: 60 }} />
        </label>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className={`utility-btn star-btn ${draft.isFavorite ? 'active' : ''}`} aria-label="Priority" aria-pressed={draft.isFavorite}
            onClick={() => change({ isFavorite: !draft.isFavorite, isDanger: false })}>
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" /></svg>
          </button>
          <button type="button" className={`utility-btn priority-danger-btn ${draft.isDanger ? 'active' : ''}`} aria-label="Critical" aria-pressed={draft.isDanger}
            onClick={() => change({ isDanger: !draft.isDanger, isFavorite: false })}>!</button>
        </div>
        {photoAndNotes && <BuildingExtrasEditor kind="bridge" ref={extras} locationId={bridge.id} token={token} photoUrl={row.photo_url} gameSystem={gameSystem} />}
        {problems.length > 0 && <p role="alert" style={{ color: 'var(--danger)', fontSize: '0.75rem' }}>{problems.join(' ')}</p>}
        <div className="button-group" style={{ marginTop: 10 }}>
          <button type="submit" className="upload-btn" disabled={saving}>{saving ? 'SAVING…' : 'UPDATE_BRIDGE'}</button>
          <button type="button" className="utility-btn" disabled={saving} onClick={onClose}>CANCEL</button>
        </div>
      </form>
    </>
  );
}
