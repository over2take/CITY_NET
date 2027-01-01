import React from 'react';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, act, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SheetRenderer } from '../SheetRenderer';
import type { SheetTemplate } from '../../sheets';
import type { SheetVitals } from '../../sheets/vitals';
import type { SheetToken } from '../../sheets/types';
import { createRequire } from 'module';
import { forgetConditionLists } from '../../hooks/useConditionList';
import { REST_CALL_KEY, WORKED_KEY, type RestingShown } from '../../sheets/choicesShown';

// The game's conditions as the server lists them (as TokenConditions.test.tsx gets them).
const GAME = createRequire(import.meta.url)('../../../../backend/systemBuilder/conditions.js').conditionsOf({
  conditions: { poisoned: { ends: 'rounds', rounds: 3, description: 'Sick.', modifiers: [{ target: 'all_rolls', amount: -1 }] } },
});

/**
 * The vitals strip (8s3b; mockup vitals-strip.html, approved 2026-11-17): under the sheet header's HP bar, an amount,
 * DAMAGE (the HEALTH window's word), HEAL and TEMP sent through the HEALTH window's own route; HEALTH ▾ or a click on the HP bar opening HEALTH's own
 * panel in place; CREATE HEALTH RECORD with no token; and another health model changed in that panel instead.
 */

const TOKEN: SheetToken = { id: 7, name: 'KES', shape: 'rhombus', owner: 'kes', hp_current: 14, hp_max: 20, hp_temp: 3, conditions: '[]', injuries: '{}' };
const template = {
  id: 'generic', name: 'Generic', tabs: ['STATS'],
  header: { nameField: 'name', hpField: 'hp', hpMaxField: 'hp_max' },
  sections: [{ id: 'stats', label: 'STATS', layout: 'list', tab: 'STATS', fields: [{ id: 'name', label: 'Name', type: 'text' }] }],
} as unknown as SheetTemplate;

/** A socket that answers a custom system's health view with `model`, as the server does. */
const socketWith = (model: string | null, more: Record<string, unknown> = {}) => {
  const handlers = new Map<string, ((...a: unknown[]) => void)[]>();
  return {
    emit: vi.fn((e: string, p: { location_id: number }) => {
      if (e === 'requestHealthView' && model) queueMicrotask(() => (handlers.get('healthView') ?? []).forEach((fn) => fn({ location_id: p.location_id, model, ...more })));
    }),
    on: (e: string, fn: (...a: unknown[]) => void) => { handlers.set(e, [...(handlers.get(e) ?? []), fn]); },
    off: (e: string, fn: (...a: unknown[]) => void) => { handlers.set(e, (handlers.get(e) ?? []).filter((f) => f !== fn)); },
  };
};

