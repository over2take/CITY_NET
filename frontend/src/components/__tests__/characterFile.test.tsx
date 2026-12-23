import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SheetExportButton } from '../SheetExportButton';
import { SheetImportButton } from '../SheetImportButton';
import { ImportSheetDialog } from '../ImportSheetDialog';
import { registerCustomTemplate, clearCustomTemplates, type CustomRender } from '../../sheets/customTemplates';
import { askCharacter, beforeBringing, canExport, isCharacterFile, whoLine, type CharacterPreview } from '../../sheets/characterFile';

const saved = vi.hoisted(() => ({ files: [] as unknown[][] }));
vi.mock('../../utils/downloadText', () => ({ downloadText: (...a: unknown[]) => { saved.files.push(a); } }));

/**
 * EXPORT.EXE and a character's file in IMPORT.EXE (Phase 9; approved mockup docs/mockups/dead-characters.html, section 4):
 * what differs from right now, saved; the file told from any other JSON, who is in it and what coming in does, then
 * brought in over the one being played.
 */

const HEARTH = 'sys_aaaaaaaaaaaaaaaa';
const RENDER = { id: HEARTH, name: 'Hearth', parts: {}, words: {}, derived: [], sheet: { sections: [{ id: 's', label: 'S', layout: 'list', fields: [{ id: 'name', label: 'Name', type: 'text' }] }] } } as unknown as CustomRender;
const FILE = { citynet_character: 1, name: 'Wren', sheet: { name: 'Wren' } };
const WREN: CharacterPreview = { ok: true, name: 'Wren', is: 'SOLDIER 4', max: 38, hp: 'HP', items: 3, money: [], over: 'Sam', version: 3, here: 3 };
const MADE = { ok: true, filename: 'wren.json', name: 'Wren', is: 'SOLDIER 4', file: FILE, rows: [{ label: 'HP', now: '9', file: '38' }, { label: 'CONDITIONS', now: 'Poisoned', file: 'NONE' }] };

/** A socket answering each event as told. */
const answering = (answers: Record<string, unknown>) => {
  const sent: [string, unknown][] = [];
  return { sent, emit: (event: string, payload: unknown, ack?: (a: unknown) => void) => { sent.push([event, payload]); if (ack && event in answers) ack(answers[event]); } };
};

