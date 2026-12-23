import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, fireEvent, act } from '@testing-library/react';
import { ControlledNpcSheetWindow } from '../ControlledNpcSheetWindow';
import { registerCustomTemplate, clearCustomTemplates } from '../../sheets/customTemplates';

vi.mock('../DraggableWindow', () => ({ DraggableWindow: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

/**
 * An NPC the GM gave a player, played and not changed (the user, 2026-12-15): FIRE, WEAR, PREPARE, CAST, its pools and its uses act on
 * the NPC's sheet, its numbers worked out on it; nothing picked, typed, added, removed or installed.
 */

const GAME = 'sys_eeeeeeeeeeeeeeee';
const line = (name: string, type: string) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type });
const NPC = { id: 7, username: 'gm', system: GAME, portrait_url: null, is_npc: 1, data: { name: 'Ogre Mage',
  inventory: JSON.stringify([line('Bow', 'weapons'), line('Spark', 'spells'), line('Gale', 'spells'), line('Eye', 'weapons')]),
  _worked: {
    picks: [{ list: 'classes', option: 'mage', level: 3 }], levels: {}, from: {}, uses: { focus: { max: 2, spent: 0 } }, unmet: [],
    items: [{ id: 'bow', needs: 'attuned' }, { id: 'spark', needs: 'carried', spell: true, ready: true, working: true }, { id: 'gale', needs: 'prepared', spell: true }, { id: 'eye', needs: 'cyber' }],
    slots: [{ id: 'attuned', count: 1, used: 0 }, { id: 'prepared', count: 2, used: 0 }], installs: [{ id: 'cyber', used: 0, value: 5, limit: 10 }],
    pools: [{ feature: 'focus', name: 'Slots', shape: 'level', refill: { rests: [], how: 'all' }, levels: [{ level: 1, max: 2, spent: 1 }] }],
  } } };

beforeEach(() => {
  clearCustomTemplates();
  registerCustomTemplate({
    id: GAME, name: 'Peopled', parts: {}, derived: [], words: {},
    actions: { kinds: [], moves: [] },
    sheet: { sections: [{ id: 'choices', label: 'CLASSES', layout: 'choices', fields: [] }, { id: 'gear', label: 'GEAR', layout: 'inventory', fields: [] }] },
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', picks: 'any', again: true, levelled: true, options: [
      { id: 'mage', label: 'Mage', features: [{ id: 'focus', label: 'Focus', uses: { refill: 'Long rest' } }] }, { id: 'rogue', label: 'Rogue', features: [] }] }],
    items: {
      slots: [{ id: 'attuned', label: 'ATTUNED', count: 1 }, { id: 'prepared', label: 'PREPARED', count: 2 }], installs: [{ id: 'cyber', label: 'CYBERWARE', against: 'Strain', way: 'adds' }],
      list: [
        { id: 'bow', label: 'Bow', needs: 'attuned', features: [], type: 'weapons', values: { hit: '1d20 + @wits', ammo: 6 } },
        { id: 'spark', label: 'Spark', needs: 'carried', features: [], type: 'spells', values: { level: 0 } }, { id: 'gale', label: 'Gale', needs: 'prepared', features: [], type: 'spells', values: { level: 1 } },
        { id: 'eye', label: 'Eye', needs: 'cyber', features: [], type: 'weapons', values: {} }],
      types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }, { id: 'ammo', label: 'AMMO', kind: 'count', button: 'FIRE' }] },
        { id: 'spells', label: 'SPELLS', one: 'Spell', cast: 'pools', columns: [{ id: 'level', label: 'LEVEL', kind: 'number' }] }],
    },
  } as never);
  vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).includes('/api/settings') ? { ok: true, json: async () => [] } : { ok: true, json: async () => NPC })));
});
afterEach(() => { cleanup(); clearCustomTemplates(); vi.unstubAllGlobals(); });

const open = async () => {
  const s = { emit: vi.fn(), on: vi.fn(), off: vi.fn() };
  s.emit.mockImplementation((e: string, _p: unknown, ack?: (a: unknown) => void) => {
    if (e === 'readGearLines' && ack) ack({ ok: true, reads: [{ ok: true, low: 6, high: 25, used: [], names: [], worked: [{ dice: [{ count: 1, sides: 20 }], add: 5, type: null }] }] });
  });
  render(<ControlledNpcSheetWindow token="player-login" locationId={9} name="Ogre Mage" socket={s} pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} />);
  await screen.findByRole('group', { name: 'Mage' });
  const sent = (event: string) => s.emit.mock.calls.filter((c) => c[0] === event).map((c) => c[1]);
  return { s, sent };
};
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('an NPC given to a player', () => {
  it('played: each thing done on its sheet', async () => {
    const { sent } = await open();
    press('WEAR Bow');
    press('Focus use 1');
    // Its bow's buttons, its spells and its slots are on ACTIONS (2026-12-17).
    press('ACTIONS');
    press('FIRE Bow AMMO');
    press('CAST Spark');
    press('SLOTS 1ST slot 1');
    expect(sent('itemAction')).toEqual([{ kind: 'wear', item: 'bow', npc_id: 7 }]);
    expect(sent('countAction')).toEqual([{ kind: 'spend', line: 0, column: 'ammo', npc_id: 7 }]);
    expect(sent('castFromPool')).toEqual([{ item: 'spark', npc_id: 7 }]);
    expect(sent('choicesAction')).toEqual([{ kind: 'use', feature: 'focus', spent: 1, npc_id: 7 }, { kind: 'pool', feature: 'focus', level: 1, spent: 0, npc_id: 7 }]);
    // PREPARE is in its book.
    press(/SPELLBOOK/);
    fireEvent.click(await screen.findByRole('tab', { name: /1ST/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'PREPARE Gale' }));
    expect(sent('itemAction')[1]).toEqual({ kind: 'attune', item: 'gale', npc_id: 7 });
  });

  it('its numbers worked out, read by its token: +5, not a formula', async () => {
    const { sent } = await open();
    press('ACTIONS');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Roll Bow HIT' }).textContent).toBe('+5'));
    expect(sent('readGearLines')[0]).toEqual({ texts: ['1d20 + @wits'], location_id: 9 });
    press('Roll Bow HIT');
    expect(sent('requestSheetRoll')).toEqual([{ gear: { line: 0, column: 'hit' }, location_id: 9 }]);
  });

  it('not changed: no pick, level or drop, no line added, opened, moved or taken off, no install; why the server said no shown', async () => {
    const { s } = await open();
    for (const name of ['ROGUE', 'Mage level up', 'Drop Mage', '+ WEAPON', '+ SPELL', /^REMOVE/, /, item 1$/]) expect(screen.queryByRole('button', { name }), String(name)).toBeNull();
    expect((screen.getByLabelText('Item 1 carried') as HTMLSelectElement).disabled).toBe(true);
    const install = screen.queryByRole('button', { name: 'INSTALL Eye' }) as HTMLButtonElement | null;
    expect(install === null || install.disabled).toBe(true);
    act(() => s.on.mock.calls.find((c) => c[0] === 'choicesRefused')![1]({ error: 'The GM hasn\'t given you this NPC' }));
    expect(screen.getAllByRole('alert').map((a) => a.textContent)).toContain('The GM hasn\'t given you this NPC');
  });
});
