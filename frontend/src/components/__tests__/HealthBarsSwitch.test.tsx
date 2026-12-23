import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HealthBarsSwitch } from '../HealthBarsSwitch';
import { registerCustomTemplate, clearCustomTemplates } from '../../sheets/customTemplates';

/** TOKEN_HEALTH_BARS on the GAME tab (2026-12-22): on to start, kept for the table, none where tokens have no health. */

afterEach(() => { cleanup(); clearCustomTemplates(); vi.unstubAllGlobals(); });

describe('TOKEN_HEALTH_BARS', () => {
  it('is ticked until switched off', () => {
    const { rerender } = render(<HealthBarsSwitch token="tok" globalSettings={{}} fetchGlobalSettings={vi.fn()} />);
    expect(screen.getByLabelText('TOKEN_HEALTH_BARS')).toBeChecked();
    rerender(<HealthBarsSwitch token="tok" globalSettings={{ show_health_bars: '0' }} fetchGlobalSettings={vi.fn()} />);
    expect(screen.getByLabelText('TOKEN_HEALTH_BARS')).not.toBeChecked();
    rerender(<HealthBarsSwitch token="tok" globalSettings={{ show_health_bars: '1' }} fetchGlobalSettings={vi.fn()} />);
    expect(screen.getByLabelText('TOKEN_HEALTH_BARS')).toBeChecked();
  });

  it.each([[{}, '0'], [{ show_health_bars: '0' }, '1']])('clicked with %o, it is kept as %s and the settings read again', async (globalSettings, value) => {
    const post = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal('fetch', post);
    const again = vi.fn();
    render(<HealthBarsSwitch token="tok" globalSettings={globalSettings as Record<string, string>} fetchGlobalSettings={again} />);
    await userEvent.click(screen.getByLabelText('TOKEN_HEALTH_BARS'));
    expect(post).toHaveBeenCalledWith('/api/settings', expect.objectContaining({
      method: 'POST', headers: expect.objectContaining({ Authorization: 'Bearer tok' }), body: JSON.stringify({ key: 'show_health_bars', value }),
    }));
    await waitFor(() => expect(again).toHaveBeenCalledTimes(1));
  });

  it('is not offered in a game whose tokens have no health', () => {
    registerCustomTemplate({ id: 'sys_cccccccccccccccc', name: 'Talk', parts: { token_health: { on: false } }, derived: [], sheet: { sections: [] }, words: {} });
    render(<HealthBarsSwitch token="tok" globalSettings={{ game_system: 'sys_cccccccccccccccc' }} fetchGlobalSettings={vi.fn()} />);
    expect(screen.queryByLabelText('TOKEN_HEALTH_BARS')).toBeNull();
  });
});
