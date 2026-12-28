import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { DirectorState } from '../../types';
import { mapBridges, type BridgeRow } from '../../utils/bridges';
import { BridgeWindow } from '../BridgeWindow';
import { resetRender3dCheck } from '../BuildingPreview';
import { StreamerOverlay } from '../StreamerOverlay';

// A bridge's window (2026-12-24): what a building's has, read from the bridge, and the GM's notes for the main admin alone.

const river = [{ points: [{ x: -9, z: -90 }, { x: 9, z: -90 }, { x: 9, z: 90 }, { x: -9, z: 90 }], points_json: '' }];
river[0].points_json = JSON.stringify(river[0].points);
const look = { style: 'needle', sky: 60, banks: [4, 56], walk: true };
const bridge = (more: Partial<BridgeRow> = {}, first: object = { eased: true, look }) => mapBridges([{
  id: 12, points: JSON.stringify([{ x: -30, z: 0, ...first }, { x: 30, z: 0 }]), height: 5, width: 8, ramp_length: 12, pillar_spacing: 12, ...more,
}], river)[0];
const known = bridge({ name: 'Rustwater Span', description: 'Half its lamps are out.', npcs: 'A toll gang' });

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  resetRender3dCheck();
  fetchMock = vi.fn(async (_url: string, init?: RequestInit) => ({ ok: true, json: async () => ({ notes: init?.body ? JSON.parse(String(init.body)).notes : 'It is mined.' }) }));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const show = (over: Partial<React.ComponentProps<typeof BridgeWindow>> = {}) => render(
  <BridgeWindow bridge={known} feetPerSquare={5} gameSystem="cyberpunk_red" pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} onPing={vi.fn()}
    isPrimaryAdmin={false} token="" {...over} />,
);
const panel = () => screen.getByRole('tabpanel');
const buttons = () => screen.getAllByRole('button').map((b) => b.textContent).filter((t) => t && t !== '×');

describe('what everyone reads', () => {
  it('is named after the bridge, with what it is, what is said about it, and who is there', async () => {
    show();
    expect(screen.getByText('BRIDGE.EXE · Rustwater Span')).toBeInTheDocument();
    expect(screen.getByText(/^NEEDLE TOWER · 300\.0 FT LONG · [\d.]+ FT HIGH$/)).toBeInTheDocument();
    expect(panel()).toHaveTextContent('Half its lamps are out.');
    await userEvent.click(screen.getByRole('tab', { name: "WHO'S HERE" }));
    expect(screen.getByText('WHO IS HERE')).toBeInTheDocument();
    expect(panel()).toHaveTextContent('A toll gang');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('says so where nothing is known, and an older bridge has no towers to measure', async () => {
    show({ bridge: bridge({}, {}), feetPerSquare: 10 });
    expect(screen.getByText('BRIDGE.EXE · BRIDGE 1')).toBeInTheDocument();
    expect(screen.getByText('BRIDGE · 600.0 FT LONG')).toBeInTheDocument();
    expect(panel()).toHaveTextContent('NO_DATA');
    await userEvent.click(screen.getByRole('tab', { name: "WHO'S HERE" }));
    expect(panel()).toHaveTextContent('UNKNOWN');
  });

  it('shows its photo, or the badge where the machine cannot draw it', () => {
    const { unmount } = show({ bridge: bridge({ name: 'Span', photo_url: '/uploads/building_photos/a.png' }) });
    expect(screen.getByRole('img', { name: 'Span photo' })).toHaveAttribute('src', '/uploads/building_photos/a.png');
    unmount();
    show();
    expect(screen.getByTestId('bridge-preview')).toHaveAttribute('data-kind', 'icon');
  });
});

describe('what it can do', () => {
  it('a player can ping it, and only the GM can point the stream at it', async () => {
    const [onPing, onBroadcast] = [vi.fn(), vi.fn()];
    const { unmount } = show({ onPing });
    expect(buttons()).toEqual(['BROADCAST PING']);
    unmount();
    show({ onPing, onBroadcast, token: 't' });
    expect(buttons()).toEqual(['BROADCAST PING', 'BROADCAST_THIS']);
    await userEvent.click(screen.getByRole('button', { name: 'BROADCAST PING' }));
    expect([onPing.mock.calls.length, onBroadcast.mock.calls.length]).toEqual([1, 0]);
    await userEvent.click(screen.getByRole('button', { name: 'BROADCAST_THIS' }));
    expect(onBroadcast).toHaveBeenCalledTimes(1);
  });

  it('anyone can go onto its battle maps, when it has some', async () => {
    const onEnterBattleMap = vi.fn();
    show({ onEnterBattleMap });
    expect(buttons()).toEqual(['ENTER BATTLE MAP', 'BROADCAST PING']);
    await userEvent.click(screen.getByRole('button', { name: 'ENTER BATTLE MAP' }));
    expect(onEnterBattleMap).toHaveBeenCalledTimes(1);
  });

  it('whoever may ask the GM to let them write about it, can', async () => {
    const onRequestEdit = vi.fn();
    show({ onRequestEdit });
    expect(buttons()).toEqual(['BROADCAST PING', 'REQUEST_EDITING_RIGHTS']);
    await userEvent.click(screen.getByRole('button', { name: 'REQUEST_EDITING_RIGHTS' }));
    expect(onRequestEdit).toHaveBeenCalledTimes(1);
  });

  it("the GM's notes are the main admin's, read and saved as this bridge's own", async () => {
    const { unmount } = show({ token: 't' });
    expect(screen.queryByRole('tab', { name: 'GM NOTES' })).toBeNull();
    unmount();
    show({ token: 't', isPrimaryAdmin: true });
    await userEvent.click(screen.getByRole('tab', { name: 'GM NOTES' }));
    expect(await screen.findByText('It is mined.')).toBeInTheDocument();
    expect(screen.getByText('GM ONLY · PLAYERS NEVER SEE THIS')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'EDIT NOTES' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'GM notes' }), ' Badly.');
    await userEvent.click(screen.getByRole('button', { name: 'SAVE' }));
    expect(await screen.findByText('It is mined. Badly.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/overpasses/12/gm-notes', '/api/overpasses/12/gm-notes']);
  });
});

it('the stream has a card for the one the GM picked, as for a building', () => {
  const card = (props: object) => render(<StreamerOverlay socket={null} directorState={{ letterbox: false } as DirectorState} selectedLocation={null} {...props} />);
  const { container, unmount } = card({ bridge: known });
  expect(screen.getByText('Rustwater Span')).toBeInTheDocument();
  expect(container.textContent).toContain("DESCRIPTION: Half its lamps are out.WHO'S HERE: A toll gang");
  unmount();
  const none = card({});
  expect(none.container.textContent).not.toContain('DESCRIPTION');
  none.unmount();
  expect(card({ selectedLocation: { id: 1, name: 'Vault', shape: 'box', npcs: 'Vic' } }).container.textContent).toContain('RESIDENTS: Vic');
});