let fetched: { url: string; init: RequestInit }[];
let answer: { ok: boolean; body: unknown };
beforeEach(() => {
  fetched = [];
  answer = { ok: true, body: {} };
  forgetConditionLists();
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    if (url.startsWith('/api/systems/conditions/')) return { ok: true, status: 200, json: async () => GAME };
    // What the token's character resists (8b3c2b): none yet, the GM's to add.
    if (url.endsWith('/resistances') && !init?.method) return { ok: true, status: 200, json: async () => ({ on: true, types: [], worked: {}, hand: [], may: { add: true, vulnerable: true } }) };
    fetched.push({ url, init });
    return { ok: answer.ok, status: answer.ok ? 200 : 403, json: async () => answer.body };
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const draw = (over: Partial<SheetVitals> = {}, more: { onOpenLink?: () => void; readOnly?: boolean; onRestTake?: (rest: string) => void; gm?: boolean; resting?: RestingShown; data?: Record<string, unknown> } = {}) => {
  const vitals: SheetVitals = { token: TOKEN, owner: 'kes', system: 'generic', authToken: 'tok', socket: socketWith(null), reload: vi.fn(), ...over };
  const { resting, data = {}, ...rest } = more;
  render(<SheetRenderer template={{ ...template, resting } as SheetTemplate} data={{ name: 'Kes', hp: 14, hp_max: 20, ...data } as never} onFieldChange={() => {}} vitals={vitals} {...rest} />);
  return vitals;
};
const healthCalls = () => fetched.filter((f) => f.url === '/api/locations/7/health').map((f) => ({ body: JSON.parse(String(f.init.body)), auth: (f.init.headers as Record<string, string>).Authorization, method: f.init.method }));
const amount = () => screen.getByRole('spinbutton', { name: 'Amount of HP' });

describe('DAMAGE, HEAL and TEMP', () => {
  it('each sent through the health route on the player\'s token, with their sign-in, the amount cleared after', async () => {
    draw();
    await userEvent.type(amount(), '5');
    await userEvent.click(screen.getByRole('button', { name: 'DAMAGE' }));
    expect(healthCalls()).toEqual([{ method: 'PUT', auth: 'Bearer tok', body: { action: 'damage', amount: 5 } }]);
    expect((amount() as HTMLInputElement).value).toBe('');
    await userEvent.type(amount(), '3');
    await userEvent.click(screen.getByRole('button', { name: 'HEAL' }));
    // TEMP: click it, type, Enter.
    await userEvent.click(screen.getByRole('button', { name: 'Temp HP: 3. Click to set it' }));
    const temp = screen.getByRole('spinbutton', { name: 'Temp HP' });
    expect((temp as HTMLInputElement).value).toBe('3');
    await userEvent.clear(temp);
    await userEvent.type(temp, '4{Enter}');
    expect(healthCalls().slice(1).map((c) => c.body)).toEqual([{ action: 'heal', amount: 3 }, { action: 'set_temp', amount: 4, hp_temp: 4 }]);
    // Back to the number once set.
    await vi.waitFor(() => expect(screen.queryByRole('spinbutton', { name: 'Temp HP' })).toBeNull());
  });

  it('an amount typed while the last is still being answered is kept; one refused, or never answered, is back in the box unless another was typed (2026-12-27)', async () => {
    const box = () => (amount() as HTMLInputElement).value;
    let reply: (answer: unknown) => void = () => {}, fail = () => {};
    draw();
    vi.stubGlobal('fetch', vi.fn(() => new Promise((done, no) => { reply = done; fail = () => no(new Error('gone')); })));
    const damage = async (n: string) => { await userEvent.clear(amount()); await userEvent.type(amount(), n); await userEvent.click(screen.getByRole('button', { name: 'DAMAGE' })); };
    const answered = async (how: () => void) => { how(); await vi.waitFor(() => expect((screen.getByRole('button', { name: 'DAMAGE' }) as HTMLButtonElement).disabled).toBe(false)); };
    const no = { ok: false, json: async () => ({ error: 'NO' }) };
    await damage('8');
    expect(box()).toBe('');
    await userEvent.type(amount(), '20');
    await answered(() => reply({ ok: true, json: async () => ({}) }));
    expect(box()).toBe('20');
    await damage('7');
    await answered(() => reply(no));
    expect(box()).toBe('7');
    await damage('6');
    await userEvent.type(amount(), '9');
    await answered(() => reply(no));
    expect(box()).toBe('9');
    await damage('5');
    await answered(fail);
    expect(box()).toBe('5');
    // Setting TEMP has nothing to do with it.
    await userEvent.click(screen.getByRole('button', { name: 'Temp HP: 3. Click to set it' }));
    await userEvent.type(screen.getByRole('spinbutton', { name: 'Temp HP' }), '{Enter}');
    expect(box()).toBe('5');
  });

  it('a minus typed in TEMP is 0, in MAX nothing; a token stored below 0 before reads as none (2026-12-17)', async () => {
    draw({ token: { ...TOKEN, hp_temp: -4 } });
    await userEvent.click(screen.getByRole('button', { name: 'Temp HP: 0. Click to set it' }));
    await userEvent.type(screen.getByRole('spinbutton', { name: 'Temp HP' }), '-6{Enter}');
    // Once the TEMP is sent: every button waits on the one before.
    await vi.waitFor(() => expect((screen.getByRole('button', { name: /^Max HP/ }) as HTMLButtonElement).disabled).toBe(false));
    await userEvent.click(screen.getByRole('button', { name: /^Max HP/ }));
    const max = screen.getByRole('spinbutton', { name: 'Max HP' });
    await userEvent.clear(max);
    await userEvent.type(max, '-9{Enter}');
    // A MAX of 0 the strip never sends: only the TEMP's 0 went.
    await new Promise((r) => setTimeout(r, 50));
    expect(healthCalls().map((c) => c.body)).toEqual([{ action: 'set_temp', amount: 0, hp_temp: 0 }]);
  });

  it('Enter damages; no amount damages or heals nothing, but TEMP emptied clears it; Escape leaves it', async () => {
    const { socket } = draw();
    await userEvent.type(amount(), '2{Enter}');
    expect(healthCalls().map((c) => c.body)).toEqual([{ action: 'damage', amount: 2 }]);
    // A built-in game is one pool: no custom model asked for.
    expect((socket as unknown as { emit: ReturnType<typeof vi.fn> }).emit).not.toHaveBeenCalledWith('requestHealthView', expect.anything());
    await userEvent.click(screen.getByRole('button', { name: 'DAMAGE' }));
    await userEvent.click(screen.getByRole('button', { name: 'HEAL' }));
    await userEvent.click(screen.getByRole('button', { name: /^Temp HP/ }));
    await userEvent.type(screen.getByRole('spinbutton', { name: 'Temp HP' }), '9{Escape}');
    expect(screen.queryByRole('spinbutton', { name: 'Temp HP' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /^Temp HP/ }));
    await userEvent.clear(screen.getByRole('spinbutton', { name: 'Temp HP' }));
    await userEvent.keyboard('{Enter}');
    expect(healthCalls().map((c) => c.body)).toEqual([{ action: 'damage', amount: 2 }, { action: 'set_temp', amount: 0, hp_temp: 0 }]);
  });

  it('MAX set by clicking it (8s4a): typed in place, Enter sends it as HEALTH\'s SET; the same or nothing sends nothing; Escape leaves it', async () => {
    draw();
    await userEvent.click(screen.getByRole('button', { name: 'Max HP' }));
    const max = screen.getByRole('spinbutton', { name: 'Max HP' }) as HTMLInputElement;
    expect(max.value).toBe('20');
    expect(max.className).toContain('in-place-number');
    expect(max.style.borderBottom).toBe('2px solid var(--cyan)');
    expect(max.style.width).toBe('2.4ch');
    await userEvent.clear(max);
    await userEvent.type(max, '24{Enter}');
    expect(healthCalls().map((c) => c.body)).toEqual([{ action: 'set_max', amount: 24, hp_max: 24 }]);
    await vi.waitFor(() => expect(screen.queryByRole('spinbutton', { name: 'Max HP' })).toBeNull());
    // The same number, nothing typed, or Escape: back to the number, nothing sent.
    await userEvent.click(screen.getByRole('button', { name: 'Max HP' }));
    await userEvent.keyboard('{Enter}');
    expect(screen.queryByRole('spinbutton', { name: 'Max HP' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Max HP' }));
    await userEvent.clear(screen.getByRole('spinbutton', { name: 'Max HP' }));
    await userEvent.keyboard('{Enter}');
    expect(screen.queryByRole('spinbutton', { name: 'Max HP' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Max HP' }));
    await userEvent.type(screen.getByRole('spinbutton', { name: 'Max HP' }), '9{Escape}');
    expect(screen.queryByRole('spinbutton', { name: 'Max HP' })).toBeNull();
    expect(healthCalls()).toHaveLength(1);
    // Left by clicking away: sent.
    await userEvent.click(screen.getByRole('button', { name: 'Max HP' }));
    await userEvent.clear(screen.getByRole('spinbutton', { name: 'Max HP' }));
    await userEvent.type(screen.getByRole('spinbutton', { name: 'Max HP' }), '30');
    await userEvent.click(screen.getByRole('button', { name: 'HEAL' }));
    expect(healthCalls().map((c) => c.body)[1]).toEqual({ action: 'set_max', amount: 30, hp_max: 30 });
    // TEMP typed in place too, as wide as its number.
    await userEvent.click(screen.getByRole('button', { name: /^Temp HP/ }));
    const temp = screen.getByRole('spinbutton', { name: 'Temp HP' }) as HTMLInputElement;
    expect(temp.className).toContain('in-place-number');
    expect(temp.style.width).toBe('2.4ch');
  });

  it('shows the token\'s CURRENT, MAX and TEMP (-- with none), and what the server refused', async () => {
    draw({ token: { ...TOKEN, hp_temp: 0 } });
    expect(screen.getByLabelText('Current HP').textContent).toBe('14');
    expect(screen.getByLabelText('Max HP').textContent).toBe('20');
    expect(screen.getByRole('button', { name: 'Temp HP: 0. Click to set it' }).textContent).toBe('--');
    // CURRENT colored as the bar is: over half, a quarter to half, a quarter or less.
    for (const [hp, color] of [[14, 'var(--green)'], [8, 'var(--warning)'], [5, 'var(--danger)']] as const) {
      cleanup();
      draw({ token: { ...TOKEN, hp_current: hp } });
      expect(screen.getByLabelText('Current HP').style.color, String(hp)).toBe(color);
    }
    cleanup();
    draw();
    answer = { ok: false, body: { error: 'Not your token' } };
    await userEvent.type(amount(), '1');
    await userEvent.click(screen.getByRole('button', { name: 'DAMAGE' }));
    expect(screen.getByRole('alert').textContent).toBe('Not your token');
    // Kept for another go.
    expect((amount() as HTMLInputElement).value).toBe('1');
  });
});

describe('CWN\'s STIM', () => {
  it('on the strip in CWN alone, sent as HEALTH\'s STIM_HEAL; strain maxed said as the server says it', async () => {
    draw();
    expect(screen.queryByRole('button', { name: 'STIM +1 STRAIN' })).toBeNull();
    cleanup();
    draw({ system: 'cities_without_number' });
    await userEvent.type(amount(), '4');
    await userEvent.click(screen.getByRole('button', { name: 'STIM +1 STRAIN' }));
    expect(healthCalls().map((c) => c.body)).toEqual([{ action: 'stim_heal', amount: 4 }]);
    answer = { ok: false, body: { error: 'STRAIN MAXED — NO STIM BENEFIT' } };
    await userEvent.type(amount(), '2');
    await userEvent.click(screen.getByRole('button', { name: 'STIM +1 STRAIN' }));
    expect(screen.getByRole('alert').textContent).toBe('STRAIN MAXED — NO STIM BENEFIT');
  });
});

describe('HEALTH here', () => {
  it('HP DETAILS ▾ (once HIT POINTS ▾) and a click on the HP bar open and close HEALTH\'s own panel; the linked window isn\'t asked', async () => {
    const onOpenLink = vi.fn();
    draw({}, { onOpenLink });
    expect(screen.queryByRole('region', { name: 'Health' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /^HP DETAILS/ }));
    const region = screen.getByRole('region', { name: 'Health' });
    // HEALTH's own panel without what the strip already has (8s4b; the user, 2026-11-24): no heart monitor or numbers, only
    // INJURIES, centered; not a second DAMAGE, HEAL, amount or TEMP (2026-11-17), nor the conditions, chips under the box (8s3c).
    expect(region.textContent).not.toContain('14 / 20');
    expect(within(region).queryByRole('img', { name: /^Heart monitor/ })).toBeNull();
    const injuries = within(region).getByRole('button', { name: 'Injuries' });
    expect((injuries.parentElement as HTMLElement).style.justifyContent).toBe('center');
    expect(injuries.parentElement!.textContent).toBe('INJURIES');
    // RESISTANCES and VULNERABILITIES under INJURIES (8b3c2b).
    const resist = await within(region).findByRole('region', { name: 'Resistances' });
    expect(within(region).getByRole('region', { name: 'Vulnerabilities' })).toBeTruthy();
    expect(injuries.compareDocumentPosition(resist) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(region).queryByRole('region', { name: 'Conditions' })).toBeNull();
    expect(within(region).queryByRole('button', { name: '+ CONDITION' })).toBeNull();
    // MAX is set on the strip now (8s4a): not twice.
    expect(within(region).queryByRole('spinbutton', { name: 'Max HP' })).toBeNull();
    for (const name of ['DAMAGE', 'HEAL']) expect(within(region).queryByRole('button', { name }), name).toBeNull();
    for (const name of ['Amount', 'Temp HP']) expect(within(region).queryByRole('spinbutton', { name }), name).toBeNull();
    const bar = screen.getByTitle('Synced with your token: click to open HEALTH here');
    expect(bar.getAttribute('aria-expanded')).toBe('true');
    await userEvent.click(bar);
    expect(screen.queryByRole('region', { name: 'Health' })).toBeNull();
    await userEvent.click(bar);
    expect(screen.getByRole('region', { name: 'Health' })).toBeTruthy();
    expect(onOpenLink).not.toHaveBeenCalled();
  });

  it('INJURIES opens the injury map in place; a part clicked is saved on the token, as the HEALTH window does (8s4b)', async () => {
    draw();
    await userEvent.click(screen.getByRole('button', { name: /^HP DETAILS/ }));
    const region = screen.getByRole('region', { name: 'Health' });
    await userEvent.click(within(region).getByRole('button', { name: 'Injuries' }));
    expect(within(region).getByText('INJURY_MAP')).toBeTruthy();
    await userEvent.click(within(region).getByRole('button', { name: 'HEAD' }));
    const saved = fetched.filter((f) => f.url === '/api/locations/7/injuries');
    expect(saved.map((f) => ({ body: JSON.parse(String(f.init.body)), auth: (f.init.headers as Record<string, string>).Authorization }))).toEqual([{ body: { injuries: { head: true } }, auth: 'Bearer tok' }]);
    expect(within(region).getByRole('button', { name: 'HEAD' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('without the strip (another\'s sheet, or read only) the HP bar opens the linked window as before, and there is no strip', async () => {
    const onOpenLink = vi.fn();
    render(<SheetRenderer template={template} data={{ name: 'Kes', hp: 14, hp_max: 20 } as never} onFieldChange={() => {}} onOpenLink={onOpenLink} />);
    await userEvent.click(screen.getByTitle(/click to open/));
    expect(onOpenLink).toHaveBeenCalledWith('token_hp');
    expect(screen.queryByRole('group', { name: 'Vitals' })).toBeNull();
    cleanup();
    draw({}, { readOnly: true });
    expect(screen.queryByRole('group', { name: 'Vitals' })).toBeNull();
  });
});

describe('no token on the map', () => {
  it('says so, and CREATE HEALTH RECORD makes the player\'s, then asks for the sheet again', async () => {
    const onOpenLink = vi.fn();
    const vitals = draw({ token: null }, { onOpenLink });
    // The HP bar opens the map's HEALTH as before, which offers the same.
    await userEvent.click(screen.getByTitle(/click to open/));
    expect(onOpenLink).toHaveBeenCalledWith('token_hp');
    expect(screen.getByRole('group', { name: 'Vitals' }).textContent).toContain('NO TOKEN ON THE MAP');
    expect(screen.queryByRole('button', { name: 'DAMAGE' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'CREATE HEALTH RECORD' }));
    const made = fetched.find((f) => f.url === '/api/locations');
    expect(made?.init.method).toBe('POST');
    expect(JSON.parse(String(made!.init.body))).toMatchObject({ shape: 'rhombus', owner: 'kes', name: 'kes' });
    await vi.waitFor(() => expect(vitals.reload).toHaveBeenCalled());
    // The bar opens nothing: there is no token to show.
    expect(screen.queryByTitle('Synced with your token: click to open HEALTH here')).toBeNull();
  });
});

describe('a custom system\'s other health models', () => {
  const SYS = 'sys_0a1b2c3d4e5f6a7b';
  it('one pool: DAMAGE and HEAL as any', async () => {
    draw({ system: SYS, socket: socketWith('pool') });
    await act(async () => {});
    expect(screen.getByRole('button', { name: 'DAMAGE' })).toBeTruthy();
  });

  it('another model: no amount, changed in HEALTH ▾', async () => {
    draw({ system: SYS, socket: socketWith('wounds') });
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: 'DAMAGE' })).toBeNull());
    expect(screen.queryByRole('spinbutton', { name: 'Amount of HP' })).toBeNull();
    expect(screen.getByRole('button', { name: /^HEALTH/ })).toBeTruthy();
    // Its conditions under it, as chips, and not again in HEALTH (8s3c).
    expect(screen.getAllByRole('region', { name: 'Conditions' })).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: /^HEALTH/ }));
    const health = screen.getByRole('region', { name: 'Health' });
    expect(within(health).queryByRole('region', { name: 'Conditions' })).toBeNull();
    // As one pool's (8s4b): no heart monitor under the strip, INJURIES centered.
    expect(within(health).queryByRole('img', { name: /^Heart monitor/ })).toBeNull();
    expect((within(health).getByRole('button', { name: 'Injuries' }).parentElement as HTMLElement).style.justifyContent).toBe('center');
  });

  it('no health at all: no strip, the conditions still (8s3c)', async () => {
    draw({ system: SYS, socket: socketWith('none') });
    await vi.waitFor(() => expect(screen.queryByRole('group', { name: 'Vitals' })).toBeNull());
    expect(screen.getByRole('region', { name: 'Conditions' })).toBeTruthy();
  });
});

describe('conditions under the box (8s3c)', () => {
  const conditionCalls = () => fetched.filter((f) => f.url === '/api/locations/7/conditions').map((f) => ({ body: JSON.parse(String(f.init.body)), auth: (f.init.headers as Record<string, string>).Authorization }));

  it('the token\'s as chips, what each means on hover; a click opens it under the row, TAKE OFF takes it off with the player\'s sign-in, then the sheet is asked again (8a6c)', async () => {
    const vitals = draw({ token: { ...TOKEN, conditions: '[{"id":"poisoned"}]' } });
    const chips = await screen.findByRole('region', { name: 'Conditions' });
    const chip = await within(chips).findByRole('button', { name: 'Poisoned' });
    expect(chip.getAttribute('title')).toContain('Sick.');
    // No × on the chip any more (8a6c).
    expect(chip.textContent).toBe('POISON');
    expect(screen.queryByRole('button', { name: 'Take Poisoned off' })).toBeNull();
    await userEvent.click(chip);
    expect(chip.getAttribute('aria-expanded')).toBe('true');
    const open = screen.getByRole('group', { name: 'Poisoned' });
    expect(open.textContent).toContain('POISONED');
    expect(open.textContent).toContain('Sick.');
    // CLOSE and Escape close it; a second click on the chip does too.
    await userEvent.click(within(open).getByRole('button', { name: 'CLOSE' }));
    expect(screen.queryByRole('group', { name: 'Poisoned' })).toBeNull();
    await userEvent.click(chip);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: 'Poisoned' })).toBeNull();
    await userEvent.click(chip);
    await userEvent.click(chip);
    expect(screen.queryByRole('group', { name: 'Poisoned' })).toBeNull();
    expect(conditionCalls()).toEqual([]);
    await userEvent.click(chip);
    await userEvent.click(screen.getByRole('button', { name: 'Take Poisoned off' }));
    expect(conditionCalls()).toEqual([{ body: { conditions: [] }, auth: 'Bearer tok' }]);
    await vi.waitFor(() => expect(vitals.reload).toHaveBeenCalled());
    expect(screen.queryByRole('group', { name: 'Poisoned' })).toBeNull();
  });

  it('a row of their own over + CONDITION, AC and REST, there only while one is on (8a6c)', async () => {
    draw({ token: { ...TOKEN, melee_ac: 12, conditions: '[{"id":"poisoned"},{"id":"prone"}]' } }, { resting: { finish: 'sheet', rests: [{ id: 'short_rest', name: 'Short rest', spends: false }] } as RestingShown, onRestTake: vi.fn() });
    const chips = await screen.findByRole('region', { name: 'Conditions' });
    const poisoned = await within(chips).findByRole('button', { name: 'Poisoned' });
    const add = within(chips).getByRole('button', { name: 'Put on a condition' });
    // The chips' row first, then + CONDITION's line with the AC and REST ▾ on it; the chips not on that line.
    const line = add.parentElement!;
    expect(poisoned.parentElement).not.toBe(line);
    expect(poisoned.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(line).getByRole('button', { name: /AC 12/ })).toBeTruthy();
    expect(within(line).getByRole('button', { name: /^REST/ })).toBeTruthy();
    expect(within(poisoned.parentElement!).getByRole('button', { name: 'Prone' })).toBeTruthy();
    cleanup();
    draw({ token: { ...TOKEN, melee_ac: 12 } });
    const none = await screen.findByRole('region', { name: 'Conditions' });
    // Nothing on: + CONDITION's line alone, no empty row over it.
    expect(within(none).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Put on a condition', 'AC 12']);
    expect(within(none.firstElementChild as HTMLElement).getByRole('button', { name: 'Put on a condition' })).toBeTruthy();
  });

  it('+ CONDITION closes a chip opened, and a chip opened closes the list (8a6c)', async () => {
    draw({ token: { ...TOKEN, conditions: '[{"id":"poisoned"}]' } });
    const chips = await screen.findByRole('region', { name: 'Conditions' });
    await userEvent.click(await within(chips).findByRole('button', { name: 'Poisoned' }));
    await userEvent.click(within(chips).getByRole('button', { name: 'Put on a condition' }));
    expect(screen.queryByRole('group', { name: 'Poisoned' })).toBeNull();
    expect(screen.getByRole('listbox', { name: 'Put on a condition' })).toBeTruthy();
    await userEvent.click(within(chips).getByRole('button', { name: 'Poisoned' }));
    expect(screen.queryByRole('listbox', { name: 'Put on a condition' })).toBeNull();
    expect(screen.getByRole('group', { name: 'Poisoned' })).toBeTruthy();
  });

  describe('two lines at most, then +N (8a6c)', () => {
    // Laid out as a browser would: every chip 60 wide, the row 200, so three to a line (60 + 5 + 60 + 5 + 60).
    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(60);
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(200);
    });
    afterEach(() => vi.restoreAllMocks());
    const SEVEN = '[{"id":"poisoned"},{"id":"prone"},{"id":"blinded"},{"id":"stunned"},{"id":"grappled"},{"id":"bleeding"},{"id":"exhausted"}]';

    it('six fit in two lines; seven: five and "+2", whose list opens either', async () => {
      draw({ token: { ...TOKEN, conditions: SEVEN.replace(',{"id":"exhausted"}', '') } });
      const chips = await screen.findByRole('region', { name: 'Conditions' });
      await within(chips).findByRole('button', { name: 'Bleeding' });
      expect(within(chips).queryByRole('button', { name: /more conditions/ })).toBeNull();
      cleanup();
      draw({ token: { ...TOKEN, conditions: SEVEN } });
      const again = await screen.findByRole('region', { name: 'Conditions' });
      const more = await within(again).findByRole('button', { name: '2 more conditions' });
      expect(more.textContent).toBe('+2');
      expect(within(again).getByRole('button', { name: 'Grappled' })).toBeTruthy();
      expect(within(again).queryByRole('button', { name: 'Bleeding' })).toBeNull();
      await userEvent.click(more);
      const list = screen.getByRole('group', { name: 'More conditions' });
      expect(within(list).getAllByRole('button').map((b) => b.textContent)).toEqual(['BLEEDING', 'EXHAUSTED']);
      await userEvent.click(within(list).getByRole('button', { name: 'EXHAUSTED' }));
      expect(screen.getByRole('group', { name: 'Exhausted' }).textContent).toContain('EXHAUSTED');
      expect(screen.getByRole('button', { name: 'Take Exhausted off' })).toBeTruthy();
    });
  });

  it('+ CONDITION ▾ opens the game\'s list and ▴ closes it, as REST ▾ does; picking one puts it on', async () => {
    draw();
    const chips = await screen.findByRole('region', { name: 'Conditions' });
    const add = within(chips).getByRole('button', { name: 'Put on a condition' });
    expect([add.textContent, add.getAttribute('aria-expanded')]).toEqual(['+ CONDITION ▾', 'false']);
    await userEvent.click(add);
    expect([add.textContent, add.getAttribute('aria-expanded')]).toEqual(['+ CONDITION ▴', 'true']);
    await userEvent.click(await screen.findByRole('option', { name: /POISONED/ }));
    expect(conditionCalls().map((c) => c.body.conditions.map((x: { id: string }) => x.id))).toEqual([['poisoned']]);
    await userEvent.click(add);
    expect(screen.queryByRole('listbox', { name: 'Put on a condition' })).toBeNull();
    expect(add.textContent).toBe('+ CONDITION ▾');
  });

  it('none with no token, as nothing to put them on', () => {
    draw({ token: null });
    expect(screen.queryByRole('region', { name: 'Conditions' })).toBeNull();
  });
});

describe('REST ▾ (8s3c)', () => {
  const RESTING: RestingShown = { finish: 'sheet', rests: [{ id: 'short_rest', name: 'Short rest', spends: false }, { id: 'long_rest', name: 'Long rest', spends: false }] };

  it('opens the sheet\'s own RESTS in place: asked first, then taken', async () => {
    const onRestTake = vi.fn();
    draw({}, { resting: RESTING, onRestTake });
    expect(screen.queryByRole('region', { name: 'Take a rest' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /^REST/ }));
    const rests = screen.getByRole('region', { name: 'Take a rest' });
    await userEvent.click(within(rests).getByRole('button', { name: 'LONG REST' }));
    await userEvent.click(within(rests).getByRole('button', { name: 'REST' }));
    expect(onRestTake).toHaveBeenCalledWith('long_rest');
  });

  it('none where the game has no rests, nothing can take them, or rests are at the GM\'s call and none is called', () => {
    draw({}, { onRestTake: vi.fn() });
    expect(screen.queryByRole('button', { name: /^REST/ })).toBeNull();
    cleanup();
    draw({}, { resting: RESTING });
    expect(screen.queryByRole('button', { name: /^REST/ })).toBeNull();
    cleanup();
    draw({}, { resting: { ...RESTING, finish: 'call' }, onRestTake: vi.fn() });
    expect(screen.queryByRole('button', { name: /^REST/ })).toBeNull();
  });

  it('a rest the GM called says so, in the warning color, and opens by itself, a call that comes later too', async () => {
    const called = { [REST_CALL_KEY]: { rest: 'short_rest', name: 'Short rest' } };
    draw({}, { resting: { ...RESTING, finish: 'call' }, onRestTake: vi.fn(), data: called });
    const button = screen.getByRole('button', { name: /^REST · CALLED/ });
    // Open by itself, so filled in the warning color; solid, as the box's other buttons.
    expect([button.style.background, button.style.border, button.getAttribute('aria-expanded')]).toEqual(['var(--warning)', '1px solid var(--warning)', 'true']);
    expect(screen.getByRole('region', { name: 'Take a rest' })).toBeTruthy();
    cleanup();
    // Open, no call; then the GM calls one.
    const vitals: SheetVitals = { token: TOKEN, owner: 'kes', system: 'generic', authToken: 'tok', socket: socketWith(null), reload: vi.fn() };
    const t = { ...template, resting: RESTING } as SheetTemplate;
    const { rerender } = render(<SheetRenderer template={t} data={{ name: 'Kes' } as never} onFieldChange={() => {}} vitals={vitals} onRestTake={vi.fn()} />);
    expect(screen.queryByRole('region', { name: 'Take a rest' })).toBeNull();
    rerender(<SheetRenderer template={t} data={{ name: 'Kes', ...called } as never} onFieldChange={() => {}} vitals={vitals} onRestTake={vi.fn()} />);
    expect(screen.getByRole('region', { name: 'Take a rest' })).toBeTruthy();
  });

  it("with REST ▾, the tab's RESTS section isn't drawn as well; without the strip it is (the user, 2026-11-17)", () => {
    const withRests = { ...template, resting: RESTING, sections: [...template.sections, { id: 'rests', label: 'RESTS', layout: 'rests', tab: 'STATS', fields: [] }] } as unknown as SheetTemplate;
    const vitals: SheetVitals = { token: TOKEN, owner: 'kes', system: 'generic', authToken: 'tok', socket: socketWith(null), reload: vi.fn() };
    render(<SheetRenderer template={withRests} data={{ name: 'Kes' } as never} onFieldChange={() => {}} vitals={vitals} onRestTake={vi.fn()} />);
    expect(screen.queryByText(/─── RESTS ───/)).toBeNull();
    expect(screen.queryByRole('group', { name: 'Rests' })).toBeNull();
    cleanup();
    render(<SheetRenderer template={withRests} data={{ name: 'Kes' } as never} onFieldChange={() => {}} onRestTake={vi.fn()} />);
    expect(screen.getByText(/─── RESTS ───/)).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Rests' })).toBeTruthy();
  });

  it('with no token too: a rest needs none', async () => {
    draw({ token: null }, { resting: RESTING, onRestTake: vi.fn() });
    await userEvent.click(screen.getByRole('button', { name: /^REST/ }));
    expect(screen.getByRole('region', { name: 'Take a rest' })).toBeTruthy();
  });
});

describe('the box stands in for the HEALTH section, and shows the AC (8s3c, the user, 2026-11-17)', () => {
  const pair = { id: 'health', label: 'HEALTH', layout: 'grid', tab: 'STATS', columns: 2, fields: [
    { id: 'hp', label: 'HP', type: 'number', source: 'token_hp', maxField: 'hp_max' },
    { id: 'hp_max', label: 'HP MAX', type: 'number', source: 'token_hp_max' },
  ] };
  const vitals = (over: Partial<SheetVitals> = {}): SheetVitals => ({ token: TOKEN, owner: 'kes', system: 'generic', authToken: 'tok', socket: socketWith(null), reload: vi.fn(), ...over });
  const withSections = (sections: unknown[]) => ({ ...template, sections: [...template.sections, ...sections] } as unknown as SheetTemplate);

  it('a section of only the token\'s HP and max isn\'t drawn beside the box; one with more is; without the strip it is', () => {
    render(<SheetRenderer template={withSections([pair])} data={{ name: 'Kes', hp: 14, hp_max: 20 } as never} onFieldChange={() => {}} vitals={vitals()} />);
    expect(screen.queryByText(/─── HEALTH ───/)).toBeNull();
    cleanup();
    const mixed = { ...pair, fields: [...pair.fields, { id: 'stun', label: 'STUN', type: 'number' }] };
    render(<SheetRenderer template={withSections([mixed])} data={{ name: 'Kes', hp: 14, hp_max: 20 } as never} onFieldChange={() => {}} vitals={vitals()} />);
    expect(screen.getByText(/─── HEALTH ───/)).toBeTruthy();
    cleanup();
    render(<SheetRenderer template={withSections([pair])} data={{ name: 'Kes', hp: 14, hp_max: 20 } as never} onFieldChange={() => {}} />);
    expect(screen.getByText(/─── HEALTH ───/)).toBeTruthy();
    cleanup();
    render(<SheetRenderer template={withSections([pair])} data={{ name: 'Kes', hp: 14, hp_max: 20 } as never} onFieldChange={() => {}} vitals={vitals()} readOnly />);
    expect(screen.getByText(/─── HEALTH ───/)).toBeTruthy();
  });

  it('MAX says on hover what made it, in cyan, as the section did; plain with nothing added', () => {
    draw();
    expect(screen.getByLabelText('Max HP').getAttribute('title')).toBe('Click to set max HP');
    expect(screen.getByLabelText('Max HP').style.color).toBe('var(--green)');
    cleanup();
    // A feat adding 6 to the maximum, as SheetRenderer.health.test.tsx carries it; the section itself not drawn.
    const feats = { ...withSections([pair]), choices: [{ id: 'feats', one: 'Feat', many: 'Feats', options: [] }] } as unknown as SheetTemplate;
    render(<SheetRenderer template={feats} data={{ name: 'Kes', hp: 14, hp_max: 26, [WORKED_KEY]: { from: { hp_max: [{ feature: 'Tough', amount: 6 }] } } } as never}
      onFieldChange={() => {}} vitals={vitals()} />);
    const max = screen.getByLabelText('Max HP');
    expect(max.getAttribute('title')).toBe('20 → 26 (Tough +6)\nClick to set max HP');
    expect(max.style.color).toBe('var(--cyan)');
  });

  it('MAX set by hand over a formula (8s4a): the ADJUST said beside the bonus, from the token\'s own maximum', () => {
    const feats = { ...withSections([pair]), choices: [{ id: 'feats', one: 'Feat', many: 'Feats', options: [] }] } as unknown as SheetTemplate;
    render(<SheetRenderer template={feats} data={{ name: 'Kes', hp: 14, hp_max: 26, _max_adjust: 4, [WORKED_KEY]: { from: { hp_max: [{ feature: 'Tough', amount: 6 }] } } } as never}
      onFieldChange={() => {}} vitals={vitals({ token: { ...TOKEN, hp_max: 30 } })} />);
    expect(screen.getByLabelText('Max HP').getAttribute('title')).toBe('20 → 30 (Tough +6, adjusted +4)\nClick to set max HP');
    cleanup();
    render(<SheetRenderer template={withSections([pair])} data={{ name: 'Kes', hp: 14, hp_max: 20, _max_adjust: -3 } as never}
      onFieldChange={() => {}} vitals={vitals({ token: { ...TOKEN, hp_max: 17 } })} />);
    expect(screen.getByLabelText('Max HP').getAttribute('title')).toBe('20 → 17 (adjusted -3)\nClick to set max HP');
    expect(screen.getByLabelText('Max HP').style.color).toBe('var(--cyan)');
    cleanup();
    // Not a whole number: no ADJUST said.
    render(<SheetRenderer template={withSections([pair])} data={{ name: 'Kes', hp: 14, hp_max: 20, _max_adjust: 'x' } as never}
      onFieldChange={() => {}} vitals={vitals()} />);
    expect(screen.getByLabelText('Max HP').getAttribute('title')).toBe('Click to set max HP');
  });

  it("the token's armor class as the game has it: one in its own words, two (both always), or none", () => {
    const acField = (source: string, label: string, id: string) => ({ id, label, type: 'number', source });
    const armored = (fields: unknown[], more: Partial<SheetTemplate> = {}) =>
      ({ ...withSections([{ id: 'defense', label: 'DEFENSE', layout: 'list', tab: 'STATS', fields }]), ...more } as unknown as SheetTemplate);
    const show = (t: SheetTemplate, token: Partial<SheetToken>) => {
      cleanup();
      render(<SheetRenderer template={t} data={{ name: 'Kes' } as never} onFieldChange={() => {}} vitals={{ ...vitals(), token: { ...TOKEN, ...token } }} />);
      return screen.queryByRole('button', { name: /^(MELEE AC|GUARD|AC|DEF|DV|RANGED GUARD) \d/ });
    };
    // One, named by its field: a built system's GUARD.
    expect(show(armored([acField('token_ac', 'Guard', 'guard')]), { melee_ac: 14, ranged_ac: 16 })?.textContent).toBe('GUARD14');
    // A built system's own: a ranged one set apart shows too, as it is what a ranged attack meets (2026-12-22); none set is 10.
    const built = { ...armored([acField('token_ac', 'Guard', 'guard')]), id: 'sys_0123456789abcdef' } as SheetTemplate;
    expect(show(built, { melee_ac: 14, ranged_ac: 16 })?.textContent).toBe('GUARD14RANGED GUARD16');
    expect(show(built, { melee_ac: 14, ranged_ac: 14 })?.textContent).toBe('GUARD14');
    expect(show(built, { melee_ac: null })?.textContent).toBe('GUARD10');
    // Two (CWN): both, always, an unset ranged being the melee one.
    const two = armored([acField('token_ac', 'Melee AC', 'ac'), acField('token_ac_ranged', 'Ranged AC', 'ac_ranged')]);
    expect(show(two, { melee_ac: 13, ranged_ac: 13 })?.textContent).toBe('MELEE AC13RANGED AC13');
    expect(show(two, { melee_ac: 13, ranged_ac: null })?.getAttribute('aria-label')).toBe('MELEE AC 13, RANGED AC 13');
    // No field: the token's own, as its menu (Testfall, the user saw none): AC, and RANGED AC only where set apart.
    expect(show(armored([]), { melee_ac: 14, ranged_ac: null })?.textContent).toBe('AC14');
    expect(show(armored([]), { melee_ac: 14, ranged_ac: 14 })?.textContent).toBe('AC14');
    expect(show(armored([]), { melee_ac: 14, ranged_ac: 16 })?.textContent).toBe('AC14RANGED AC16');
    // None set on the token: its menu's 10.
    expect(show(armored([]), { melee_ac: null, ranged_ac: null })?.textContent).toBe('AC10');
    expect(show(armored([], { tokenDefense: { editOnToken: true, label: 'Def' } }), { melee_ac: 12 })?.textContent).toBe('DEF12');
    // None where the game keeps it on the sheet (Cyberpunk's SP).
    expect(show(armored([], { tokenDefense: { editOnToken: false, label: 'DV' } }), { melee_ac: 14 })).toBeNull();
    // None set on the token: nothing to show.
    expect(show(armored([acField('token_ac', 'Guard', 'guard')]), { melee_ac: null })).toBeNull();
  });
});

describe('the armor class where it is the sheet\'s (2026-12-28; mockup hits-and-defense, section 2)', () => {
  const own = (melee: number, ranged: number, by?: object) => ({ _worked: { defense: { melee, ranged } }, ...(by ? { _defense_adjust: { mine: by } } : {}) });
  const link = { sections: [{ id: 'd', label: 'D', layout: 'list', tab: 'STATS', fields: [{ id: 'guard', label: 'Guard', type: 'number', source: 'token_ac', sourceWritable: true }] }] } as unknown as Partial<SheetTemplate>;
  const drawOwn = (data: object, token: Partial<SheetToken>, gm: boolean, t: Partial<SheetTemplate> = {}) => {
    cleanup();
    render(<SheetRenderer template={{ ...template, ...t } as SheetTemplate} data={{ name: 'Kes', guard: token.melee_ac, ...data } as never} onFieldChange={() => {}} gm={gm}
      vitals={{ token: { ...TOKEN, ...token }, owner: 'kes', system: 'generic', authToken: 'tok', socket: socketWith(null), reload: vi.fn() }} />);
  };
  it('one number while they are the same, a player\'s to read alone', () => {
    drawOwn(own(14, 14), { melee_ac: 14, ranged_ac: null }, false);
    expect(screen.getByRole('note', { name: 'AC 14' }).title).toContain('It follows the sheet.');
    expect(screen.queryByRole('button', { name: 'AC 14' })).toBeNull();
    expect(screen.queryByText(/ON THE SHEET/)).toBeNull();
    // Without it, theirs to type as ever.
    drawOwn({}, { melee_ac: 14, ranged_ac: null }, false);
    expect(screen.getByRole('button', { name: 'AC 14' }).title).not.toContain('follows');
  });
  it('typed over by the GM: what is on the sheet, how far from it, and BACK TO THE SHEET\'S for the GM alone', async () => {
    drawOwn(own(14, 14, { melee: 2, ranged: 2 }), { melee_ac: 16, ranged_ac: null }, false);
    expect(screen.getByRole('note', { name: 'AC typed over the sheet\'s' }).textContent).toBe('ON THE SHEET 14 · +2 BY THE GM');
    drawOwn(own(14, 14, { melee: 2, ranged: 2 }), { melee_ac: 16, ranged_ac: null }, true);
    expect(screen.getByRole('button', { name: 'AC 16' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'BACK TO THE SHEET\'S' }));
    await vi.waitFor(() => expect(fetched.filter((f) => f.url === '/api/locations/7/defense').map((f) => JSON.parse(String(f.init.body)))).toEqual([{ sheet: true }]));
  });
  it('its box on the sheet is locked for a player and not for the GM', () => {
    const boxes = () => screen.queryAllByRole('spinbutton', { name: 'Guard' }).length + [...document.querySelectorAll('input')].filter((i) => i.value === '14' && !i.readOnly && !i.disabled).length;
    drawOwn(own(14, 14), { melee_ac: 14 }, false, link);
    const locked = boxes();
    drawOwn(own(14, 14), { melee_ac: 14 }, true, link);
    expect(boxes()).toBeGreaterThan(locked);
    drawOwn({}, { melee_ac: 14 }, false, link);
    expect(boxes()).toBeGreaterThan(locked);
  });
});

describe('the armor class typed in the box, as MAX is (2026-12-22)', () => {
  const armorCalls = () => fetched.filter((f) => f.url === '/api/locations/7/defense').map((f) => ({ method: f.init.method, auth: (f.init.headers as Record<string, string>).Authorization, body: JSON.parse(String(f.init.body)) }));
  const open = async (name: string) => { await userEvent.click(screen.getByRole('button', { name })); return within(screen.getByRole('group', { name: /^Set / })); };
  const drawOf = (t: Partial<SheetTemplate>, token: Partial<SheetToken>, gm = false) =>
    render(<SheetRenderer template={{ ...template, ...t } as SheetTemplate} data={{ name: 'Kes' } as never} onFieldChange={() => {}} gm={gm}
      vitals={{ token: { ...TOKEN, ...token }, owner: 'kes', system: 'generic', authToken: 'tok', socket: socketWith(null), reload: vi.fn() }} />);
  const linked = (fields: unknown[]) => ({ sections: [{ id: 'd', label: 'D', layout: 'list', tab: 'STATS', fields }] } as unknown as Partial<SheetTemplate>);

  it('a click opens both; Enter sends them with their sign-in, a blank ranged as the melee one; the box closes and asks again', async () => {
    const vitals = draw({ token: { ...TOKEN, melee_ac: 12 } });
    const set = await open('AC 12');
    const melee = set.getByRole('spinbutton', { name: 'AC' });
    expect(melee).toHaveFocus();
    expect(melee).toHaveValue(12);
    // Not apart: blank, the melee one in its placeholder.
    expect(set.getByRole('spinbutton', { name: 'RANGED AC' })).toHaveValue(null);
    expect(set.getByRole('spinbutton', { name: 'RANGED AC' })).toHaveAttribute('placeholder', '12');
    await userEvent.clear(melee);
    await userEvent.type(melee, '15{Enter}');
    expect(armorCalls()).toEqual([{ method: 'PUT', auth: 'Bearer tok', body: { melee: 15, ranged: null } }]);
    await vi.waitFor(() => expect(screen.queryByRole('group', { name: 'Set AC' })).toBeNull());
    expect(vitals.reload).toHaveBeenCalled();
  });

  it('from one number to the other stays open; leaving the box sets both, once', async () => {
    draw({ token: { ...TOKEN, melee_ac: 12, ranged_ac: 14 } });
    const set = await open('AC 12, RANGED AC 14');
    await userEvent.click(set.getByRole('spinbutton', { name: 'RANGED AC' }));
    expect(armorCalls()).toEqual([]);
    expect(set.getByRole('spinbutton', { name: 'RANGED AC' })).toHaveValue(14);
    await userEvent.clear(set.getByRole('spinbutton', { name: 'RANGED AC' }));
    await userEvent.type(set.getByRole('spinbutton', { name: 'RANGED AC' }), '16');
    await userEvent.click(document.body);
    expect(armorCalls().map((c) => c.body)).toEqual([{ melee: 12, ranged: 16 }]);
  });

  it('Escape, or the same numbers, sends nothing', async () => {
    draw({ token: { ...TOKEN, melee_ac: 12 } });
    let set = await open('AC 12');
    await userEvent.type(set.getByRole('spinbutton', { name: 'AC' }), '5{Escape}');
    expect(screen.queryByRole('group', { name: 'Set AC' })).toBeNull();
    set = await open('AC 12');
    await userEvent.type(set.getByRole('spinbutton', { name: 'AC' }), '{Enter}');
    expect(screen.queryByRole('group', { name: 'Set AC' })).toBeNull();
    expect(armorCalls()).toEqual([]);
  });

  it('what the server refused is said, the box still open; said too where the game has no health', async () => {
    answer = { ok: false, body: { error: 'Only the GM sets this' } };
    draw({ token: { ...TOKEN, melee_ac: 12 }, system: 'sys_0123456789abcdef', socket: socketWith('none') });
    await vi.waitFor(() => expect(screen.queryByRole('group', { name: 'Vitals' })).toBeNull());
    const set = await open('AC 12');
    await userEvent.type(set.getByRole('spinbutton', { name: 'AC' }), '{Backspace}{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Only the GM sets this');
    expect(screen.getByRole('group', { name: 'Set AC' })).toBeTruthy();
  });

  it('one number where the game has one (Shadowrun\'s ARMOR)', async () => {
    drawOf(linked([{ id: 'armor', label: 'Armor', type: 'number', source: 'token_ac' }]), { melee_ac: 4 });
    const set = await open('ARMOR 4');
    expect(set.getAllByRole('spinbutton')).toHaveLength(1);
  });

  it('a field only the GM sets is the GM\'s in the box too: read by its player, typed by the GM', () => {
    const t = linked([{ id: 'guard', label: 'Guard', type: 'number', source: 'token_ac', gmOnly: true }]);
    drawOf(t, { melee_ac: 4 });
    expect(screen.getByRole('note', { name: 'GUARD 4' })).toHaveTextContent('GUARD4');
    expect(screen.queryByRole('button', { name: 'GUARD 4' })).toBeNull();
    cleanup();
    drawOf(t, { melee_ac: 4 }, true);
    expect(screen.getByRole('button', { name: 'GUARD 4' })).toBeTruthy();
  });
});

describe('other health models in the strip (8s3d1)', () => {
  const SYS = 'sys_0a1b2c3d4e5f6a7b';
  const TRACKS = { tracks: [{ id: 'physical', label: 'Physical' }, { id: 'stun', label: 'Stun' }], second: { id: 'stun', label: 'Stun', current: 3, max: 10 }, overflow: true };

  it('two tracks: a picker with each one\'s numbers; DAMAGE and HEAL hit the picked one, the box showing it; a spill said', async () => {
    draw({ system: SYS, socket: socketWith('tracks', TRACKS) });
    const picker = await screen.findByRole('group', { name: 'Track' });
    const [physical, stun] = within(picker).getAllByRole('button');
    expect([physical.textContent, physical.getAttribute('aria-pressed'), stun.textContent]).toEqual(['PHYSICAL 14/20', 'true', 'STUN 3/10']);
    await userEvent.type(amount(), '4');
    await userEvent.click(screen.getByRole('button', { name: 'DAMAGE' }));
    // The second track: the box shows it, its track button pressed (HP DETAILS under the numbers, 2026-11-24), and DAMAGE hits it; its spill said.
    await userEvent.click(stun);
    expect(stun.getAttribute('aria-pressed')).toBe('true');
    expect([screen.getByLabelText('Current HP').textContent, screen.getByLabelText('Max HP').textContent]).toEqual(['3', '10']);
    // It counts damage marked: 3 of 10 is mostly clear, so green; full would be the danger color.
    expect(screen.getByLabelText('Current HP').style.color).toBe('var(--green)');
    expect(screen.getByRole('button', { name: /^HP DETAILS/, expanded: false }).getAttribute('aria-expanded')).toBe('false');
    answer = { ok: true, body: { overflow: 2 } };
    await userEvent.type(amount(), '9');
    await userEvent.click(screen.getByRole('button', { name: 'DAMAGE' }));
    expect(await screen.findByRole('status', { name: 'What happened' })).toHaveProperty('textContent', 'STUN FULL · 2 SPILLED INTO PHYSICAL');
    // TEMP is the token's, no track.
    await userEvent.click(screen.getByRole('button', { name: /^Temp HP/ }));
    await userEvent.clear(screen.getByRole('spinbutton', { name: 'Temp HP' }));
    await userEvent.type(screen.getByRole('spinbutton', { name: 'Temp HP' }), '2{Enter}');
    expect(healthCalls().map((c) => c.body)).toEqual([
      { action: 'damage', amount: 4, track: 'physical' }, { action: 'damage', amount: 9, track: 'stun' }, { action: 'set_temp', amount: 2, hp_temp: 2 },
    ]);
  });

  it('two tracks: HEALTH under the strip leaves out its own picker, amount, HEAL, DAMAGE and TEMP', async () => {
    draw({ system: SYS, socket: socketWith('tracks', TRACKS) });
    await screen.findByRole('group', { name: 'Track' });
    await userEvent.click(screen.getByRole('button', { name: /^HP DETAILS/, expanded: false }));
    const health = screen.getByRole('region', { name: 'Health' });
    expect(within(health).queryByRole('group', { name: 'Track' })).toBeNull();
    for (const name of ['DAMAGE', 'HEAL']) expect(within(health).queryByRole('button', { name }), name).toBeNull();
    for (const name of ['Amount', 'Temp HP']) expect(within(health).queryByRole('spinbutton', { name }), name).toBeNull();
  });

  it('wound boxes and harm: the summary everyone sees, beside HEALTH ▾', async () => {
    draw({ system: SYS, socket: socketWith('wounds', { state: 'wounded' }) });
    await vi.waitFor(() => expect(screen.getByLabelText('Health now').textContent).toBe('WOUNDED'));
    expect(screen.getByRole('button', { name: /^HEALTH/ })).toBeTruthy();
    cleanup();
    draw({ system: SYS, socket: socketWith('harm', { worstLabel: 'LESSER' }) });
    await vi.waitFor(() => expect(screen.getByLabelText('Health now').textContent).toBe('LESSER HARM'));
  });
});

describe('the second track\'s color (8s3d1)', () => {
  it('full is the danger color, nearly empty green: it counts damage, not what is left', async () => {
    const SYS = 'sys_0a1b2c3d4e5f6a7b';
    const full = { tracks: [{ id: 'physical', label: 'Physical' }, { id: 'stun', label: 'Stun' }], second: { id: 'stun', label: 'Stun', current: 10, max: 10 } };
    draw({ system: SYS, socket: socketWith('tracks', full) });
    const picker = await screen.findByRole('group', { name: 'Track' });
    await userEvent.click(within(picker).getAllByRole('button')[1]);
    expect(screen.getByLabelText('Current HP').style.color).toBe('var(--danger)');
  });
});

describe('a roll asked of this token (8a9c2)', () => {
  // As the server sends them (backend tokens/turnEffects.js asksFor): Kes's own save, and another token's.
  const ASKS = [
    { id: 21, sceneKey: 'city:0', locationId: 7, player: 'kes', who: 'KES', condition: { id: 'poisoned', name: 'Poisoned' }, named: 'POISONED SAVE',
      says: 'POISONED SAVE, END OF ITS TURN: d20 + @con_mod, 13 or more ends it', moment: 'turn_end',
      effect: { when: 'turn_end', does: 'roll_to_end', roll: 'd20 + @con_mod', ends_on: 13, rolled_by: 'player' }, yours: 'End of your turn: d20 + Con mod, 13 or more ends it.', mine: true },
    { id: 22, sceneKey: 'city:0', locationId: 8, player: 'vex', who: 'VEX', condition: { id: 'burning', name: 'Burning' }, named: 'BURNING',
      says: 'BURNING, START OF ITS TURN: 1d4', moment: 'turn_start', effect: { when: 'turn_start', does: 'damage', roll: '1d4', rolled_by: 'player' }, yours: 'Start of your turn: 1d4 damage.', mine: false },
  ];
  /** A socket answering the asks, and a health view of `model` where one is given. */
  const asking = (asks: unknown[], model: string | null = null) => {
    const base = socketWith(model);
    const handlers = new Map<string, ((...a: unknown[]) => void)[]>();
    const emit = vi.fn((e: string, ...rest: unknown[]) => {
      if (e === 'requestTurnAsks') queueMicrotask(() => (handlers.get('turnAsks') ?? []).forEach((fn) => fn(asks)));
      else (base.emit as (e: string, ...r: unknown[]) => void)(e, ...rest);
    });
    return {
      emit,
      on: (e: string, fn: (...a: unknown[]) => void) => { handlers.set(e, [...(handlers.get(e) ?? []), fn]); base.on(e, fn); },
      off: (e: string, fn: (...a: unknown[]) => void) => { handlers.set(e, (handlers.get(e) ?? []).filter((f) => f !== fn)); base.off(e, fn); },
    };
  };

  it('under the box: whose and what, in the player\'s words, ROLL SAVE sent by id; another token\'s, not here', async () => {
    const socket = asking(ASKS);
    draw({ socket });
    const asked = await screen.findByRole('region', { name: 'Rolls asked' });
    expect(within(asked).getByText('POISONED · YOUR SAVE')).toBeInTheDocument();
    expect(within(asked).getByText('End of your turn: d20 + Con mod, 13 or more ends it.')).toBeInTheDocument();
    expect(within(asked).queryByText(/BURNING/)).toBeNull();
    // Under the box, before the conditions' row.
    const box = screen.getByRole('group', { name: 'Vitals' });
    expect(box.compareDocumentPosition(asked) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(within(asked).getByRole('button', { name: 'ROLL SAVE' }));
    expect(socket.emit).toHaveBeenCalledWith('turnRoll', { id: 21 }, expect.any(Function));
    expect(within(asked).getByRole('button', { name: 'ROLL SAVE' })).toBeDisabled();
  });

  it('a refusal said in words; the button back', async () => {
    const socket = asking(ASKS);
    draw({ socket });
    const asked = await screen.findByRole('region', { name: 'Rolls asked' });
    await userEvent.click(within(asked).getByRole('button', { name: 'ROLL SAVE' }));
    const ack = socket.emit.mock.calls.find((c) => c[0] === 'turnRoll')![2] as (r: unknown) => void;
    act(() => ack({ ok: false, error: 'POISONED is no longer on KES' }));
    expect(within(asked).getByRole('alert')).toHaveTextContent('POISONED is no longer on KES');
    expect(within(asked).getByRole('button', { name: 'ROLL SAVE' })).toBeEnabled();
  });

  it('as the GM sees a player\'s sheet: KES\'S SAVE; with none waiting, nothing', async () => {
    draw({ socket: asking([{ ...ASKS[0], mine: false }]) });
    expect(await screen.findByText("POISONED · KES'S SAVE")).toBeInTheDocument();
    cleanup();
    const quiet = asking([]);
    draw({ socket: quiet });
    await act(async () => { await Promise.resolve(); });
    expect(quiet.emit).toHaveBeenCalledWith('requestTurnAsks');
    expect(screen.queryByRole('region', { name: 'Rolls asked' })).toBeNull();
  });

  it('under the box in another health model too', async () => {
    draw({ system: 'sys_0a1b2c3d4e5f6a7b', socket: asking(ASKS, 'wounds') });
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: 'DAMAGE' })).toBeNull());
    expect(await screen.findByText('POISONED · YOUR SAVE')).toBeInTheDocument();
  });
});

