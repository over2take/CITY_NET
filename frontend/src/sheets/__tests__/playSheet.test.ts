import { describe, it, expect, vi } from 'vitest';
import { gmActsOn, restsOn } from '../playSheet';

// What the GM's window sends for an NPC's sheet or a player's (2026-12-15): the same actions, each naming whose.

const sock = () => ({ emit: vi.fn(), on: vi.fn(), off: vi.fn() });

describe('recovery dice', () => {
  it('an NPC\'s heal one token: the one it was opened from, or the one picked', () => {
    const s = sock();
    const ask = vi.fn();
    restsOn(s as never, { npc_id: 3 }, 7, ask).onRecoverySpend('raider', 2);
    expect(s.emit.mock.calls[0].slice(0, 2)).toEqual(['recoverySpend', { pool: 'raider', count: 2, npc_id: 3, at: 7 }]);
    restsOn(s as never, { npc_id: 3 }, undefined, ask).onRecoverySpend('raider', 1);
    expect(s.emit.mock.calls[1][1]).toEqual({ pool: 'raider', count: 1, npc_id: 3 });
    s.emit.mock.calls[1][2]({});
    expect(ask).not.toHaveBeenCalled();
    s.emit.mock.calls[1][2]({ ask: [{ id: 7 }, { id: 8 }] });
    const which = ask.mock.calls[0][0];
    expect(which.rest).toBeUndefined();
    which.again([8]);
    expect(s.emit.mock.calls[2][1]).toEqual({ pool: 'raider', count: 1, npc_id: 3, at: 8 });
  });
});

describe('the level record, purchases and marks', () => {
  it('each names whose sheet', () => {
    const s = sock();
    const npc = gmActsOn(s as never, { npc_id: 3 });
    npc.onLevel({ kind: 'setLevel', level: 2, took: 8 });
    npc.onSpend({ kind: 'undo' } as never);
    npc.onImprove({ kind: 'mark' } as never);
    expect(s.emit.mock.calls).toEqual([
      ['levelAction', { kind: 'setLevel', level: 2, took: 8, npc_id: 3 }], ['spendAction', { kind: 'undo', npc_id: 3 }], ['improveAction', { kind: 'mark', npc_id: 3 }]]);
  });
});
