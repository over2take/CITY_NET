import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DraggableWindow } from './DraggableWindow';

// The terminal window: a solid title bar, folders down the left with a picture above them,
// the open folder's contents on the right, a row of buttons and a key hint along the bottom.
//
// Drawn after the green-screen terminal the building window was modeled on, and shared so
// every window that holds several kinds of thing about one subject - a building, a token,
// the NPC library - is laid out, navigated and themed the same way. What goes in the folders
// is the caller's; this only arranges it.
//
// Everything is a theme variable, so it follows all seven themes; the solid title bar is every
// window's, from DraggableWindow.

export interface TerminalFolder<Id extends string = string> {
  id: Id;
  label: React.ReactNode;
  /** Words for screen readers and tests when the label is not plain text. */
  name?: string;
  /** Something changed in there that wants looking at: the folder blinks until opened. */
  attention?: boolean;
  /** Not open to go to yet: shown faint, and passed over by the arrow keys. */
  disabled?: boolean;
  /** More of its tab's own, such as being dragged and dropped on (2026-12-22, NPC_LIBRARY.EXE). */
  tab?: React.ButtonHTMLAttributes<HTMLButtonElement>;
  /** What is dragged would land in it, or above or below it. */
  mark?: 'over' | 'before' | 'after';
  /** Beside its tab, and under it: a folder's own parts, and the button that shows them. */
  beside?: React.ReactNode;
  under?: React.ReactNode;
}

/** A button along the bottom. The caller decides which apply; the window only lays them out. */
export interface TerminalAction {
  key: string;
  label: React.ReactNode;
  onClick: () => void;
  title?: string;
  /** How loud the button is. Primary is the thing most people came to do. */
  tone?: 'primary' | 'normal' | 'accent' | 'danger';
  disabled?: boolean;
}

/**
 * Which folder is open, falling back to the first when the open one stops existing - a
 * GM-only folder after signing out - and starting over when `resetKey` changes, so opening
 * another building or token starts at its first folder rather than wherever the last was left.
 * `start`, the one to begin with where that isn't the first.
 */
