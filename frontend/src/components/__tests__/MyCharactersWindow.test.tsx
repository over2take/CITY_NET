import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within, act, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MyCharactersWindow } from '../MyCharactersWindow';
import { PutAwaySheetWindow } from '../PutAwaySheetWindow';
import { CharacterSwitching } from '../CharacterSwitching';
import { registerCustomTemplate, clearCustomTemplates, type CustomRender } from '../../sheets/customTemplates';
import type { MyCharacter } from '../../sheets/myCharacters';

/**
 * MY_CHARACTERS.EXE (Phase 9; approved mockup docs/mockups/dead-characters.html, section 1): a card for each of a player's
 * characters, played, begun and looked at from there, and the GM's setting for when they may.
 */

const HEARTH = 'sys_aaaaaaaaaaaaaaaa';
const RENDER = { id: HEARTH, name: 'Hearth', parts: {}, words: {}, derived: [], sheet: { sections: [{ id: 's', label: 'S', layout: 'list', fields: [{ id: 'name', label: 'Name', type: 'text' }] }] } } as unknown as CustomRender;
const one = (more: Partial<MyCharacter>): MyCharacter => ({ id: 1, name: 'Wren', portrait: null, backdrop: null, playing: false, words: ['LEVEL 4', 'DWARF', 'SOLDIER'], making: false, hp_current: 9, hp_max: 38, state: null, ...more });
const MOSS = one({ id: 2, name: 'Moss', playing: true, portrait: '/uploads/moss.png', words: [] });
const WREN = one({});
const FERN = one({ id: 3, name: 'Fern', state: 'dead', hp_current: 0, backdrop: '/uploads/sea.png' });
const LIST = { ok: true, characters: [MOSS, WREN, FERN], most: 20, hp: 'WOUNDS', held: null, noNew: null };

/** A socket that answers, and can be told things. */
const fake = (answers: Record<string, unknown>) => {
  const heard = new Map<string, Set<() => void>>();
  const sent: [string, unknown][] = [];
  return {
    sent, answers,
    asks: (event: string) => sent.filter(([e]) => e === event).length,
    say: (event: string) => heard.get(event)?.forEach((fn) => fn()),
    listening: () => [...heard.values()].reduce((n, s) => n + s.size, 0),
    on: (e: string, fn: () => void) => { heard.set(e, (heard.get(e) ?? new Set()).add(fn)); },
    off: (e: string, fn: () => void) => { heard.get(e)?.delete(fn); },
    emit: (event: string, payload: unknown, ack?: (a: unknown) => void) => { sent.push([event, payload]); if (event in answers) ack?.(answers[event]); },
  };
};
const does = { onClose: vi.fn(), onOpenSheet: vi.fn(), onView: vi.fn(), onBegun: vi.fn() };
const open = async (socket: ReturnType<typeof fake>, more: { system?: string; authToken?: string | null } = {}) => {
  render(<MyCharactersWindow socket={socket} system={HEARTH} authToken="tok" pos={{ x: 0, y: 0 }} setPos={vi.fn()} {...does} {...more} />);
  await screen.findByRole('article', { name: 'MOSS' });
};
const card = (name: string) => within(screen.getByRole('article', { name }));
const button = (name: string) => screen.getByRole('button', { name });

beforeEach(() => { clearCustomTemplates(); registerCustomTemplate(RENDER); });
afterEach(() => { cleanup(); clearCustomTemplates(); vi.unstubAllGlobals(); vi.useRealTimers(); vi.clearAllMocks(); });