describe('hits waiting on this character (8b6b2; mockup waiting-hits, section 4)', () => {
  const SYS = 'sys_0a1b2c3d4e5f6a7b';
  /** A one-pool health view, and three hits waiting that they may apply, as the server answers them. */
  const waiting = () => {
    const base = socketWith('pool');
    const hits = [1, 2, 3].map((id) => ({ id, from: 'OGRE', what: `Blow ${id}`, words: 'WOULD TAKE 4', taken: 4 }));
    const emit = base.emit;
    return { ...base, emit: vi.fn((e: string, p: { location_id: number }, ack?: (a: unknown) => void) => {
      if (e === 'waitingHits' && ack) { queueMicrotask(() => ack({ ok: true, may: true, hits })); return; }
      emit(e, p);
    }) };
  };
  it('under the box, folded past two, opened in place; asked for this character\'s token', async () => {
    const socket = waiting();
    draw({ system: SYS, socket });
    const fold = await screen.findByRole('button', { name: '3 HITS WAITING ▸' });
    expect(socket.emit).toHaveBeenCalledWith('waitingHits', { locationId: 7 }, expect.any(Function));
    await act(async () => { fold.click(); });
    expect(screen.getByRole('button', { name: 'APPLY 4: Blow 3 from OGRE' })).toBeTruthy();
  });
  it('a built-in game: none asked', async () => {
    const socket = waiting();
    draw({ system: 'generic', socket });
    await act(async () => {});
    expect(socket.emit.mock.calls.some((c) => c[0] === 'waitingHits')).toBe(false);
  });
});

