import fs from 'fs';
import path from 'path';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CropWindow } from '../CropWindow';
import { PortraitFace } from '../PortraitFace';
import { TvPortrait } from '../TvPortrait';
import { BracketPortrait } from '../BracketPortrait';
import { ringOf } from '../../utils/ringPatterns';
import { asPng, brush, copyOf, loadPicture, pixelsOf, putPixels } from '../../utils/cropPicture';

// CROP.EXE (2026-12-27) with its pictures stood in for, as there is no canvas here: what it asks, what each control does and what it sends. The
// journey portrait-crop.spec.ts does it with real ones.

vi.mock('../../utils/cropPicture', () => ({ loadPicture: vi.fn(), copyOf: vi.fn(), pixelsOf: vi.fn(), putPixels: vi.fn(), brush: vi.fn(), asPng: vi.fn() }));

vi.mock('../../utils/ringPatterns', async (real) => { const own = await real<typeof import('../../utils/ringPatterns')>(); return { ...own, ringOf: vi.fn(own.ringOf) }; });

const WHOLE = { width: 100, height: 100, data: new Uint8ClampedArray(40_000).fill(255) };
/** A person with nothing round them: all but the top fifth. */
const CUT_OUT = { ...WHOLE, data: WHOLE.data.map((_, i) => (i < 8_000 ? 0 : 255)) };
const CROP = { x: 0.4, y: 0.6, z: 1.5, line: 0.2, a: 1, open: true };
let told: { portrait_url: string; portrait_crop: string | null; color: string | null; ring?: string | null };
let answer: { status: number; body: object };
let sent: { url: string; auth: string; form: Record<string, unknown> }[];

beforeEach(() => {
  told = { portrait_url: '/p.png', portrait_crop: null, color: '#ff4fd8' };
  answer = { status: 200, body: { portrait_crop: 'kept' } };
  sent = [];
  vi.mocked(loadPicture).mockImplementation(async (src) => ({ src } as HTMLImageElement));
  vi.mocked(copyOf).mockImplementation(() => ({ width: 100, height: 100 } as HTMLCanvasElement));
  vi.mocked(pixelsOf).mockImplementation(() => ({ ...WHOLE, data: WHOLE.data.slice() }) as unknown as ImageData);
  vi.mocked(asPng).mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 320, height: 320 } as DOMRect);
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const auth = (init.headers as Record<string, string>).Authorization;
    if (init.method !== 'PUT') return { ok: true, json: async () => told };
    sent.push({ url, auth, form: Object.fromEntries((init.body as FormData).entries()) });
    return { ok: answer.status === 200, json: async () => answer.body };
  }));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

const open = async (props: Partial<React.ComponentProps<typeof CropWindow>> = {}) => {
  render(<CropWindow authToken="t" name="Vex" at={{ x: 0, y: 0 }} onClose={() => {}} {...props} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'SAVE' })).toBeEnabled());
};
const zoom = () => screen.getByRole('slider', { name: 'ZOOM' }) as HTMLInputElement;
const line = () => screen.getByRole('slider', { name: 'HOW FAR DOWN IT COMES OUT' }) as HTMLInputElement;
const big = () => screen.getByRole('img', { name: 'The picture, as it will sit on the ring' });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const save = async () => { press('SAVE'); await waitFor(() => expect(screen.getByRole('button', { name: 'SAVE' })).toBeEnabled()); const last = sent.at(-1)!; return { ...last, crop: JSON.parse(last.form.crop as string) }; };

