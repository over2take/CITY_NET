import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BattleMapManager } from '../BattleMapManager';
import { battlePlaceOf } from '../utils/battlePlaces';

// BATTLE MAPS (2026-12-24): the same for a building and for a bridge, each of them at its own address.

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => ({
    ok: true, json: async () => (init?.method ? {} : url.endsWith('/images') ? [{ filename: 'pier.png', url: '/uploads/battle_maps/pier.png' }] : [{ id: 31, designation: 'Lobby' }]),
  }));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const asked = () => fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${url}`);

describe.each([['a building', 4, '/api/locations/4/battle_maps'], ['a bridge', battlePlaceOf(4), '/api/overpasses/4/battle_maps']])('the battle maps of %s', (_, place, at) => {
  it('are listed, uploaded, picked from the server and deleted there', async () => {
    const onMapsChanged = vi.fn();
    const { container } = render(<BattleMapManager place={place} token="t" onClose={vi.fn()} onMapsChanged={onMapsChanged} />);
    expect(await screen.findByText('[Lobby]')).toBeInTheDocument();
    expect(asked()).toEqual([`GET ${at}`]);

    fetchMock.mockClear();
    await userEvent.upload(container.querySelector<HTMLInputElement>('input[type=file]')!, new File(['x'], 'deck.png', { type: 'image/png' }));
    await press('UPLOAD MAP');
    await waitFor(() => expect(asked()).toEqual([`POST ${at}`, `GET ${at}`]));
    expect(fetchMock.mock.calls[0][1].body.get('designation')).toBe('Level 1');

    fetchMock.mockClear();
    await press('SELECT EXISTING');
    await userEvent.click(await screen.findByAltText('pier.png'));
    await press('PH');
    await press('USE THIS IMAGE');
    await waitFor(() => expect(asked()).toEqual(['GET /api/battle_maps/images', `POST ${at}/use-existing`, `GET ${at}`]));
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ designation: 'Penthouse', imageUrl: '/uploads/battle_maps/pier.png' });

    fetchMock.mockClear();
    await press('DELETE');
    await press('CONFIRM');
    await waitFor(() => expect(asked()).toEqual([`DELETE ${at}/31`, `GET ${at}`]));
    expect(onMapsChanged).toHaveBeenCalledTimes(3);
  });
});
