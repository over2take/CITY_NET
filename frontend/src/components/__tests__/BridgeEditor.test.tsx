import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mapBridges, type BridgeRow } from '../../utils/bridges';
import { BridgeEditor } from '../BridgeEditor';

// The GM's form for a bridge (2026-12-24): one save, which sends only what was changed, and nothing typed is lost to a failure.

const bridge = (more: Partial<BridgeRow> = {}) => mapBridges([{
  id: 12, points: JSON.stringify([{ x: -30, z: 0 }, { x: 30, z: 0 }]), height: 5, width: 8, ramp_length: 12, pillar_spacing: 12, isDanger: 0, isFavorite: 1, name: 'Old Span', ...more,
}], [])[0];

let fails: string[] = [];
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fails = [];
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (fails.some((f) => `${init?.method ?? 'GET'} ${url}`.endsWith(f))) return { ok: false, json: async () => ({ error: 'The server said no.' }) };
    return { ok: true, json: async () => (url.endsWith('gm-notes') ? { notes: init?.body ? JSON.parse(String(init.body)).notes : 'Mined.' } : { photo_url: '/new.png' }) };
  });
  vi.stubGlobal('fetch', fetchMock);
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => vi.unstubAllGlobals());

const show = (over: Partial<React.ComponentProps<typeof BridgeEditor>> = {}) => {
  const [onClose, onSaved] = [vi.fn(), vi.fn()];
  const view = render(<BridgeEditor bridge={bridge()} token="t" photoAndNotes={false} onClose={onClose} onSaved={onSaved} {...over} />);
  return { onClose, onSaved, ...view };
};
/** What was sent to change something: the method and address, and the words. */
const sent = () => fetchMock.mock.calls.filter(([, i]) => i?.method).map(([url, i]) => [`${i.method} ${url}`, typeof i.body === 'string' ? JSON.parse(i.body) : undefined]);
const save = () => userEvent.click(screen.getByRole('button', { name: 'UPDATE_BRIDGE' }));

describe('EDIT_BRIDGE', () => {
  it('starts with what the bridge has, and sends only what was changed', async () => {
    const { onSaved } = show();
    expect(screen.getByLabelText('NAME')).toHaveValue('Old Span');
    await userEvent.type(screen.getByLabelText('DESCRIPTION'), 'Leaks.');
    await userEvent.type(screen.getByLabelText("WHO'S HERE"), 'Nobody');
    await save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(sent()).toEqual([['PUT /api/overpasses/12', { description: 'Leaks.', npcs: 'Nobody' }]]);
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer t');
  });

  it('can take a name away, and says what the bridge is called without one', async () => {
    const { unmount } = show();
    await userEvent.clear(screen.getByLabelText('NAME'));
    await save();
    expect(sent()).toEqual([['PUT /api/overpasses/12', { name: '' }]]);
    unmount();
    show({ bridge: bridge({ name: null }) });
    expect(screen.getByLabelText('NAME')).toHaveAttribute('placeholder', 'BRIDGE 1');
    expect(screen.getByLabelText('NAME')).toHaveAttribute('maxlength', '80');
  });

  it('sends nothing when nothing was changed', async () => {
    const { onSaved } = show();
    await save();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sent()).toEqual([]);
  });

  it('has a star or a danger mark, never both', async () => {
    show();
    const pressed = () => ['Priority', 'Critical'].map((name) => screen.getByRole('button', { name }).getAttribute('aria-pressed'));
    expect(pressed()).toEqual(['true', 'false']);
    await userEvent.click(screen.getByRole('button', { name: 'Critical' }));
    expect(pressed()).toEqual(['false', 'true']);
    await save();
    expect(sent()).toEqual([['PUT /api/overpasses/12', { isFavorite: false, isDanger: true }]]);
    await userEvent.click(screen.getByRole('button', { name: 'Priority' }));
    expect(pressed()).toEqual(['true', 'false']);
    await userEvent.click(screen.getByRole('button', { name: 'Priority' }));
    expect(pressed()).toEqual(['false', 'false']);
  });

  it("saves the photo and the GM's notes with the rest, for the main admin alone", async () => {
    const { unmount } = show();
    expect(screen.queryByText('BRIDGE PHOTO')).toBeNull();
    expect(screen.queryByLabelText('GM NOTES')).toBeNull();
    unmount();
    const { onSaved } = show({ photoAndNotes: true });
    await waitFor(() => expect(screen.getByLabelText('GM NOTES')).toHaveValue('Mined.'));
    await userEvent.type(screen.getByLabelText('GM NOTES'), ' Badly.');
    expect(screen.getByText('Saves when you press UPDATE_BRIDGE.')).toBeInTheDocument();
    await userEvent.upload(screen.getByLabelText('Bridge photo file'), new File(['x'], 'a.png', { type: 'image/png' }));
    expect(screen.getByText('Uploads when you press UPDATE_BRIDGE.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Bridge photo' })).toHaveAttribute('src', 'blob:preview');
    await save();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sent()).toEqual([['POST /api/overpasses/12/photo', undefined], ['PUT /api/overpasses/12/gm-notes', { notes: 'Mined. Badly.' }]]);
  });

  it('marks its photo to go, and takes it away with the save', async () => {
    const { onSaved } = show({ photoAndNotes: true, bridge: bridge({ photo_url: '/old.png' }) });
    expect(screen.getByText('Everyone sees it in the bridge window, in place of the 3D view.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'REMOVE' }));
    expect(screen.getByText('Removed when you press UPDATE_BRIDGE.')).toBeInTheDocument();
    await save();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sent()).toEqual([['DELETE /api/overpasses/12/photo', undefined]]);
  });

  it.each([['PUT /api/overpasses/12', 1], ['PUT /api/overpasses/12/gm-notes', 2]])('stays open with everything typed when %s fails', async (what, calls) => {
    fails = [what];
    const { onSaved } = show({ photoAndNotes: true });
    await waitFor(() => expect(screen.getByLabelText('GM NOTES')).toBeEnabled());
    await userEvent.type(screen.getByLabelText('NAME'), ' II');
    await userEvent.type(screen.getByLabelText('GM NOTES'), '!');
    await save();
    expect(await screen.findByRole('alert')).toHaveTextContent('The server said no.');
    // The notes wait for the bridge itself.
    expect(sent()).toHaveLength(calls);
    expect(onSaved).not.toHaveBeenCalled();
    expect([screen.getByLabelText('NAME'), screen.getByLabelText('GM NOTES')].map((f) => (f as HTMLInputElement).value)).toEqual(['Old Span II', 'Mined.!']);
    fails = [];
    await save();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says so when the server cannot be reached', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    const { onSaved } = show();
    await userEvent.type(screen.getByLabelText('NAME'), '!');
    await save();
    expect(await screen.findByRole('alert')).toHaveTextContent('The bridge was not saved.');
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'UPDATE_BRIDGE' })).toBeEnabled();
  });

  it('closes by CANCEL or X without saving', async () => {
    const { onClose, onSaved } = show();
    await userEvent.type(screen.getByLabelText('NAME'), '!');
    await userEvent.click(screen.getByRole('button', { name: 'CANCEL' }));
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect([onSaved.mock.calls.length, sent().length]).toEqual([0, 0]);
  });
});
