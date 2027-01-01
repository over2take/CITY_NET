import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GameTab } from '../GameTab';
import { gamePage, gameTab, pick, picked, settingRow } from './helpers/gameTab';
import { clearCustomTemplates, registerCustomTemplate } from '../../sheets/customTemplates';

/** The GAME tab in pages (approved mockup docs/mockups/game-tab.html, 2026-12-30): what is on each, and what stays when another is looked at. */

const BARE = 'sys_eeeeeeeeeeeeeeee';
const SYSTEMS = [{ id: 'cyberpunk_red', name: 'Cyberpunk RED' }, { id: 'cities_without_number', name: 'Cities Without Number' }, { id: BARE, name: 'Bare', custom: true, version: 1 }];
let running = 'cyberpunk_red';
let refuse = false;
let sent: { url: string; body: unknown; auth?: string }[] = [];

beforeEach(() => {
  window.localStorage.clear();
  running = 'cyberpunk_red'; refuse = false; sent = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method) sent.push({ url, body: init.body ? JSON.parse(String(init.body)) : null, auth: (init.headers as Record<string, string>)?.Authorization });
    if (init?.method && refuse) return { ok: false, json: async () => ({}) };
    if (url === '/api/sheets/system') return { ok: true, json: async () => ({ system: running, systems: SYSTEMS }) };
    if (url === '/api/sheets/reset-luck') return { ok: true, json: async () => ({ reset: 3 }) };
    if (url === '/api/sheets/cwn-rest') return { ok: true, json: async () => ({ rested: 1 }) };
    if (url === '/api/sheets/grant-edge') return { ok: true, json: async () => ({ granted: true, edge: 4, edge_max: 5 }) };
    return { ok: true, json: async () => (url === '/api/settings' ? [{ key: 'allow_overdraft', value: '1' }] : []) };
  }));
});
afterEach(() => { cleanup(); clearCustomTemplates(); vi.unstubAllGlobals(); });

type Props = React.ComponentProps<typeof GameTab>;
const emit = vi.fn();
const show = (game = 'cyberpunk_red', more: Partial<Props> = {}) => {
  running = game;
  emit.mockClear();
  return render(<GameTab token="tok" mainAdmin game={game} globalSettings={{ game_system: game }} fetchGlobalSettings={vi.fn()} npcs={[]}
    socketOf={() => ({ emit, on: vi.fn(), off: vi.fn() })} {...more} />);
};
const pages = () => gameTab().getAllByRole('tab').map((t) => t.textContent);
const press = (name: string) => userEvent.click(gameTab().getByRole('button', { name }));

