import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useWindowZoom } from '../hooks/useTextSize';
import { drawnAt } from '../sheets/textSize';
import { themeRoot } from '../utils/themeRoot';
import type { MenuItem } from '../utils/npcMenu';

// A right-click menu (2026-12-22, NPC_LIBRARY.EXE first; approved mockup docs/mockups/npc-library.html), where the pointer is and
// wholly on the screen. The arrows walk it, Enter picks; Esc, a click anywhere else, or scrolling closes it.

interface Props {
  label: string;
  /** Where the pointer was, on the screen. */
  at: { x: number; y: number };
  /** Items, and a line between some. */
  items: (MenuItem | 'line')[];
  /** One picked, by its key; the menu is closed first. */
  onPick: (key: string) => void;
  onClose: () => void;
}

const GAP = 8;

export function WindowMenu({ label, at, items, onPick, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const zoom = useWindowZoom();
  const [spot, setSpot] = useState(at);
  const [lit, setLit] = useState(0);
  const picks = items.filter((i): i is MenuItem => i !== 'line');

  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    setSpot({ x: Math.max(GAP, Math.min(at.x, window.innerWidth - box.width - GAP)), y: Math.max(GAP, Math.min(at.y, window.innerHeight - box.height - GAP)) });
  }, [at]);
  useEffect(() => { ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]')[lit]?.focus({ preventScroll: true }); }, [lit, at]);
  useEffect(() => {
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('scroll', away, true);
    window.addEventListener('blur', onClose);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('scroll', away, true);
      window.removeEventListener('blur', onClose);
    };
  }, [onClose]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    const to = { ArrowDown: lit + 1, ArrowUp: lit - 1, Home: 0, End: -1 }[e.key as 'Home'];
    if (to !== undefined) { e.preventDefault(); setLit((to + picks.length) % picks.length); }
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); onClose(); }
  };

  return createPortal(
    <div ref={ref} role="menu" aria-label={label} onKeyDown={onKeyDown} onContextMenu={(e) => e.preventDefault()}
      style={{
        position: 'fixed', ...drawnAt(spot, zoom), ...(zoom !== 1 ? { zoom } : {}), zIndex: 3000, minWidth: 210, padding: 3, boxSizing: 'border-box',
        display: 'flex', flexDirection: 'column', background: 'var(--black)', border: '1px solid var(--green)', boxShadow: '4px 4px 0 0 var(--dark-green)',
      }}>
      {items.map((item, i) => {
        if (item === 'line') return <hr key={`line${i}`} style={{ width: '100%', border: 0, borderTop: '1px solid var(--dark-green)', margin: '3px 0' }} />;
        const n = picks.indexOf(item);
        const color = item.danger ? 'var(--danger)' : 'var(--green)';
        return (
          <button key={item.key} type="button" role="menuitem" aria-label={item.label} tabIndex={-1}
            onMouseEnter={() => setLit(n)}
            onClick={() => { onClose(); onPick(item.key); }}
            style={{
              fontFamily: 'monospace', letterSpacing: 1, fontSize: 12, padding: '6px 10px', border: 0, textAlign: 'left', cursor: 'pointer', outline: 'none',
              display: 'flex', justifyContent: 'space-between', gap: 20, background: lit === n ? color : 'none', color: lit === n ? 'var(--black)' : color,
            }}>
            <span>{item.label}</span>{item.keys && <span style={{ opacity: 0.75 }}>{item.keys}</span>}
          </button>
        );
      })}
    </div>,
    themeRoot(),
  );
}
