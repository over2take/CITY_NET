import React, { useEffect, useImperativeHandle, useState, type RefObject } from 'react';
import ReactDOM from 'react-dom';
import { useThree } from '@react-three/fiber';
import { themeRoot } from '../utils/themeRoot';
import type { MapDrawn } from '../utils/mapDrop';
import type { Decks } from '../utils/decks';

// The two parts of dropping an NPC on the map that are drawn (hooks/useNpcMapDrop.ts): one in the map's canvas, handing out what it draws
// with, and the words beside the pointer that say what letting go does there. The words keep their own state, so the app isn't drawn again
// at each move of the mouse.

/** In the canvas: its camera and scene, read as they are when asked, and its raised roads. */
export function MapDrawnRef({ into, decks }: { into: RefObject<(() => MapDrawn) | null>; decks: Decks }) {
  const get = useThree((s) => s.get);
  useImperativeHandle(into, () => () => { const { camera, scene } = get(); return { camera, scene, decks }; }, [get, decks]);
  return null;
}

export interface DropWords { x: number; y: number; words: string; onToken: boolean }
export interface DropWordsRef { show: (what: DropWords | null) => void }

export function NpcDropWords({ into }: { into: RefObject<DropWordsRef | null> }) {
  const [what, setWhat] = useState<DropWords | null>(null);
  useImperativeHandle(into, () => ({ show: setWhat }), []);
  // Let go anywhere, or stopped with Esc, there is nothing to say.
  useEffect(() => {
    const over = () => setWhat(null);
    window.addEventListener('dragend', over);
    return () => window.removeEventListener('dragend', over);
  }, []);
  if (!what) return null;
  const color = what.onToken ? 'var(--warning)' : 'var(--green)';
  return ReactDOM.createPortal(
    <div data-testid="npc-drop-words" style={{ position: 'fixed', left: what.x + 14, top: what.y + 14, zIndex: 9000, pointerEvents: 'none', background: 'var(--black)', color, border: `1px solid ${color}`, padding: '3px 8px', fontFamily: 'monospace', fontSize: 11, letterSpacing: 1, whiteSpace: 'nowrap' }}>{what.words}</div>,
    themeRoot(),
  );
}
