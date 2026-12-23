import React from 'react';
import fs from 'fs';
import path from 'path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, createEvent, fireEvent, waitFor, within } from '@testing-library/react';
import { NpcLibrary } from '../NpcLibrary';

/**
 * NPC_LIBRARY.EXE in the shared window (2026-12-22; approved mockup docs/mockups/npc-library.html), doing all it did as a list
 * with a form under it: find, make, open, place, attach, move and delete, now to one NPC or several picked.
 */

vi.mock('../DraggableWindow', () => ({
  DraggableWindow: ({ children, title }: { children: React.ReactNode; title: string }) => (<div><div data-testid="window-title">{title}</div>{children}</div>),
}));

interface Npc { id: number; npc_label: string; folder: string | null; portrait_url: string | null; updated_at: string; hp_max?: number | null; on_map?: number }
const npc = (id: number, npc_label: string, folder: string | null = null, more: Partial<Npc> = {}): Npc => ({ id, npc_label, folder, portrait_url: null, updated_at: '', ...more });

/**
 * A server that keeps the library: what is made, moved and deleted is so when it's asked again, its folders as npcFolders.js keeps
 * them (that has its own tests). `refuse` answers no to a call.
 */
const server = (start: Npc[], refuse: (method: string, url: string) => boolean = () => false, folders: string[] = []) => {
  const s = { npcs: [...start], folders: folders.map((name, i) => ({ id: i + 1, name })), next: 50, calls: [] as { method: string; url: string; body: unknown }[] };
  global.fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(String(init.body)) : null;
    if (method !== 'GET') s.calls.push({ method, url, body });
    if (refuse(method, url)) return { ok: false, json: async () => ({ error: 'There is already a folder X' }) };
    const id = Number(url.split('/')[4]);
    const yes = (answer: unknown) => ({ ok: true, json: async () => answer });
    const same = (a: string | null, b: string | null) => (a ?? '').toUpperCase() === (b ?? '').toUpperCase();
    if (url === '/api/sheets/npcs/move') {
      const was = body.moves.map((m: { id: number }) => ({ id: m.id, folder: s.npcs.find((n) => n.id === m.id)?.folder ?? null }));
      for (const m of body.moves) s.npcs = s.npcs.map((n) => (n.id === m.id ? { ...n, folder: m.folder } : n));
      return yes({ was });
    }
    if (url.startsWith('/api/sheets/npc-folders')) {
      if (method === 'GET') {
        for (const f of [...new Set(s.npcs.map((n) => n.folder).filter((f): f is string => !!f))].sort()) if (!s.folders.some((x) => same(x.name, f))) s.folders.push({ id: s.next++, name: f });
        return yes([...s.folders]);
      }
      if (url.endsWith('/order')) { const was = s.folders.map((f) => f.id); s.folders = body.ids.map((i: number) => s.folders.find((f) => f.id === i)!); return yes({ was }); }
      const at = s.folders.findIndex((f) => f.id === id);
      if (method === 'POST') {
        const made = { id: s.next++, name: body.name.trim() };
        s.folders.splice(body.at ?? s.folders.length, 0, made);
        s.npcs = s.npcs.map((n) => (body.npcs?.includes(n.id) ? { ...n, folder: made.name } : n));
        return yes(made);
      }
      const was = s.folders[at].name;
      const its = s.npcs.filter((n) => same(n.folder, was)).map((n) => n.id);
      s.npcs = s.npcs.map((n) => (its.includes(n.id) ? { ...n, folder: method === 'PUT' ? body.name : null } : n));
      if (method === 'PUT') { s.folders[at] = { id, name: body.name }; return yes({ id, name: body.name, was }); }
      s.folders.splice(at, 1);
      return yes({ name: was, at, npcs: its });
    }
    if (method === 'POST' && url === '/api/sheets/npcs') { const made = npc(99, body.npc_label, body.folder); s.npcs.push(made); return { ok: true, json: async () => made }; }
    if (method === 'DELETE') s.npcs = s.npcs.filter((n) => n.id !== id);
    return { ok: true, json: async () => (method === 'GET' ? [...s.npcs] : {}) };
  }) as unknown as typeof fetch;
  return s;
};