describe('CROP.EXE', () => {
  it('on the ring they picked, PLAIN for none (2026-12-27)', async () => {
    const paper = new Proxy({ canvas: { width: 100 } } as Record<string, unknown>, { get: (o, k: string) => (k in o ? o[k] : () => ({ addColorStop: () => {} })), set: () => true });
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(paper as never);
    told.ring = 'hazard';
    await open();
    await waitFor(() => expect(ringOf).toHaveBeenLastCalledWith('hazard'));
  });

  it('opens on the crop there is, and saves it for whom it was asked, cut-out kept', async () => {
    told.portrait_crop = JSON.stringify({ ...CROP, cut: '/cut.png' });
    const onSaved = vi.fn();
    await open({ whose: '?npc_id=5', onSaved });
    expect(screen.getByText('CROP.EXE · VEX')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith('/api/sheets/portrait-crop?npc_id=5', { headers: { Authorization: 'Bearer t' } });
    expect(copyOf).toHaveBeenCalledWith({ src: '/p.png' }, { src: '/cut.png' });
    expect([zoom().value, line().value]).toEqual(['1.5', '0.2']);
    const last = await save();
    expect(last).toMatchObject({ url: '/api/sheets/portrait-crop?npc_id=5', auth: 'Bearer t', crop: CROP });
    expect(last.form).toMatchObject({ of: '/p.png', keep_cut: '1' });
    expect(last.form).not.toHaveProperty('cut');
    expect(screen.getByRole('status')).toHaveTextContent('SAVED');
    expect(onSaved).toHaveBeenCalledWith('kept');
  });

  it('a picture with a background starts whole, can\'t be zoomed out past it nor come out, and says why', async () => {
    await open();
    expect(screen.getByRole('status')).toHaveTextContent('This picture has a background, so it stays inside the ring.');
    expect([zoom().value, zoom().min]).toEqual(['1', '1']);
    expect(line()).toBeDisabled();
    expect(line().closest('label')!.title).toMatch(/^Off while the picture has a background/);
    expect(screen.getByText('OFF: DO STEP 1 FIRST')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Upload a PNG or WebP without one to skip step 1.');
    expect(screen.getByRole('list', { name: 'How to' })).not.toHaveTextContent('✓');
    fireEvent.change(zoom(), { target: { value: '2' } });
    const { crop, form } = await save();
    expect(crop).toEqual({ x: 0.5, y: 0.5, z: 2, line: 0, a: 1, open: false });
    expect(Object.keys(form).sort()).toEqual(['crop', 'of']);
  });

  it('dragged by how far it went inside the ring, moved by the arrows, zoomed by the wheel, let go when let go', async () => {
    told.portrait_crop = JSON.stringify({ ...CROP, x: 0.5, y: 0.5, z: 1, line: 0 });
    await open();
    expect(zoom().min).toBe('0.7');
    // The inside of the ring is 0.612 of the canvas: 195.84 of its 320.
    fireEvent.pointerDown(big(), { button: 0, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(big(), { clientX: 100 + 19.584, clientY: 100 - 39.168 });
    fireEvent.pointerUp(big());
    fireEvent.pointerMove(big(), { clientX: 300, clientY: 300 });
    let { crop } = await save();
    expect([crop.x, crop.y]).toEqual([expect.closeTo(0.4, 5), expect.closeTo(0.7, 5)]);
    fireEvent.pointerDown(big(), { button: 2, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(big(), { clientX: 10, clientY: 10 });
    fireEvent.keyDown(big(), { key: 'ArrowRight' });
    fireEvent.keyDown(big(), { key: 'ArrowDown' });
    fireEvent.keyDown(big(), { key: 'a' });
    act(() => { big().dispatchEvent(new WheelEvent('wheel', { deltaY: -100, cancelable: true })); });
    ({ crop } = await save());
    expect([crop.x, crop.y, crop.z]).toEqual([expect.closeTo(0.37, 5), expect.closeTo(0.67, 5), expect.closeTo(1.06, 5)]);
    fireEvent.change(line(), { target: { value: '-0.5' } });
    expect((await save()).crop.line).toBe(-0.5);
  });

  it('the background clicked away: it comes out over the ring, starts again only once the cutting is done, and the cut-out goes with it', async () => {
    await open();
    press('CLICK IT AWAY');
    expect(screen.getByRole('button', { name: 'CLICK IT AWAY' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Click the background.');
    vi.mocked(pixelsOf).mockImplementation(() => ({ ...CUT_OUT, data: CUT_OUT.data.slice() }) as unknown as ImageData);
    fireEvent.pointerDown(big(), { button: 0, clientX: 160, clientY: 200 });
    expect(putPixels).toHaveBeenCalledTimes(1);
    expect(line()).toBeEnabled();
    expect(line().closest('label')!.title).toBe('');
    expect(screen.queryByText(/^OFF:/)).toBeNull();
    expect(screen.getAllByRole('listitem').map((li) => li.textContent!.endsWith('✓'))).toEqual([true, false, false]);
    expect(zoom().value).toBe('1');
    press('MOVE');
    expect(Number(zoom().value)).toBeCloseTo(1.19 / 0.8, 1);
    const { form, crop } = await save();
    expect(crop.open).toBe(true);
    expect((form.cut as File).name).toBe('cut.png');
    expect(form).not.toHaveProperty('keep_cut');
    // Saved again without another cut: the one the server has.
    expect((await save()).form).toMatchObject({ keep_cut: '1' });
  });

  it('a click where nothing is changes nothing', async () => {
    told.portrait_crop = JSON.stringify(CROP);
    await open();
    press('CLICK IT AWAY');
    vi.mocked(pixelsOf).mockImplementation(() => ({ ...WHOLE, data: new Uint8ClampedArray(40_000) }) as unknown as ImageData);
    fireEvent.pointerDown(big(), { button: 0, clientX: 160, clientY: 160 });
    expect(putPixels).not.toHaveBeenCalled();
    expect((await save()).form).not.toHaveProperty('cut');
  });

  it('rubbed out and brought back along the drag, where the pointer is on the picture', async () => {
    await open();
    press('ERASE');
    fireEvent.pointerDown(big(), { button: 0, clientX: 160, clientY: 160 });
    fireEvent.pointerMove(big(), { clientX: 160 + 19.584, clientY: 160 });
    fireEvent.pointerUp(big());
    expect(brush).toHaveBeenLastCalledWith(expect.anything(), [50, 50], [expect.closeTo(60, 5), 50], expect.closeTo(6.536, 2), null);
    press('RESTORE');
    fireEvent.pointerDown(big(), { button: 0, clientX: 160, clientY: 160 });
    expect(brush).toHaveBeenLastCalledWith(expect.anything(), [50, 50], [50, 50], expect.closeTo(6.536, 2), { src: '/p.png' });
    fireEvent.pointerUp(big());
    expect((await save()).form).toHaveProperty('cut');
  });

  it('the brush: its circle under the pointer, in the middle till then, and finer the closer in', async () => {
    await open();
    const size = () => screen.getByRole('slider', { name: 'BRUSH SIZE' });
    const circle = () => screen.queryByTestId('crop-brush')?.style;
    expect(size()).toBeDisabled();
    expect(circle()).toBeUndefined();
    press('CLICK IT AWAY');
    expect(size()).toBeDisabled();
    press('RESTORE');
    expect(size()).toBeEnabled();
    expect(circle()).toMatchObject({ width: '8%', left: '50%', top: '50%' });
    fireEvent.pointerMove(big(), { clientX: 80, clientY: 240 });
    expect(circle()).toMatchObject({ left: '25%', top: '75%' });
    fireEvent.pointerLeave(big());
    expect(circle()).toMatchObject({ left: '50%', top: '50%' });
    fireEvent.change(size(), { target: { value: '0.04' } });
    fireEvent.change(zoom(), { target: { value: '2' } });
    expect(circle()!.width).toBe('4%');
    fireEvent.pointerDown(big(), { button: 0, clientX: 160, clientY: 160 });
    // Half the size, and twice as close: a quarter of what it was.
    expect(vi.mocked(brush).mock.lastCall![3]).toBeCloseTo(6.536 / 4, 2);
  });

  it('START AGAIN is the picture as it was uploaded, with no cut-out', async () => {
    told.portrait_crop = JSON.stringify({ ...CROP, cut: '/cut.png' });
    await open();
    press('ERASE');
    press('MOVE');
    // Nothing cut, so it stays where it was.
    expect(zoom().value).toBe('1.5');
    press('ERASE');
    press('START AGAIN');
    expect(copyOf).toHaveBeenLastCalledWith({ src: '/p.png' });
    expect(screen.getByRole('button', { name: 'MOVE' })).toHaveAttribute('aria-pressed', 'true');
    const { crop, form } = await save();
    expect(crop).toEqual({ x: 0.5, y: 0.5, z: 1, line: 0, a: 1, open: false });
    expect(Object.keys(form).sort()).toEqual(['crop', 'of']);
  });

  it('a save refused, or one that never got there, is said in its words; a change after it clears them', async () => {
    const onSaved = vi.fn();
    await open({ onSaved });
    answer = { status: 409, body: { error: 'THE PICTURE HAS CHANGED SINCE. OPEN CROP AGAIN' } };
    await save();
    expect(screen.getByRole('status')).toHaveTextContent('THE PICTURE HAS CHANGED SINCE. OPEN CROP AGAIN');
    fireEvent.change(zoom(), { target: { value: '2' } });
    expect(screen.getByRole('status')).toHaveTextContent('This picture has a background');
    vi.mocked(fetch).mockRejectedValueOnce(new Error('down'));
    press('SAVE');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('NOT SAVED. TRY AGAIN'));
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('a picture that can\'t be opened is said, and there is nothing to save', async () => {
    vi.mocked(loadPicture).mockRejectedValue(new Error('unreadable'));
    render(<CropWindow authToken="t" name="Vex" at={{ x: 0, y: 0 }} onClose={() => {}} />);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('THE PICTURE COULDN’T BE OPENED'));
    expect(screen.getByRole('button', { name: 'SAVE' })).toBeDisabled();
  });
});

describe('where the crop shows', () => {
  it('a small face: its middle without one, the crop with one, the cut-out file when there is', () => {
    const { container, rerender } = render(<PortraitFace src="/p.png" />);
    const img = () => container.querySelector('img')!;
    expect([img().getAttribute('src'), img().style.objectFit]).toEqual(['/p.png', 'cover']);
    rerender(<PortraitFace src="/p.png" crop={JSON.stringify({ ...CROP, open: false })} />);
    expect([img().getAttribute('src'), img().style.width]).toEqual(['/p.png', '150%']);
    rerender(<PortraitFace src="/p.png" crop={{ ...CROP, cut: '/cut.png' }} />);
    expect(img().getAttribute('src')).toBe('/cut.png');
  });

  it('ID.EXE\'s: a cut-out person as tall as it, a picture with a background as wide', () => {
    const { container, rerender } = render(<TvPortrait src="/p.png" />);
    const imgs = () => [...container.querySelectorAll('img')];
    const box = () => imgs()[0].parentElement!.style;
    expect(imgs().every((i) => i.style.objectFit === 'cover')).toBe(true);
    rerender(<TvPortrait src="/p.png" crop={{ ...CROP, cut: '/cut.png' }} />);
    expect(imgs().map((i) => i.getAttribute('src'))).toEqual(['/cut.png', '/cut.png', '/cut.png']);
    expect([box().width, box().height]).toEqual(['auto', '100%']);
    rerender(<TvPortrait src="/p.png" crop={{ ...CROP, open: false }} />);
    expect([box().width, box().height]).toEqual(['100%', 'auto']);
  });

  it('the sheet\'s own portrait shows it too', () => {
    const { container } = render(<BracketPortrait initial="V" portraitUrl="/p.png" portraitCrop={JSON.stringify({ ...CROP, cut: '/cut.png' })} />);
    expect([...container.querySelectorAll('img')].map((i) => i.getAttribute('src'))).toEqual(['/cut.png', '/cut.png', '/cut.png']);
  });

  it('and is handed to every sheet there is, wherever its picture is', () => {
    for (const f of ['CharacterSheetWindow', 'NpcSheetWindow', 'ControlledNpcSheetWindow', 'PutAwaySheetWindow', 'NewCharacterWindow', '../SheetPage']) {
      const text = fs.readFileSync(path.join(__dirname, '..', `${f}.tsx`), 'utf8');
      expect(text.match(/portraitUrl=\{sheet\.portrait_url\}/g), f).toHaveLength(1);
      expect(text, f).toContain('portraitUrl={sheet.portrait_url} portraitCrop={sheet.portrait_crop}');
    }
  });

  it('CROP is under a portrait there is, for whoever may set it', () => {
    const onCrop = vi.fn();
    const { rerender } = render(<BracketPortrait initial="V" onUpload={() => {}} onCrop={onCrop} />);
    expect(screen.getByText('BEST WITH NO BACKGROUND')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'CROP' })).toBeNull();
    rerender(<BracketPortrait initial="V" portraitUrl="/p.png" onUpload={() => {}} onCrop={onCrop} />);
    press('CROP');
    expect(onCrop).toHaveBeenCalledTimes(1);
    rerender(<BracketPortrait initial="V" portraitUrl="/p.png" />);
    expect(screen.queryByRole('button', { name: 'CROP' })).toBeNull();
    expect(screen.queryByText('BEST WITH NO BACKGROUND')).toBeNull();
  });
});