describe('the DYING box (8c3)', () => {
  const DYING = { word: 'DYING', way: 'count', save: { dice: '1d20', way: 'at_least', target: '10' }, to_live: 3, to_die: 3, harder: 0, turns: 6 };
  const down = JSON.stringify({ state: 'dying', saves: 1, fails: 0, made: 0, turns: 1, due: true });
  const drawDown = (dying: string | null, gm = false, way = 'count') => {
    const vitals: SheetVitals = { token: { ...TOKEN, hp_current: 0, dying }, owner: 'kes', system: 'generic', authToken: 'tok', socket: socketWith(null), reload: vi.fn() };
    render(<SheetRenderer template={{ ...template, dying: { ...DYING, way } } as unknown as SheetTemplate} data={{ name: 'Kes', hp: 0, hp_max: 20 } as never} onFieldChange={() => {}} vitals={vitals} gm={gm} />);
    return vitals;
  };

  it('under the vitals box while the token is down: the word, the count, DEATH SAVE lit on their turn', async () => {
    const vitals = drawDown(down);
    const box = within(screen.getByRole('region', { name: 'DYING' }));
    expect(box.getByRole('img', { name: 'SAVES 1 of 3' })).toBeTruthy();
    expect(box.getByText('THEIR TURN')).toBeTruthy();
    await userEvent.click(box.getByRole('button', { name: 'DEATH SAVE' }));
    expect(vitals.socket!.emit).toHaveBeenCalledWith('deathSave', { locationId: 7 }, expect.any(Function));
    // The vitals box itself still there above it.
    expect(screen.getByRole('group', { name: 'Vitals' })).toBeTruthy();
  });

  it('on TRY IT\'s character (8t4b): asked of TRY IT, never the table\'s socket; none where TRY IT can\'t answer', async () => {
    const pretendDown = (dying?: { emit: ReturnType<typeof vi.fn> }) => {
      const pretend = { view: null, send: vi.fn(async () => ({})), conditions: [], setConditions: vi.fn(), ...(dying ? { dying } : {}) };
      const vitals: SheetVitals = { token: { ...TOKEN, hp_current: 0, dying: down }, owner: '', system: 'generic', authToken: '', socket: null, reload: vi.fn(), pretend };
      render(<SheetRenderer template={{ ...template, dying: DYING } as unknown as SheetTemplate} data={{ name: 'Kes', hp: 0, hp_max: 20 } as never} onFieldChange={() => {}} vitals={vitals} />);
    };
    const emit = vi.fn();
    pretendDown({ emit });
    await userEvent.click(within(screen.getByRole('region', { name: 'DYING' })).getByRole('button', { name: 'DEATH SAVE' }));
    expect(emit).toHaveBeenCalledWith('deathSave', { locationId: 7 }, expect.any(Function));
    cleanup();
    pretendDown();
    expect(screen.queryByRole('region', { name: 'DYING' })).toBeNull();
  });

  it('the GM\'s A TURN GOES BY where turns are counted; nothing while the token is up', () => {
    drawDown(JSON.stringify({ state: 'dying', saves: 0, fails: 0, made: 0, turns: 2, due: false }), true, 'turns');
    expect(screen.getByRole('button', { name: 'A TURN GOES BY' })).toBeTruthy();
    cleanup();
    drawDown(null);
    expect(screen.queryByRole('region', { name: 'DYING' })).toBeNull();
  });
});

