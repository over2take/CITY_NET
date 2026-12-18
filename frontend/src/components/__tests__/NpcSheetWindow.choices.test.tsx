import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, cleanup, waitFor, fireEvent } from '@testing-library/react';
import { NpcSheetWindow } from '../NpcSheetWindow';
import { registerCustomTemplate, clearCustomTemplates } from '../../sheets/customTemplates';

vi.mock('../DraggableWindow', () => ({
  DraggableWindow: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

/**
 * The GM's window onto a player's sheet (7a3b2): the CHOICES block there asks the server for the player
 * named, the GM's DROP and ADD ANYWAY included, and shows why the server said no. An NPC's sheet asks the
 * same for its own sheet (2026-12-15: "shouldn't be much different from a player's").
 */

const HEARTH = 'sys_aaaaaaaaaaaaaaaa';
const socket = () => ({ emit: vi.fn(), on: vi.fn(), off: vi.fn() });

beforeEach(() => {
  clearCustomTemplates();
  registerCustomTemplate({
    id: HEARTH, name: 'Hearth', parts: {}, derived: [], words: {},
    sheet: { sections: [{ id: 'choices', label: 'CLASSES', layout: 'choices', fields: [] }] },
    choices: [{ id: 'classes', one: 'Class', many: 'Classes', picks: 1, again: true, levelled: true, options: [
      { id: 'soldier', label: 'Soldier', features: [] }, { id: 'mage', label: 'Mage', needs: 'INTELLECT >= 13', features: [] },
    ] }],
  });
  vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).includes('/api/settings')
    ? { ok: true, json: async () => [] }
    : { ok: true, json: async () => ({ id: 3, username: 'GHOST', system: HEARTH, portrait_url: null, is_npc: 0,
      data: { name: 'Wren', _worked: { picks: [{ list: 'classes', option: 'soldier', level: 2 }], levels: {}, from: {}, uses: {}, unmet: ['mage'] } } }) })));
});
afterEach(() => { cleanup(); clearCustomTemplates(); vi.unstubAllGlobals(); });

const open = async (playerUsername?: string) => {
  const s = socket();
  render(<NpcSheetWindow token="admintoken" npcId={3} npcLabel="Wren" pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} socket={s}
    {...(playerUsername ? { playerUsername } : {})} />);
  await waitFor(() => expect(screen.getByRole('group', { name: 'Soldier' })).toBeTruthy());
  return s;
};

describe('the GM on a player\'s sheet', () => {
  it('drops a pick for the player named, asked first', async () => {
    const s = await open('GHOST');
    fireEvent.click(screen.getByRole('button', { name: 'Drop Soldier' }));
    fireEvent.click(screen.getByRole('button', { name: 'YES, DROP' }));
    expect(s.emit).toHaveBeenCalledWith('choicesAction', { kind: 'drop', list: 'classes', option: 'soldier', username: 'GHOST' });
  });

  it('adds an option the player doesn\'t meet, and raises a level, for them', async () => {
    const s = await open('GHOST');
    expect(screen.getByText('NEEDS INTELLECT >= 13 · ADD ANYWAY')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'MAGE' }));
    fireEvent.click(screen.getByRole('button', { name: 'Soldier level up' }));
    expect(s.emit).toHaveBeenCalledWith('choicesAction', { kind: 'pick', list: 'classes', option: 'mage', username: 'GHOST' });
    expect(s.emit).toHaveBeenCalledWith('choicesAction', { kind: 'level', list: 'classes', option: 'soldier', level: 3, username: 'GHOST' });
  });

  it('shows why the server said no', async () => {
    const s = await open('GHOST');
    const onRefused = s.on.mock.calls.find((c) => c[0] === 'choicesRefused')![1];
    act(() => onRefused({ error: 'No more Classes can be picked' }));
    expect(screen.getByRole('alert').textContent).toBe('No more Classes can be picked');
  });
});

