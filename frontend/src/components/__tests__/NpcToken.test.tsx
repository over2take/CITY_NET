import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { NpcToken } from '../NpcToken';
import { NpcSheetWindow } from '../NpcSheetWindow';
import { useTokenFace } from '../../hooks/useTokenFace';
import { useTokenBody } from '../../hooks/useTokenBody';
import { drawHidden, drawLetter, drawNobody, drawPerson } from '../../utils/photoToken';
import { shadowed } from '../../utils/tokenLook';

// How an NPC looks on the map (2026-12-27): the GM's TOKEN on its sheet, and its face, hidden from players with SHADOW on and marked for the GM.

vi.mock('../../utils/cropPicture', () => ({ loadPicture: vi.fn(async () => ({})), copyOf: vi.fn(() => ({ width: 10, height: 10 })), pixelsOf: vi.fn(() => ({ width: 10, height: 10, data: new Uint8ClampedArray(400).fill(255) })) }));
vi.mock('../../utils/photoToken', async (real) => ({ ...(await real<object>()), drawHidden: vi.fn(), drawLetter: vi.fn(), drawNobody: vi.fn(), drawPerson: vi.fn(), drawRing: vi.fn() }));

const PHOTO = { photo: true, moving: false, background: '#000000' };
const WHO = { name: 'Rex', portrait_url: null, portrait_crop: null };
let sent: { url: string; body: unknown }[];
let ok: boolean;
let sheet: Record<string, unknown>;

beforeEach(() => {
  sent = []; ok = true;
  sheet = { id: 3, username: 'gm', system: 'generic', portrait_url: null, is_npc: 1, data: { name: 'Rex' }, token_color: null };
  vi.clearAllMocks();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    if (init.method === 'PUT') sent.push({ url, body: JSON.parse(init.body as string) });
    return { ok: init.method === 'PUT' ? ok : true, json: async () => (url.includes('token-ring') ? { ring: 'runes' } : url.includes('/api/settings') ? [] : sheet) };
  }));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const box = () => screen.getByLabelText('TOKEN_COLOR') as HTMLInputElement;
const reset = () => screen.getByRole('button', { name: 'RESET' });
const at = '/api/sheets/npcs/3/token-color';

describe('TOKEN on an NPC\'s sheet', () => {
  const show = async (more = {}) => {
    const onColor = vi.fn();
    const r = render(<NpcToken authToken="tok" npcId={3} who={WHO} color={null} onColor={onColor} look={PHOTO} {...more} />);
    await act(async () => {});
    return { onColor, ...r };
  };
  it('starts in its side\'s color, with nothing to put back, and says so', async () => {
    const { unmount } = await show({ side: 'friendly' });
    expect([box().value, reset()]).toEqual(['#00ccff', expect.objectContaining({ disabled: true })]);
    expect(screen.getByText(/RED FOR AN ENEMY, BLUE FOR A FRIENDLY/)).toBeInTheDocument();
    unmount();
    await show();
    expect(box().value).toBe('#ff0000');
  });
  it('a color is seen at once and sent once it is let be, only the last one', async () => {
    vi.useFakeTimers();
    const { onColor } = await show({ color: '#123456' });
    for (const value of ['#111111', '#8800ff']) fireEvent.change(box(), { target: { value } });
    await act(async () => { await vi.advanceTimersByTimeAsync(250); });
    expect([box().value, sent]).toEqual(['#8800ff', []]);
    await act(async () => { await vi.advanceTimersByTimeAsync(51); });
    expect(sent).toEqual([{ url: at, body: { color: '#8800ff' } }]);
    expect(onColor.mock.calls).toEqual([['#8800ff']]);
  });
  it('closed before that: sent all the same', async () => {
    const { unmount } = await show();
    fireEvent.change(box(), { target: { value: '#8800ff' } });
    unmount();
    await waitFor(() => expect(sent).toEqual([{ url: at, body: { color: '#8800ff' } }]));
  });
  it('RESET puts its side\'s back at once', async () => {
    const { onColor } = await show({ color: '#8800ff', side: 'enemy' });
    expect(screen.getByText('ON ALL OF ITS TOKENS')).toBeInTheDocument();
    fireEvent.click(reset());
    expect(box().value).toBe('#ff0000');
    await waitFor(() => expect(onColor.mock.calls).toEqual([[null]]));
    expect(sent).toEqual([{ url: at, body: { color: null } }]);
  });
  it('not saved: the color it had is back, and why', async () => {
    ok = false;
    const { onColor } = await show({ color: '#8800ff' });
    fireEvent.click(reset());
    expect(await screen.findByRole('alert')).toHaveTextContent('NOT SAVED');
    expect([box().value, onColor.mock.calls]).toEqual(['#8800ff', []]);
  });
  it('its ring only where tokens are photos, asked and sent as this NPC\'s', async () => {
    const { unmount } = await show({ look: { ...PHOTO, photo: false } });
    expect(screen.queryByText('TOKEN_RING')).toBeNull();
    unmount();
    await show();
    fireEvent.click(await screen.findByRole('button', { name: 'TOKEN_RING: RUNES' }));
    fireEvent.click(screen.getByRole('button', { name: 'STARS' }));
    await waitFor(() => expect(sent).toEqual([{ url: '/api/sheets/token-ring?npc_id=3', body: { ring: 'stars' } }]));
    expect(fetch).toHaveBeenCalledWith('/api/sheets/token-ring?npc_id=3', expect.anything());
  });
});

