import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { TokenRing } from '../TokenRing';
import { CharacterControlsMenu, SystemInfoMenu } from '../Sidebar';
import { useTokenFace } from '../../hooks/useTokenFace';
import { useTokensMove } from '../../hooks/useTokensMove';
import { loadPicture, copyOf, pixelsOf } from '../../utils/cropPicture';

// TOKEN_RING in CHARACTER_CONTROLS and TOKEN ANIMATION in SYSTEM_INFO (2026-12-27; approved mockup docs/mockups/photo-tokens.html). No canvas here: what
// is drawn is ringPatterns.test.ts, and the journey photo-tokens.spec.ts on a real map.

vi.mock('../../utils/cropPicture', () => ({ loadPicture: vi.fn(), copyOf: vi.fn(), pixelsOf: vi.fn() }));

const WHO = { name: 'Vex', color: '#ff4fd8', portrait_url: null, portrait_crop: null };
const CROP = { x: 0.5, y: 0.5, z: 1, line: 0, a: 1, open: false };
let kept: string | null;
let answer: { ok: boolean; body: object } | null;
let sent: { url: string; init: RequestInit }[];

beforeEach(() => {
  kept = null; answer = null; sent = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.mocked(loadPicture).mockReset().mockImplementation(async (src) => ({ src } as HTMLImageElement));
  vi.mocked(copyOf).mockReset().mockReturnValue({ width: 10, height: 10 } as HTMLCanvasElement);
  vi.mocked(pixelsOf).mockReset().mockReturnValue({ width: 10, height: 10, data: new Uint8ClampedArray(400).fill(255) } as unknown as ImageData);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    if (init.method !== 'PUT') return { ok: true, json: async () => ({ ring: kept }) };
    sent.push({ url, init });
    return { ok: answer?.ok ?? true, json: async () => answer?.body ?? { ring: JSON.parse(init.body as string).ring } };
  }));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); });

const show = async (more = {}) => { const r = render(<TokenRing authToken="tok" who={WHO} background="#000" moving={false} {...more} />); await act(async () => {}); return r; };
const now = (name: string) => screen.getByRole('button', { name: `TOKEN_RING: ${name}` });