describe('FIRE and RELOAD in the GM\'s view (8a4b)', () => {
  const ARMORY = 'sys_bbbbbbbbbbbbbbbb';
  const openGear = async (playerUsername?: string) => {
    registerCustomTemplate({
      id: ARMORY, name: 'Armory', parts: {}, derived: [], words: {}, actions: { kinds: [], moves: [] },
      sheet: { sections: [{ id: 'gear', label: 'GEAR', layout: 'inventory', fields: [] }] },
      items: { slots: [], list: [{ id: 'pistol', label: 'Pistol', needs: 'carried', features: [], type: 'weapons', values: { ammo: 6 } }],
        types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'ammo', label: 'AMMO', kind: 'count', button: 'FIRE', reload: ['Pistol Rounds'] }] }] },
    } as never);
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).includes('/api/settings')
      ? { ok: true, json: async () => [] }
      : { ok: true, json: async () => ({ id: 3, username: 'GHOST', system: ARMORY, portrait_url: null, is_npc: playerUsername ? 0 : 1,
        data: { name: 'Wren', inventory: JSON.stringify([{ name: 'Pistol', qty: 1, enc: '', bundled: false, carry: 'readied', location: '', counts: { ammo: 2 } }]) } }) })));
    const s = socket();
    render(<NpcSheetWindow token="admintoken" npcId={3} npcLabel="Wren" pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} socket={s}
      {...(playerUsername ? { playerUsername } : {})} />);
    await screen.findByRole('button', { name: 'Edit item 1' });
    return s;
  };
  /** On ACTIONS, where a thing's buttons are (2026-12-17). */
  const press = (name: string) => { if (screen.queryByRole('button', { name: 'Edit item 1' })) fireEvent.click(screen.getByRole('button', { name: 'ACTIONS' })); fireEvent.click(screen.getByRole('button', { name })); };

  it('a player\'s line: FIRE and RELOAD sent for the player named, answered', async () => {
    const s = await openGear('GHOST');
    press('FIRE Pistol AMMO');
    expect(s.emit).toHaveBeenCalledWith('countAction', { kind: 'spend', line: 0, column: 'ammo', username: 'GHOST' }, expect.any(Function));
    const answer = s.emit.mock.calls.find((c) => c[0] === 'countAction')![2] as (a: unknown) => void;
    act(() => answer({ ok: false, ask: [{ line: 1, name: 'Pistol Rounds', qty: 4 }, { line: 2, name: 'Pistol Rounds', qty: 9 }] }));
    fireEvent.click(await screen.findByRole('button', { name: 'Pistol Rounds ×9' }));
    expect(s.emit).toHaveBeenCalledWith('countAction', { kind: 'reload', line: 0, column: 'ammo', username: 'GHOST', from: 2 }, expect.any(Function));
  });

  it('a change to the gear still waiting is saved before the shot, so it can\'t land after and undo it (2026-12-16)', async () => {
    const s = await openGear('GHOST');
    const order: string[] = [];
    vi.mocked(fetch).mockImplementation((async (_url: string, init?: { method?: string; body?: string }) => {
      // Slow to answer: the shot waits for it.
      if (init?.method === 'PUT') await new Promise((done) => setTimeout(done, 60));
      if (init?.method === 'PUT') order.push(`saved ${JSON.parse(JSON.parse(init.body!).fields.inventory)[0].qty}`);
      return { ok: true, json: async () => ({}) };
    }) as never);
    s.emit.mockImplementation(((event: string) => { if (event === 'countAction') order.push('fired'); }) as never);
    fireEvent.click(screen.getByRole('button', { name: 'One more Pistol' }));
    press('FIRE Pistol AMMO');
    await waitFor(() => expect(order).toEqual(['saved 2', 'fired']));
    // Once: its own timer, stopped, never saves it again over the shot.
    await new Promise((done) => setTimeout(done, 500));
    expect(order).toEqual(['saved 2', 'fired']);
  });

  it('an NPC\'s line: FIRE and RELOAD sent for its sheet, on the map or not (2026-12-15)', async () => {
    const s = await openGear();
    press('FIRE Pistol AMMO');
    expect(s.emit).toHaveBeenCalledWith('countAction', { kind: 'spend', line: 0, column: 'ammo', npc_id: 3 }, expect.any(Function));
    const answer = s.emit.mock.calls.find((c) => c[0] === 'countAction')![2] as (a: unknown) => void;
    act(() => answer({ ok: true, now: 1, most: 6 }));
    expect(screen.getByRole('button', { name: 'Reload Pistol AMMO' })).toBeTruthy();
  });
});

