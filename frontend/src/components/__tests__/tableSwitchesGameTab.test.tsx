import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../../utils/locationHelpers', () => ({
  isUserDefinedName: (name: string) => !!name && name.trim() !== '',
  getStructLabel: (loc: { id: number }) => `STRUCT_${loc.id}`,
}));

import { AdminPanel } from '../AdminPanel';
import { registerCustomTemplate, clearCustomTemplates } from '../../sheets/customTemplates';
import { gameTab, openHouseRules, pick, picked, settingRow } from './helpers/gameTab';

/**
 * The GAME tab's SHOW ENCUMBRANCE, BAND CONDITIONS and APPLY CONDITION MODIFIERS (8a6b; approved mockup
 * docs/mockups/carrying-on-sheet.html, the user: "yes to all"): with the other house rules, all on to start, each only where
 * the system has what it switches; switched off and APPLY, written to the table's settings.
 */

const PACKS = 'sys_bbbbbbbbbbbbbbbb';
const packs = (switches: object | undefined) => registerCustomTemplate({ id: PACKS, name: 'Packs', parts: {}, derived: [], sheet: { sections: [] }, words: {}, ...(switches ? { switches } : {}) } as never);

let settings: { key: string; value: string }[];
let posted: { key: string; value: string; auth: string | null }[];

beforeEach(() => {
  clearCustomTemplates();
  settings = [];
  posted = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('/api/sheets/system')) return { ok: true, json: async () => ({ system: PACKS, systems: [{ id: PACKS, name: 'Packs', custom: true, version: 1 }] }) };
    if (u === '/api/settings' && init?.method === 'POST') {
      posted.push({ ...JSON.parse(String(init.body)), auth: (init.headers as Record<string, string>)?.Authorization ?? null });
      return { ok: true, json: async () => ({}) };
    }
    if (u === '/api/settings') return { ok: true, json: async () => settings };
    return { ok: true, json: async () => [] };
  }));
});
afterEach(() => { cleanup(); clearCustomTemplates(); vi.unstubAllGlobals(); });

const openRules = async () => {
  const props = {
    socketRef: { current: { emit: vi.fn(), on: vi.fn(), off: vi.fn() } }, token: 'admintoken', onLogout: vi.fn(),
    refreshLocations: vi.fn(), refreshRoads: vi.fn(), locations: [], roads: [], editData: {}, setEditData: vi.fn(),
    editId: null, setEditId: vi.fn(), view: 'list', setView: vi.fn(), pendingRequests: [], setPendingRequests: vi.fn(),
    selectedIds: [], setSelectedIds: vi.fn(), districts: [], fetchDistricts: vi.fn(), districtConfig: {}, setDistrictConfig: vi.fn(),
    fetchGlobalSettings: vi.fn(), activeUsers: [], globalSettings: { game_system: PACKS }, gameSystem: PACKS,
  };
  render(<AdminPanel {...(props as never)} />);
  await openHouseRules();
  await screen.findByText(/FOLLOWS BUILDING/);
};
const row = (name: string) => gameTab().queryByRole('group', { name });
const help = (name: string) => within(settingRow(name)).getByRole('note').getAttribute('aria-label');

