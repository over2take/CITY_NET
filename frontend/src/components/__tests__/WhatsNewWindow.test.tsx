import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { WhatsNewWindow } from '../WhatsNewWindow';

// The GM's first sign-in on a new major version: shown when the server says so, and closed for good.

const answer = (body: unknown) => vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: async () => body } as Response);
const due = { show: true, version: '2.0.0', read: true, versions: [{ version: '2.0.0', lines: [{ lead: 'Make any game.', text: 'Yours.' }] }] };
afterEach(() => vi.restoreAllMocks());

describe('WhatsNewWindow', () => {
  it('says what the version brings', async () => {
    const asked = answer(due);
    render(<WhatsNewWindow token="t" />);
    expect(await screen.findByText('WHATS_NEW.EXE · 2.0.0')).toBeInTheDocument();
    expect(screen.getByText('This server now runs 2.0.0.')).toBeInTheDocument();
    expect(screen.getByRole('listitem')).toHaveTextContent('Make any game. Yours.');
    expect(screen.getByRole('link', { name: 'CHANGELOG ↗' }).getAttribute('href')).toContain('CHANGELOG.md');
    expect(asked).toHaveBeenCalledWith('/api/update/whats-new', { headers: { Authorization: 'Bearer t' } });
  });

  it.each(['CLOSE', '×'])('%s closes it and tells the server', async (name) => {
    const asked = answer(due);
    render(<WhatsNewWindow token="t" />);
    fireEvent.click(await screen.findByRole('button', { name }));
    expect(screen.queryByText('WHATS_NEW.EXE · 2.0.0')).toBeNull();
    expect(asked).toHaveBeenLastCalledWith('/api/update/whats-new/seen', { method: 'POST', headers: { Authorization: 'Bearer t' } });
  });

  it('points at the changelog where the notes could not be read, with no word of updating', async () => {
    answer({ ...due, read: false, versions: [] });
    render(<WhatsNewWindow token="t" />);
    expect(await screen.findByText("The notes couldn't be read. The changelog has the full list.")).toBeInTheDocument();
  });

  it('shows nothing when it is not due, or the server says no or nothing', async () => {
    for (const reply of [async () => ({ show: false }), async () => ({ error: 'Primary admin only' }), async () => { throw new Error('offline'); }]) {
      const json = vi.fn(reply);
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json } as unknown as Response);
      const { container, unmount } = render(<WhatsNewWindow token="t" />);
      await waitFor(() => expect(json).toHaveBeenCalled());
      await Promise.resolve();
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
  });
});
