import { useEffect, useRef, useState } from 'react';
import { THEMES, type ThemeName } from '../theme/themes';
import { FontPicker, TextSizePicker } from './FontPicker';

/**
 * The CHARACTER_SHEET tab's ⚙ (approved mockup docs/mockups/user-fonts.html, section 2, 2026-12-18): the tab has no sidebar, so its
 * THEME, FONT and TEXT SIZE are in a small menu at its top left, the same three as SYSTEM_INFO and kept the same way, so a change in
 * either place is a change in both. Closed by the ⚙ again, Esc, or a click outside it.
 */
export function SheetTabSettings({ theme, onTheme, font, onFont, size, onSize }: {
  theme: string; onTheme: (theme: ThemeName) => void;
  font: string; onFont: (font: string) => void;
  size: string; onSize: (size: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    // Its own place left of the sheet, never over its header; the menu drops over the page.
    <div ref={box} style={{ position: 'relative', flex: '0 0 auto', alignSelf: 'flex-start', marginRight: 10, zIndex: 2000, fontSize: '0.8rem' }}>
      <button type="button" aria-label="Settings" aria-expanded={open} title="Theme, font and text size" onClick={() => setOpen((o) => !o)}
        style={{ background: open ? 'var(--green)' : 'var(--black)', color: open ? 'var(--black)' : 'var(--green)', border: '1px solid var(--green)', cursor: 'pointer', fontSize: '1rem', lineHeight: 1, padding: '3px 7px', fontFamily: 'inherit' }}>⚙</button>
      {open && (
        <div role="group" aria-label="Settings" style={{ position: 'absolute', top: '100%', left: 0, marginTop: 6, background: 'var(--black)', border: '1px solid var(--green)', padding: '10px 12px 0', minWidth: 200, lineHeight: 1.8, color: 'var(--green)' }}>
          <div style={{ marginBottom: '20px' }}>
            <span style={{ opacity: 0.6 }}>THEME:</span><br />
            <select aria-label="Theme" value={theme} onChange={(e) => onTheme(e.target.value as ThemeName)}
              style={{ background: 'transparent', color: 'var(--green)', border: '1px solid var(--green)', padding: '2px', outline: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>
              {(Object.keys(THEMES) as ThemeName[]).map((key) => <option key={key} value={key} style={{ background: 'var(--black)' }}>{THEMES[key].name}</option>)}
            </select>
          </div>
          <FontPicker font={font} onChange={onFont} />
          <TextSizePicker size={size} onChange={onSize} />
        </div>
      )}
    </div>
  );
}
