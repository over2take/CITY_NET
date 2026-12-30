import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TokenSwitches } from '../TokenSwitches';
import { registerCustomTemplate, clearCustomTemplates } from '../../sheets/customTemplates';

/** TOKEN_HEALTH_BARS and TOKEN_CONDITIONS on the GAME tab (2026-12-22): on to start, kept for the table; no health bars where tokens have no health. */

afterEach(() => { cleanup(); clearCustomTemplates(); vi.unstubAllGlobals(); });

const row = (name: string) => screen.getByRole('group', { name });
/** The choice picked in a setting's row. */
const picked = (name: string) => within(row(name)).getAllByRole('button').find((b) => b.getAttribute('aria-pressed') === 'true')?.textContent;

const BOTH = [['TOKEN_HEALTH_BARS', 'show_health_bars'], ['TOKEN_CONDITIONS', 'show_token_conditions']];
describe.each(BOTH)('%s', (label, key) => {
  it('is on until switched off', () => {
    const { rerender } = render(<TokenSwitches token="tok" globalSettings={{}} fetchGlobalSettings={vi.fn()} />);
    expect(picked(label)).toBe('ON');
    rerender(<TokenSwitches token="tok" globalSettings={{ [key]: '0' }} fetchGlobalSettings={vi.fn()} />);
    expect(picked(label)).toBe('OFF');
    rerender(<TokenSwitches token="tok" globalSettings={{ [key]: '1' }} fetchGlobalSettings={vi.fn()} />);
    expect(picked(label)).toBe('ON');
  });

  it.each([[undefined, '0'], ['0', '1']])('clicked at %s, it is kept as %s and the settings read again', async (was, value) => {
    const globalSettings = was ? { [key]: was } : {};
    const post = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal('fetch', post);
    const again = vi.fn();
    render(<TokenSwitches token="tok" globalSettings={globalSettings} fetchGlobalSettings={again} />);
    await userEvent.click(within(row(label)).getByRole('button', { name: value === '1' ? 'ON' : 'OFF' }));
    expect(post).toHaveBeenCalledWith('/api/settings', expect.objectContaining({
      method: 'POST', headers: expect.objectContaining({ Authorization: 'Bearer tok' }), body: JSON.stringify({ key, value }),
    }));
    await waitFor(() => expect(again).toHaveBeenCalledTimes(1));
  });

});

describe('TOKEN_STYLE (2026-12-27)', () => {
  it('RHOMBUS till PHOTO is picked, kept for the table', async () => {
    const post = vi.fn(async () => ({ ok: true })), again = vi.fn();
    vi.stubGlobal('fetch', post);
    const { rerender } = render(<TokenSwitches token="tok" globalSettings={{}} fetchGlobalSettings={again} />);
    expect(picked('TOKEN_STYLE')).toBe('RHOMBUS');
    await userEvent.click(screen.getByRole('button', { name: 'PHOTO' }));
    expect(post).toHaveBeenCalledWith('/api/settings', expect.objectContaining({ method: 'POST', body: JSON.stringify({ key: 'token_style', value: 'photo' }) }));
    await waitFor(() => expect(again).toHaveBeenCalledTimes(1));
    rerender(<TokenSwitches token="tok" globalSettings={{ token_style: 'photo' }} fetchGlobalSettings={again} />);
    expect(picked('TOKEN_STYLE')).toBe('PHOTO');
  });
});

describe('a game whose tokens have no health', () => {
  it('is offered TOKEN_CONDITIONS alone', () => {
    registerCustomTemplate({ id: 'sys_cccccccccccccccc', name: 'Talk', parts: { token_health: { on: false } }, derived: [], sheet: { sections: [] }, words: {} });
    render(<TokenSwitches token="tok" globalSettings={{ game_system: 'sys_cccccccccccccccc' }} fetchGlobalSettings={vi.fn()} />);
    expect(screen.queryByLabelText('TOKEN_HEALTH_BARS')).toBeNull();
    expect(picked('TOKEN_CONDITIONS')).toBe('ON');
  });

  it('nor one whose SETUP says NO HEALTH', () => {
    registerCustomTemplate({ id: 'sys_dddddddddddddddd', name: 'Talk', parts: {}, no_health: true, derived: [], sheet: { sections: [] }, words: {} });
    render(<TokenSwitches token="tok" globalSettings={{ game_system: 'sys_dddddddddddddddd' }} fetchGlobalSettings={vi.fn()} />);
    expect(screen.queryByLabelText('TOKEN_HEALTH_BARS')).toBeNull();
    expect(picked('TOKEN_CONDITIONS')).toBe('ON');
  });
});