describe('the cards', () => {
  it('say who each is, where they are and how they stand', async () => {
    await open(fake({ listCharacters: { ...LIST, characters: [...LIST.characters, one({ id: 4, name: '', making: true, words: ['LEVEL 1'] }), one({ id: 5, name: 'Ash', state: 'stable', hp_current: 0 }), one({ id: 6, name: 'Oak', hp_max: null })] } }));
    expect(screen.getByText('HEARTH · 6 OF 20 CHARACTERS')).toBeTruthy();
    const strip = (name: string) => screen.getByRole('article', { name }).querySelector('.my-card-state')!.textContent;
    expect(['MOSS', 'WREN', 'FERN', 'NO NAME YET', 'ASH', 'OAK'].map(strip)).toEqual([
      'PLAYING NOW9/38 WOUNDS', 'PUT AWAY9/38 WOUNDS', '⚠ DEAD0/38 WOUNDS', 'PUT AWAY', 'PUT AWAY · DOWN0/38 WOUNDS', 'PUT AWAY']);
    expect(card('WREN').getByText('LEVEL 4 | DWARF | SOLDIER')).toBeTruthy();
    expect(card('NO NAME YET').getByText('NOT FINISHED')).toBeTruthy();
    expect(card('NO NAME YET').queryByRole('button', { name: 'EXPORT' })).toBeNull();
    expect(screen.getByRole('article', { name: 'MOSS' }).querySelector('img')!.getAttribute('src')).toBe('/uploads/moss.png');
    expect(screen.getByRole('article', { name: 'WREN' }).querySelector('img')).toBeNull();
    expect((screen.getByRole('article', { name: 'FERN' }).querySelector('.my-card-top') as HTMLElement).style.backgroundImage).toContain('/uploads/sea.png');
    expect(screen.getByText(/Healing them above 0 WOUNDS brings them back/)).toBeTruthy();
  });

  it('the one played, dead or being made, says so', async () => {
    const strip = () => screen.getByRole('article').querySelector('.my-card-state')!.textContent;
    const show = async (c: Partial<MyCharacter>) => { cleanup(); render(<MyCharactersWindow socket={fake({ listCharacters: { ...LIST, characters: [one({ ...MOSS, ...c })] } })} system={HEARTH} authToken="tok" pos={{ x: 0, y: 0 }} setPos={vi.fn()} {...does} />); await screen.findByRole('article'); return strip(); };
    expect(await show({ state: 'dead', hp_current: 0 })).toBe('⚠ DEAD · PLAYING0/38 WOUNDS');
    expect(await show({ making: true })).toBe('BEING MADE');
  });
});

describe('what a card does', () => {
  it('the one played opens the sheet; another is looked at, exported or played, and the list read again', async () => {
    const socket = fake({ listCharacters: LIST, playCharacter: { ok: true, id: 1 }, exportCharacter: { ok: false, error: 'x' } });
    await open(socket);
    expect(card('MOSS').queryByRole('button', { name: 'PLAY' })).toBeNull();
    await userEvent.click(card('MOSS').getByRole('button', { name: 'OPEN SHEET' }));
    expect(does.onOpenSheet).toHaveBeenCalledTimes(1);
    await userEvent.click(card('WREN').getByRole('button', { name: 'VIEW' }));
    expect(does.onView).toHaveBeenCalledWith(WREN);
    await userEvent.click(card('FERN').getByRole('button', { name: 'EXPORT' }));
    await userEvent.click(card('MOSS').getByRole('button', { name: 'EXPORT' }));
    expect(socket.sent.filter(([e]) => e === 'exportCharacter').map(([, p]) => (p as { id?: number }).id)).toEqual([3, undefined]);
    socket.answers.listCharacters = { ...LIST, characters: [one({ playing: true }), { ...MOSS, playing: false }, FERN] };
    await userEvent.click(card('WREN').getByRole('button', { name: 'PLAY' }));
    expect(socket.sent).toContainEqual(['playCharacter', { id: 1 }]);
    expect(await screen.findByText('WREN IS BEING PLAYED')).toBeTruthy();
    expect(socket.asks('listCharacters')).toBe(2);
    // Said no longer once another is, whoever did it.
    socket.answers.listCharacters = LIST;
    act(() => socket.say('sheetUpdated'));
    await waitFor(() => expect(screen.queryByText('WREN IS BEING PLAYED')).toBeNull());
  });

  it('one refused as it is played says why', async () => {
    await open(fake({ listCharacters: LIST, playCharacter: { ok: false, error: 'A roll is waiting on them. Make it first' } }));
    await userEvent.click(card('WREN').getByRole('button', { name: 'PLAY' }));
    expect((await screen.findByRole('alert')).textContent).toBe('A roll is waiting on them. Make it first');
    expect(screen.queryByText('WREN IS BEING PLAYED')).toBeNull();
  });

  it('NEW CHARACTER begins one and opens what makes them; refused, neither', async () => {
    const socket = fake({ listCharacters: LIST, newCharacter: { ok: false, error: 'No room' } });
    await open(socket);
    await userEvent.click(screen.getByRole('button', { name: /NEW CHARACTER/ }));
    expect((await screen.findByRole('alert')).textContent).toBe('No room');
    expect(does.onBegun).not.toHaveBeenCalled();
    socket.answers.newCharacter = { ok: true, id: 9 };
    socket.answers.listCharacters = { ...LIST, characters: [one({ id: 9, name: '', making: true, playing: true }), WREN] };
    await userEvent.click(screen.getByRole('button', { name: /NEW CHARACTER/ }));
    await waitFor(() => expect(does.onBegun).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('A NEW CHARACTER. THE LAST ONE IS PUT AWAY')).toBeTruthy();
    cleanup();
    // Their first puts nobody away.
    const first = fake({ listCharacters: { ...LIST, characters: [] }, newCharacter: { ok: true, id: 9 } });
    render(<MyCharactersWindow socket={first} system={HEARTH} authToken="tok" pos={{ x: 0, y: 0 }} setPos={vi.fn()} {...does} />);
    const plus = await screen.findByRole('button', { name: /NEW CHARACTER/ });
    first.answers.listCharacters = { ...LIST, characters: [one({ id: 9, playing: true })] };
    await userEvent.click(plus);
    expect(await screen.findByText('A NEW CHARACTER')).toBeTruthy();
  });

  it('held: said once at the top, PLAY and NEW off, the rest not; no room for a new one says so on its card', async () => {
    await open(fake({ listCharacters: { ...LIST, held: 'Not during a fight', noNew: 'Not during a fight' } }));
    expect(screen.getAllByText('Not during a fight')).toHaveLength(1);
    expect(card('WREN').getByRole('button', { name: 'PLAY' })).toBeDisabled();
    expect(card('WREN').getByRole('button', { name: 'VIEW' })).toBeEnabled();
    expect(screen.getByRole('button', { name: /NEW CHARACTER/ })).toBeDisabled();
    expect(screen.getByText('STARTS AT LEVEL 1')).toBeTruthy();
    cleanup();
    await open(fake({ listCharacters: { ...LIST, noNew: 'That is 20 characters' } }));
    expect(screen.getByText('THAT IS 20 CHARACTERS')).toBeTruthy();
    expect(card('WREN').getByRole('button', { name: 'PLAY' })).toBeEnabled();
  });

  it('in a built-in game there is no file to save or bring in', async () => {
    await open(fake({ listCharacters: LIST }), { system: 'cyberpunk_red' });
    expect(screen.queryByRole('button', { name: 'EXPORT' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'IMPORT' })).toBeNull();
    cleanup();
    await open(fake({ listCharacters: LIST }));
    expect(button('IMPORT')).toBeTruthy();
  });
});