describe('the pages', () => {
  it('one at a time, PLAY first, the game at the top of each', async () => {
    show();
    expect(pages()).toEqual(['PLAY', 'RULES', 'MONEY', 'TABLE']);
    const holds: [Parameters<typeof gamePage>[0], string][] = [['PLAY', 'PAY_PLAYERS'], ['RULES', 'HOUSE RULES'], ['MONEY', 'CURRENCY_ICON'], ['TABLE', 'PURGE_CHAT_HISTORY']];
    for (const [page] of holds) {
      await gamePage(page);
      expect(gameTab().getByRole('tab', { name: page, selected: true })).toBeTruthy();
      expect(await gameTab().findByRole('group', { name: 'GAME SYSTEM' })).toHaveTextContent('CYBERPUNK RED');
      const seen = holds.filter(([, what]) => gameTab().queryByRole('button', { name: what }) ?? gameTab().queryByRole('group', { name: what })).map(([name]) => name);
      expect(seen, page).toEqual([page]);
    }
  });

  it('have SYSTEM BUILDER over them, on every one, for the main admin alone', async () => {
    const onOpenSystems = vi.fn();
    show('cyberpunk_red', { onOpenSystems });
    for (const [i, page] of (['PLAY', 'RULES', 'MONEY', 'TABLE'] as const).entries()) {
      await gamePage(page);
      const builder = gameTab().getByRole('button', { name: 'SYSTEM BUILDER' });
      expect(builder.compareDocumentPosition(gameTab().getByRole('tablist', { name: 'GAME' }))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      await press('SYSTEM BUILDER');
      expect(onOpenSystems).toHaveBeenCalledTimes(i + 1);
    }
    cleanup();
    show();
    expect(gameTab().queryByRole('button', { name: 'SYSTEM BUILDER' })).toBeNull();
  });

  it('opens on the one left open, PLAY in a game that hasn\'t that one', async () => {
    show();
    await gamePage('MONEY');
    cleanup();
    show();
    expect(gameTab().getByRole('tab', { selected: true })).toHaveTextContent('MONEY');
    cleanup();
    registerCustomTemplate({ id: BARE, name: 'Bare', parts: { bank: { on: false }, shops: { on: false }, give_items: { on: false } }, derived: [], sheet: { sections: [] }, words: {} } as never);
    show(BARE);
    expect(pages()).toEqual(['PLAY', 'RULES', 'TABLE']);
    expect(gameTab().getByRole('tab', { selected: true })).toHaveTextContent('PLAY');
  });

  it('keep house rules ticked and not applied yet while another is looked at', async () => {
    show();
    await gamePage('RULES');
    await press('HOUSE RULES');
    await waitFor(() => expect(gameTab().getByRole('button', { name: 'HOUSE RULES' })).toHaveTextContent('1 OF 5 ON'));
    await pick(settingRow('INITIATIVE FOLLOWS BUILDING'), 'ON');
    await gamePage('TABLE');
    await gamePage('RULES');
    expect(picked(settingRow('INITIATIVE FOLLOWS BUILDING'))).toBe('ON');
    expect(gameTab().getByRole('button', { name: 'HOUSE RULES' })).toHaveTextContent('UNSAVED CHANGES');
    await press('APPLY');
    await waitFor(() => expect(gameTab().getByRole('button', { name: 'HOUSE RULES' })).toHaveTextContent('2 OF 5 ON'));
    // Another one switched at once: the count is still what the table has.
    await pick(settingRow('EXPLODING INITIATIVE DIE'), 'ON');
    expect(gameTab().getByText('HOUSE RULES APPLIED')).toBeTruthy();
    expect(gameTab().getByRole('button', { name: 'HOUSE RULES' })).toHaveTextContent('2 OF 5 ON');
  });
});

describe('PLAY', () => {
  it('has only what this browser\'s GM may open', async () => {
    const onOpenNpcLibrary = vi.fn();
    show('cyberpunk_red', { onOpenNpcLibrary });
    await press('NPC_LIBRARY');
    expect(onOpenNpcLibrary).toHaveBeenCalledTimes(1);
    cleanup();
    window.localStorage.clear();
    show();
    expect(gameTab().queryByRole('button', { name: 'NPC_LIBRARY' })).toBeNull();
  });

  it('says what came of a button that does something for everyone', async () => {
    show();
    await press('RESET_ALL_LUCK');
    expect(await gameTab().findByText('LUCK RESET — 3 SHEETS')).toHaveAttribute('role', 'status');
    expect(sent.at(-1)).toMatchObject({ url: '/api/sheets/reset-luck', auth: 'Bearer tok' });
    await gamePage('TABLE');
    expect(gameTab().queryByText('LUCK RESET — 3 SHEETS')).toBeNull();
    cleanup();
    window.localStorage.clear();
    show('cities_without_number');
    expect(gameTab().queryByRole('button', { name: 'RESET_ALL_LUCK' })).toBeNull();
    await press('LONG_REST (STRAIN −1)');
    expect(await gameTab().findByText('LONG REST — 1 SHEET RECOVERED 1 STRAIN')).toBeTruthy();
  });

  it('gives Edge to a player picked from those here, never to the GM or an NPC', async () => {
    show('shadowrun_6e', { activeUsers: [{ userName: 'kes' }, { userName: 'boss', isAdmin: true }, { userName: 'ganger', isNPC: true }] });
    const who = gameTab().getByRole('combobox', { name: 'Player to give Edge' });
    expect(within(who).getAllByRole('option').map((o) => o.textContent)).toEqual(['— PLAYER —', 'KES']);
    expect(gameTab().getByRole('button', { name: 'GIVE 1 EDGE' })).toBeDisabled();
    await userEvent.selectOptions(who, 'kes');
    await press('GIVE 1 EDGE');
    expect(await gameTab().findByText('KES → EDGE 4/5')).toBeTruthy();
    expect(sent.at(-1)).toMatchObject({ url: '/api/sheets/grant-edge', body: { username: 'kes' } });
  });
});

describe('MONEY', () => {
  it('keeps what shops pay back once the box is left, a blank one the usual rate', async () => {
    const again = vi.fn();
    show('cyberpunk_red', { fetchGlobalSettings: again });
    await gamePage('MONEY');
    const box = () => gameTab().getByRole('spinbutton', { name: 'Shop buy-back percentage' });
    const kept = box().getAttribute('value');
    await userEvent.clear(box());
    await userEvent.type(box(), '60');
    expect(sent).toEqual([]);
    await userEvent.tab();
    await waitFor(() => expect(sent).toEqual([{ url: '/api/settings', body: { key: 'shop_buyback_pct', value: '60' }, auth: 'Bearer tok' }]));
    await waitFor(() => expect(again).toHaveBeenCalledTimes(1));
    await userEvent.clear(box());
    await userEvent.tab();
    await waitFor(() => expect(sent.at(-1)?.body).toEqual({ key: 'shop_buyback_pct', value: kept }));
  });
});

describe('TABLE\'s HISTORY', () => {
  it('clears nothing till it is confirmed', async () => {
    show();
    await gamePage('TABLE');
    await press('PURGE_CHAT_HISTORY');
    expect(screen.getByText('CLEAR ALL CHAT HISTORY?')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'CANCEL' }));
    expect(screen.queryByText('CLEAR ALL CHAT HISTORY?')).toBeNull();
    expect(sent).toEqual([]);
    await press('PURGE_CHAT_HISTORY');
    await userEvent.click(screen.getByRole('button', { name: 'CONFIRM' }));
    expect(await gameTab().findByText('CHAT HISTORY CLEARED')).toBeTruthy();
    expect(sent).toEqual([{ url: '/api/chat/purge', body: null, auth: 'Bearer tok' }]);
    expect(emit).not.toHaveBeenCalled();
  });

  it('clears the rolls over the live connection, and says when there is none', async () => {
    show();
    await gamePage('TABLE');
    await press('PURGE_ROLL_HISTORY');
    expect(screen.getByText('CLEAR ALL DICE ROLL HISTORY?')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'CONFIRM' }));
    expect(emit).toHaveBeenCalledWith('purgeDiceHistory', { token: 'tok' });
    expect(gameTab().getByText('DICE ROLL HISTORY CLEARED')).toBeTruthy();
    expect(sent).toEqual([]);
    cleanup();
    show('cyberpunk_red', { socketOf: () => null });
    await press('PURGE_ROLL_HISTORY');
    await userEvent.click(screen.getByRole('button', { name: 'CONFIRM' }));
    expect(gameTab().getByText('NOT CONNECTED')).toBeTruthy();
  });

  it('says so when the server refuses', async () => {
    refuse = true;
    show();
    await gamePage('TABLE');
    await press('PURGE_CHAT_HISTORY');
    await userEvent.click(screen.getByRole('button', { name: 'CONFIRM' }));
    expect(await gameTab().findByText('CHAT NOT CLEARED')).toBeTruthy();
  });
});