export function useFolder<Id extends string>(folders: TerminalFolder<Id>[], resetKey: unknown, start?: Id): [Id, (id: Id) => void] {
  const first = start ?? folders[0]?.id;
  const [picked, setPicked] = useState<Id | undefined>(first);
  useEffect(() => { setPicked(first); }, [resetKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = folders.some((f) => f.id === picked) ? (picked as Id) : (first as Id);
  return [open, setPicked as (id: Id) => void];
}

interface Props<Id extends string> {
  title: string;
  pos: { x: number; y: number };
  setPos: (p: { x: number; y: number }) => void;
  onClose: () => void;
  titleControls?: React.ReactNode;
  /** The picture above the folders. */
  preview?: React.ReactNode;
  folders: TerminalFolder<Id>[];
  open: Id;
  onOpen: (id: Id) => void;
  /** The line above the panel, saying what the open folder is. */
  header?: React.ReactNode;
  /** What the open folder holds. */
  children: React.ReactNode;
  /**
   * Prose keeps its line breaks; a panel of controls may want normal wrapping. A list does
   * its own scrolling - the panel stops scrolling and lays its content out as a column, so a
   * filter and tabs at the top stay put while the table under them scrolls.
   */
  panelMode?: 'text' | 'controls' | 'list';
  actions?: TerminalAction[];
  /** Anything between the panel and the buttons that belongs to the whole window. */
  footer?: React.ReactNode;
  width?: number;
  /** A list window's own steady height for the panel (8a7c2, SHOP.EXE), in place of as tall as what it holds. */
  panelHeight?: string;
  /** The folder column's most, scrolling past it (2026-12-22, NPC_LIBRARY.EXE): for folders someone makes, however many. The open one is marked down its edge, as a scrolled column would cut off the line to the box. */
  foldersHeight?: string;
  /** Something under the folders, in their column: a button that makes one. */
  underFolders?: React.ReactNode;
  /** Keys of the window's own, before its arrows; one it stops goes no further. */
  onKeys?: (e: React.KeyboardEvent) => void;
  /** What those are, said after UP, DOWN along the bottom. */
  keysHint?: string;
  /** The part of the window that takes the keys. */
  contentRef?: React.Ref<HTMLDivElement>;
  /** Its buttons no narrower than this: less where there are many, so they keep to one line. */
  actionWidth?: number;
  /** For screen readers and the arrow keys' focus target. */
  label?: string;
  /** Changes when this window should come to the front of its own accord (DraggableWindow). */
  raiseOn?: number;
  /** Something new came in: its title blinks while it is minimized (DraggableWindow). */
  news?: boolean;
}

/** The picture above the folders: callers draw their preview at this size. */
export const TERMINAL_PREVIEW = { width: 160, height: 124 };
/** A terminal window's width unless it says otherwise. */
export const TERMINAL_WIDTH = 660;
const FOLDER_W = TERMINAL_PREVIEW.width;
const mono: React.CSSProperties = { fontFamily: 'monospace', letterSpacing: 1 };

const toneStyle = (tone: TerminalAction['tone']): React.CSSProperties => {
  if (tone === 'accent') return { borderColor: 'var(--cyan)', color: 'var(--cyan)' };
  if (tone === 'danger') return { borderColor: 'var(--danger)', color: 'var(--danger)' };
  return {};
};

export function TerminalWindow<Id extends string>({
  title, pos, setPos, onClose, titleControls, preview, folders, open, onOpen, header, children,
  panelMode = 'text', actions = [], footer, width = TERMINAL_WIDTH, label, raiseOn, news, panelHeight, foldersHeight, underFolders, onKeys, keysHint, contentRef, actionWidth = 140,
}: Props<Id>) {
  /** Up and down walk the folders, the way the terminal in the reference does. */
  const onKeyDown = (e: React.KeyboardEvent) => {
    onKeys?.(e);
    if (e.defaultPrevented) return;
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    // Not while typing or choosing: arrows belong to the field there.
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
    const usable = folders.filter((f) => !f.disabled);
    if (usable.length < 2) return;
    e.preventDefault();
    const i = Math.max(0, usable.findIndex((f) => f.id === open));
    onOpen(usable[(i + (e.key === 'ArrowDown' ? 1 : usable.length - 1)) % usable.length].id);
  };

  const openFolder = folders.find((f) => f.id === open);

  // The folders start level with the box they open (the user, 2026-12-12, "the tabs are too high"): with a header over the box
  // and no picture over the folders (SPELLBOOK.EXE), they began level with the header, and the open one's lead-in pointed at
  // its words. Dropped as far as that takes, measured; a picture already lower than the box's top moves nothing.
  const tabsRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [drop, setDrop] = useState(0);
  useLayoutEffect(() => {
    const tabs = tabsRef.current;
    const panel = panelRef.current;
    if (!tabs || !panel) return undefined;
    const level = () => {
      const natural = tabs.getBoundingClientRect().top - (parseFloat(tabs.style.marginTop) || 0);
      const want = Math.max(0, Math.round(panel.getBoundingClientRect().top - natural));
      setDrop((d) => (d === want ? d : want));
    };
    level();
    // Guarded: jsdom has none. Again whenever the header or the picture changes size.
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(level);
    if (panel.parentElement) ro.observe(panel.parentElement);
    if (tabs.parentElement) ro.observe(tabs.parentElement);
    return () => ro.disconnect();
  }, []);

  // In a column that scrolls, the folder opened is brought into it: one just made is last, below what shows. The column only, never the page.
  useLayoutEffect(() => {
    const column = tabsRef.current;
    const tab = column?.querySelector('[role="tab"][aria-selected="true"]');
    if (!foldersHeight || !column || !tab) return;
    const [t, c] = [tab.getBoundingClientRect(), column.getBoundingClientRect()];
    column.scrollTop += Math.min(0, t.top - c.top) + Math.max(0, t.bottom - c.bottom);
  }, [open, foldersHeight]);

  return (
    <DraggableWindow
      title={title}
      pos={pos}
      setPos={setPos}
      onClose={onClose}
      titleControls={titleControls}
      windowStyle={{ width, maxWidth: '96vw' }}
      contentStyle={{ maxHeight: 'none', padding: 12 }}
      raiseOn={raiseOn}
      news={news}
    >
      <div
        ref={contentRef}
        tabIndex={0}
        onKeyDown={onKeyDown}
        aria-label={label ?? `${title} information`}
        // Left-aligned like a terminal. The shared window content centers its text, which
        // suits a short notice and not a page of prose.
        style={{ outline: 'none', display: 'flex', flexDirection: 'column', gap: 10, textAlign: 'left' }}
      >
        <div style={{ display: 'flex', gap: 14, alignItems: 'stretch' }}>
          {/* Left: the picture, then the folders. */}
          <div style={{ width: FOLDER_W, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {preview}
            <div ref={tabsRef} role="tablist" aria-orientation="vertical" aria-label="Folders" className={foldersHeight ? 'cyber-scroll' : undefined}
              style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: drop, ...(foldersHeight ? { maxHeight: foldersHeight, overflowY: 'auto' } : {}) }}>
              {folders.map((f) => {
                const active = f.id === open;
                const tab = (
                  <button
                    {...f.tab}
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={f.name}
                    disabled={f.disabled}
                    className={f.attention && !active ? 'terminal-folder-attention' : undefined}
                    onClick={() => onOpen(f.id)}
                    style={{
                      ...mono, position: 'relative', textAlign: 'left', fontSize: 11,
                      padding: '6px 8px', minHeight: 30, cursor: f.disabled ? 'not-allowed' : 'pointer', opacity: f.disabled ? 0.4 : 1,
                      background: active ? 'color-mix(in srgb, var(--green) 14%, var(--black))' : 'var(--black)',
                      color: 'var(--green)', border: '1px solid var(--green)',
                      ...(foldersHeight ? { flexShrink: 0, overflowWrap: 'anywhere', boxShadow: active ? 'inset 4px 0 0 var(--green)' : 'none', paddingLeft: 12 } : {}),
                      ...(f.mark === 'over' ? { background: 'var(--green)', color: 'var(--black)' } : {}),
                      ...(f.mark === 'before' ? { boxShadow: 'inset 0 4px 0 0 var(--warning)' } : {}),
                      ...(f.mark === 'after' ? { boxShadow: 'inset 0 -4px 0 0 var(--warning)' } : {}),
                      ...(f.beside ? { flex: 1, minWidth: 0 } : {}),
                    }}
                  >
                    {f.label}
                    {/* The lead-in from the open folder to what it holds, as in the reference. */}
                    {active && !foldersHeight && (
                      <span
                        aria-hidden
                        style={{ position: 'absolute', left: '100%', top: '50%', width: 14, borderTop: '1px solid var(--green)' }}
                      />
                    )}
                  </button>
                );
                if (!f.beside && !f.under) return tab;
                return (
                  <div key={f.id} role="presentation" style={{ flexShrink: 0 }}>
                    <div role="presentation" style={{ display: 'flex' }}>{tab}{f.beside}</div>
                    {f.under}
                  </div>
                );
              })}
            </div>
            {underFolders}
          </div>

          {/* Right: what the open folder holds. */}
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
            {header !== undefined && (
              <div style={{ ...mono, fontSize: 10, color: 'var(--green)', opacity: 0.8 }}>
                {header}
              </div>
            )}
            <div
              ref={panelRef}
              role="tabpanel"
              aria-label={openFolder?.name ?? (typeof openFolder?.label === 'string' ? openFolder.label : undefined)}
              className="cyber-scroll"
              style={{
                ...mono, letterSpacing: 0, fontSize: 12, lineHeight: 1.6, flex: 1,
                // As tall as what it holds - no taller than the folder column beside it
                // unless it has to be, and scrolling past a screenful.
                maxHeight: panelMode === 'list' ? 'min(66vh, 680px)' : 'min(62vh, 560px)',
                overflowY: panelMode === 'list' ? 'hidden' : 'auto', padding: '8px 10px',
                ...(panelMode === 'list' ? { display: 'flex', flexDirection: 'column', minHeight: 0 } : {}),
                // After the list's own minHeight 0, which it replaces. Or as tall as the window says, whatever it holds (8a7c2): nothing jumps as a list is narrowed or a tab changed.
                ...(panelHeight ? { minHeight: panelHeight, maxHeight: panelHeight } : {}),
                border: '1px solid var(--green)', color: 'var(--green)',
                overflowWrap: 'anywhere',
                ...(panelMode === 'text' ? { whiteSpace: 'pre-wrap' } : {}),
              }}
            >
              {children}
            </div>
          </div>
        </div>

        {footer}

        {actions.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {actions.map((a) => (
              <button
                key={a.key}
                type="button"
                className={`utility-btn ${a.tone === 'primary' ? 'active' : ''}`}
                title={a.title}
                onClick={a.onClick}
                disabled={a.disabled}
                style={{
                  ...mono, fontSize: 11, padding: '6px 12px', flex: `1 1 ${actionWidth}px`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  ...toneStyle(a.tone),
                }}
              >{a.label}</button>
            ))}
          </div>
        )}

        {folders.length > 1 && (
          <div style={{ ...mono, fontSize: 10, color: 'var(--green)', opacity: 0.7 }}>
            UP, DOWN: select folder{keysHint && ` · ${keysHint}`}
          </div>
        )}
      </div>
    </DraggableWindow>
  );
}
