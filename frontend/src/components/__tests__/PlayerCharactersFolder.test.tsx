import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent, waitFor, within } from '@testing-library/react';
import { NpcLibrary } from '../NpcLibrary';
import { PutAwaySheetWindow } from '../PutAwaySheetWindow';
import type { PlayerCharacter } from '../../utils/playerCharacters';

/**
 * PLAYER CHARACTERS in NPC_LIBRARY.EXE (Phase 9, 2026-12-22; approved mockup docs/mockups/dead-characters.html): every player's
 * characters under a header each, opened, played, brought back, made NPCs and removed; and one put away, looked at.
 */

vi.mock('../DraggableWindow', () => ({
  DraggableWindow: ({ children, title, titleControls }: { children: React.ReactNode; title: string; titleControls?: React.ReactNode }) => (<div><div data-testid="window-title">{title}</div>{titleControls}{children}</div>),
}));
const drawn = vi.hoisted(() => ({ props: [] as Record<string, unknown>[] }));
vi.mock('../SheetRenderer', () => ({ SheetRenderer: (p: Record<string, unknown>) => { drawn.props.push(p); return <div data-testid="sheet" />; } }));

const one = (id: number, username: string, name: string, more: Partial<PlayerCharacter> = {}): PlayerCharacter =>
  ({ id, username, name, portrait_url: null, playing: false, hp_current: 7, hp_max: 20, state: null, ...more });
const MOSS = one(9, 'kes', 'Moss', { playing: true });
const WREN = one(4, 'kes', 'Wren', { state: 'dead', hp_current: 0 });
const TAM = one(5, 'kes', 'Old Tam');
const DASH = one(6, 'Sam', 'Dash', { playing: true });

let list: PlayerCharacter[];
let calls: { method: string; url: string; body: unknown }[];
let refuse: string | null;
let answer: unknown;
const heard: Record<string, ((x?: unknown) => void)[]> = {};
const asked: [string, unknown][] = [];
const socket = {
  on: (e: string, fn: () => void) => { (heard[e] ??= []).push(fn); }, off: (e: string, fn: () => void) => { heard[e] = (heard[e] ?? []).filter((x) => x !== fn); },
  emit: (e: string, p: unknown, ack: (a: unknown) => void) => { asked.push([e, p]); ack(answer); },
};

beforeEach(() => {
  localStorage.clear();
  for (const e of Object.keys(heard)) delete heard[e];
  [list, calls, refuse, answer, asked.length, drawn.props] = [[MOSS, WREN, TAM, DASH], [], null, { ok: true, id: 5 }, 0, []];
  global.fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    if (method !== 'GET') calls.push({ method, url, body: init.body ? JSON.parse(String(init.body)) : null });
    if (method !== 'GET' && refuse) return { ok: false, json: async () => ({ error: refuse }) };
    const id = Number(url.split('/')[4]);
    if (url === '/api/sheets/npcs') return { ok: true, json: async () => [{ id: 1, npc_label: 'Rat', folder: 'Sewer', portrait_url: null, updated_at: '' }] };
    if (url === '/api/sheets/npc-folders') return { ok: true, json: async () => [{ id: 1, name: 'Sewer', headers: [{ id: 3, name: 'Grate' }] }] };
    if (url.endsWith('/back')) list = list.map((c) => (c.id === id ? { ...c, state: null, hp_current: 1 } : c));
    if (method === 'DELETE') list = list.filter((c) => c.id !== id);
    if (url.endsWith('/to-npc')) return { ok: true, json: async () => ({ made: JSON.parse(String(init.body)).ids.map((x: number) => ({ id: x + 100, npc_label: list.find((c) => c.id === x)!.name })) }) };
    return { ok: true, json: async () => (url === '/api/sheets/characters' ? list : {}) };
  }) as unknown as typeof fetch;
});
afterEach(() => { vi.useRealTimers(); });

