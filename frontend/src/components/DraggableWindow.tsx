import React, { useState, useEffect, useLayoutEffect } from 'react';
import { useWindowZoom } from '../hooks/useTextSize';
import { drawnAt, keptOnScreen } from '../sheets/textSize';
import notifyOnIcon from '../assets/Notification-on.svg';
import notifyOffIcon from '../assets/Notification-off.svg';
import { setStacked, unstack, useIsFocused, focusedZ, windowKey, rememberedPos, rememberPos, useBuilderOpen, isBuilderOpen, InBuilderContext } from './windowFocus';

let zCounter = 2000;

/** The title bar's bell: a window's notifications on or off. A window may place it among its own controls. */
export function NotifyBell({ enabled, onToggle }: { enabled: boolean; onToggle: () => void }) {
  return (
    <button
      onClick={onToggle}
      className="win95-close-btn"
      style={{ background: 'var(--black)', padding: '2px', width: '22px', height: '22px' }}
      title="TOGGLE_NOTIFICATIONS"
      aria-pressed={enabled}
    >
      <img
        src={enabled ? notifyOnIcon : notifyOffIcon}
        width="14" height="14"
        alt="Notify"
        style={{ filter: 'brightness(0) invert(1)' }}
      />
    </button>
  );
}

/**
 * A window grown by the TEXT SIZE (2026-12-18): never past the screen, which a height or width given as a share of it would be once grown,
 * its contents scrolling inside it instead.
 */
const grown = (zoom: number): React.CSSProperties => ({ zoom, maxHeight: `calc(100vh / ${zoom})`, maxWidth: `calc(100vw / ${zoom})`, display: 'flex', flexDirection: 'column', boxSizing: 'border-box' });

interface DraggableWindowProps {
  title: string;
  centerTitle?: React.ReactNode;
  children: React.ReactNode;
  pos: { x: number; y: number };
  setPos: (pos: { x: number; y: number }) => void;
  onClose: () => void;
  windowStyle?: React.CSSProperties;
  contentStyle?: React.CSSProperties;
  notificationsEnabled?: boolean;
  onToggleNotifications?: () => void;
  titleControls?: React.ReactNode;
  /** Changes when this window should come to the front of its own accord, over one opening with it. */
  raiseOn?: number;
}

export function DraggableWindow({
  title, centerTitle, children, pos, setPos, onClose,
  windowStyle = {}, contentStyle = {},
  notificationsEnabled, onToggleNotifications, titleControls, raiseOn,
}: DraggableWindowProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [zIndex, setZIndex] = useState(() => ++zCounter);
  const zoom = useWindowZoom();
  const windowRef = React.useRef<HTMLDivElement>(null);

  // One window is focused, as on a desktop: the one in front. It keeps the solid title bar
  // and answers Esc; the others are drawn inactive. A click anywhere in a window focuses it.
  const stackId = React.useRef(Symbol('window'));
  useEffect(() => { setStacked(stackId.current, zIndex); }, [zIndex]);
  useEffect(() => () => unstack(stackId.current), []);
  const focused = useIsFocused(zIndex);
  // Hidden, never closed, while the system builder takes over the screen (windowFocus.ts); not one the builder opened itself (8t2b).
  const inBuilder = React.useContext(InBuilderContext);
  const hidden = useBuilderOpen() && !inBuilder;
  /** Hidden by the builder now, read outside React. */
  const hiddenNow = () => isBuilderOpen() && !inBuilder;
  const bringToFront = () => { if (focusedZ() !== zIndex) setZIndex(++zCounter); };
  // After this render, and whatever is in front now: a window opening with it has only just taken a number.
  useEffect(() => {
    if (raiseOn) queueMicrotask(() => setZIndex(++zCounter));
  }, [raiseOn]);

  // The latest of each kept for the handlers set up once, written after a render (never during one).
  const onCloseRef = React.useRef(onClose);
  useLayoutEffect(() => { onCloseRef.current = onClose; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || focusedZ() !== zIndex || (isBuilderOpen() && !inBuilder)) return;
      // Esc in a field belongs to the field - cancelling what is being typed.
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zIndex, inBuilder]);

  // Each kind of window opens where it was last left, in this browser.
  const posKey = windowKey(title);
  const posRef = React.useRef(pos);
  useLayoutEffect(() => { posRef.current = pos; });
  useEffect(() => {
    const saved = rememberedPos(posKey);
    if (saved) setPos(saved);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the window fully inside the viewport. When the window is taller
  // than the viewport, pin its top edge (y=0) so the title bar - and with
  // it dragging and the close button - always stays reachable.
  // Grown by the person's TEXT SIZE (2026-12-18, sheets/textSize.ts): its size as laid out, times how much it grows.
  const clamp = (p: { x: number; y: number }) => {
    const el = windowRef.current;
    return keptOnScreen(p, { w: el?.offsetWidth || 300, h: el?.offsetHeight || 200 }, zoom, { w: window.innerWidth, h: window.innerHeight });
  };
  const setClampedPos = (p: { x: number; y: number }) => {
    // A hidden window has no size to keep on screen: it is kept where it was.
    if (hiddenNow()) return;
    const c = clamp(p);
    if (c.x !== pos.x || c.y !== pos.y) setPos(c);
  };

  // Clamp on mount (a stored/default position may be off-screen for this
  // viewport) and whenever the browser is resized.
  useEffect(() => {
    setClampedPos(pos);
    const handleResize = () => setClampedPos(pos);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
    // And when the TEXT SIZE grows or shrinks it (2026-12-18).
  }, [pos, zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragOffset({ x: e.clientX - pos.x, y: e.clientY - pos.y });
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging) setPos(clamp({ x: e.clientX - dragOffset.x, y: e.clientY - dragOffset.y }));
    };
    const handleMouseUp = () => { setIsDragging(false); rememberPos(posKey, posRef.current); };
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, dragOffset, setPos]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      ref={windowRef}
      className={focused ? 'win95-window' : 'win95-window inactive'}
      onMouseDownCapture={bringToFront}
      style={{ left: `${drawnAt(pos, zoom).left}px`, top: `${drawnAt(pos, zoom).top}px`, zIndex, ...windowStyle, ...(zoom !== 1 ? grown(zoom) : {}), ...(hidden ? { display: 'none' } : {}) }}
    >
      <div className="win95-title-bar" onMouseDown={(e) => { bringToFront(); handleMouseDown(e); }} style={{ position: 'relative' }}>
        <div className="win95-title-text" style={{ fontWeight: 'bold' }}>{title}</div>
        {centerTitle && (
          <div style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', pointerEvents: 'none' }}>
            {centerTitle}
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          {titleControls}
          {onToggleNotifications && <NotifyBell enabled={!!notificationsEnabled} onToggle={onToggleNotifications} />}
          <button className="win95-close-btn" onClick={onClose} style={{ width: '22px', height: '22px' }}>×</button>
        </div>
      </div>
      <div className="win95-content" style={zoom !== 1 ? { flex: '1 1 auto', minHeight: 0, ...contentStyle } : contentStyle}>
        {children}
      </div>
    </div>
  );
}