describe('the list', () => {
  it('is read again after what could change it, once for several, and no more once closed', async () => {
    const socket = fake({ listCharacters: LIST });
    await open(socket);
    vi.useFakeTimers();
    for (const event of ['sheetUpdated', 'dataUpdated', 'settingsUpdated', 'gameSystemChanged', 'initiative:started', 'initiative:ended', 'initiative:state']) {
      const n = socket.asks('listCharacters');
      act(() => { socket.say(event); socket.say(event); });
      await act(() => vi.advanceTimersByTimeAsync(300));
      expect([event, socket.asks('listCharacters')]).toEqual([event, n + 1]);
    }
    cleanup();
    expect(socket.listening()).toBe(0);
  });

  it('that can\'t be read says why', async () => {
    render(<MyCharactersWindow socket={fake({ listCharacters: { ok: false, error: 'Sign in first' } })} system={HEARTH} authToken="tok" pos={{ x: 0, y: 0 }} setPos={vi.fn()} {...does} />);
    expect((await screen.findByRole('alert')).textContent).toBe('Sign in first');
    expect(screen.queryByRole('button', { name: /NEW CHARACTER/ })).toBeNull();
  });
});

describe('the picture behind a card', () => {
  const sea = (size = 3) => { const f = new File(['sea'], 'sea.png', { type: 'image/png' }); Object.defineProperty(f, 'size', { value: size }); return f; };
  it('is sent for that character and the list read again; × takes it off', async () => {
    const fetched = vi.fn(async () => ({ ok: true, json: async () => ({}) }));
    vi.stubGlobal('fetch', fetched);
    const socket = fake({ listCharacters: LIST });
    await open(socket);
    await userEvent.upload(screen.getByLabelText('Backdrop for WREN'), sea());
    const [url, init] = fetched.mock.calls[0] as unknown as [string, { method: string; body: FormData; headers: unknown }];
    expect([url, init.method, (init.body.get('backdrop') as File).name, init.headers]).toEqual(['/api/sheets/backdrop?character=1', 'POST', 'sea.png', { Authorization: 'Bearer tok' }]);
    await waitFor(() => expect(socket.asks('listCharacters')).toBe(2));
    expect(card('WREN').queryByRole('button', { name: 'Remove WREN\'s backdrop' })).toBeNull();
    await userEvent.click(button('Remove FERN\'s backdrop'));
    expect(fetched).toHaveBeenLastCalledWith('/api/sheets/backdrop?character=3', expect.objectContaining({ method: 'DELETE' }));
  });

  it('too big, refused or unsent says so; with no sign-in it isn\'t offered', async () => {
    const fetched = vi.fn(async (): Promise<unknown> => ({ ok: false, json: async () => ({ error: 'Unsupported image format' }) }));
    vi.stubGlobal('fetch', fetched);
    await open(fake({ listCharacters: LIST }));
    const pick = (f: File) => userEvent.upload(screen.getByLabelText('Backdrop for WREN'), f);
    await pick(sea(9 * 1024 * 1024));
    expect((await screen.findByRole('alert')).textContent).toBe('A picture can be up to 8 MB');
    expect(fetched).not.toHaveBeenCalled();
    await pick(sea());
    expect(await screen.findByText('Unsupported image format')).toBeTruthy();
    fetched.mockResolvedValueOnce({ ok: false, json: async () => { throw new Error('html'); } });
    await pick(sea());
    expect(await screen.findByText('The picture could not be kept. It may be too big')).toBeTruthy();
    fetched.mockRejectedValueOnce(new Error('down'));
    await pick(sea());
    expect(await screen.findByText('Could not reach the server')).toBeTruthy();
    cleanup();
    await open(fake({ listCharacters: LIST }), { authToken: null });
    expect(screen.queryByLabelText('Backdrop for WREN')).toBeNull();
    expect(screen.queryByRole('button', { name: /backdrop/ })).toBeNull();
  });
});

