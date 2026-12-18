import { useEffect, useState } from 'react';
import { useAccountSetting } from './useAccountSetting';
import { FONTS, FONT_IDS, THEME_FONT, onThisComputer } from '../sheets/userFonts';

/** Where the browser keeps the font picked, which an open standalone sheet tab hears (SheetPage). */
export const FONT_KEY = 'citynet_font';

/** The person's FONT (sheets/userFonts.ts) and a way to change it, kept in the browser and on the account of `authToken`, as the theme is. */
export function useFont(authToken?: string | null) {
  return useAccountSetting<string>('font', FONT_IDS, THEME_FONT, FONT_KEY, authToken);
}

/** The ids of the computer's fonts this one has, measured once on a canvas; none where it can't be measured. */
export function useComputerFonts(): Set<string> {
  const [have] = useState(() => {
    const out = new Set<string>();
    try {
      const ctx = document.createElement('canvas').getContext('2d');
      if (!ctx) return out;
      const width = (family: string) => { ctx.font = `72px ${family}`; return ctx.measureText('mmmmmmmmmmlli WQ@#').width; };
      for (const f of FONTS) if (f.computer && onThisComputer(f.label, width)) out.add(f.id);
    } catch { /* no canvas: only the app's own fonts offered */ }
    return out;
  });
  return have;
}

/** The font the main app has picked, followed as it changes: for the standalone sheet tab, which has no FONT row of its own yet. */
export function useFontFollowed(): string {
  const read = () => { try { return localStorage.getItem(FONT_KEY) ?? THEME_FONT; } catch { return THEME_FONT; } };
  const [font, setFont] = useState(read);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === FONT_KEY) setFont(e.newValue ?? THEME_FONT); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  return font;
}