const open = async (props: Partial<React.ComponentProps<typeof NpcLibrary>> = {}) => {
  const all = { token: 'tok', pos: { x: 0, y: 0 }, setPos: vi.fn(), onClose: vi.fn(), onOpenNpc: vi.fn(), onPlace: vi.fn().mockResolvedValue(null), onOpenCharacter: vi.fn(), mainAdmin: true, socket, system: 'sys_aaaaaaaaaaaaaaaa', ...props };
  const view = render(<NpcLibrary {...all} />);
  await screen.findByRole('tab', { name: `PLAYER CHARACTERS, ${list.length}` });
  await waitFor(() => expect(screen.queryByText('LOADING…')).toBeNull());
  expect(tab(/^ALL/).getAttribute('aria-selected')).toBe('true');
  fireEvent.click(tab(/^PLAYER CHARACTERS/));
  return { ...all, ...view };
};
const tab = (name: RegExp) => screen.getByRole('tab', { name });
const row = (name: string) => screen.getByRole('option', { name: new RegExp(name, 'i') });
const button = (name: string) => screen.getByRole('button', { name });
const said = () => screen.getByRole('status', { name: 'Library' }).textContent;
const names = () => screen.queryAllByRole('option').map((r) => r.getAttribute('data-npc'));
const actions = () => ['OPEN', 'PLAY', 'BRING BACK', 'TURN INTO AN NPC', 'REMOVE'].filter((name) => { const b = screen.queryByRole('button', { name }); return b && !(b as HTMLButtonElement).disabled; });

describe('the folder', () => {
  it('is the first, but ALL is open to begin with; a header each player, with health and state', async () => {
    await open();
    expect(screen.getAllByRole('tab').map((t) => t.getAttribute('aria-label'))).toEqual(['PLAYER CHARACTERS, 4', 'ALL, 1', 'UNFILED, 0', 'SEWER, 1']);
    fireEvent.click(tab(/^ALL/));
    expect(names()).toEqual(['1']);
    fireEvent.click(tab(/^PLAYER CHARACTERS/));
    expect(screen.getByText('PLAYER CHARACTERS · KEPT UNTIL YOU REMOVE THEM')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'KES' })).getAllByRole('option').map((r) => r.textContent)).toEqual(['✓', '✓', '✓'].map((_, i) => ['MMOSS7/20KESPLAYING', 'WWREN0/20KESPUT AWAY · DEAD', 'OOLD TAM7/20KESPUT AWAY'][i]));
    expect(within(screen.getByRole('group', { name: 'SAM' })).getAllByRole('option')).toHaveLength(1);
    expect(screen.getByText('PUT AWAY · DEAD').style.color).toBe('var(--danger)');
    expect(screen.getByRole('group', { name: 'Columns' }).textContent).toBe('NAMEHPPLAYER');
    // Nothing of an NPC folder's: no new NPC or ✎ on a header, no PLACE, no folder buttons.
    for (const name of ['New NPC in KES', 'Rename KES', 'More for KES', 'PLACE', '+ NEW NPC', 'MOVE TO', '+ HEADER']) expect(screen.queryByRole('button', { name })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Place as' })).toBeNull();
  });

  it('a header closes and picks all under it; FIND looks through the NPCs', async () => {
    await open();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pick everyone in KES' }));
    expect(screen.getAllByRole('option', { selected: true })).toHaveLength(3);
    expect(screen.getByRole('checkbox', { name: 'Pick everyone in KES' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(button('KES · 3'));
    expect(names()).toEqual(['6']);
    expect(localStorage.getItem('npc_library_shut')).toBe('[-4]');
    fireEvent.change(screen.getByRole('textbox', { name: 'Find an NPC' }), { target: { value: 'rat' } });
    expect(names()).toEqual(['1']);
  });

  it('is the main GM\'s: a player given editing has no such folder, and it isn\'t asked for', async () => {
    render(<NpcLibrary token="tok" pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} socket={socket} />);
    await screen.findByRole('tab', { name: 'ALL, 1' });
    act(() => { heard.sheetUpdated.forEach((f) => f()); });
    expect(screen.getAllByRole('tab')[0].getAttribute('aria-label')).toBe('ALL, 1');
    expect(vi.mocked(global.fetch).mock.calls.map(([u]) => u)).not.toContain('/api/sheets/characters');
  });

  it('nobody yet is said', async () => {
    list = [];
    await open();
    expect(screen.getByText('NO PLAYER HAS A CHARACTER IN THIS GAME YET.')).toBeInTheDocument();
  });

  it('asked again when a sheet or a token changes, once for several', async () => {
    const { unmount } = await open();
    list = [MOSS, DASH];
    const before = vi.mocked(global.fetch).mock.calls.length;
    vi.useFakeTimers();
    act(() => { heard.dataUpdated.forEach((f) => f()); heard.sheetUpdated.forEach((f) => f()); });
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(names()).toEqual(['9', '6']);
    expect(vi.mocked(global.fetch).mock.calls.slice(before).map(([u]) => u)).toEqual(['/api/sheets/characters']);
    unmount();
    expect([heard.dataUpdated, heard.sheetUpdated]).toEqual([[], []]);
  });
});

