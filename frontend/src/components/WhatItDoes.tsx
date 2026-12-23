import React, { useState } from 'react';
import { ReadWords } from './ReadWords';

/** A thing's WORDS under its line on ACTIONS (a spell's since the tab began, anything's since 2026-12-17): two lines, all of them once pressed. */
export function WhatItDoes({ name, words, style }: { name: string; words: string | undefined; style?: React.CSSProperties }) {
  const [open, setOpen] = useState(false);
  if (!words?.trim()) return null;
  return (
    <button type="button" aria-expanded={open} aria-label={`What ${name} does`} title={open ? 'Less' : 'Read all of it'} onClick={() => setOpen((o) => !o)}
      style={{ background: 'none', border: 0, padding: 0, color: 'var(--green)', opacity: 0.75, fontFamily: 'inherit', fontSize: '0.62rem', lineHeight: 1.45, textAlign: 'left', cursor: 'pointer', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
        ...(open ? {} : { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }), ...style }}><ReadWords text={words.trim()} /></button>
  );
}
