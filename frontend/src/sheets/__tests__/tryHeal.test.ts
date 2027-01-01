import { describe, it, expect, vi } from 'vitest';
import { ALLIES, withAlly, draftHeals, healPeople, withHealing, peopleAsked, checkHeal, withHealed, healedLine, type TryHealing } from '../tryHeal';
import { pretendTraySocket } from '../tryTray';
import { attackAfter, type TryTarget } from '../tryTarget';
import { castAction } from '../trySheet';
import type { Definition, TryRoll } from '../systemsApi';

// HEAL ▾ on TRY IT as logic (approved mockup docs/mockups/try-it-magic.html, 2026-12-16, all A).

const npc: TryTarget = { name: 'Brute', current: 9, max: 30, defense: 12, hand: [], waiting: [] };
const at = (more: object = {}) => ({ name: 'Kes', token: { current: 14, max: 24, temp: 0 }, down: null, allies: ALLIES, npc: { id: 10, target: npc }, ...more });
const healing = (how: 'one' | 'each' | 'split', total = 10): TryHealing => (withHealing({ historyString: '', total, userName: 'Kes', heal: { what: 'MEND', total, how } } as TryRoll, 1).heal as TryHealing);
const people = healPeople(at(), true);
const picks = (r: ReturnType<typeof checkHeal>) => ('picks' in r ? r.picks.map((p) => [p.person.name, p.amount]) : r.error);

describe('who there is', () => {
  it('the character and two allies, one hurt, one down; the NPC only AS THE GM', () => {
    expect(healPeople(at(), false).map((p) => [p.name, p.current, p.max, p.state])).toEqual([['KES', 14, 24, null], ['ALLY 1', 6, 20, null], ['ALLY 2', 0, 18, 'down']]);
    expect(people.map((p) => p.name)).toEqual(['KES', 'ALLY 1', 'ALLY 2', 'BRUTE']);
    expect(healPeople(at({ npc: null }), true)).toHaveLength(3);
    const down = (state: string) => healPeople(at({ down: { state, saves: 0, fails: 0, made: 0, turns: 0, due: false } }) as never, false)[0].state;
    expect([down('dying'), down('stable'), down('dead')]).toEqual(['down', 'down', 'dead']);
    expect(new Set(people.map((p) => p.locationId)).size).toBe(4);
  });

  it('an ally\'s health typed: whole, held to their most, which is at least 1', () => {
    const one = (patch: object) => { const [a] = withAlly(ALLIES, 2, patch); return [a.current, a.max]; };
    expect([one({ current: 50 }), one({ current: -4 }), one({ current: 3.4 }), one({ max: 4 }), one({ max: 0 }), one({ max: 99999 }), one({ current: NaN })])
      .toEqual([[20, 20], [0, 20], [3, 20], [4, 4], [1, 1], [6, 9999], [6, 20]]);
    expect(withAlly(ALLIES, 2, { current: 1 })[1]).toBe(ALLIES[1]);
  });

  it('only for a draft with something that heals, in a game whose health an amount heals', () => {
    const feature = { id: 'f', label: 'F', healing: { dice: '1d6' } };
    const classes = (f: object) => ({ choices: [{ id: 'c', one: 'C', many: 'C', options: [{ id: 'o', label: 'O', features: [f] }] }] });
    const def = (more: object) => ({ format: 1, name: 'X', ...more }) as Definition;
    const type = (kind: string) => def({ items: { types: [{ id: 't', label: 'T', one: 'T', columns: [{ id: 'c', label: 'C', kind }] }], list: [] } });
    const yes = [type('heal'), def(classes(feature)), def({ items: { types: [], list: [{ id: 'i', label: 'I', type: 'gear', features: [feature] }] } })];
    for (const d of yes) expect(draftHeals(d, 'pool')).toBe(true);
    for (const d of [type('damage'), def(classes({ id: 'f', label: 'F' })), def({})]) expect(draftHeals(d, 'pool')).toBe(false);
    expect(['tracks', 'typed', 'wounds', 'locations', 'harm', 'none', null].map((m) => draftHeals(yes[0], m))).toEqual([true, true, true, true, false, false, false]);
  });
});