const LIB = [
  npc(1, 'Gang Member', 'Tygers', { hp_max: 20, on_map: 2 }), npc(2, 'Gang Boss', 'Tygers', { hp_max: 45 }),
  npc(3, 'Fixer', null, { hp_max: 30, on_map: 1 }), npc(4, 'Street Doc', 'Clinic'),
];
const open = async (props: Partial<React.ComponentProps<typeof NpcLibrary>> = {}) => {
  const all = { token: 'tok', pos: { x: 0, y: 0 }, setPos: vi.fn(), onClose: vi.fn(), onOpenNpc: vi.fn(), onPlace: vi.fn().mockResolvedValue(null), ...props };
  const view = render(<NpcLibrary {...all} />);
  await waitFor(() => expect(screen.queryByText('LOADING…')).toBeNull());
  return { ...all, unmount: view.unmount, again: (more: Partial<typeof all>) => view.rerender(<NpcLibrary {...all} {...more} />) };
};
const names = () => screen.queryAllByRole('option').map((r) => r.querySelector('span:nth-of-type(3)')?.textContent);
const row = (name: string) => screen.getByRole('option', { name: new RegExp(name, 'i') });
const button = (name: string) => screen.getByRole('button', { name });
const said = () => screen.getByRole('status', { name: 'Library' }).textContent;
const tab = (name: RegExp) => screen.getByRole('tab', { name });

beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); server(LIB); });

describe('folders', () => {
  it('ALL and UNFILED, then the GM\'s by name, each with how many; ALL open, saying each NPC\'s folder', async () => {
    await open();
    expect(screen.getByTestId('window-title').textContent).toBe('NPC_LIBRARY.EXE');
    expect(global.fetch).toHaveBeenCalledWith('/api/sheets/npcs', expect.objectContaining({ headers: { Authorization: 'Bearer tok' } }));
    expect(screen.getAllByRole('tab').map((t) => t.getAttribute('aria-label'))).toEqual(['ALL, 4', 'UNFILED, 1', 'CLINIC, 1', 'TYGERS, 2']);
    expect(names()).toEqual(['FIXER', 'GANG BOSS', 'GANG MEMBER', 'STREET DOC']);
    expect(screen.getByText('ALL · 4 NPCS')).toBeInTheDocument();
    expect(row('Fixer').textContent).toContain('UNFILED');
    expect(row('Gang Boss').textContent).toContain('TYGERS');
  });

  it('one opened holds its own, with no FOLDER column, and lets go of what was picked', async () => {
    await open();
    fireEvent.click(row('Fixer'));
    fireEvent.click(tab(/^TYGERS/));
    expect(names()).toEqual(['GANG BOSS', 'GANG MEMBER']);
    expect(screen.getByText('TYGERS · 2 NPCS')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'FOLDER' })).toBeNull();
    expect(row('Gang Boss').textContent).not.toContain('TYGERS');
    fireEvent.click(tab(/^UNFILED/));
    expect(screen.getByText('UNFILED · 1 NPC')).toBeInTheDocument();
    expect(row('Fixer').getAttribute('aria-selected')).toBe('false');
  });

  it('none yet, and a library that couldn\'t be read, each said', async () => {
    server([]);
    const { unmount } = await open();
    expect(screen.getByText('NO NPC SHEETS YET. PRESS + NEW NPC.')).toBeInTheDocument();
    fireEvent.click(tab(/^UNFILED/));
    expect(screen.getByText('NO NPC SHEETS YET. PRESS + NEW NPC.')).toBeInTheDocument();
    unmount();
    server(LIB, () => true);
    await open();
    expect(screen.getByText('THE LIBRARY COULDN\'T BE READ')).toBeInTheDocument();
  });
});

describe('FIND', () => {
  it('looks in every folder, whichever is open; Escape clears it; none found said; opening a folder ends it', async () => {
    await open();
    fireEvent.click(tab(/^CLINIC/));
    const find = screen.getByLabelText('Find an NPC');
    fireEvent.change(find, { target: { value: 'tygers boss' } });
    expect(names()).toEqual(['GANG BOSS']);
    expect(screen.getByText('FOUND IN EVERY FOLDER · 1 NPC')).toBeInTheDocument();
    expect(tab(/^ALL/).getAttribute('aria-selected')).toBe('true');
    expect(row('Gang Boss').textContent).toContain('TYGERS');
    fireEvent.change(find, { target: { value: 'nobody' } });
    expect(screen.getByText('NO NPC MATCHES “nobody”')).toBeInTheDocument();
    fireEvent.keyDown(find, { key: 'Escape' });
    expect(names()).toEqual(['STREET DOC']);
    fireEvent.change(find, { target: { value: 'gang' } });
    fireEvent.click(tab(/^UNFILED/));
    expect(names()).toEqual(['FIXER']);
  });

  it('what it hides is not acted on', async () => {
    await open();
    fireEvent.click(row('Fixer'));
    expect(button('DELETE')).toBeEnabled();
    fireEvent.change(screen.getByLabelText('Find an NPC'), { target: { value: 'gang' } });
    expect(button('DELETE')).toBeDisabled();
  });
});