describe('what is done with one', () => {
  it('only what can be: the one played isn\'t removed, nor played again; several only become NPCs', async () => {
    await open();
    expect(actions()).toEqual([]);
    fireEvent.click(row('Moss'));
    expect(actions()).toEqual(['OPEN', 'TURN INTO AN NPC']);
    fireEvent.click(row('Old Tam'));
    expect(actions()).toEqual(['OPEN', 'PLAY', 'TURN INTO AN NPC', 'REMOVE']);
    fireEvent.click(row('Wren'));
    expect(actions()).toEqual(['OPEN', 'PLAY', 'BRING BACK', 'TURN INTO AN NPC', 'REMOVE']);
    fireEvent.click(row('Old Tam'), { ctrlKey: true });
    expect(actions()).toEqual(['TURN INTO AN NPC']);
  });

  it('OPEN, a double-click and Enter open their sheet, whoever is put away', async () => {
    const { onOpenCharacter, onOpenNpc } = await open();
    fireEvent.click(row('Wren'));
    fireEvent.click(button('OPEN'));
    fireEvent.doubleClick(row('Moss'));
    fireEvent.keyDown(row('Dash'), { key: 'Enter' });
    expect(onOpenCharacter.mock.calls.map(([c]) => c.id)).toEqual([4, 9, 6]);
    expect(onOpenNpc).not.toHaveBeenCalled();
  });

  it('PLAY asks for their player\'s, and says why not', async () => {
    await open();
    fireEvent.click(row('Old Tam'));
    list = [{ ...TAM, playing: true }, { ...MOSS, playing: false }, WREN, DASH];
    await act(async () => { fireEvent.click(button('PLAY')); });
    expect(row('Old Tam').textContent).toContain('PLAYING');
    list = [MOSS, TAM, WREN, DASH];
    await act(async () => { heard.sheetUpdated.forEach((f) => f()); });
    await waitFor(() => expect(row('Old Tam').textContent).toContain('PUT AWAY'));
    expect(asked).toEqual([['playCharacter', { username: 'kes', id: 5 }]]);
    expect(said()).toBe('OLD TAM IS NOW PLAYED BY KES');
    answer = { ok: false, error: 'A roll is waiting on them. Make it first' };
    await act(async () => { fireEvent.click(button('PLAY')); });
    expect(said()).toBe('NOT PLAYED: A ROLL IS WAITING ON THEM. MAKE IT FIRST');
  });

  it('+ on a player begins them a new one, and says why not', async () => {
    await open();
    await act(async () => { fireEvent.click(button('New character for SAM')); });
    expect(asked).toEqual([['newCharacter', { username: 'Sam', id: undefined }]]);
    expect(said()).toBe('A NEW CHARACTER FOR SAM. THE LAST ONE IS PUT AWAY');
    answer = { ok: false, error: 'The one being played is new already. Open the sheet to make them' };
    await act(async () => { fireEvent.click(button('New character for SAM')); });
    expect(said()).toBe('NOT BEGUN: THE ONE BEING PLAYED IS NEW ALREADY. OPEN THE SHEET TO MAKE THEM');
  });

  it('BRING BACK, and they are dead no longer', async () => {
    await open();
    fireEvent.click(row('Wren'));
    await act(async () => { fireEvent.click(button('BRING BACK')); });
    expect(calls).toEqual([{ method: 'POST', url: '/api/sheets/characters/4/back', body: {} }]);
    expect(said()).toBe('WREN IS BACK, PUT AWAY UNTIL PLAYED');
    expect(row('Wren').textContent).toContain('1/20KESPUT AWAY');
    expect(screen.queryByRole('button', { name: 'BRING BACK' })).toBeNull();
  });

  it('TURN INTO AN NPC: in UNFILED by its button; refused, why is said', async () => {
    await open();
    fireEvent.click(row('Moss'));
    await act(async () => { fireEvent.click(button('TURN INTO AN NPC')); });
    expect(calls).toEqual([{ method: 'POST', url: '/api/sheets/characters/to-npc', body: { ids: [9], folder: null, header_id: null } }]);
    expect(said()).toBe('MOSS IS NOW AN NPC TOO, IN UNFILED');
    expect(screen.queryByRole('button', { name: 'UNDO' })).toBeNull();
    refuse = 'No such character';
    await act(async () => { fireEvent.click(button('TURN INTO AN NPC')); });
    expect(said()).toBe('NO SUCH CHARACTER');
  });

  it('or dragged onto a folder, or a header it opens; all picked go; not onto ALL or their own folder', async () => {
    await open();
    const data = () => ({ dataTransfer: { effectAllowed: '', setData: vi.fn() } });
    fireEvent.click(row('Moss'));
    fireEvent.click(row('Dash'), { ctrlKey: true });
    fireEvent.dragStart(row('Dash'), data());
    expect(row('Moss').style.opacity).toBe('0.4');
    for (const no of [/^ALL/, /^PLAYER CHARACTERS/]) expect(fireEvent.dragOver(tab(no), data())).toBe(true);
    expect(fireEvent.dragOver(tab(/^UNFILED/), data())).toBe(false);
    expect(fireEvent.dragOver(row('Old Tam'), data())).toBe(true);
    fireEvent.dragOver(tab(/^SEWER/), data());
    const grate = await screen.findByRole('button', { name: 'GRATE, 0, in SEWER' });
    await act(async () => { fireEvent.drop(grate, data()); });
    expect(calls).toEqual([{ method: 'POST', url: '/api/sheets/characters/to-npc', body: { ids: [9, 6], folder: 'Sewer', header_id: 3 } }]);
    expect(said()).toBe('2 NPCS MADE OF THEM, IN SEWER · GRATE');
    fireEvent.dragStart(row('Old Tam'), data());
    await act(async () => { fireEvent.drop(tab(/^SEWER/), data()); });
    expect(calls[1].body).toEqual({ ids: [5], folder: 'Sewer', header_id: null });
  });

  it('REMOVE asks first, and is for good', async () => {
    await open();
    fireEvent.click(row('Old Tam'));
    fireEvent.click(button('REMOVE'));
    expect(screen.getByRole('alertdialog', { name: 'Remove' }).textContent).toContain('REMOVE OLD TAM FOR GOOD? Their sheet, gear and money go, and this can\'t be undone. OPEN them to EXPORT a copy first.');
    expect(screen.queryByRole('alertdialog', { name: 'Delete' })).toBeNull();
    fireEvent.click(button('CANCEL'));
    expect(calls).toEqual([]);
    fireEvent.click(button('REMOVE'));
    await act(async () => { fireEvent.click(button('YES, REMOVE')); });
    expect(calls).toEqual([{ method: 'DELETE', url: '/api/sheets/characters/5', body: null }]);
    expect(said()).toBe('OLD TAM REMOVED');
    expect(names()).toEqual(['9', '4', '6']);
  });

  it('a built-in game has no files to save them to first', async () => {
    await open({ system: 'cyberpunk_red' });
    fireEvent.click(row('Old Tam'));
    fireEvent.click(button('REMOVE'));
    expect(screen.getByRole('alertdialog').textContent).not.toContain('EXPORT');
  });

  it('by right-click and the keys: nothing an NPC\'s keys do', async () => {
    const { onOpenCharacter } = await open();
    fireEvent.contextMenu(row('Wren'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'OPEN SHEET' }));
    expect(onOpenCharacter).toHaveBeenCalledWith(WREN);
    fireEvent.contextMenu(row('Wren'));
    await act(async () => { fireEvent.click(screen.getByRole('menuitem', { name: 'BRING BACK' })); });
    expect(calls).toHaveLength(1);
    fireEvent.contextMenu(screen.getByRole('listbox'));
    expect(screen.queryByRole('menu')).toBeNull();
    const list_ = screen.getByRole('listbox');
    fireEvent.keyDown(list_, { key: 'F2' });
    fireEvent.keyDown(list_, { key: 'x', ctrlKey: true });
    fireEvent.keyDown(list_, { key: 'c', ctrlKey: true });
    expect(screen.queryByRole('textbox', { name: 'NPC\'s name' })).toBeNull();
    expect(said()).toBe('WREN IS BACK, PUT AWAY UNTIL PLAYED');
    fireEvent.keyDown(list_, { key: 'Delete' });
    expect(screen.getByRole('alertdialog', { name: 'Remove' })).toBeInTheDocument();
    fireEvent.keyDown(list_, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.click(row('Moss'));
    fireEvent.keyDown(list_, { key: 'Delete' });
    // Nor does it ask later, once they are put away.
    list = list.map((c) => (c.id === MOSS.id ? { ...c, playing: false } : c));
    act(() => { heard.sheetUpdated.forEach((f) => f()); });
    await waitFor(() => expect(row('Moss').textContent).toContain('PUT AWAY'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.keyDown(list_, { key: 'a', ctrlKey: true });
    expect(screen.getAllByRole('option', { selected: true })).toHaveLength(4);
  });
});

describe('one put away, opened', () => {
  const SHEET = { id: 4, username: 'kes', system: 'generic', data: { name: 'Wren' }, portrait_url: '/w.png', conditions: '[]' };
  const window_ = async (res: () => { ok: boolean; body: unknown }) => {
    global.fetch = vi.fn(async (url: string) => { const r = url === '/api/settings' ? { ok: true, body: [] } : res(); return { ok: r.ok, json: async () => r.body }; }) as unknown as typeof fetch;
    return render(<PutAwaySheetWindow token="tok" socket={socket} character={WREN} pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} />);
  };

  it('their own sheet, to look at and nothing else', async () => {
    await window_(() => ({ ok: true, body: SHEET }));
    await screen.findByTestId('sheet');
    expect(global.fetch).toHaveBeenCalledWith('/api/sheets/characters/4', { headers: { Authorization: 'Bearer tok' } });
    expect(screen.getByTestId('window-title').textContent).toBe('SHEET.EXE · WREN · PUT AWAY');
    const props = drawn.props[drawn.props.length - 1];
    expect(props).toMatchObject({ readOnly: true, data: { name: 'Wren' }, portraitUrl: '/w.png', conditionsOn: '[]' });
    expect(Object.keys(props).filter((k) => /^on/.test(k))).toEqual(['onFieldChange']);
  });

  it('played again meanwhile, it says they aren\'t put away; another player\'s change is nothing to it', async () => {
    let ok = true;
    const { unmount } = await window_(() => (ok ? { ok, body: SHEET } : { ok, body: { error: 'They are not put away any more' } }));
    await screen.findByTestId('sheet');
    ok = false;
    const before = vi.mocked(global.fetch).mock.calls.length;
    act(() => { heard.sheetUpdated.forEach((f) => f({ username: 'Sam' })); });
    expect(vi.mocked(global.fetch).mock.calls.length).toBe(before);
    act(() => { heard.sheetUpdated.forEach((f) => f({ username: 'kes' })); });
    expect((await screen.findByRole('alert')).textContent).toBe('THEY ARE NOT PUT AWAY ANY MORE');
    expect(screen.queryByTestId('sheet')).toBeNull();
    unmount();
    expect(heard.sheetUpdated).toEqual([]);
  });
});