beforeEach(() => { clearCustomTemplates(); registerCustomTemplate(RENDER); saved.files = []; });
afterEach(() => { cleanup(); clearCustomTemplates(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('EXPORT.EXE', () => {
  const open = async (socket: ReturnType<typeof answering>, username?: string) => {
    render(<SheetExportButton socket={socket} system={HEARTH} username={username} at={{ x: 0, y: 0 }} />);
    await userEvent.click(screen.getByRole('button', { name: 'EXPORT' }));
  };

  it('for one put away, asks for that one', async () => {
    const socket = answering({ exportCharacter: MADE });
    render(<SheetExportButton socket={socket} system={HEARTH} username="kes" id={4} at={{ x: 0, y: 0 }} />);
    await userEvent.click(screen.getByRole('button', { name: 'EXPORT' }));
    expect(socket.sent).toEqual([['exportCharacter', { username: 'kes', id: 4 }]]);
  });

  it('says what differs from right now, and saves the file under their name', async () => {
    const socket = answering({ exportCharacter: MADE });
    await open(socket);
    expect(socket.sent).toEqual([['exportCharacter', { username: undefined }]]);
    expect(await screen.findByText('EXPORT.EXE · WREN')).toBeTruthy();
    const cells = screen.getAllByRole('row').map((r) => [...r.children].map((c) => c.textContent));
    expect(cells).toEqual([['WREN', 'RIGHT NOW', 'IN THE FILE'], ['HP', '9', '38'], ['CONDITIONS', 'Poisoned', 'NONE']]);
    expect(screen.queryByRole('status')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'SAVE WREN.JSON' }));
    expect(saved.files).toEqual([['wren.json', JSON.stringify(FILE, null, 2), 'application/json;charset=utf-8']]);
    expect(screen.getByRole('status').textContent).toMatch(/^Saved/);
  });

  it('of someone rested already says so; refused says why, with nothing to save', async () => {
    await open(answering({ exportCharacter: { ...MADE, rows: [] } }));
    expect(await screen.findByText(/WREN is rested already/)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    cleanup();
    await open(answering({ exportCharacter: { ok: false, error: 'Finish making them first' } }), 'sam');
    expect((await screen.findByRole('alert')).textContent).toBe('Finish making them first');
    expect(screen.queryByRole('button', { name: /^SAVE/ })).toBeNull();
  });

  it('the GM\'s is of the player named, and a built-in game has none', async () => {
    const socket = answering({ exportCharacter: MADE });
    await open(socket, 'sam');
    expect(socket.sent).toEqual([['exportCharacter', { username: 'sam' }]]);
    cleanup();
    render(<SheetExportButton socket={socket} system="cyberpunk_red" at={{ x: 0, y: 0 }} />);
    expect(screen.queryByRole('button', { name: 'EXPORT' })).toBeNull();
    expect([canExport(HEARTH), canExport('generic'), canExport(null)]).toEqual([true, false, false]);
  });
});

describe('a character\'s file in IMPORT.EXE', () => {
  const upload = (raw: unknown) => userEvent.upload(screen.getByLabelText('Upload a JSON file'), new File([JSON.stringify(raw)], 'wren.json', { type: 'application/json' }));
  const openImport = async (socket: ReturnType<typeof answering>) => {
    render(<SheetImportButton socket={socket} system={HEARTH} data={{ name: 'Sam' }} at={{ x: 0, y: 0 }} />);
    await userEvent.click(screen.getByRole('button', { name: 'IMPORT' }));
  };

  it('says who is in it, and brings them in over the one being played', async () => {
    const fetched = vi.fn();
    vi.stubGlobal('fetch', fetched);
    const socket = answering({ previewCharacter: { ...WREN, money: ['120 gp'], version: 2 }, importCharacter: { ok: true, name: 'Wren' } });
    await openImport(socket);
    await upload(FILE);
    const box = await screen.findByRole('group', { name: 'Bring them in' });
    expect(within(box).getByText('WREN · SOLDIER 4 · 38 HP · 3 ITEMS')).toBeTruthy();
    expect(within(box).getByText('As a new character, Sam is put away as they are. Over Sam, they are replaced.')).toBeTruthy();
    expect(within(box).getByText('Money in the file: 120 gp. It isn\'t paid in.')).toBeTruthy();
    expect(within(box).getByText('Saved on version 2 of this system. This table plays version 3.')).toBeTruthy();
    await userEvent.click(within(box).getByRole('button', { name: 'BRING THEM IN OVER SAM' }));
    expect(await within(box).findByText('Wren is in play, rested.')).toBeTruthy();
    expect(within(box).queryByRole('button')).toBeNull();
    expect(socket.sent).toEqual([['previewCharacter', { username: undefined, file: FILE }], ['importCharacter', { username: undefined, file: FILE }]]);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('or as a new character, the one being played put away', async () => {
    const socket = answering({ previewCharacter: WREN, importCharacter: { ok: true, name: 'Wren' } });
    await openImport(socket);
    await upload(FILE);
    await userEvent.click(await screen.findByRole('button', { name: 'BRING THEM IN AS A NEW CHARACTER' }));
    expect(await screen.findByText('Wren is in play, rested.')).toBeTruthy();
    expect(socket.sent.at(-1)).toEqual(['importCharacter', { username: undefined, file: FILE, asNew: true }]);
  });

  it('not as a new one where the table says so, said why; over the one played even so', async () => {
    const no = 'At this table your GM makes and switches characters';
    await openImport(answering({ previewCharacter: { ...WREN, noNew: no } }));
    await upload(FILE);
    expect((await screen.findByRole('alert')).textContent).toBe(no);
    expect(screen.getByRole('button', { name: 'BRING THEM IN AS A NEW CHARACTER' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'BRING THEM IN OVER SAM' })).toBeEnabled();
    expect(screen.getByText('Sam is replaced. To keep them, EXPORT them first.')).toBeTruthy();
    cleanup();
    // Held for both by one thing, said once; and one played with no name yet is still somebody.
    await openImport(answering({ previewCharacter: { ...WREN, noNew: 'Not during a fight', refused: 'Not during a fight' } }));
    await upload(FILE);
    expect((await screen.findByRole('alert')).textContent).toBe('Not during a fight');
    cleanup();
    await openImport(answering({ previewCharacter: { ...WREN, over: null } }));
    await upload(FILE);
    expect(await screen.findByRole('button', { name: 'BRING THEM IN OVER THE ONE PLAYED' })).toBeEnabled();
  });

  it('from MY_CHARACTERS.EXE, takes a saved character and nothing else', async () => {
    const fetched = vi.fn();
    vi.stubGlobal('fetch', fetched);
    render(<SheetImportButton whole socket={answering({ previewCharacter: WREN })} system={HEARTH} data={undefined} at={{ x: 0, y: 0 }} />);
    await userEvent.click(screen.getByRole('button', { name: 'IMPORT' }));
    expect(screen.queryByText('UPLOAD FILLABLE PDF')).toBeNull();
    expect(screen.queryByText(/BLANK FORM/)).toBeNull();
    await upload({ name: 'Rook' });
    expect((await screen.findByRole('alert')).textContent).toMatch(/^That is not a character saved with EXPORT/);
    expect(fetched).not.toHaveBeenCalled();
    await upload(FILE);
    expect(await screen.findByRole('group', { name: 'Bring them in' })).toBeTruthy();
    cleanup();
    render(<SheetImportButton whole socket={null} system="cyberpunk_red" data={undefined} at={{ x: 0, y: 0 }} />);
    expect(screen.queryByRole('button', { name: 'IMPORT' })).toBeNull();
  });

  it('pasted is the same; another file after it clears it', async () => {
    const socket = answering({ previewCharacter: WREN });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({ error: 'No' }) })));
    await openImport(socket);
    const paste = screen.getByRole('textbox', { name: 'Paste JSON or a stat block' });
    fireEvent.change(paste, { target: { value: JSON.stringify(FILE) } });
    await userEvent.click(screen.getByRole('button', { name: 'PREVIEW' }));
    expect(await screen.findByRole('group', { name: 'Bring them in' })).toBeTruthy();
    await upload({ name: 'Rook' });
    expect(await screen.findByText('No')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Bring them in' })).toBeNull();
  });

  it('that can\'t come in just now says why, its button off; one refused as it comes in can be tried again', async () => {
    await openImport(answering({ previewCharacter: { ...WREN, over: null, noNew: 'New already', refused: 'Not during a fight. Your GM can' } }));
    await upload(FILE);
    expect((await screen.findByRole('alert')).textContent).toBe('Not during a fight. Your GM can');
    expect((screen.getByRole('button', { name: 'BRING THEM IN' }) as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    await openImport(answering({ previewCharacter: WREN, importCharacter: { ok: false, error: 'A hit is waiting' } }));
    await upload(FILE);
    await userEvent.click(await screen.findByRole('button', { name: 'BRING THEM IN OVER SAM' }));
    expect((await screen.findByRole('alert')).textContent).toBe('A hit is waiting');
    expect((screen.getByRole('button', { name: 'BRING THEM IN OVER SAM' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('of another game is refused in words; where there is no character to bring it over, it says where to', async () => {
    await openImport(answering({ previewCharacter: { ok: false, error: 'That character is from EMBER. This table plays HEARTH' } }));
    await upload(FILE);
    expect((await screen.findByRole('alert')).textContent).toBe('That character is from EMBER. This table plays HEARTH');
    cleanup();
    render(<ImportSheetDialog pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} onApply={vi.fn()} gameSystem={HEARTH} />);
    await upload(FILE);
    expect(await screen.findByText(/^That is a whole character/)).toBeTruthy();
  });

  it('the GM\'s goes over the player named, and their view is read again', async () => {
    const socket = answering({ previewCharacter: WREN, importCharacter: { ok: true, name: 'Wren' } });
    const onDone = vi.fn();
    render(<ImportSheetDialog pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} onApply={vi.fn()} gameSystem={HEARTH} character={{ socket, username: 'sam', onDone }} />);
    await upload(FILE);
    await userEvent.click(await screen.findByRole('button', { name: 'BRING THEM IN OVER SAM' }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(socket.sent.map(([, p]) => (p as { username?: string }).username)).toEqual(['sam', 'sam']);
  });
});

describe('the words, and asking', () => {
  it('leaves out what isn\'t known', () => {
    expect(whoLine({ ...WREN, is: '', max: null, items: 1 })).toBe('WREN · 1 ITEM');
    expect(beforeBringing({ ...WREN, over: null, version: null })).toEqual([]);
    expect(beforeBringing({ ...WREN, over: null })).toEqual([]);
    expect(beforeBringing({ ...WREN, over: null, noToken: true })).toEqual(['There is no token on the map to give their 38 HP to. Place one first to keep it.']);
  });

  it('tells a character\'s file from a template, by the key the server writes', () => {
    expect([FILE, { name: 'Wren' }, [FILE], null, 'x'].map(isCharacterFile)).toEqual([true, false, false, false, false]);
  });

  it('a server that never answers, or none, is said', async () => {
    vi.useFakeTimers();
    const asked = askCharacter(answering({}), 'exportCharacter', {});
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await asked).toEqual({ ok: false, error: 'The server did not answer. If it was just updated, it needs restarting.' });
    expect(await askCharacter(null, 'exportCharacter', {})).toEqual({ ok: false, error: 'Not connected' });
  });
});