describe('VIEW', () => {
  it('is asked over the socket for one\'s own, with no sign-in, and changes nothing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => [] })));
    const socket = fake({ readCharacter: { ok: true, sheet: { id: 1, username: 'kes', system: HEARTH, data: { name: 'Wren of the Hill' }, portrait_url: null } } });
    render(<PutAwaySheetWindow token={null} socket={socket} character={{ id: 1, username: 'kes', name: 'Wren' }} pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} />);
    expect(await screen.findByText('SHEET.EXE · WREN · PUT AWAY')).toBeTruthy();
    expect(await screen.findByDisplayValue('Wren of the Hill')).toHaveAttribute('readonly');
    expect(socket.sent).toEqual([['readCharacter', { id: 1 }]]);
    expect(screen.getByRole('note').textContent).toBe('PLAY THEM TO CHANGE ANYTHING');
    cleanup();
    render(<PutAwaySheetWindow token={null} socket={fake({ readCharacter: { ok: false, error: 'They are not put away any more' } })} character={{ id: 1, username: 'kes', name: 'Wren' }} pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} />);
    expect((await screen.findByRole('alert')).textContent).toBe('THEY ARE NOT PUT AWAY ANY MORE');
  });
});

describe('PLAYERS_SWITCH_CHARACTERS on the GAME tab', () => {
  it('any time to start, kept for the table as picked', async () => {
    const post = vi.fn(async () => ({ ok: true }));
    vi.stubGlobal('fetch', post);
    const again = vi.fn();
    const show = (globalSettings: Record<string, string>) => <CharacterSwitching token="tok" globalSettings={globalSettings} fetchGlobalSettings={again} />;
    const { rerender } = render(show({}));
    const box = () => screen.getByLabelText('PLAYERS_SWITCH_CHARACTERS') as HTMLSelectElement;
    expect([box().value, [...box().options].map((o) => o.text)]).toEqual(['any', ['ANY TIME', 'ONCE DEAD', 'ONLY THE GM']]);
    await userEvent.selectOptions(box(), 'ONCE DEAD');
    expect(post).toHaveBeenCalledWith('/api/settings', expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer tok' }), body: JSON.stringify({ key: 'character_switching', value: 'dead' }) }));
    await waitFor(() => expect(again).toHaveBeenCalledTimes(1));
    rerender(show({ character_switching: 'gm' }));
    expect(box().value).toBe('gm');
    expect(screen.getByText(/^Only you do, from PLAYER CHARACTERS/)).toBeTruthy();
    rerender(show({ character_switching: 'odd' }));
    expect(box().value).toBe('any');
  });
});
