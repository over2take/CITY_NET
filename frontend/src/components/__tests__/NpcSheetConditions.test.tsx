import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react';
import { NpcSheetWindow } from '../NpcSheetWindow';
import { ControlledNpcSheetWindow } from '../ControlledNpcSheetWindow';
import { registerCustomTemplate, clearCustomTemplates } from '../../sheets/customTemplates';
import { forgetConditionLists } from '../../hooks/useConditionList';

vi.mock('../DraggableWindow', () => ({ DraggableWindow: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

/**
 * What a condition stops, on an NPC's own sheet window (2026-12-22), as on a player's: the GM's, and the one of a player the GM gave it to.
 * Off the token the sheet was opened from, as one sheet can be on several.
 */
const GAME = 'sys_dddddddddddddddd';
let on: string | null;
let asked: string[];
const place = { pos: { x: 0, y: 0 }, setPos: vi.fn(), onClose: vi.fn() };

beforeEach(() => {
  localStorage.clear();
  clearCustomTemplates();
  forgetConditionLists();
  on = JSON.stringify([{ id: 'stunned' }]);
  asked = [];
  registerCustomTemplate({
    id: GAME, name: 'Stunland', parts: {}, derived: [], words: {},
    actions: { kinds: [{ id: 'action', label: 'Action', color: '#ffcc00' }], moves: [{ id: 'dodge', label: 'Dodge', text: 'Duck.', takes: { kind: 'action', count: 1 } }] },
    sheet: { sections: [{ id: 'abilities', label: 'ABILITIES', layout: 'grid', fields: [{ id: 'might', label: 'Might', type: 'number' }] }, { id: 'gear', label: 'GEAR', layout: 'inventory', fields: [] }] },
    items: { slots: [], installs: [], list: [{ id: 'axe', label: 'Axe', needs: 'carried', features: [], type: 'weapons', takes: { kind: 'action', count: 1 }, values: { hit: '1d20' } }],
      types: [{ id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [{ id: 'hit', label: 'HIT', kind: 'dice' }] }] },
  } as never);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: { method?: string }) => {
    asked.push(`${init?.method ? `${init.method} ` : ''}${String(url)}`);
    const body = String(url).includes('/api/settings') ? []
      : String(url).includes('/api/systems/conditions/') ? [{ id: 'stunned', name: 'Stunned', stops: 'all' }]
        : { id: 7, username: 'gm', system: GAME, portrait_url: null, is_npc: 1, conditions: on,
          data: { name: 'Orc', might: 17, _turn: { fight: true, spent: {} }, _worked: { turn: { action: 1 } }, inventory: JSON.stringify([{ name: 'Axe', qty: 1, enc: '', bundled: false, carry: 'readied', location: '', type: 'weapons' }]) } };
    return { ok: true, json: async () => body };
  }));
});
afterEach(() => { cleanup(); clearCustomTemplates(); vi.unstubAllGlobals(); });

const socket = () => {
  const heard: Record<string, ((...a: unknown[]) => void)[]> = {};
  return { emit: vi.fn(), off: vi.fn(), on: vi.fn((e: string, fn: () => void) => { (heard[e] ??= []).push(fn); }), hear: (e: string) => act(async () => { heard[e].forEach((fn) => fn({})); }) };
};
const says = () => screen.queryByRole('note', { name: 'Stopped' })?.textContent ?? null;
const WINDOWS = {
  'the GM\'s': (s: ReturnType<typeof socket>, locationId?: number) => <NpcSheetWindow token="t" npcId={7} npcLabel="Orc" socket={s} locationId={locationId} {...place} />,
  'a player\'s given it': (s: ReturnType<typeof socket>, locationId?: number) => <ControlledNpcSheetWindow token="t" locationId={locationId ?? 9} name="Orc" socket={s} {...place} />,
};

describe.each(Object.entries(WINDOWS))('%s window', (_, windowOf) => {
  it('says what is stopped, its Axe tagged; the condition off, it is gone', async () => {
    const s = socket();
    render(windowOf(s, 9));
    fireEvent.click(await screen.findByRole('button', { name: 'ACTIONS' }));
    await waitFor(() => expect(says()).toBe('STUNNED: NO ACTION UNTIL IT ENDS'));
    expect(screen.getByRole('note', { name: 'Axe is stopped' })).toBeTruthy();
    // Pressed: the server told which token, to say it by.
    fireEvent.click(screen.getByRole('button', { name: 'Roll Axe HIT' }));
    expect(s.emit.mock.calls.filter((c) => c[0] === 'choicesAction').map((c) => c[1])).toEqual([{ kind: 'turnUse', key: 'line:0', of: 'action', count: 1, npc_id: 7, location_id: 9 }]);
    on = '[]';
    await s.hear('dataUpdated');
    await waitFor(() => expect(says()).toBeNull());
  });
});

describe('the GM\'s window asks for the token it was opened from', () => {
  it('and saves to it, so an armor class or a name goes to that one', async () => {
    render(WINDOWS['the GM\'s'](socket(), 9));
    fireEvent.change(await screen.findByDisplayValue('17'), { target: { value: '18' } });
    await waitFor(() => expect(asked).toContain('PUT /api/sheets/npcs/7?location_id=9'), { timeout: 2000 });
  });

  it('and for none from the library, nor on a press', async () => {
    const { unmount } = render(WINDOWS['the GM\'s'](socket(), 9));
    await screen.findByRole('button', { name: 'ACTIONS' });
    expect(asked).toContain('/api/sheets/npcs/7?location_id=9');
    unmount();
    asked = [];
    const s = socket();
    render(WINDOWS['the GM\'s'](s));
    fireEvent.click(await screen.findByRole('button', { name: 'ACTIONS' }));
    expect(asked).toContain('/api/sheets/npcs/7');
    fireEvent.click(screen.getByRole('button', { name: 'Roll Axe HIT' }));
    expect(s.emit.mock.calls.filter((c) => c[0] === 'choicesAction').map((c) => c[1])).toEqual([{ kind: 'turnUse', key: 'line:0', of: 'action', count: 1, npc_id: 7 }]);
  });
});