describe('an NPC\'s sheet', () => {
  it('picks, levels and drops for its own sheet, as a player\'s does, and says why not (2026-12-15)', async () => {
    const s = await open();
    fireEvent.click(screen.getByRole('button', { name: 'MAGE' }));
    fireEvent.click(screen.getByRole('button', { name: 'Soldier level up' }));
    fireEvent.click(screen.getByRole('button', { name: 'Drop Soldier' }));
    fireEvent.click(screen.getByRole('button', { name: 'YES, DROP' }));
    expect(s.emit.mock.calls.filter((c) => c[0] === 'choicesAction').map((c) => c[1])).toEqual([
      { kind: 'pick', list: 'classes', option: 'mage', npc_id: 3 }, { kind: 'level', list: 'classes', option: 'soldier', level: 3, npc_id: 3 }, { kind: 'drop', list: 'classes', option: 'soldier', npc_id: 3 }]);
    act(() => s.on.mock.calls.find((c) => c[0] === 'choicesRefused')![1]({ error: 'No such NPC in this game' }));
    expect(screen.getByRole('alert').textContent).toBe('No such NPC in this game');
  });

  it('comes again when its own sheet changes, not another NPC\'s or a player\'s', async () => {
    const s = await open();
    const loads = () => vi.mocked(fetch).mock.calls.filter((c) => String(c[0]).includes('/npcs/3')).length;
    const heard = s.on.mock.calls.find((c) => c[0] === 'sheetUpdated')![1];
    const before = loads();
    await act(async () => { heard({ npc_id: 4 }); heard({ username: 'GHOST' }); heard({}); });
    expect(loads()).toBe(before);
    await act(async () => { heard({ npc_id: 3 }); });
    expect(loads()).toBe(before + 1);
  });
});

describe('an NPC\'s gear worked out, read for its token (8e1)', () => {
  it('its lines asked at once with the token named; the answer its numbers; its card\'s box read the same way', async () => {
    const ARMORY = 'sys_cccccccccccccccc';
    registerCustomTemplate({
      id: ARMORY, name: 'Armory', parts: {}, derived: [], words: {}, actions: { kinds: [], moves: [] },
      sheet: { sections: [{ id: 'gear', label: 'GEAR', layout: 'inventory', fields: [] }] },
      items: { slots: [], list: [{ id: 'club', label: 'Club', needs: 'carried', features: [], type: 'weapons', values: { damage: '1d6 + @str_mod' } }],
        types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] }] },
    } as never);
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).includes('/api/settings')
      ? { ok: true, json: async () => [] }
      : { ok: true, json: async () => ({ id: 3, username: 'gm', system: ARMORY, portrait_url: null, is_npc: 1,
        data: { name: 'Ogre', inventory: JSON.stringify([{ name: 'Club', qty: 1, enc: '', bundled: false, carry: 'readied', location: '' }]) } }) })));
    // The server answering each asking as it comes.
    const answer = { ok: true, reads: [{ ok: true, low: 6, high: 11, used: [], names: [], worked: [{ dice: [{ count: 1, sides: 6 }], add: 5, type: null }] }] };
    const s = socket();
    s.emit.mockImplementation((e: string, _p: unknown, ack?: (a: unknown) => void) => { if (e === 'readGearLines' && ack) ack(answer); });
    render(<NpcSheetWindow token="admintoken" npcId={3} npcLabel="Ogre" locationId={12} pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} socket={s} />);
    fireEvent.click(await screen.findByRole('button', { name: 'ACTIONS' }));
    await waitFor(() => expect(s.emit.mock.calls.some((c) => c[0] === 'readGearLines')).toBe(true));
    expect(s.emit.mock.calls.find((c) => c[0] === 'readGearLines')![1]).toEqual({ texts: ['1d6 + @str_mod'], location_id: 12 });
    const club = await screen.findByRole('button', { name: 'Roll Club DAMAGE' });
    await waitFor(() => expect(club.textContent).toBe('1d6+5'));
    fireEvent.click(club);
    // Answered (9d6c2): whether it settled a waiting attack.
    expect(s.emit).toHaveBeenCalledWith('requestSheetRoll', { gear: { line: 0, column: 'damage' }, location_id: 12 }, expect.any(Function));
    // Its card's box, back on GEAR: read on the same NPC.
    fireEvent.click(screen.getByRole('button', { name: 'SHEET' }));
    fireEvent.click(screen.getByRole('button', { name: /, item 1$/ }));
    await waitFor(() => expect(s.emit.mock.calls.some((c) => c[0] === 'readGearDice')).toBe(true));
    expect(s.emit.mock.calls.find((c) => c[0] === 'readGearDice')![1]).toEqual({ text: '1d6 + @str_mod', location_id: 12 });
  });
});