describe('NPC_SHEET.EXE', () => {
  const open = async (more = {}) => {
    render(<NpcSheetWindow token="tok" npcId={3} npcLabel="Rex" pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} look={PHOTO} side="friendly" {...more} />);
    await screen.findByText(/SHEET\.EXE/);
    await act(async () => {});
  };
  const button = (name: string) => screen.getByRole('button', { name });
  it('TOKEN opens and shuts it, and not beside HEADSHOTS', async () => {
    sheet.token_color = '#8800ff';
    await open();
    expect(screen.queryByLabelText('TOKEN_COLOR')).toBeNull();
    fireEvent.click(button('TOKEN'));
    expect(box().value).toBe('#8800ff');
    fireEvent.click(button('HEADSHOTS'));
    expect([screen.queryByLabelText('TOKEN_COLOR'), !!screen.queryByRole('button', { name: 'USE THIS' })]).toEqual([null, true]);
    fireEvent.click(button('TOKEN'));
    expect([!!screen.queryByLabelText('TOKEN_COLOR'), screen.queryByRole('button', { name: 'USE THIS' })]).toEqual([true, null]);
    fireEvent.click(reset());
    await waitFor(() => expect(reset()).toBeDisabled());
    expect(box().value).toBe('#00ccff');
    fireEvent.click(button('TOKEN'));
    expect(screen.queryByLabelText('TOKEN_COLOR')).toBeNull();
  });
  it('not on a player\'s: their color and ring are theirs', async () => {
    await open({ playerUsername: 'vex' });
    expect(screen.queryByRole('button', { name: 'TOKEN' })).toBeNull();
  });
});

describe('who is on an NPC\'s token', () => {
  const drawn = async (who: Parameters<typeof useTokenFace>[0]) => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue({ translate: vi.fn() } as never);
    renderHook(() => useTokenFace(who));
    await act(async () => {});
    return [drawPerson, drawHidden, drawNobody, drawLetter].map((f) => vi.mocked(f).mock.calls.length);
  };
  const REX = { ...WHO, color: '#8800ff' };
  it('its face; with SHADOW on, marked for the GM', async () => {
    expect(await drawn({ ...REX, portrait_url: '/r.png' })).toEqual([1, 0, 0, 0]);
    expect(await drawn({ ...REX, portrait_url: '/r.png', shadow: true })).toEqual([2, 1, 0, 0]);
  });
  it('a shape in the dark for whoever was sent no picture, and a letter for one with none', async () => {
    expect(await drawn({ ...REX, shadow: true })).toEqual([0, 0, 1, 0]);
    expect(await drawn(REX)).toEqual([0, 0, 1, 1]);
  });
  it('SHADOW is on or off as the sheet has it, and never for a player', async () => {
    expect([1, 0, null, undefined].map((portrait_shadow_filter) => shadowed({ portrait_shadow_filter }))).toEqual([true, false, false, false]);
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue({ translate: vi.fn() } as never);
    for (const side of ['player', 'enemy'] as const) renderHook(() => useTokenBody(side, { name: 'X', color: '#ffffff', portrait_shadow_filter: 1 }, true, false));
    await act(async () => {});
    expect([vi.mocked(drawLetter).mock.calls.length, vi.mocked(drawNobody).mock.calls.length]).toEqual([1, 1]);
  });
});