describe('on TRY IT\'s made-up character (8t3c)', () => {
  const pretendOf = (over: Partial<NonNullable<SheetVitals['pretend']>> = {}) => ({
    view: null, send: vi.fn(async () => ({})), conditions: GAME, setConditions: vi.fn(), setArmor: vi.fn(),
    details: <p>WHAT OTHERS SEE HERE</p>, ...over,
  });

  it('DAMAGE, HEAL, TEMP and MAX go to TRY IT, never the table\'s route; its refusal said as the route\'s is', async () => {
    const pretend = pretendOf();
    draw({ socket: null, authToken: '', pretend });
    await userEvent.type(amount(), '4');
    await userEvent.click(screen.getByRole('button', { name: 'DAMAGE' }));
    expect(pretend.send).toHaveBeenCalledWith('damage', 4, undefined);
    await userEvent.click(screen.getByRole('button', { name: /^Temp HP/ }));
    await userEvent.type(screen.getByRole('spinbutton', { name: 'Temp HP' }), '{Control>}a{/Control}6{Enter}');
    expect(pretend.send).toHaveBeenLastCalledWith('set_temp', 6, undefined);
    expect(healthCalls()).toEqual([]);
    pretend.send.mockImplementationOnce(async () => ({ error: 'The draft has no health' }));
    await userEvent.type(amount(), '2');
    await userEvent.click(screen.getByRole('button', { name: 'HEAL' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The draft has no health');
  });

  it('an armor class typed goes to TRY IT, never the table (2026-12-22)', async () => {
    const pretend = pretendOf();
    draw({ socket: null, authToken: '', pretend });
    await userEvent.click(screen.getByRole('button', { name: 'AC 10' }));
    await userEvent.type(screen.getByRole('spinbutton', { name: 'RANGED AC' }), '13{Enter}');
    expect(pretend.setArmor).toHaveBeenCalledWith({ melee: 10, ranged: 13 });
    expect(fetched).toEqual([]);
    await vi.waitFor(() => expect(screen.queryByRole('group', { name: 'Set AC' })).toBeNull());
  });

  it('+ CONDITION offers the draft\'s and sets TRY IT\'s list; nothing asked of the table', async () => {
    const pretend = pretendOf();
    draw({ socket: null, authToken: '', pretend });
    await userEvent.click(screen.getByRole('button', { name: 'Put on a condition' }));
    await userEvent.click(await screen.findByRole('option', { name: /POISONED/ }));
    expect(pretend.setConditions).toHaveBeenCalledWith([expect.objectContaining({ id: 'poisoned' })]);
    expect(fetched.filter((f) => f.url.includes('/conditions'))).toEqual([]);
  });

  it('the health model TRY IT works out, not the table\'s: a draft with no health shows no box, its conditions still', async () => {
    draw({ socket: null, authToken: '', system: 'sys_0000000000000000', pretend: pretendOf({ view: { location_id: -1, model: 'none' } as never }) });
    expect(screen.queryByRole('group', { name: 'Vitals' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Put on a condition' })).toBeTruthy();
  });

  it('HP DETAILS ▾ opens what TRY IT hands it, in place of the table\'s HEALTH panel', async () => {
    draw({ socket: null, authToken: '', pretend: pretendOf() });
    await userEvent.click(screen.getByRole('button', { name: /HP DETAILS/ }));
    expect(within(screen.getByRole('region', { name: 'Health' })).getByText('WHAT OTHERS SEE HERE')).toBeTruthy();
  });
});

describe('the HP bar over the strip (8t3c; the user, 2026-12-03: 600 HP ran it out of the sheet)', () => {
  it('a segment a point up to 40; past that one bar filled to its share, the numbers kept beside it', () => {
    draw({}, { data: { hp: 7, hp_max: 10 } });
    expect(screen.getByTestId('hp-bar').children).toHaveLength(10);
    cleanup();
    draw({}, { data: { hp: 10, hp_max: 600 } });
    const bar = screen.getByTestId('hp-bar');
    expect(bar.children).toHaveLength(1);
    expect(bar.style.minWidth).toBe('0px');
    expect(screen.getByTestId('hp-bar-fill').style.width).toMatch(/^1\.66/);
    expect(screen.getByText('10/600')).toBeTruthy();
  });
});