describe('a player\'s sheet in the GM\'s view, played as the player (2026-12-12)', () => {
  it('its lines read and rolled for the player named: the numbers, ROLL, and a stat\'s roll', async () => {
    const ARMORY = 'sys_dddddddddddddddd';
    registerCustomTemplate({
      id: ARMORY, name: 'Armory', parts: {}, derived: [], words: {}, actions: { kinds: [], moves: [] },
      sheet: { sections: [{ id: 'gear', label: 'GEAR', layout: 'inventory', fields: [] }] },
      items: { slots: [], list: [{ id: 'spark', label: 'Spark', needs: 'carried', features: [], type: 'weapons', values: { damage: '1d10 + @wits_mod' } }],
        types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'damage', label: 'DAMAGE', kind: 'damage' }] }] },
    } as never);
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).includes('/api/settings')
      ? { ok: true, json: async () => [] }
      : { ok: true, json: async () => ({ id: 3, username: 'sam', system: ARMORY, portrait_url: null, is_npc: 0,
        data: { name: 'Sam', inventory: JSON.stringify([{ name: 'Spark', qty: 1, enc: '', bundled: false, carry: 'readied', location: '' }]) } }) })));
    const answer = { ok: true, reads: [{ ok: true, low: 4, high: 13, used: [], names: [], worked: [{ dice: [{ count: 1, sides: 10 }], add: 3, type: null }] }] };
    const s = socket();
    s.emit.mockImplementation((e: string, _p: unknown, ack?: (a: unknown) => void) => { if (e === 'readGearLines' && ack) ack(answer); });
    render(<NpcSheetWindow token="admintoken" npcId={3} npcLabel="Sam" playerUsername="sam" pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} socket={s} />);
    fireEvent.click(await screen.findByRole('button', { name: 'ACTIONS' }));
    await waitFor(() => expect(s.emit.mock.calls.some((c) => c[0] === 'readGearLines')).toBe(true));
    expect(s.emit.mock.calls.find((c) => c[0] === 'readGearLines')![1]).toEqual({ texts: ['1d10 + @wits_mod'], username: 'sam' });
    // A roll button worked out, as on the player's own sheet, not the formula in words.
    const spark = await screen.findByRole('button', { name: 'Roll Spark DAMAGE' });
    await waitFor(() => expect(spark.textContent).toBe('1d10+3'));
    fireEvent.click(spark);
    expect(s.emit).toHaveBeenCalledWith('requestSheetRoll', { gear: { line: 0, column: 'damage' }, username: 'sam' }, expect.any(Function));
    fireEvent.click(screen.getByRole('button', { name: 'SHEET' }));
    fireEvent.click(screen.getByRole('button', { name: /, item 1$/ }));
    await waitFor(() => expect(s.emit.mock.calls.some((c) => c[0] === 'readGearDice')).toBe(true));
    expect(s.emit.mock.calls.find((c) => c[0] === 'readGearDice')![1]).toEqual({ text: '1d10 + @wits_mod', username: 'sam' });
  });
});