describe('a send, by the table\'s rules', () => {
  const to = (...ids: number[]) => ids.map((locationId) => ({ locationId }));
  it('ONE: one person, once; the GM any number', () => {
    const one = healing('one');
    expect(picks(checkHeal(one, to(2), people, false))).toEqual([['ALLY 1', 10]]);
    expect(picks(checkHeal(one, to(2, 3), people, false))).toBe('It heals one person');
    const went = withHealed(one, [{ person: people[1], amount: 10 }]);
    expect(picks(checkHeal(went, to(3), people, false))).toBe('It healed ALLY 1 already');
    expect(picks(checkHeal(went, to(3, 1), people, true))).toEqual([['ALLY 2', 10], ['KES', 10]]);
    expect(picks(checkHeal(went, to(2), people, true))).toBe('It healed ALLY 1 already');
  });

  it('EACH in full, once each; those healed marked in the picker', () => {
    const went = withHealed(healing('each'), [{ person: people[0], amount: 10 }]);
    expect(peopleAsked(went, people, [1, 2]).map((p) => [p.name, p.healed])).toEqual([['KES', true], ['ALLY 1', false]]);
    expect(peopleAsked(went, people, undefined)).toEqual([]);
    expect(picks(checkHeal(went, to(2, 3), people, false))).toEqual([['ALLY 1', 10], ['ALLY 2', 10]]);
    expect(went.left).toBe(10);
  });

  it('SPLIT: an amount each, never more than is left, the rest kept; to one person twice, said once', () => {
    const split = healing('split');
    const some = (...a: [number, number?][]) => a.map(([locationId, amount]) => ({ locationId, amount }));
    expect(picks(checkHeal(split, some([2, 6], [3, 5]), people, false))).toBe('Only 10 left to share out');
    expect(picks(checkHeal(split, some([2]), people, false))).toBe('How much for ALLY 1?');
    expect(picks(checkHeal(split, some([2, 0]), people, false))).toBe('How much for ALLY 1?');
    let h = withHealed(split, [{ person: people[1], amount: 4 }, { person: people[2], amount: 3 }]);
    expect(h).toMatchObject({ left: 3, healed: [{ name: 'ALLY 1', amount: 4 }, { name: 'ALLY 2', amount: 3 }] });
    expect(peopleAsked(h, people, [2])[0].healed).toBe(false);
    expect(picks(checkHeal(h, some([2, 4]), people, false))).toBe('Only 3 left to share out');
    h = withHealed(h, [{ person: people[1], amount: 3 }]);
    expect(h).toMatchObject({ left: 0, to: [2, 3], healed: [{ name: 'ALLY 1', amount: 7 }, { name: 'ALLY 2', amount: 3 }] });
  });

  it('nobody picked, gone, dead, no roll', () => {
    const one = healing('one');
    expect([checkHeal(null, to(1), people, true), checkHeal(one, [], people, true), checkHeal(one, 'x', people, true), checkHeal(one, to(99), people, true),
      checkHeal(one, to(10), healPeople(at(), false), false), checkHeal(one, to(1), [{ ...people[0], state: 'dead' }], true)].map(picks))
      .toEqual(['That roll can\'t be sent', 'Pick who it heals', 'Pick who it heals', 'They are gone', 'They are gone', 'KES is dead: healing won\'t bring them back']);
  });

  it('the log\'s line, BACK UP for one down', () => {
    expect(healedLine(healing('one'), people[1], { current: 16, max: 20 })).toBe('KES · MEND → ALLY 1 · HEALS 10 · 16 / 20');
    expect(healedLine(healing('one'), people[2], { current: 10, max: 18 })).toBe('KES · MEND → ALLY 2 · HEALS 10 · BACK UP · 10 / 18');
  });
});

describe('in the tray', () => {
  it('a HEALING heard is kept with its number, its news told and kept; any other roll as it came', async () => {
    const s = pretendTraySocket();
    const heard = vi.fn(); const news = vi.fn(); const history = vi.fn();
    s.on('diceRollBroadcast', heard); s.on('rollHealed', news); s.on('diceRollHistory', history);
    const plain = { historyString: 'x', total: 1 };
    s.hear(plain);
    expect(heard).toHaveBeenLastCalledWith(plain);
    for (const what of ['MEND', 'GRACE']) s.hear({ historyString: what, total: 5, userName: 'Kes', heal: { what, total: 5, how: 'split' } });
    expect(heard.mock.calls[2][0].heal).toEqual({ rollId: 2, what: 'GRACE', total: 5, how: 'split', from: 'Kes', left: 5, healed: [], to: [] });
    const now = withHealed(s.healing(1)!, [{ person: people[1], amount: 2 }]);
    s.healed(now);
    expect(news).toHaveBeenCalledWith(now);
    expect([s.healing(1)!.left, s.healing(2)!.left, s.healing(9)]).toEqual([3, 5, null]);
    s.emit('requestDiceHistory');
    await Promise.resolve();
    expect(history.mock.calls[0][0][1].heal.left).toBe(3);
    s.clear();
    expect(s.healing(1)).toBeNull();
  });

  it('an ask answered by who answers it, at once or later', async () => {
    const s = pretendTraySocket();
    s.answers('healRoll', async (p: { n: number }) => ({ ok: true, n: p.n }));
    const ack = vi.fn();
    s.emit('healRoll', { n: 3 }, ack);
    await vi.waitFor(() => expect(ack).toHaveBeenCalledWith({ ok: true, n: 3 }));
    s.emit('waitingOnLines', {}, ack);
    expect(ack).toHaveBeenLastCalledWith({ lines: [] });
  });
});

describe('a spell at ATTACK IT', () => {
  it('its DAMAGE with no HIT goes to who is aimed at; a DAMAGE rolled by hand still waits for the to-hit', () => {
    const made = { kind: 'damage' as const, total: 7, what: 'GALE', parts: [{ value: 7, type: 'cold' }] };
    expect(attackAfter('aim', { ...made, aimed: true }, npc, 'Kes')).toEqual({ stage: null, strike: [{ value: 7, type: 'cold' }], what: 'GALE' });
    expect(attackAfter('aim', made, npc, 'Kes')).toEqual({ stage: 'aim' });
    expect(attackAfter(null, { ...made, aimed: true }, npc, 'Kes')).toEqual({ stage: null });
  });

  it('CAST as the socket is asked it', () => {
    expect(castAction({ item: 'bolt', feature: 'a', level: 2 })).toEqual({ act: 'cast', item: 'bolt', feature: 'a', level: 2 });
  });
});
