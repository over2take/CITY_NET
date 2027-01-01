import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, fireEvent, act } from '@testing-library/react';
import { NpcSheetWindow } from '../NpcSheetWindow';
import { registerCustomTemplate, clearCustomTemplates } from '../../sheets/customTemplates';

vi.mock('../DraggableWindow', () => ({
  DraggableWindow: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

/**
 * Rests and recovery dice on an NPC's sheet (the user, 2026-12-15): opened from a token, that token's; opened from the library on
 * several, which of them is asked over the sheet. A player's, opened by the GM, goes as it did, with nothing asked.
 */

const GAME = 'sys_abababababababab';
const TOKENS = [{ id: 7, name: 'Goblin', current: 4, max: 10 }, { id: 8, name: 'Goblin', current: 10, max: 10 }];
beforeEach(() => {
  clearCustomTemplates();
  registerCustomTemplate({
    id: GAME, name: 'Warren', parts: {}, derived: [], words: {},
    sheet: { sections: [{ id: 'rests', label: 'RESTS', layout: 'rests', fields: [] }] },
    resting: { finish: 'sheet', rests: [{ id: 'short_rest', name: 'Short rest', spends: false }] },
  } as never);
  vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).includes('/api/settings')
    ? { ok: true, json: async () => [] }
    : { ok: true, json: async () => ({ id: 3, username: 'gm', system: GAME, portrait_url: null, is_npc: 1, data: { name: 'Goblin' } }) })));
});
afterEach(() => { cleanup(); clearCustomTemplates(); vi.unstubAllGlobals(); });

const rested = async (props: { playerUsername?: string; locationId?: number } = {}) => {
  const s = { emit: vi.fn(), on: vi.fn(), off: vi.fn() };
  render(<NpcSheetWindow token="admintoken" npcId={3} npcLabel="Goblin" pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} socket={s} {...props} />);
  fireEvent.click(await waitFor(() => screen.getByRole('button', { name: 'SHORT REST' })));
  fireEvent.click(screen.getByRole('button', { name: 'REST' }));
  const calls = () => s.emit.mock.calls.filter((c) => c[0] === 'restTake');
  return { calls, asks: (tokens = TOKENS) => act(() => calls().at(-1)![2]({ ask: tokens })) };
};
const asked = () => screen.queryByRole('group', { name: 'SHORT REST: which of them?' });

describe('a rest on an NPC\'s sheet', () => {
  it('opened from a token: that token\'s', async () => {
    const { calls } = await rested({ locationId: 7 });
    expect(calls()).toHaveLength(1);
    expect(calls()[0][1]).toEqual({ rest: 'short_rest', npc_id: 3, at: [7] });
    expect(asked()).toBeNull();
  });

  it('opened from the library on several: asked which, each with its health; those picked are sent', async () => {
    const { calls, asks } = await rested();
    expect(calls()[0][1]).toEqual({ rest: 'short_rest', npc_id: 3 });
    asks();
    const box = asked()!;
    expect(box.textContent).toContain('THIS SHEET IS ON 2 TOKENS');
    expect(screen.getByRole('button', { name: 'REST' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('checkbox', { name: 'GOBLIN · 4 OF 10' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'GOBLIN · 10 OF 10' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'GOBLIN · 10 OF 10' }));
    fireEvent.click(screen.getByRole('button', { name: 'REST 1' }));
    expect(calls()[1][1]).toEqual({ rest: 'short_rest', npc_id: 3, at: [7] });
    expect(asked()).toBeNull();
  });

  it('ALL OF THEM at once; NOT NOW sends nothing', async () => {
    const { calls, asks } = await rested();
    asks();
    fireEvent.click(screen.getByRole('button', { name: 'NOT NOW' }));
    expect(asked()).toBeNull();
    expect(calls()).toHaveLength(1);
    asks();
    fireEvent.click(screen.getByRole('button', { name: 'ALL OF THEM' }));
    expect(calls()[1][1]).toEqual({ rest: 'short_rest', npc_id: 3, at: [7, 8] });
  });

  it('a player\'s: theirs, nothing to ask', async () => {
    const { calls } = await rested({ playerUsername: 'GHOST' });
    expect(calls()[0]).toEqual(['restTake', { rest: 'short_rest', username: 'GHOST' }]);
  });
});
