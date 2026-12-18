import React, { useState } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, within, cleanup, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SheetRenderer } from '../SheetRenderer';
import type { SheetTemplate } from '../../sheets/types';
import type { ItemsShown } from '../../sheets/gearItems';
import type { GearDiceRead } from '../../sheets/gearDice';
import type { CountAnswer, GearCount } from '../../sheets/gearTypes';

/**
 * A thing's buttons on ACTIONS, where they went from GEAR (2026-12-17; their tests with them, out of GearTypeTables.test.tsx): a DAMAGE or
 * DICE worked out on the character and rolled (8a3b, 8e1), a COUNT with its FIRE and RELOAD (8a4b), what folds under a row (8e2a).
 */

afterEach(() => { cleanup(); localStorage.clear(); });

const ITEMS: ItemsShown = {
  slots: [],
  list: [
    { id: 'pistol', label: 'Pistol', needs: 'carried', features: [], type: 'weapons', values: { damage: '2d6', range: '30 m', ammo: 6, weight: 2, grade: 'LIGHT' } },
    { id: 'ring', label: 'Ring of Might', needs: 'worn', features: [], type: 'gear', values: {} },
  ],
  types: [
    { id: 'weapons', label: 'WEAPONS', one: 'Weapon', columns: [
      { id: 'damage', label: 'DAMAGE', kind: 'damage' }, { id: 'range', label: 'RANGE', kind: 'text' },
      { id: 'ammo', label: 'AMMO', kind: 'count', button: 'FIRE', reload: ['Pistol Rounds', 'AP Rounds'] }, { id: 'weight', label: 'WEIGHT', kind: 'number', unit: 'LB' },
      { id: 'charges', label: 'CHARGES', kind: 'count', refill: 'short_rest' }, { id: 'grade', label: 'GRADE', kind: 'pick', options: ['LIGHT', 'HEAVY'] }] },
    { id: 'gear', label: 'GEAR', one: 'Gear', columns: [{ id: 'weight', label: 'WEIGHT', kind: 'number', unit: 'LB' }] },
  ],
};
/** In hand: only what is equipped is on ACTIONS. */
const line = (name: string, more = {}) => ({ name, qty: 1, enc: '', bundled: false, carry: 'readied', location: '', ...more });

/** What the server sends next, from outside the sheet: set on the sheet shown. */
const outside: { set: (more: Record<string, unknown>) => void } = { set: () => {} };
const show = (lines: object[], { readOnly = false, items = ITEMS, ...props }: { readOnly?: boolean; items?: ItemsShown; onGearRoll?: (line: number, column: string) => void; onGearCount?: GearCount;
  onReadGearLines?: (texts: string[]) => Promise<GearDiceRead[] | null> } = {}) => {
  const template = { id: 'sys_0123456789abcdef', name: 'Acts', tabs: ['STATS', 'GEAR'], opens: 'STATS', header: { nameField: 'name' }, actions: { kinds: [], moves: [] }, items,
    sections: [{ id: 'abilities', label: 'ABILITIES', layout: 'grid', tab: 'STATS', fields: [] }, { id: 'inventory', label: 'INVENTORY', layout: 'inventory', tab: 'GEAR', fields: [] }] } as unknown as SheetTemplate;
  const Harness = () => {
    const [data, setData] = useState<Record<string, unknown>>({ name: 'Wren', inventory: JSON.stringify(lines) });
    outside.set = (more) => setData((d) => ({ ...d, ...more }));
    return <SheetRenderer template={template} data={data as never} readOnly={readOnly} {...props} onFieldChange={(id, v) => setData((d) => ({ ...d, [id]: v }))} />;
  };
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'ACTIONS' }));
};
const at = (i: number) => within(screen.getByTestId(`action-line-${i}`));

