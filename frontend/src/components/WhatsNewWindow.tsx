import React, { useEffect, useState } from 'react';
import { DraggableWindow } from './DraggableWindow';
import { NotesBox, type NotedVersion } from './UpdateNotes';

// The GM's first sign-in on a new major version (asked for 2026-12-25): what it brings, once. A server from 1.x was offered
// 2.0 by a notice that couldn't say. The server knows whether it is due (backend/whatsNew.js) until the window is closed.

export function WhatsNewWindow({ token }: { token: string }) {
  const [news, setNews] = useState<{ version: string; read: boolean; versions: NotedVersion[] } | null>(null);
  const [pos, setPos] = useState({ x: Math.max(0, window.innerWidth / 2 - 220), y: 60 });
  const headers = { Authorization: `Bearer ${token}` };
  useEffect(() => {
    let gone = false;
    fetch('/api/update/whats-new', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((data) => { if (!gone && data?.show) setNews(data); })
      .catch(() => {});
    return () => { gone = true; };
  }, [token]);

  if (!news) return null;
  const close = () => {
    setNews(null);
    fetch('/api/update/whats-new/seen', { method: 'POST', headers }).catch(() => {});
  };
  return (
    // As tall as it needs: the notes scroll in their own box, and CLOSE stays in view under them.
    <DraggableWindow title={`WHATS_NEW.EXE · ${news.version}`} pos={pos} setPos={setPos} onClose={close}
      windowStyle={{ width: '440px', maxWidth: '100vw' }} contentStyle={{ padding: '14px 12px', maxHeight: '85vh' }}>
      <div style={{ fontSize: '0.75rem' }}>This server now runs {news.version}.</div>
      <NotesBox notes={news.read ? { state: 'here', versions: news.versions } : { state: 'unread' }} unread="The notes couldn't be read. The changelog has the full list." />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginTop: '14px' }}>
        <a href="https://github.com/over2take/CITY_NET/blob/main/CHANGELOG.md" target="_blank" rel="noreferrer" style={{ color: 'var(--green)', fontSize: '0.65rem' }}>CHANGELOG ↗</a>
        <button className="modal-btn" style={{ flex: 'none' }} onClick={close}>CLOSE</button>
      </div>
    </DraggableWindow>
  );
}