describe('the list', () => {
  it('sorted by a column pressed, turned over pressed again', async () => {
    await open();
    fireEvent.click(button('HP'));
    expect(names()).toEqual(['STREET DOC', 'GANG MEMBER', 'FIXER', 'GANG BOSS']);
    fireEvent.click(button('HP'));
    expect(names()).toEqual(['GANG BOSS', 'FIXER', 'GANG MEMBER', 'STREET DOC']);
    fireEvent.click(button('ON THE MAP'));
    expect(names()).toEqual(['GANG MEMBER', 'FIXER', 'GANG BOSS', 'STREET DOC']);
    expect(button('ON THE MAP').getAttribute('aria-pressed')).toBe('true');
    expect(row('Gang Member').textContent).toContain('2 TOKENS');
    expect(row('Fixer').textContent).toMatch(/1 TOKEN$/);
    expect(row('Street Doc').textContent).toContain('—');
  });

  it('ICONS shows pictures or first letters, still picked and opened; kept for the next time', async () => {
    server([...LIB.slice(0, 1), npc(5, 'Ripper', null, { portrait_url: '/uploads/r.png' })]);
    const { onOpenNpc, unmount } = await open();
    expect(button('LIST').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button('ICONS'));
    expect(screen.queryByRole('button', { name: 'NAME' })).toBeNull();
    expect(row('Ripper').querySelector('img')?.getAttribute('src')).toBe('/uploads/r.png');
    expect(row('Gang Member').textContent).toContain('G');
    fireEvent.click(row('Ripper'));
    expect(within(screen.getByTestId('npc-picked')).getByText('RIPPER')).toBeInTheDocument();
    fireEvent.doubleClick(row('Ripper'));
    expect(onOpenNpc).toHaveBeenCalledWith(expect.objectContaining({ id: 5 }));
    unmount();
    await open();
    expect(button('ICONS').getAttribute('aria-pressed')).toBe('true');
  });

  it('picked: one by a click, another with Ctrl or its box, through to one with Shift, all let go', async () => {
    await open();
    const picked = () => screen.queryAllByRole('option', { selected: true }).map((r) => r.querySelector('span:nth-of-type(3)')?.textContent);
    expect(within(screen.getByTestId('npc-picked')).getByText('PICK AN NPC')).toBeInTheDocument();
    fireEvent.click(row('Fixer'));
    fireEvent.click(row('Gang Boss'));
    expect(picked()).toEqual(['GANG BOSS']);
    fireEvent.click(row('Street Doc'), { ctrlKey: true });
    fireEvent.click(screen.getByTestId('pick-3'));
    expect(picked()).toEqual(['FIXER', 'GANG BOSS', 'STREET DOC']);
    expect(screen.getByTestId('npc-picked').textContent).toBe('3PICKED');
    fireEvent.click(screen.getByTestId('pick-3'));
    expect(picked()).toEqual(['GANG BOSS', 'STREET DOC']);
    fireEvent.click(row('Fixer'));
    fireEvent.click(row('Gang Member'), { shiftKey: true });
    expect(picked()).toEqual(['FIXER', 'GANG BOSS', 'GANG MEMBER']);
    // Shift again goes from the one first clicked, not the last reached.
    fireEvent.click(row('Gang Boss'), { shiftKey: true });
    expect(picked()).toEqual(['FIXER', 'GANG BOSS']);
    fireEvent.click(button('CLEAR 2 PICKED'));
    expect(picked()).toEqual([]);
  });

  it('by the keyboard: the arrows walk the NPCs and not the folders, Space picks, Enter opens', async () => {
    const { onOpenNpc } = await open();
    expect(row('Fixer').tabIndex).toBe(0);
    expect(row('Gang Boss').tabIndex).toBe(-1);
    fireEvent.keyDown(row('Fixer'), { key: 'ArrowDown' });
    expect(row('Gang Boss')).toHaveFocus();
    expect(row('Gang Boss').getAttribute('aria-selected')).toBe('true');
    expect(row('Gang Boss').tabIndex).toBe(0);
    expect(tab(/^ALL/).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(row('Gang Boss'), { key: 'ArrowUp' });
    expect(row('Fixer')).toHaveFocus();
    fireEvent.keyDown(row('Fixer'), { key: 'ArrowUp' });
    expect(row('Fixer')).toHaveFocus();
    expect(onOpenNpc).not.toHaveBeenCalled();
    // Shift picks on through, and back.
    const picked = () => screen.queryAllByRole('option', { selected: true }).length;
    fireEvent.keyDown(row('Fixer'), { key: 'ArrowDown', shiftKey: true });
    fireEvent.keyDown(row('Gang Boss'), { key: 'ArrowDown', shiftKey: true });
    expect(picked()).toBe(3);
    expect(row('Gang Member')).toHaveFocus();
    fireEvent.keyDown(row('Gang Member'), { key: 'ArrowUp', shiftKey: true });
    expect(picked()).toBe(2);
    fireEvent.click(row('Fixer'));
    fireEvent.keyDown(row('Fixer'), { key: ' ' });
    expect(row('Fixer').getAttribute('aria-selected')).toBe('false');
    fireEvent.keyDown(row('Fixer'), { key: 'Enter' });
    expect(onOpenNpc).toHaveBeenCalledWith(expect.objectContaining({ id: 3 }));
  });

  it('asked again when an NPC token comes or goes, so ON THE MAP is true', async () => {
    const s = server(LIB);
    const { again } = await open({ tokensOnMap: 3 });
    s.npcs = s.npcs.map((n) => (n.id === 2 ? { ...n, on_map: 1 } : n));
    again({ tokensOnMap: 4 });
    await waitFor(() => expect(row('Gang Boss').textContent).toContain('1 TOKEN'));
  });

  it('asked twice at once, a slow first answer never puts the old list back', async () => {
    const { again } = await open({ tokensOnMap: 3 });
    const answers: ((rows: Npc[]) => void)[] = [];
    global.fetch = vi.fn(() => new Promise((done) => { answers.push((rows) => done({ ok: true, json: async () => rows })); })) as unknown as typeof fetch;
    again({ tokensOnMap: 4 });
    again({ tokensOnMap: 5 });
    await waitFor(() => expect(answers).toHaveLength(4));
    await act(async () => { answers[2]([npc(8, 'Newest')]); answers[3]([]); });
    expect(names()).toEqual(['NEWEST']);
    await act(async () => { answers[0](LIB); answers[1]([]); });
    expect(names()).toEqual(['NEWEST']);
  });
});

describe('+ NEW NPC', () => {
  it('made in the folder open, or one typed, then picked there with its folder open', async () => {
    const s = server(LIB);
    await open();
    fireEvent.click(tab(/^CLINIC/));
    fireEvent.click(button('+ NEW NPC'));
    expect(screen.getByLabelText('In folder')).toHaveValue('Clinic');
    expect(button('CREATE NPC')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('New NPC\'s name'), { target: { value: '  Medtech ' } });
    fireEvent.change(screen.getByLabelText('In folder'), { target: { value: ' TYGERS ' } });
    fireEvent.click(button('CREATE NPC'));
    await waitFor(() => expect(said()).toBe('MEDTECH CREATED'));
    // A folder there already, however it is typed.
    expect(s.calls).toEqual([{ method: 'POST', url: '/api/sheets/npcs', body: { npc_label: 'Medtech', folder: 'Tygers' } }]);
    expect(tab(/^TYGERS/).getAttribute('aria-selected')).toBe('true');
    expect(row('Medtech').getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByRole('form', { name: 'New NPC' })).toBeNull();
  });

  it('in no folder from ALL; refused, said so and what was typed kept', async () => {
    const s = server(LIB, (m) => m === 'POST');
    await open();
    fireEvent.click(button('+ NEW NPC'));
    expect(screen.getByLabelText('In folder')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('New NPC\'s name'), { target: { value: 'Medtech' } });
    fireEvent.click(button('CREATE NPC'));
    await waitFor(() => expect(said()).toBe('NOT CREATED: TRY AGAIN'));
    expect(s.calls[0].body).toEqual({ npc_label: 'Medtech', folder: null });
    expect(screen.getByLabelText('New NPC\'s name')).toHaveValue('Medtech');
    fireEvent.click(button('CANCEL'));
    expect(screen.queryByLabelText('New NPC\'s name')).toBeNull();
  });
});

describe('MOVE TO', () => {
  it('several at once, to a folder there or UNFILED, those already there left alone', async () => {
    const s = server(LIB);
    await open();
    fireEvent.click(row('Fixer'));
    fireEvent.click(row('Gang Boss'), { ctrlKey: true });
    fireEvent.click(button('MOVE TO'));
    const form = screen.getByRole('form', { name: 'Move to folder' });
    expect(form.textContent).toContain('MOVE 2 NPCS TO');
    fireEvent.click(within(form).getByRole('button', { name: 'TYGERS' }));
    await waitFor(() => expect(said()).toBe('FIXER MOVED TO TYGERS'));
    // One call, whoever is moved.
    expect(s.calls).toEqual([{ method: 'POST', url: '/api/sheets/npcs/move', body: { moves: [{ id: 3, folder: 'Tygers' }] } }]);
    expect(tab(/^TYGERS/).getAttribute('aria-label')).toBe('TYGERS, 3');
    fireEvent.click(button('MOVE TO'));
    fireEvent.click(within(screen.getByRole('form', { name: 'Move to folder' })).getByRole('button', { name: 'TYGERS' }));
    expect(said()).toBe('ALREADY THERE');
    fireEvent.click(button('MOVE TO'));
    fireEvent.click(within(screen.getByRole('form', { name: 'Move to folder' })).getByRole('button', { name: 'UNFILED' }));
    await waitFor(() => expect(said()).toBe('2 NPCS MOVED TO UNFILED'));
    expect(s.calls.slice(1).map((c) => c.body)).toEqual([{ moves: [{ id: 3, folder: null }, { id: 2, folder: null }] }]);
  });

  it('to a new folder typed in the window; refused, why is said and what was typed kept', async () => {
    let no = false;
    server(LIB, (_, url) => no && url.endsWith('/move'));
    await open();
    fireEvent.click(row('Fixer'));
    fireEvent.click(button('MOVE TO'));
    expect(button('MOVE THERE')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('New folder\'s name'), { target: { value: 'Contacts' } });
    fireEvent.click(button('MOVE THERE'));
    await waitFor(() => expect(said()).toBe('FIXER MOVED TO CONTACTS'));
    expect(tab(/^CONTACTS/)).toBeInTheDocument();
    no = true;
    fireEvent.click(tab(/^TYGERS/));
    fireEvent.click(row('Gang Boss'));
    fireEvent.click(row('Gang Member'), { shiftKey: true });
    fireEvent.click(button('MOVE TO'));
    fireEvent.click(within(screen.getByRole('form', { name: 'Move to folder' })).getByRole('button', { name: 'CLINIC' }));
    await waitFor(() => expect(said()).toBe('THERE IS ALREADY A FOLDER X'));
    expect(screen.queryByRole('button', { name: 'UNDO' })).toBeNull();
    expect(screen.getByRole('form', { name: 'Move to folder' })).toBeInTheDocument();
  });
});

describe('DELETE', () => {
  it('asks first, saying what stays on the map; CANCEL deletes nothing', async () => {
    const s = server(LIB);
    await open();
    expect(button('DELETE')).toBeDisabled();
    fireEvent.click(row('Fixer'));
    fireEvent.click(row('Gang Member'), { shiftKey: true });
    fireEvent.click(button('DELETE'));
    const box = screen.getByRole('alertdialog', { name: 'Delete' });
    expect(box.textContent).toContain('DELETE 3 NPCS? This can\'t be undone. 3 tokens on the map stay, with no sheet.');
    fireEvent.click(within(box).getByRole('button', { name: 'CANCEL' }));
    expect(s.calls).toEqual([]);
    fireEvent.click(button('DELETE'));
    // Another picked meanwhile: asked again, never those by an old question.
    fireEvent.click(row('Street Doc'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.click(button('DELETE'));
    fireEvent.click(button('YES, DELETE'));
    await waitFor(() => expect(said()).toBe('STREET DOC DELETED'));
    expect(s.calls).toEqual([{ method: 'DELETE', url: '/api/sheets/npcs/4', body: null }]);
    expect(names()).toEqual(['FIXER', 'GANG BOSS', 'GANG MEMBER']);
    // The folder is the GM's: it stays, empty.
    expect(tab(/^CLINIC/).getAttribute('aria-label')).toBe('CLINIC, 0');
  });

  it('one that goes wrong stops it, saying how far it got', async () => {
    const s = server(LIB, (m, url) => m === 'DELETE' && url.endsWith('/1'));
    await open();
    fireEvent.click(tab(/^TYGERS/));
    fireEvent.click(row('Gang Boss'));
    fireEvent.click(row('Gang Member'), { shiftKey: true });
    fireEvent.click(button('DELETE'));
    fireEvent.click(button('YES, DELETE'));
    await waitFor(() => expect(said()).toBe('1 OF 2 DONE. NOT DELETED: TRY AGAIN'));
    expect(s.npcs.map((n) => n.id)).toEqual([1, 3, 4]);
    expect(names()).toEqual(['GANG MEMBER']);
  });
});

describe('OPEN, PLACE and ATTACH', () => {
  it('OPEN and ATTACH are for one; PLACE for as many as ten', async () => {
    server(Array.from({ length: 11 }, (_, i) => npc(i + 1, `Rat ${i + 1}`)));
    const { onOpenNpc } = await open({ attachLocationId: 42 });
    expect(button('OPEN')).toBeDisabled();
    expect(button('PLACE')).toBeDisabled();
    fireEvent.click(row('Rat 1$|Rat 1—'));
    fireEvent.click(button('OPEN'));
    expect(onOpenNpc).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
    fireEvent.click(row('Rat 10'), { shiftKey: true });
    expect(screen.getByTestId('npc-picked').textContent).toBe('10PICKED');
    expect(button('OPEN')).toBeDisabled();
    expect(button('ATTACH')).toBeDisabled();
    expect(button('PLACE')).toBeEnabled();
    fireEvent.click(row('Rat 11'), { ctrlKey: true });
    expect(button('PLACE')).toBeDisabled();
    expect(button('PLACE').title).toBe('10 at a time');
  });

  it('PLACE AS ENEMY (to start) or FRIENDLY, each picked in its own spot; what went wrong said', async () => {
    const onPlace = vi.fn().mockResolvedValue(null);
    await open({ onPlace });
    expect(button('ENEMY').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(row('Fixer'));
    fireEvent.click(button('PLACE'));
    await waitFor(() => expect(said()).toBe('FIXER PLACED AS AN ENEMY IN THE MIDDLE OF YOUR VIEW'));
    expect(onPlace).toHaveBeenCalledWith(expect.objectContaining({ id: 3 }), 'enemy', 0);
    fireEvent.click(button('FRIENDLY'));
    fireEvent.click(row('Gang Boss'), { ctrlKey: true });
    fireEvent.click(button('PLACE'));
    await waitFor(() => expect(said()).toBe('2 NPCS PLACED AS FRIENDLIES IN THE MIDDLE OF YOUR VIEW'));
    expect(onPlace.mock.calls.slice(1).map(([n, as, i]) => [n.id, as, i])).toEqual([[3, 'friendly', 0], [2, 'friendly', 1]]);
    onPlace.mockResolvedValueOnce('NOT PLACED: NO CONNECTION');
    fireEvent.click(row('Fixer'));
    await waitFor(() => expect(button('PLACE')).toBeEnabled());
    fireEvent.click(button('PLACE'));
    await waitFor(() => expect(said()).toBe('NOT PLACED: NO CONNECTION'));
  });

  it('ATTACH with a token selected, giving it the NPC\'s sheet; with none, how it is done said instead', async () => {
    const s = server(LIB);
    const { again } = await open();
    expect(screen.queryByRole('button', { name: 'ATTACH' })).toBeNull();
    expect(screen.getByRole('note').textContent).toMatch(/select the token: ATTACH shows here/);
    again({ attachLocationId: 42 });
    expect(screen.getByRole('note').textContent).toMatch(/^A TOKEN IS SELECTED/);
    fireEvent.click(row('Gang Boss'));
    fireEvent.click(button('ATTACH'));
    await waitFor(() => expect(said()).toBe('THE TOKEN NOW USES GANG BOSS\'S SHEET'));
    expect(s.calls).toEqual([{ method: 'POST', url: '/api/sheets/npcs/2/link', body: { location_id: 42 } }]);
  });

  it('no OPEN without a way to open, no PLACE without a way to place', async () => {
    await open({ onOpenNpc: undefined, onPlace: undefined });
    expect(screen.queryByRole('button', { name: 'OPEN' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'PLACE' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Place as' })).toBeNull();
  });
});

describe('the GM\'s folders (2026-12-22)', () => {
  const tabNames = () => screen.getAllByRole('tab').map((t) => t.getAttribute('aria-label'));
  const undo = () => button('UNDO');
  const shelf = () => server(LIB, undefined, ['Tygers', 'Attic', 'Clinic']);
  const data = () => ({ dataTransfer: { effectAllowed: '', setData: vi.fn() } });
  /** The tab's box as a browser would have it: its top half is y 100 to 115. */
  const boxed = (el: HTMLElement) => { el.getBoundingClientRect = () => ({ top: 100, height: 30, bottom: 130, left: 0, right: 100, width: 100, x: 0, y: 100, toJSON: () => ({}) }) as DOMRect; return el; };
  /** jsdom's drag events carry no place: given one. */
  const over = (el: HTMLElement, y = 105) => { const e = createEvent.dragOver(el, data()); Object.defineProperty(e, 'clientY', { value: y }); fireEvent(el, e); return e.defaultPrevented; };
  const drop = (el: HTMLElement, y = 105) => { const e = createEvent.drop(el, data()); Object.defineProperty(e, 'clientY', { value: y }); fireEvent(el, e); };

  it('in the GM\'s order, empty ones too; one made is opened, waiting for its NPCs', async () => {
    const s = shelf();
    await open();
    expect(tabNames()).toEqual(['ALL, 4', 'UNFILED, 1', 'TYGERS, 2', 'ATTIC, 0', 'CLINIC, 1']);
    fireEvent.click(button('+ NEW FOLDER'));
    expect(button('MAKE FOLDER')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('New folder\'s name'), { target: { value: 'Docks' } });
    fireEvent.click(button('MAKE FOLDER'));
    await waitFor(() => expect(said()).toBe('FOLDER DOCKS MADE'));
    expect(s.calls).toEqual([{ method: 'POST', url: '/api/sheets/npc-folders', body: { name: 'Docks' } }]);
    expect(tab(/^DOCKS/).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('EMPTY. DRAG NPCS HERE, OR PRESS + NEW NPC.')).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'New folder' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'UNDO' })).toBeNull();
  });

  it('refused, why is said and what was typed kept', async () => {
    server(LIB, (m, url) => m === 'POST' && url.endsWith('npc-folders'), ['Tygers']);
    await open();
    fireEvent.click(button('+ NEW FOLDER'));
    fireEvent.change(screen.getByLabelText('New folder\'s name'), { target: { value: 'X' } });
    fireEvent.click(button('MAKE FOLDER'));
    await waitFor(() => expect(said()).toBe('THERE IS ALREADY A FOLDER X'));
    expect(screen.getByLabelText('New folder\'s name')).toHaveValue('X');
    global.fetch = vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
    fireEvent.click(button('MAKE FOLDER'));
    await waitFor(() => expect(said()).toBe('NOT DONE: NO CONNECTION'));
  });

  it('renamed over its own name, still open; UNDO gives the old one back', async () => {
    const s = shelf();
    await open();
    expect(screen.queryByRole('button', { name: 'Rename this folder' })).toBeNull();
    fireEvent.click(tab(/^TYGERS/));
    fireEvent.click(button('Rename this folder'));
    const box = screen.getByLabelText('Folder name');
    expect(box).toHaveValue('Tygers');
    // As it was: nothing sent.
    fireEvent.click(button('SAVE'));
    expect(screen.queryByLabelText('Folder name')).toBeNull();
    expect(s.calls).toEqual([]);
    fireEvent.click(button('Rename this folder'));
    fireEvent.keyDown(screen.getByLabelText('Folder name'), { key: 'Escape' });
    expect(screen.queryByLabelText('Folder name')).toBeNull();
    fireEvent.click(button('Rename this folder'));
    fireEvent.change(screen.getByLabelText('Folder name'), { target: { value: 'Claws' } });
    fireEvent.click(button('SAVE'));
    await waitFor(() => expect(said()).toBe('FOLDER IS NOW CLAWS'));
    expect(tab(/^CLAWS/).getAttribute('aria-selected')).toBe('true');
    expect(names()).toEqual(['GANG BOSS', 'GANG MEMBER']);
    fireEvent.click(undo());
    await waitFor(() => expect(said()).toBe('PUT BACK'));
    expect(tab(/^TYGERS/).getAttribute('aria-selected')).toBe('true');
    expect(s.calls.map((c) => c.body)).toEqual([{ name: 'Claws' }, { name: 'Tygers' }]);
    expect(screen.queryByRole('button', { name: 'UNDO' })).toBeNull();
  });

  it('moved up and down by its buttons, no further than the ends; UNDO', async () => {
    const s = shelf();
    await open();
    fireEvent.click(tab(/^TYGERS/));
    expect(button('Move this folder up')).toBeDisabled();
    fireEvent.click(button('Move this folder down'));
    await waitFor(() => expect(said()).toBe('TYGERS PUT BELOW ATTIC'));
    expect(tabNames().slice(2)).toEqual(['ATTIC, 0', 'TYGERS, 2', 'CLINIC, 1']);
    fireEvent.click(tab(/^CLINIC/));
    expect(button('Move this folder down')).toBeDisabled();
    // Still there to take back, having looked elsewhere.
    fireEvent.click(undo());
    await waitFor(() => expect(said()).toBe('PUT BACK'));
    expect(tabNames().slice(2)).toEqual(['TYGERS, 2', 'ATTIC, 0', 'CLINIC, 1']);
    fireEvent.click(button('Move this folder up'));
    await waitFor(() => expect(said()).toBe('CLINIC PUT ABOVE ATTIC'));
    expect(s.calls.map((c) => c.body)).toEqual([{ ids: [2, 1, 3] }, { ids: [1, 2, 3] }, { ids: [1, 3, 2] }]);
  });

  it('deleted once said yes to, its NPCs in UNFILED; UNDO puts it back where it was with them in it', async () => {
    const s = shelf();
    await open();
    fireEvent.click(tab(/^TYGERS/));
    fireEvent.click(button('DELETE FOLDER'));
    expect(screen.getByRole('alertdialog', { name: 'Delete folder' }).textContent).toContain('DELETE THE FOLDER TYGERS? Its 2 NPCs go to UNFILED: none is deleted.');
    fireEvent.click(button('CANCEL'));
    expect(s.calls).toEqual([]);
    fireEvent.click(button('DELETE FOLDER'));
    fireEvent.click(button('YES, DELETE FOLDER'));
    await waitFor(() => expect(said()).toBe('FOLDER TYGERS DELETED'));
    expect(tab(/^UNFILED/).getAttribute('aria-selected')).toBe('true');
    expect(names()).toEqual(['FIXER', 'GANG BOSS', 'GANG MEMBER']);
    fireEvent.click(row('Fixer'));
    fireEvent.click(undo());
    await waitFor(() => expect(said()).toBe('PUT BACK'));
    expect(tabNames()).toEqual(['ALL, 4', 'UNFILED, 1', 'TYGERS, 2', 'ATTIC, 0', 'CLINIC, 1']);
    expect(tab(/^TYGERS/).getAttribute('aria-selected')).toBe('true');
    expect(s.calls[1]).toEqual({ method: 'POST', url: '/api/sheets/npc-folders', body: { name: 'Tygers', at: 0, npcs: [1, 2] } });
  });

  it('NPCs dragged onto one: all picked go, one not picked goes alone; UNDO; ALL takes nobody', async () => {
    const s = shelf();
    await open();
    fireEvent.click(row('Fixer'));
    fireEvent.click(row('Street Doc'), { ctrlKey: true });
    fireEvent.dragStart(row('Fixer'), data());
    expect(row('Street Doc').style.opacity).toBe('0.4');
    expect(row('Gang Boss').style.opacity).toBe('1');
    expect(over(tab(/^ALL/))).toBe(false);
    expect(over(tab(/^ATTIC/))).toBe(true);
    expect(tab(/^ATTIC/).style.background).toBe('var(--green)');
    fireEvent.dragLeave(tab(/^ATTIC/));
    expect(tab(/^ATTIC/).style.background).not.toBe('var(--green)');
    over(tab(/^ATTIC/));
    drop(tab(/^ATTIC/));
    await waitFor(() => expect(said()).toBe('2 NPCS MOVED TO ATTIC'));
    expect(row('Street Doc').style.opacity).toBe('1');
    expect(tab(/^ATTIC/).getAttribute('aria-label')).toBe('ATTIC, 2');
    fireEvent.click(undo());
    await waitFor(() => expect(said()).toBe('PUT BACK'));
    expect(s.npcs.map((n) => n.folder)).toEqual(['Tygers', 'Tygers', null, 'Clinic']);
    // Fixer and Street Doc still picked; Gang Boss isn't.
    fireEvent.dragStart(row('Gang Boss'), data());
    expect(row('Gang Boss').getAttribute('aria-selected')).toBe('true');
    expect(row('Fixer').getAttribute('aria-selected')).toBe('false');
    over(tab(/^UNFILED/));
    drop(tab(/^UNFILED/));
    await waitFor(() => expect(said()).toBe('GANG BOSS MOVED TO UNFILED'));
    expect(s.calls.at(-1)!.body).toEqual({ moves: [{ id: 2, folder: null }] });
  });

  it('a folder dragged above or below another, marked where it would go; not onto itself, ALL or UNFILED', async () => {
    const s = shelf();
    await open();
    fireEvent.dragStart(tab(/^CLINIC/), data());
    expect(over(boxed(tab(/^CLINIC/)))).toBe(false);
    expect(over(boxed(tab(/^UNFILED/)))).toBe(false);
    over(boxed(tab(/^TYGERS/)), 125);
    expect(tab(/^TYGERS/).style.boxShadow).toBe('inset 0 -4px 0 0 var(--warning)');
    over(tab(/^TYGERS/), 105);
    expect(tab(/^TYGERS/).style.boxShadow).toBe('inset 0 4px 0 0 var(--warning)');
    drop(tab(/^TYGERS/), 105);
    await waitFor(() => expect(said()).toBe('CLINIC PUT ABOVE TYGERS'));
    expect(tabNames().slice(2)).toEqual(['CLINIC, 1', 'TYGERS, 2', 'ATTIC, 0']);
    fireEvent.dragStart(tab(/^CLINIC/), data());
    over(boxed(tab(/^ATTIC/)), 125);
    drop(tab(/^ATTIC/), 125);
    await waitFor(() => expect(said()).toBe('CLINIC PUT BELOW ATTIC'));
    expect(s.calls.map((c) => c.body)).toEqual([{ ids: [3, 1, 2] }, { ids: [1, 2, 3] }]);
    // Let go where it already is: nothing sent.
    fireEvent.dragStart(tab(/^CLINIC/), data());
    drop(boxed(tab(/^ATTIC/)), 125);
    expect(s.calls).toHaveLength(2);
    // And something dragged in from outside is not ours.
    fireEvent.dragEnd(tab(/^CLINIC/));
    expect(over(tab(/^ATTIC/))).toBe(false);
  });
});

describe('every theme', () => {
  it('its colors are the theme\'s: none written in', () => {
    for (const f of ['NpcLibrary.tsx', 'NpcList.tsx']) {
      const text = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
      expect(text.match(/#[0-9a-f]{3,8}\b|rgba?\(/gi), f).toBeNull();
    }
  });
});
