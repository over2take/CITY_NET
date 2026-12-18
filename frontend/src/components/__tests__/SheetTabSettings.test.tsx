import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { SheetTabSettings } from '../SheetTabSettings';

// The CHARACTER_SHEET tab's ⚙ (approved mockup docs/mockups/user-fonts.html, section 2, 2026-12-18).

afterEach(cleanup);

const open = () => {
  const calls = { onTheme: vi.fn(), onFont: vi.fn(), onSize: vi.fn() };
  render(<SheetTabSettings theme="classic" font="theme" size="1" {...calls} />);
  return calls;
};

describe('the ⚙', () => {
  it('closed to start; opened: THEME, FONT and TEXT SIZE, as they are; each pick sent', () => {
    const calls = open();
    expect(screen.queryByRole('group', { name: 'Settings' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('button', { name: 'Settings' }).getAttribute('aria-expanded')).toBe('true');
    expect(['Theme', 'Font', 'Text size'].map((n) => (screen.getByRole('combobox', { name: n }) as HTMLSelectElement).value)).toEqual(['classic', 'theme', '1']);
    fireEvent.change(screen.getByRole('combobox', { name: 'Theme' }), { target: { value: 'ocean' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Font' }), { target: { value: 'readable' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Text size' }), { target: { value: '1.25' } });
    expect([calls.onTheme.mock.calls[0][0], calls.onFont.mock.calls[0][0], calls.onSize.mock.calls[0][0]]).toEqual(['ocean', 'readable', '1.25']);
  });

  it('closed by the ⚙ again, Esc, or a click outside it; a click inside keeps it', () => {
    open();
    const cog = screen.getByRole('button', { name: 'Settings' });
    const shown = () => !!screen.queryByRole('group', { name: 'Settings' });
    fireEvent.click(cog);
    fireEvent.click(cog);
    expect(shown()).toBe(false);
    fireEvent.click(cog);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Theme' }));
    expect(shown()).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(shown()).toBe(false);
    fireEvent.click(cog);
    fireEvent.mouseDown(document.body);
    expect(shown()).toBe(false);
  });
});
