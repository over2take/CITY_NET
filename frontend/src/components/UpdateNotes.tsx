import React, { useEffect, useState } from 'react';

// WHAT'S NEW, in the notice that offers an update and under SYSTEM_INFO's "Check for update" (asked for 2026-12-25): a few
// plain lines for each version the update brings, read by the server (backend/releaseNotes.js). It never holds the update
// back: until the notes are here it says so, and where they can't be read it points at the changelog.

export interface NotedVersion { version: string; lines: { lead: string; text: string }[] }
type Notes = { state: 'reading' } | { state: 'unread' } | { state: 'here'; versions: NotedVersion[] };

const small: React.CSSProperties = { fontSize: '0.6rem', letterSpacing: '1px' };

export function UpdateNotes({ token, latest }: { token: string; latest: string }) {
  const [notes, setNotes] = useState<Notes>({ state: 'reading' });
  useEffect(() => {
    let gone = false;
    fetch(`/api/update/notes?to=${encodeURIComponent(latest)}`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .catch(() => null)
      .then((data) => {
        if (gone) return;
        setNotes(data?.read && Array.isArray(data.versions) ? { state: 'here', versions: data.versions } : { state: 'unread' });
      });
    return () => { gone = true; };
  }, [token, latest]);

  return <NotesBox notes={notes} unread="The notes couldn't be read. You can still update." />;
}

/** The box itself; `unread` is what it says where the notes couldn't be read. */
export function NotesBox({ notes, unread }: { notes: Notes; unread: string }) {
  const versions = notes.state === 'here' ? notes.versions : [];
  return (
    <section aria-label="What's new" style={{ width: '100%', marginTop: '12px', textAlign: 'left', boxSizing: 'border-box' }}>
      <div style={{ ...small, fontWeight: 'bold', marginBottom: '4px' }}>WHAT'S NEW</div>
      {versions.length > 0 ? (
        // Focusable, so the keyboard can scroll it. True black in every theme, not the theme's own --black, which is tinted: this is
        // more to read than any other window has (the owner's word, 2026-12-25).
        <div className="crt-scroll" tabIndex={0} role="group" aria-label="Update notes" style={{
          background: '#000', border: '1px solid var(--dark-green)', padding: '10px 12px', maxHeight: 'min(280px, 40vh)', overflowY: 'auto',
          fontSize: '0.8rem', lineHeight: 1.55, letterSpacing: 0, overflowWrap: 'anywhere',
        }}>
          {versions.map((v, i) => (
            <div key={v.version} style={{ marginTop: i ? '10px' : 0 }}>
              {versions.length > 1 && <div style={{ fontWeight: 'bold' }}>{v.version}</div>}
              <ul style={{ margin: 0, paddingLeft: '1.2em', display: 'flex', flexDirection: 'column', gap: '7px' }}>
                {v.lines.map((l, n) => <li key={n}>{l.lead && <b>{l.lead}</b>}{l.lead && l.text && ' '}{l.text}</li>)}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <div role="status" style={{ ...small, opacity: 0.7 }}>
          {notes.state === 'reading' ? 'READING THE NOTES...' : notes.state === 'unread' ? unread : 'No notes for this one.'}
        </div>
      )}
    </section>
  );
}
