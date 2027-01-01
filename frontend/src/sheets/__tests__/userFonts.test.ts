import { describe, it, expect } from 'vitest';
import { FONTS, FONT_IDS, THEME_FONT, fontStack, onThisComputer, fontsOffered, fontOnContainer } from '../userFonts';

// Each person's own FONT (approved mockup docs/mockups/user-fonts.html, 2026-12-18).

describe('the fonts', () => {
  it('the theme\'s first, the app\'s own, then the computer\'s; the server keeps the same ids (account_settings.test.js)', () => {
    expect(FONT_IDS).toEqual(['theme', 'plain', 'readable', 'dyslexic', 'arial', 'verdana', 'tahoma', 'trebuchet', 'georgia', 'times', 'segoe', 'calibri', 'consolas', 'lucida', 'comic', 'helvetica']);
    expect(FONTS.filter((f) => !f.computer).map((f) => f.label)).toEqual(["THE THEME'S", 'PLAIN MONO', 'READABLE', 'DYSLEXIA FRIENDLY']);
  });

  it('a stack each, the theme\'s font behind a computer\'s; none for the theme\'s or one unknown', () => {
    expect([fontStack(THEME_FONT), fontStack('wingdings'), fontStack(null)]).toEqual(['', '', '']);
    expect(fontStack('dyslexic')).toBe('"OpenDyslexic", Verdana, sans-serif');
    expect(fontStack('georgia')).toBe('"Georgia", var(--mono, monospace)');
  });

  it('on the container: a class and the stack, nothing for the theme\'s', () => {
    expect(fontOnContainer('readable')).toEqual({ className: ' has-user-font own-spacing', style: { '--user-font': 'Verdana, "Segoe UI", system-ui, sans-serif' } });
    // The terminal's wide spacing kept for a mono font; READABLE and DYSLEXIA FRIENDLY keep their own (2026-12-18).
    expect([fontOnContainer('plain').className, fontOnContainer('georgia').className, fontOnContainer('dyslexic').className]).toEqual([' has-user-font', ' has-user-font', ' has-user-font own-spacing']);
    expect(fontOnContainer(THEME_FONT)).toEqual({ className: '' });
  });
});

describe('on this computer', () => {
  // A computer with Georgia: its letters measure 7 wherever it is named first; the generic families 5, 6 and 4.
  const generic: Record<string, number> = { monospace: 5, serif: 6, 'sans-serif': 4 };
  const width = (has: string[]) => (family: string) => {
    const first = family.match(/^"([^"]+)"/)?.[1];
    return first && has.includes(first) ? 7 : generic[family.split(', ').pop()!];
  };

  it('a font measured unlike the generic families is there; one measured the same is not', () => {
    expect(onThisComputer('Georgia', width(['Georgia']))).toBe(true);
    expect(onThisComputer('Calibri', width(['Georgia']))).toBe(false);
    // A monospace font measures as monospace does, and unlike serif and sans-serif: there.
    const mono = (family: string) => (family.startsWith('"Consolas"') ? 5 : generic[family.split(', ').pop()!]);
    expect(onThisComputer('Consolas', mono)).toBe(true);
  });

  it('offered: the app\'s own always; the computer\'s it has; the one picked kept, said not here', () => {
    const has = (f: { label: string }) => f.label === 'Georgia';
    expect(fontsOffered(has, THEME_FONT).map((o) => o.font.id)).toEqual(['theme', 'plain', 'readable', 'dyslexic', 'georgia']);
    expect(fontsOffered(has, 'calibri').filter((o) => o.font.computer).map((o) => [o.font.id, o.here])).toEqual([['georgia', true], ['calibri', false]]);
  });
});
