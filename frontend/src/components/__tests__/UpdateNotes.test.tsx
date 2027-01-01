import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { UpdateNotes } from '../UpdateNotes';

// WHAT'S NEW where an update is offered: the lines of each version, and never a reason not to update.

const answer = (body: unknown, ok = true) => vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok, json: async () => body } as Response);
const line = (lead: string, text: string) => ({ lead, text });
afterEach(() => vi.restoreAllMocks());

describe('UpdateNotes', () => {
  it('asks about the version on offer and shows its lines, the start of each in bold', async () => {
    const asked = answer({ read: true, versions: [{ version: '2.0.0', lines: [line('Make any game.', 'Yours.'), line('', 'Plain.')] }] });
    render(<UpdateNotes token="t" latest="2.0.0" />);
    expect(screen.getByRole('status')).toHaveTextContent('READING THE NOTES...');
    const box = await screen.findByRole('group', { name: 'Update notes' });
    expect(within(box).getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Make any game. Yours.', 'Plain.']);
    expect(within(box).getByText('Make any game.').tagName).toBe('B');
    // True black, whatever the theme.
    expect(box).toHaveStyle({ background: '#000' });
    // One version: the notice says which already.
    expect(within(box).queryByText('2.0.0')).toBeNull();
    expect(asked).toHaveBeenCalledWith('/api/update/notes?to=2.0.0', { headers: { Authorization: 'Bearer t' } });
  });

  it('names each version when there are several', async () => {
    answer({ read: true, versions: [{ version: '2.1.0', lines: [line('', 'a')] }, { version: '2.0.0', lines: [line('', 'b')] }] });
    render(<UpdateNotes token="t" latest="2.1.0" />);
    expect(await screen.findByText('2.1.0')).toBeInTheDocument();
    expect(screen.getByText('2.0.0')).toBeInTheDocument();
  });

  it('shows markup in a line as the words it is', async () => {
    answer({ read: true, versions: [{ version: '2.0.0', lines: [line('', '<img src=x> hi')] }] });
    const { container } = render(<UpdateNotes token="t" latest="2.0.0" />);
    expect(await screen.findByText('<img src=x> hi')).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
  });

  it('says when there are none, and when they could not be read, and that updating still works', async () => {
    answer({ read: true, versions: [] });
    const { unmount } = render(<UpdateNotes token="t" latest="2.0.0" />);
    expect(await screen.findByText('No notes for this one.')).toBeInTheDocument();
    unmount();
    const unread = "The notes couldn't be read. You can still update.";
    answer({ read: false, versions: [] });
    const second = render(<UpdateNotes token="t" latest="2.0.0" />);
    expect(await screen.findByText(unread)).toBeInTheDocument();
    second.unmount();
    answer({ error: 'no' }, false);
    const third = render(<UpdateNotes token="t" latest="2.0.0" />);
    expect(await screen.findByText(unread)).toBeInTheDocument();
    third.unmount();
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    render(<UpdateNotes token="t" latest="2.0.0" />);
    expect(await screen.findByText(unread)).toBeInTheDocument();
  });
});
