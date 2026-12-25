import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mapBridges, type BridgeRow } from '../../utils/bridges';
import { siteOf } from '../../utils/bridgeLook';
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
  const view = render(<BridgeEditor bridge={bridge()} site={null} token="t" photoAndNotes={false} onClose={onClose} onSaved={onSaved} {...over} />);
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

  it('for a player the GM let in it is the words, ★ and !: no looks, photo or notes, and no word on why', async () => {
    const { onSaved } = show({ site: undefined });
    expect(screen.queryByText(/STYLE/)).toBeNull();
    expect(screen.queryByRole('slider')).toBeNull();
    expect(screen.queryByLabelText('GM NOTES')).toBeNull();
    await userEvent.type(screen.getByLabelText('DESCRIPTION'), 'We hid here.');
    await userEvent.click(screen.getByRole('button', { name: 'Critical' }));
    await save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(sent()).toEqual([['PUT /api/overpasses/12', { description: 'We hid here.', isDanger: true, isFavorite: false }]]);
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

  it('opens its battle maps for whoever may change them, without saving or closing', async () => {
    const onBattleMaps = vi.fn();
    const { unmount } = show();
    expect(screen.queryByRole('button', { name: 'BATTLE MAPS' })).toBeNull();
    unmount();
    const { onSaved, onClose } = show({ onBattleMaps });
    await userEvent.click(screen.getByRole('button', { name: 'BATTLE MAPS' }));
    expect(onBattleMaps).toHaveBeenCalledTimes(1);
    expect(sent()).toEqual([]);
    expect([onSaved, onClose].map((f) => f.mock.calls.length)).toEqual([0, 0]);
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

describe('STYLE, TOWER HEIGHT and SIDEWALK in EDIT_BRIDGE', () => {
  const river = { points: [{ x: -26, z: -90 }, { x: 26, z: -90 }, { x: 26, z: 90 }, { x: -26, z: 90 }] };
  const look = { style: 'needle', sky: 50, banks: [6, 54], walk: true };
  const made = JSON.stringify([{ x: -30, z: 0, eased: true, look }, { x: 30, z: 0 }]);
  const block = (z: number, more = {}) => ({ x: 0, y: 0, z, width: 60, height: 8, depth: 8, shape: 'box', ...more });
  const open = (more: Partial<BridgeRow> = {}, locations: ReturnType<typeof block>[] = [], over: Partial<React.ComponentProps<typeof BridgeEditor>> = {}) => {
    const onLook = vi.fn(), it = bridge({ height: 3, width: 6, ramp_length: 24, ...more });
    const site = siteOf(it, { roads: [], locations, waterBodies: [river], overpasses: [it.row] });
    return { onLook, bridge: it, site, ...show({ bridge: it, site, onLook, ...over }) };
  };
  const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
  const on = () => screen.getAllByRole('button', { pressed: true }).map((b) => b.textContent);
  const slider = () => screen.getByRole('slider', { name: 'TOWER HEIGHT' }) as HTMLInputElement;
  const slide = (value: number) => fireEvent.change(slider(), { target: { value } });
  const lastLook = (onLook: ReturnType<typeof vi.fn>) => onLook.mock.calls[onLook.mock.calls.length - 1][0];

  it('starts as the generator made it, and has nothing to show the map', () => {
    const { onLook } = open({ points: made, isFavorite: 0 });
    expect(on()).toEqual(['AUTOMATIC (NEEDLE TOWER)', 'ON']);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(expect.arrayContaining(['NEEDLE TOWER', 'NEON GATES', 'CABLE TOWER', 'ARCHES', 'SUSPENSION', 'PLAIN']));
    expect(screen.getByText('TOWER HEIGHT: 25 · AUTOMATIC')).toBeInTheDocument();
    expect([slider().min, slider().max, slider().value]).toEqual(['9', '63', '25']);
    expect(screen.getByRole('button', { name: 'AUTOMATIC HEIGHT' })).toBeDisabled();
    expect(onLook.mock.calls).toEqual([[null]]);
  });

  it('shows the map each pick at once, and saves them together', async () => {
    const { onLook, onSaved, unmount } = open({ points: made });
    await press('SUSPENSION');
    expect(lastLook(onLook)).toMatchObject({ style: 'suspension', tower_height: null, has_sidewalk: null, stands: expect.stringContaining('banks') });
    slide(18);
    expect(screen.getByText('TOWER HEIGHT: 18')).toBeInTheDocument();
    await press('OFF');
    expect(lastLook(onLook)).toMatchObject({ style: 'suspension', tower_height: 18, has_sidewalk: false });
    expect(sent()).toEqual([]);
    await save();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sent()).toEqual([['PUT /api/overpasses/12', { style: 'suspension', tower_height: 18, has_sidewalk: false, stands: { sky: 0, banks: expect.any(Array), walk: true } }]]);
    // What was not saved is gone from the map with the form.
    unmount();
    expect(lastLook(onLook)).toBeNull();
  });

  it('goes back to automatic one by one', async () => {
    const stands = JSON.stringify({ sky: 0, banks: [6, 54], walk: true });
    const { onLook } = open({ points: made, isFavorite: 0, style: 'arches', stands, tower_height: 30, has_sidewalk: 0 });
    expect(on()).toEqual(['ARCHES', 'OFF']);
    expect(onLook.mock.calls).toEqual([[null]]);
    // As it would be by itself: nothing is kept.
    await press('ON');
    expect(lastLook(onLook)).toMatchObject({ has_sidewalk: null });
    await press('AUTOMATIC HEIGHT');
    expect(screen.getByText('TOWER HEIGHT: 7 · AUTOMATIC')).toBeInTheDocument();
    await press('AUTOMATIC (NEEDLE TOWER)');
    expect(on()).toEqual(['AUTOMATIC (NEEDLE TOWER)', 'ON']);
    await save();
    expect(sent()).toEqual([['PUT /api/overpasses/12', { style: null, stands: null, tower_height: null, has_sidewalk: null }]]);
  });

  it('starts each style at its own height', async () => {
    open({ points: made });
    slide(50);
    await press('NEON GATES');
    expect(screen.getByText(/^TOWER HEIGHT: \d+ · AUTOMATIC$/)).toBeInTheDocument();
    slide(12);
    await press(/^AUTOMATIC \(/);
    expect(screen.getByText('TOWER HEIGHT: 25 · AUTOMATIC')).toBeInTheDocument();
  });

  it('keeps a sidewalk off a highway, and says why', async () => {
    const lanes = JSON.stringify([{ x: -30, z: 0, look: { ...look, walk: false, lanes: 4 } }, { x: 30, z: 0 }]);
    const { onLook, unmount } = open({ points: lanes, height: 9, width: 14.8, ramp_length: 0 });
    expect(on()).toContain('OFF');
    expect(screen.getByRole('button', { name: 'ON' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'ON' })).toHaveAttribute('title', 'A highway has no sidewalk');
    await press('ARCHES');
    expect(lastLook(onLook)).toMatchObject({ style: 'arches', has_sidewalk: null });
    unmount();
    open({ points: made }, [block(8.4)]);
    expect(screen.getByRole('button', { name: 'ON' })).not.toHaveAttribute('title', 'A highway has no sidewalk');
  });

  it('has no towers to set on a plain one', async () => {
    open({ points: made });
    await press('PLAIN');
    expect(screen.getByText('TOWER HEIGHT: NONE')).toBeInTheDocument();
    expect(slider()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'OFF' })).toBeEnabled();
  });

  it('leaves an older one as it was until a style is picked, and gives that back', async () => {
    const { onLook } = open({ isFavorite: 0 });
    expect(on()).toEqual(['AUTOMATIC (AS IT WAS)']);
    expect(slider()).toBeDisabled();
    expect(['ON', 'OFF'].map((name) => (screen.getByRole('button', { name }) as HTMLButtonElement).disabled)).toEqual([true, true]);
    await press('ARCHES');
    await press('OFF');
    slide(20);
    // Its own look has neither a height nor a sidewalk of its own.
    await press('AUTOMATIC (AS IT WAS)');
    expect(lastLook(onLook)).toBeNull();
    await save();
    expect(sent()).toEqual([]);
  });

  it('offers only what fits, and says what is in the way of the rest', async () => {
    open({ points: made }, [block(-11)]);
    expect(screen.getByRole('button', { name: 'NEON GATES' })).toBeDisabled();
    expect(screen.getByText('NEON GATES: A BUILDING IS IN THE WAY')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ARCHES' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'PLAIN' })).toBeEnabled();
  });

  it('has no sidewalk where a building stands, unless it has one already', async () => {
    const { unmount } = open({ points: made, has_sidewalk: 0 }, [block(8.4)]);
    expect(screen.getByRole('button', { name: 'ON' })).toBeDisabled();
    unmount();
    open({ points: made }, [block(8.4)]);
    expect(screen.getByRole('button', { name: 'ON' })).toBeEnabled();
  });

  it('is not saved into something, with what is typed kept', async () => {
    // Room for the legs as they are, but they reach farther out the lower they are.
    const { onSaved } = open({ points: made }, [block(11.6)]);
    expect(screen.queryByRole('status')).toBeNull();
    slide(9);
    expect(screen.getByRole('status')).toHaveTextContent('NEEDLE TOWER: A BUILDING IS IN THE WAY');
    await userEvent.type(screen.getByLabelText('NAME'), ' II');
    await save();
    expect(await screen.findByRole('alert')).toHaveTextContent('NEEDLE TOWER: A BUILDING IS IN THE WAY.');
    expect(sent()).toEqual([]);
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByLabelText('NAME')).toHaveValue('Old Span II');
    slide(25);
    await save();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it('can still be changed when something was built into it before', async () => {
    const { onSaved } = open({ points: made }, [block(8.4)]);
    expect(screen.getByRole('status')).toHaveTextContent('NEEDLE TOWER: A BUILDING IS IN THE WAY');
    slide(30);
    await save();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sent()).toEqual([['PUT /api/overpasses/12', { tower_height: 30 }]]);
  });

  it('is for straight bridges', () => {
    const { onLook } = open({ points: JSON.stringify([{ x: -30, z: 0 }, { x: 0, z: 9 }, { x: 30, z: 0 }]) });
    expect(screen.getByText('STYLES ARE FOR STRAIGHT BRIDGES. THIS ONE BENDS.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'STYLE' })).toBeNull();
    expect(onLook.mock.calls).toEqual([[null]]);
  });
});