describe('the GAME tab\'s encumbrance and condition switches', () => {
  it('all three where the system has all three, on to start, with what each means', async () => {
    packs({ encumbrance: true, band_conditions: true, applied_conditions: true });
    await openRules();
    for (const name of ['SHOW ENCUMBRANCE', 'BAND CONDITIONS', 'APPLY CONDITION MODIFIERS']) {
      expect(picked(await gameTab().findByRole('group', { name })), name).toBe('ON');
    }
    expect(help('SHOW ENCUMBRANCE')).toMatch(/^CARRYING at the top of GEAR/);
  });

  it('only those the system has anything for; none for a system without', async () => {
    packs({ encumbrance: true, band_conditions: false, applied_conditions: false });
    await openRules();
    expect(await gameTab().findByRole('group', { name: 'SHOW ENCUMBRANCE' })).toBeTruthy();
    expect(row('BAND CONDITIONS')).toBeNull();
    expect(row('APPLY CONDITION MODIFIERS')).toBeNull();
    cleanup();
    packs(undefined);
    await openRules();
    expect(row('SHOW ENCUMBRANCE')).toBeNull();
  });

  it('as the table has them: one switched off shows off', async () => {
    settings = [{ key: 'band_conditions', value: '0' }];
    packs({ encumbrance: true, band_conditions: true, applied_conditions: false });
    await openRules();
    await gameTab().findByRole('group', { name: 'BAND CONDITIONS' });
    await vi.waitFor(() => expect(picked(settingRow('BAND CONDITIONS'))).toBe('OFF'));
    expect(picked(settingRow('SHOW ENCUMBRANCE'))).toBe('ON');
  });

  it('switched off and APPLY: written to the settings as the GM, the others kept on', async () => {
    packs({ encumbrance: true, band_conditions: true, applied_conditions: true });
    await openRules();
    await pick(await gameTab().findByRole('group', { name: 'SHOW ENCUMBRANCE' }), 'OFF');
    await userEvent.click(gameTab().getByRole('button', { name: 'APPLY' }));
    await screen.findByText('HOUSE RULES APPLIED');
    const mine = posted.filter((p) => ['show_encumbrance', 'band_conditions', 'apply_condition_modifiers'].includes(p.key));
    expect(mine).toEqual([
      { key: 'show_encumbrance', value: '0', auth: 'Bearer admintoken' },
      { key: 'band_conditions', value: '1', auth: 'Bearer admintoken' },
      { key: 'apply_condition_modifiers', value: '1', auth: 'Bearer admintoken' },
    ]);
  });

  it('CONDITION TURN EFFECTS (8a9c): where a condition has an EACH TURN, on to start; switched off and APPLY, written', async () => {
    packs({ encumbrance: false, band_conditions: false, applied_conditions: false, turn_effects: true });
    await openRules();
    const turns = await gameTab().findByRole('group', { name: 'CONDITION TURN EFFECTS' });
    expect(picked(turns)).toBe('ON');
    expect(help('CONDITION TURN EFFECTS')).toMatch(/rolled on NEXT and BEGIN/);
    await pick(turns, 'OFF');
    await userEvent.click(gameTab().getByRole('button', { name: 'APPLY' }));
    await screen.findByText('HOUSE RULES APPLIED');
    expect(posted.filter((p) => p.key === 'condition_turn_effects')).toEqual([{ key: 'condition_turn_effects', value: '0', auth: 'Bearer admintoken' }]);
    cleanup();
    packs({ encumbrance: true, band_conditions: false, applied_conditions: false, turn_effects: false });
    await openRules();
    await gameTab().findByRole('group', { name: 'SHOW ENCUMBRANCE' });
    expect(row('CONDITION TURN EFFECTS')).toBeNull();
  });

  it('PLAYERS CHANGE GEAR (G6b): where the system makes its own item types, on to start; switched off and APPLY, written', async () => {
    packs({ encumbrance: false, band_conditions: false, applied_conditions: false, gear: true });
    await openRules();
    const gear = await gameTab().findByRole('group', { name: 'PLAYERS CHANGE GEAR' });
    expect(picked(gear)).toBe('ON');
    expect(help('PLAYERS CHANGE GEAR')).toMatch(/Off: only the GM changes them/);
    await pick(gear, 'OFF');
    await userEvent.click(gameTab().getByRole('button', { name: 'APPLY' }));
    await screen.findByText('HOUSE RULES APPLIED');
    expect(posted.filter((p) => p.key === 'players_change_gear')).toEqual([{ key: 'players_change_gear', value: '0', auth: 'Bearer admintoken' }]);
    cleanup();
    packs({ encumbrance: true, band_conditions: false, applied_conditions: false, gear: false });
    await openRules();
    await gameTab().findByRole('group', { name: 'SHOW ENCUMBRANCE' });
    expect(row('PLAYERS CHANGE GEAR')).toBeNull();
  });
});