describe('rolled', () => {
  it('ROLL beside each DAMAGE (8a3b): its line and column sent; none where there is no DAMAGE; read only, still there', async () => {
    const rolled: [number, string][] = [];
    show([line('Rope'), line('Pistol'), line('A stick', { type: 'weapons', values: { damage: '1d4' } })], { onGearRoll: (l, c) => rolled.push([l, c]) });
    await userEvent.click(screen.getByRole('button', { name: 'Roll Pistol DAMAGE' }));
    await userEvent.click(screen.getByRole('button', { name: 'Roll A stick DAMAGE' }));
    expect(rolled).toEqual([[1, 'damage'], [2, 'damage']]);
    // Only DAMAGE and DICE roll: RANGE has none; the Rope has no DAMAGE, so nothing to roll.
    expect(screen.queryByRole('button', { name: 'Roll Pistol RANGE' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Roll Pistol DAMAGE' }).title).toBe('Roll 2d6');
    expect(screen.queryByRole('button', { name: 'Roll Rope DAMAGE' })).toBeNull();
    cleanup();
    show([line('Pistol')], { readOnly: true, onGearRoll: () => {} });
    expect(screen.getByRole('button', { name: 'Roll Pistol DAMAGE' })).toBeTruthy();
    cleanup();
    show([line('Pistol')]);
    expect(screen.queryByRole('button', { name: /^Roll/ })).toBeNull();
  });
});

describe('a COUNT on its line (8a4b; decision 6 of the gear mockup)', () => {
  /** onGearCount, each call kept, answered when the test says. */
  const server = () => {
    const calls: unknown[][] = [];
    let reply: (a: CountAnswer | null) => void = () => {};
    const onGearCount: GearCount = (...args) => { calls.push(args); return new Promise((resolve) => { reply = resolve; }); };
    return { calls, onGearCount, answer: (a: CountAnswer | null) => reply(a) };
  };

  it('"AMMO 4 / 6" with its button and RELOAD beside it; the line and column sent; held while the server answers', async () => {
    const s = server();
    show([line('Rope'), line('Pistol', { counts: { ammo: 4 } })], { onGearCount: s.onGearCount });
    expect(at(1).getByRole('note', { name: 'Pistol AMMO: 4 / 6' })).toBeTruthy();
    const fire = at(1).getByRole('button', { name: 'FIRE Pistol AMMO' }) as HTMLButtonElement;
    expect(fire.title).toBe('Use one of the AMMO');
    expect((at(1).getByRole('button', { name: 'Reload Pistol AMMO' }) as HTMLButtonElement).title).toBe('From Pistol Rounds or AP Rounds you carry');
    await userEvent.click(fire);
    expect(s.calls).toEqual([[1, 'ammo', 'spend', undefined]]);
    // Waiting on the answer: neither again, so a quick second FIRE never spends from a count not yet back.
    expect(fire.disabled).toBe(true);
    expect((at(1).getByRole('button', { name: 'Reload Pistol AMMO' }) as HTMLButtonElement).disabled).toBe(true);
    s.answer({ ok: true, now: 3, most: 6 });
    await waitFor(() => expect(fire.disabled).toBe(false));
    await userEvent.click(at(1).getByRole('button', { name: 'Reload Pistol AMMO' }));
    expect(s.calls[1]).toEqual([1, 'ammo', 'reload', undefined]);
  });

  it('none left: no FIRE; full: no RELOAD; refilled only by a rest: no RELOAD at all; a column with no button, USE', () => {
    const items: ItemsShown = { ...ITEMS, list: [...ITEMS.list, { id: 'wand', label: 'Wand', needs: 'carried', features: [], type: 'weapons', values: { charges: 3 } }] };
    show([line('Pistol', { counts: { ammo: 0 } }), line('Pistol'), line('Wand', { counts: { charges: 1 } })], { items, onGearCount: server().onGearCount });
    const empty = at(0).getByRole('button', { name: 'FIRE Pistol AMMO' }) as HTMLButtonElement;
    expect(empty.disabled).toBe(true);
    expect(empty.title).toBe('No AMMO left');
    expect((at(0).getByRole('button', { name: 'Reload Pistol AMMO' }) as HTMLButtonElement).disabled).toBe(false);
    const full = at(1).getByRole('button', { name: 'Reload Pistol AMMO' }) as HTMLButtonElement;
    expect(full.disabled).toBe(true);
    expect(full.title).toBe('The AMMO is full');
    expect(at(2).getByRole('note', { name: 'Wand CHARGES: 1 / 3' })).toBeTruthy();
    expect(at(2).getByRole('button', { name: 'USE Wand CHARGES' })).toBeTruthy();
    expect(at(2).queryByRole('button', { name: /^Reload/ })).toBeNull();
  });

  it('several carried: RELOAD asks which on the line, each with how many; the one picked sent; CANCEL leaves it', async () => {
    const s = server();
    const ask: CountAnswer = { ok: false, ask: [{ line: 1, name: 'Pistol Rounds', qty: 10 }, { line: 2, name: 'AP Rounds', qty: 2 }] };
    show([line('Pistol', { counts: { ammo: 1 } }), line('Pistol Rounds', { qty: 10 }), line('AP Rounds', { qty: 2 })], { onGearCount: s.onGearCount });
    await userEvent.click(at(0).getByRole('button', { name: 'Reload Pistol AMMO' }));
    s.answer(ask);
    const which = await waitFor(() => at(0).getByRole('group', { name: 'Pistol reload AMMO from' }));
    expect(within(which).getByText('RELOAD AMMO FROM')).toBeTruthy();
    // On the line that asked alone, not under the rounds' lines.
    expect(screen.getAllByRole('group', { name: /reload/ })).toHaveLength(1);
    await userEvent.click(within(which).getByRole('button', { name: 'AP Rounds ×2' }));
    expect(s.calls[1]).toEqual([0, 'ammo', 'reload', 2]);
    expect(at(0).queryByRole('group', { name: /reload/ })).toBeNull();
    s.answer({ ok: true, now: 3, most: 6 });
    const again = at(0).getByRole('button', { name: 'Reload Pistol AMMO' }) as HTMLButtonElement;
    await waitFor(() => expect(again.disabled).toBe(false));
    await userEvent.click(again);
    s.answer(ask);
    await userEvent.click(await waitFor(() => at(0).getByRole('button', { name: 'CANCEL' })));
    expect(at(0).queryByRole('group', { name: /reload/ })).toBeNull();
    expect(s.calls).toHaveLength(3);
  });

  it('a refusal said on the line that asked; no answer said so; gone at the next ask', async () => {
    const s = server();
    show([line('Rope'), line('Pistol', { counts: { ammo: 2 } })], { onGearCount: s.onGearCount });
    await userEvent.click(at(1).getByRole('button', { name: 'Reload Pistol AMMO' }));
    s.answer({ ok: false, error: 'Nothing carried to reload from: Pistol Rounds or AP Rounds' });
    expect((await waitFor(() => at(1).getByRole('status'))).textContent).toBe('Nothing carried to reload from: Pistol Rounds or AP Rounds');
    await userEvent.click(at(1).getByRole('button', { name: 'FIRE Pistol AMMO' }));
    expect(at(1).queryByRole('status')).toBeNull();
    s.answer(null);
    expect((await waitFor(() => at(1).getByRole('status'))).textContent).toBe('No answer from the server: try again');
  });

  it('no FIRE or RELOAD where the sheet can\'t send them; the count still in words', () => {
    show([line('Pistol', { counts: { ammo: 4 } })]);
    expect(at(0).getByRole('note', { name: 'Pistol AMMO: 4 / 6' })).toBeTruthy();
    expect(at(0).queryByRole('button', { name: /AMMO$/ })).toBeNull();
  });
});

describe('the numbers worked out on the character (8e1; mockup gear-table, answered 2026-11-25)', () => {
  const TYPED: ItemsShown = {
    ...ITEMS,
    list: [
      ...ITEMS.list,
      { id: 'striker', label: 'Bone Striker', needs: 'carried', features: [], type: 'weapons', values: { damage: '1d8 + @str_mod + 3 SLASHING DMG' } },
      { id: 'javelin', label: 'Javelin', needs: 'carried', features: [], type: 'weapons', values: { damage: '1d6 + @str_mod PIERCING + 4d6 LIGHTNING DMG' } },
    ],
    damage_types: [{ id: 'slashing', name: 'Slashing', icon: 'blade' }, { id: 'piercing', name: 'Piercing', icon: 'point' }, { id: 'lightning', name: 'Lightning', icon: 'bolt' }],
  };
  const ok = (low: number, high: number, worked: unknown, used: { token: string; label: string; value: number }[] = []): GearDiceRead =>
    ({ ok: true, low, high, used, names: [], worked } as GearDiceRead);
  /** The server's answers, by text; each asking kept. */
  const server = (answers: Record<string, GearDiceRead>) => {
    const asked: string[][] = [];
    return { asked, read: async (texts: string[]) => { asked.push(texts); return texts.map((t) => answers[t] ?? { ok: false, error: 'Nothing to roll' }); } };
  };
  const ANSWERS: Record<string, GearDiceRead> = {
    '2d6': ok(2, 12, [{ dice: [{ count: 2, sides: 6 }], add: 0, type: null }]),
    '1d8 + @str_mod + 3 SLASHING DMG': ok(8, 15, [{ dice: [{ count: 1, sides: 8 }], add: 7, type: 'SLASHING' }], [{ token: '@str_mod', label: 'STR mod', value: 4 }]),
    '1d6 + @str_mod PIERCING + 4d6 LIGHTNING DMG': ok(9, 34, [{ dice: [{ count: 1, sides: 6 }], add: 4, type: 'PIERCING' }, { dice: [{ count: 4, sides: 6 }], add: 0, type: 'LIGHTNING' }]),
    '1d20 + @str_mod': ok(5, 24, [{ dice: [{ count: 1, sides: 20 }], add: 4, type: null }]),
    '10 - 1d4': ok(6, 9, null),
  };
  const rolled: [number, string][] = [];
  const roll = (line: number, column: string) => { rolled.push([line, column]); };
  const button = (i: number) => at(i - 1).getByRole('button', { name: /^Roll .* DAMAGE$/ });

  it('the sum done as the button, its type\'s icon in it; pressed, the roll ROLL made; its "?" saying the formula and the sum', async () => {
    const s = server(ANSWERS);
    show([line('Bone Striker')], { items: TYPED, onGearRoll: roll, onReadGearLines: s.read });
    await waitFor(() => expect(button(1).textContent).toBe('1d8+7'));
    expect(button(1).querySelector('svg')).toBeTruthy();
    // Not ROLL beside it any more, nor the formula as words.
    expect(screen.queryByText('ROLL')).toBeNull();
    expect(screen.queryByText('1d8 + @str_mod + 3 SLASHING DMG')).toBeNull();
    await userEvent.click(button(1));
    expect(rolled.at(-1)).toEqual([0, 'damage']);
    const hint = screen.getByRole('note', { name: /^1d8 \+ @str_mod \+ 3 SLASHING DMG · / });
    expect(hint.getAttribute('aria-label')).toBe('1d8 + @str_mod + 3 SLASHING DMG · on this character 1d8 + STR mod (4) + 3 SLASHING DMG = 1d8 + 7 SLASHING (8 to 15)');
    // Every box read in one asking.
    expect(s.asked).toEqual([['1d8 + @str_mod + 3 SLASHING DMG']]);
  });

  it('TYPE (2026-12-18): a head after DAMAGE, each type\'s icon named when hovered, once each; none, a dash; the button the dice alone', async () => {
    class Seen { constructor(private fn: (e: { contentRect: { width: number } }[]) => void) {} observe() { this.fn([{ contentRect: { width: 900 } }]); } disconnect() {} }
    vi.stubGlobal('ResizeObserver', Seen);
    show([line('Bone Striker'), line('Javelin'), line('Pistol')], { items: TYPED, onGearRoll: roll, onReadGearLines: server(ANSWERS).read });
    await waitFor(() => expect(button(1).textContent).toBe('1d8+7'));
    expect(screen.getByText('TYPE')).toBeTruthy();
    expect(button(1).querySelector('svg')).toBeNull();
    const striker = at(0).getByRole('img', { name: 'SLASHING' });
    expect([striker.getAttribute('title'), !!striker.querySelector('svg')]).toEqual(['SLASHING', true]);
    expect(within(at(1).getByRole('group', { name: 'Javelin damage type' })).getAllByRole('img').map((i) => i.getAttribute('title'))).toEqual(['PIERCING', 'LIGHTNING']);
    expect(at(2).getByLabelText('Pistol: no damage type').textContent).toBe('—');
    // Before the server has worked it out: its words, the dice alone.
    cleanup();
    show([line('Bone Striker')], { items: TYPED, onGearRoll: roll });
    expect(at(0).getByRole('note', { name: /^Bone Striker DAMAGE/ }).textContent).toMatch(/^1d8 \+ @str_mod \+ 3ROLL$/);
    // Two DAMAGE columns of one type: its icon once.
    cleanup();
    const two: ItemsShown = { ...TYPED, types: [{ ...TYPED.types![0], columns: [{ id: 'one', label: 'One handed', kind: 'damage' }, { id: 'two', label: 'Two handed', kind: 'damage' }] }, TYPED.types![1]],
      list: [{ id: 'blade', label: 'Blade', needs: 'carried', features: [], type: 'weapons', values: { one: '1d8 SLASHING DMG', two: '1d10 SLASHING DMG' } }] };
    show([line('Blade')], { items: two, onGearRoll: roll });
    expect(within(at(0).getByRole('group', { name: 'Blade damage type' })).getAllByRole('img').map((i) => i.getAttribute('title'))).toEqual(['SLASHING']);
    vi.unstubAllGlobals();
  });

  it('several parts each with its type; a lone d20 its bonus; the item\'s faint, the line\'s own bright', async () => {
    const withHit: ItemsShown = { ...TYPED, types: [{ ...TYPED.types![0], columns: [...TYPED.types![0].columns, { id: 'hit', label: 'HIT', kind: 'dice' }] }, TYPED.types![1]] };
    const s = server(ANSWERS);
    show([line('Javelin'), line('Pistol', { values: { hit: '1d20 + @str_mod' } })], { items: withHit, onGearRoll: roll, onReadGearLines: s.read });
    await waitFor(() => expect(within(button(1)).getAllByTestId('worked').map((w) => w.textContent)).toEqual(['1d6+4', '4d6']));
    expect(button(1).querySelectorAll('svg')).toHaveLength(2);
    const hit = screen.getByRole('button', { name: 'Roll Pistol HIT' });
    expect(hit.textContent).toBe('+4');
    expect(hit.style.fontSize).toBe('0.85rem');
    expect(button(2).textContent).toBe('2d6');
    expect(button(2).style.fontSize).toBe('0.72rem');
    // Pistol's DAMAGE is its item's (faint); its HIT its own (bright).
    expect(button(2).style.opacity).toBe('0.85');
    expect(hit.style.opacity).toBe('1');
    expect(s.asked).toHaveLength(1);
    expect([...s.asked[0]].sort()).toEqual(['1d20 + @str_mod', '1d6 + @str_mod PIERCING + 4d6 LIGHTNING DMG', '2d6']);
  });

  it('no plain sum: as typed with ROLL and a "?"; won\'t roll: as typed, no button, the "?" saying why', async () => {
    const s = server(ANSWERS);
    show([line('Odd', { type: 'weapons', values: { damage: '10 - 1d4' } }), line('Bad', { type: 'weapons', values: { damage: '1d6 + @gone' } })],
      { items: TYPED, onGearRoll: roll, onReadGearLines: s.read });
    await waitFor(() => expect(screen.getByRole('note', { name: /^10 - 1d4: / })).toBeTruthy());
    expect(button(1).textContent).toBe('ROLL');
    expect(screen.getByRole('note', { name: /^10 - 1d4: / }).getAttribute('aria-label')).toBe('10 - 1d4: 6 to 9');
    expect(screen.queryByRole('button', { name: 'Roll Bad DAMAGE' })).toBeNull();
    expect(screen.getByRole('note', { name: '1d6 + @gone: Nothing to roll. It won\'t roll.' })).toBeTruthy();
    expect(screen.getByText('1d6 + @gone')).toBeTruthy();
  });

  it('until read, or with nobody to ask, or nothing to roll with: as before, words and ROLL', async () => {
    let answer!: (v: GearDiceRead[] | null) => void;
    show([line('Bone Striker')], { items: TYPED, onGearRoll: roll, onReadGearLines: () => new Promise((r) => { answer = r; }) });
    expect(button(1).textContent).toBe('ROLL');
    expect(screen.getByText('1d8 + @str_mod + 3 SLASHING DMG')).toBeTruthy();
    // No answer at all (the connection down): still as before.
    await waitFor(() => expect(answer).toBeTruthy());
    await act(async () => { answer(null); });
    expect(button(1).textContent).toBe('ROLL');
    cleanup();
    show([line('Bone Striker')], { items: TYPED, onGearRoll: roll });
    expect(button(1).textContent).toBe('ROLL');
    cleanup();
    // Read only with no ROLL (nothing to roll with): not asked at all.
    const s = server(ANSWERS);
    show([line('Bone Striker')], { items: TYPED, onReadGearLines: s.read });
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    expect(s.asked).toHaveLength(0);
  });

  it('an answer to an older asking, come late, is not drawn over the newer one', async () => {
    const answers: ((v: GearDiceRead[] | null) => void)[] = [];
    const read = () => new Promise<GearDiceRead[] | null>((r) => { answers.push(r); });
    const at = (add: number) => [ok(1 + add, 8 + add, [{ dice: [{ count: 1, sides: 8 }], add, type: 'SLASHING' }])];
    show([line('Bone Striker')], { items: TYPED, onGearRoll: roll, onReadGearLines: read });
    await waitFor(() => expect(answers).toHaveLength(1));
    act(() => outside.set({ str: 20 }));
    await waitFor(() => expect(answers).toHaveLength(2));
    await act(async () => { answers[1](at(8)); });
    await waitFor(() => expect(button(1).textContent).toBe('1d8+8'));
    // The first asking's answer, late: the sheet has moved on.
    await act(async () => { answers[0](at(7)); });
    expect(button(1).textContent).toBe('1d8+8');
  });

  it('asked again when the sheet changes, the numbers following its stats; the last ones kept meanwhile', async () => {
    let str = 4;
    const asked: string[][] = [];
    const read = async (texts: string[]) => { asked.push(texts); return texts.map(() => ok(1 + str + 3, 8 + str + 3, [{ dice: [{ count: 1, sides: 8 }], add: str + 3, type: 'SLASHING' }])); };
    show([line('Bone Striker')], { items: TYPED, onGearRoll: roll, onReadGearLines: read });
    await waitFor(() => expect(button(1).textContent).toBe('1d8+7'));
    str = 5;
    act(() => outside.set({ str: 20, str_mod: 5 }));
    // Kept while asking.
    expect(button(1).textContent).toBe('1d8+7');
    await waitFor(() => expect(button(1).textContent).toBe('1d8+8'));
    expect(asked).toHaveLength(2);
  });
});

describe('its row (8e2a; mockup gear-table)', () => {
  /** The browser saying the ACTIONS tab is `width` wide. */
  const drawnAt = (width: number) => {
    class Seen { constructor(private fn: (e: { contentRect: { width: number } }[]) => void) {} observe() { this.fn([{ contentRect: { width } }]); } disconnect() {} }
    vi.stubGlobal('ResizeObserver', Seen);
  };
  afterEach(() => vi.unstubAllGlobals());
  const TWO: ItemsShown = {
    ...ITEMS,
    types: [{ ...ITEMS.types![0], columns: [{ id: 'one', label: 'One handed', kind: 'damage' }, { id: 'two', label: 'Two handed', kind: 'damage' }, ...ITEMS.types![0].columns.filter((c) => c.id !== 'damage')] }, ITEMS.types![1]],
    list: [{ id: 'striker', label: 'Bone Striker', needs: 'carried', features: [], type: 'weapons', values: { one: '1d8', two: '1d10', range: '5 ft.', ammo: 6 } }, ...ITEMS.list],
  };

  it('every DAMAGE under one head, a button each, each named where there are two', () => {
    drawnAt(900);
    show([line('Bone Striker')], { items: TWO, onGearRoll: () => {} });
    const cell = at(0).getByRole('button', { name: 'Roll Bone Striker One handed' }).closest('div')!;
    expect(within(cell).getByRole('button', { name: 'Roll Bone Striker Two handed' })).toBeTruthy();
    expect(within(cell).getByText('ONE HANDED')).toBeTruthy();
    expect(within(cell).getByText('TWO HANDED')).toBeTruthy();
    // One DAMAGE: its own head, no name beside it.
    cleanup();
    drawnAt(900);
    show([line('Pistol')], { items: ITEMS, onGearRoll: () => {} });
    expect(at(0).getByRole('button', { name: 'Roll Pistol DAMAGE' }).closest('div')!.textContent).not.toMatch(/DAMAGE/);
  });

  it('narrow: what fits in the row, the rest folded under it, named; a COUNT that reloads folded with what is carried beside it', () => {
    drawnAt(480);
    show([line('Pistol'), line('Pistol Rounds', { type: 'gear', qty: 24, carry: 'readied' }), line('AP Rounds', { type: 'gear', qty: 6 }), line('AP Rounds', { type: 'gear', qty: 40, carry: 'stash' })],
      { items: ITEMS, onGearCount: async () => ({ ok: true, now: 6, most: 6 }) });
    const ammo = at(0).getByRole('note', { name: 'Pistol AMMO: 6 / 6' });
    expect(ammo.textContent).toMatch(/^AMMO/);
    expect(at(0).getByRole('note', { name: 'Pistol AMMO carried' }).textContent).toBe('· PISTOL ROUNDS ×24 · AP ROUNDS ×6 CARRIED');
    expect(at(0).getByRole('note', { name: 'Pistol RANGE: 30 m' }).textContent).toBe('RANGE30 m');
    // Each folded on a line of its own.
    expect((ammo.parentElement as HTMLElement).style.flexDirection).toBe('column');
  });
});