describe('TOKEN_RING', () => {
  it('shows the one they have, PLAIN for none, and the thirteen only once opened', async () => {
    kept = 'embers';
    await show();
    expect(now('EMBERS')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('group', { name: 'Rings' })).toBeNull();
    fireEvent.click(now('EMBERS'));
    expect(now('EMBERS')).toHaveAttribute('aria-expanded', 'true');
    const all = [...screen.getByRole('group', { name: 'Rings' }).querySelectorAll('button')];
    expect([all.length, all.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent)]).toEqual([13, ['EMBERS']]);
  });
  it('a click is theirs at once and sent, the list still open for another', async () => {
    await show();
    fireEvent.click(now('PLAIN'));
    fireEvent.click(screen.getByRole('button', { name: 'CODE RAIN' }));
    expect(now('CODE RAIN')).toBeInTheDocument();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect([sent[0].url, JSON.parse(sent[0].init.body as string), (sent[0].init.headers as Record<string, string>).Authorization]).toEqual(['/api/sheets/token-ring', { ring: 'code' }, 'Bearer tok']);
    expect(screen.getByRole('group', { name: 'Rings' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('not saved: the one they had is back, and why', async () => {
    kept = 'neon';
    answer = { ok: false, body: { error: 'OPEN YOUR CHARACTER SHEET ONCE FIRST' } };
    await show();
    fireEvent.click(now('NEON'));
    fireEvent.click(screen.getByRole('button', { name: 'STARS' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('OPEN YOUR CHARACTER SHEET ONCE FIRST');
    expect(now('NEON')).toBeInTheDocument();
  });
  it('asked again when another character is played', async () => {
    const { rerender } = await show();
    kept = 'stars';
    rerender(<TokenRing authToken="tok" who={{ ...WHO, name: 'Kit' }} background="#000" moving={false} />);
    await waitFor(() => expect(now('STARS')).toBeInTheDocument());
  });
  it('in CHARACTER_CONTROLS, between the color and REMOVE_MY_TOKEN', () => {
    render(<CharacterControlsMenu rhombusState={{ color: '#ff4fd8', isPlaced: true } as never} setRhombusState={vi.fn()} selectedLocation={null} setSelectedLocation={vi.fn()} refreshLocations={vi.fn()} token="" userName="GHOST" locations={[]}
      socketRef={{ current: null }} syncRhombusToDB={vi.fn()} view="list" activeBattleMapData={null} measureMode={false} setMeasureMode={vi.fn()} tokenRing={<p>THE RING</p>} />);
    const text = document.body.textContent!;
    expect(text.indexOf('TOKEN_COLOR')).toBeLessThan(text.indexOf('THE RING'));
    expect(text.indexOf('THE RING')).toBeGreaterThan(0);
  });
});

describe('who is on the token', () => {
  const face = async (who: Parameters<typeof useTokenFace>[0]) => { const r = renderHook(({ w }) => useTokenFace(w), { initialProps: { w: who } }); await act(async () => {}); return r; };
  it('for a rhombus no one, and nothing is loaded', async () => {
    expect((await face(null)).result.current).toBeNull();
    expect(loadPicture).not.toHaveBeenCalled();
  });
  it('their letter where there is no picture, or it won\'t load', async () => {
    expect((await face(WHO)).result.current).toMatchObject({ out: false });
    expect(loadPicture).not.toHaveBeenCalled();
    vi.mocked(loadPicture).mockRejectedValue(new Error('gone'));
    expect((await face({ ...WHO, portrait_url: '/gone.png' })).result.current).toMatchObject({ out: false });
  });
  it('their picture as it was cropped: the cut-out one where there is one; out over the ring if they come out', async () => {
    expect((await face({ ...WHO, portrait_url: '/p.png', portrait_crop: JSON.stringify(CROP) })).result.current).toMatchObject({ out: false });
    expect(loadPicture).toHaveBeenLastCalledWith('/p.png');
    expect(pixelsOf).not.toHaveBeenCalled();
    expect((await face({ ...WHO, portrait_url: '/p.png', portrait_crop: JSON.stringify({ ...CROP, open: true, cut: '/cut.png' }) })).result.current).toMatchObject({ out: true });
    expect(loadPicture).toHaveBeenLastCalledWith('/cut.png');
  });
  it('one that was never cropped, placed as CROP.EXE would start', async () => {
    await face({ ...WHO, portrait_url: '/p.png' });
    expect(pixelsOf).toHaveBeenCalled();
  });
  it('the last one asked for, when an earlier picture comes late', async () => {
    let late!: (v: HTMLImageElement) => void;
    vi.mocked(loadPicture).mockImplementationOnce(() => new Promise((ok) => { late = ok; }));
    const { result, rerender } = await face({ ...WHO, portrait_url: '/slow.png', portrait_crop: JSON.stringify({ ...CROP, open: true, cut: '/c.png' }) });
    rerender({ w: { ...WHO, portrait_url: null } });
    const letter = result.current;
    await act(async () => late({} as HTMLImageElement));
    expect(result.current).toBe(letter);
  });
});

describe('TOKEN ANIMATION', () => {
  const less = (matches: boolean) => vi.stubGlobal('matchMedia', vi.fn(() => ({ matches })));
  it('starts ON, OFF where the computer asks for less motion; a pick is kept in the browser and on the account', async () => {
    less(false);
    expect(renderHook(() => useTokensMove(null)).result.current[0]).toBe('on');
    less(true);
    expect(renderHook(() => useTokensMove(null)).result.current[0]).toBe('off');
    const { result } = renderHook(() => useTokensMove('tok'));
    await act(async () => result.current[1]('on'));
    expect(result.current[0]).toBe('on');
    expect(sent.map((s) => [s.url, JSON.parse(s.init.body as string)])).toEqual([['/api/me/settings', { tokenAnimation: 'on' }]]);
    expect(renderHook(() => useTokensMove(null)).result.current[0]).toBe('on');
  });
  it('a row in SYSTEM_INFO under TEXT SIZE', () => {
    const pick = vi.fn();
    const info = { userName: 'kes', token: '', currentTheme: 'classic' as const, onThemeChange: () => {}, textSize: '1', onTextSizeChange: () => {} };
    const { rerender } = render(<SystemInfoMenu {...info} tokenAnimation="on" onTokenAnimationChange={pick} />);
    const text = document.body.textContent!;
    expect(text.indexOf('TEXT SIZE:')).toBeLessThan(text.indexOf('TOKEN ANIMATION:'));
    const box = screen.getByRole('combobox', { name: 'Token animation' });
    expect(box).toHaveValue('on');
    fireEvent.change(box, { target: { value: 'off' } });
    expect(pick).toHaveBeenCalledWith('off');
    rerender(<SystemInfoMenu {...info} />);
    expect(screen.queryByRole('combobox', { name: 'Token animation' })).toBeNull();
  });
});
