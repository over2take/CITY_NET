import React, { useState } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SignArt } from '../generated/signArt';
import * as cut from '../generated/cutPicture';
import { SignArtWindow } from '../components/SignArtWindow';

const own = (more: Partial<SignArt> = {}): SignArt => ({ kind: 'banner', cell: 2, url: '/uploads/sign_art/cut.webp', original: '/uploads/sign_art/whole.webp', fit: 'zoom', across: 2, light: '#ffffff', ...more });
const PICTURE = { width: 640, height: 640 } as unknown as HTMLImageElement;
let sent: { url: string; method?: string; auth?: string; body?: Record<string, string> }[], answer: { ok: boolean; error?: string }, cuts: unknown[][];
const onShow = vi.fn(() => true);

beforeEach(() => {
  sent = [];
  cuts = [];
  answer = { ok: true };
  onShow.mockReset().mockReturnValue(true);
  vi.spyOn(cut, 'openPicture').mockResolvedValue(PICTURE);
  vi.spyOn(cut, 'keepPicture').mockReturnValue('KEPT' as never);
  vi.spyOn(cut, 'cutPicture').mockImplementation((...a) => { cuts.push(a); return { canvas: 'CUT' as never, light: '#112233' }; });
  vi.spyOn(cut, 'asFile').mockImplementation(async c => new File([String(c)], String(c)));
  URL.createObjectURL = vi.fn(() => 'blob:picked');
  URL.revokeObjectURL = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const body: Record<string, string> = {};
    if (init.body instanceof FormData) for (const [k, v] of init.body.entries()) body[k] = typeof v === 'string' ? v : 'a file';
    sent.push({ url, method: init.method, auth: (init.headers as Record<string, string>).Authorization, ...(init.body ? { body } : {}) });
    return { ok: answer.ok, json: async () => ({ error: answer.error }) };
  }));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const close = vi.fn();
/** The window, and a way for the server to say what there is now. */
function open(first: SignArt[] = [], at = { x: 0, y: 0 }) {
  let say: (art: SignArt[]) => void = () => {};
  function Shown() {
    const [art, setArt] = useState(first), [pos, setPos] = useState(at);
    say = setArt;
    return <SignArtWindow art={art} token="gm" pos={pos} setPos={setPos} onClose={close} onShow={onShow} />;
  }
  render(<Shown />);
  return (art: SignArt[]) => act(() => say(art));
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const pick = async (name: string, file: File) => { await userEvent.click(button(name)); fireEvent.change(screen.getByLabelText('A picture for the sign'), { target: { files: [file] } }); };
const PNG = new File(['x'], 'mine.png', { type: 'image/png' });
const status = () => screen.getByRole('status').textContent;

describe('SIGN_ART.EXE', () => {
  it('every kind of sign on its own tab, with the size that suits it', async () => {
    open([own()]);
    const count = () => within(screen.getByRole('tabpanel')).getAllByRole('img').length;
    const seen: [string, number, string][] = [];
    for (const tab of screen.getAllByRole('tab')) { await userEvent.click(tab); seen.push([tab.textContent!, count(), screen.getByText(/BEST AT/).textContent!.match(/\d+ × \d+/)![0]]); }
    expect(seen).toEqual([['BANNERS', 14, '448 × 1008'], ['SCREENS', 3, '768 × 512'], ['POSTERS', 13, '256 × 384'], ['TALL', 16, '128 × 768'], ['NEON', 16, '512 × 256'], ['SHOPS', 7, '256 × 192']]);
  });

  it('REPLACE keeps the picture, starts on ZOOM TO FIT, goes to it on the map and opens how it fits', async () => {
    const say = open();
    expect(screen.queryByRole('button', { name: 'Put back BANNER 3' })).toBeNull();
    await pick('Replace BANNER 3', PNG);
    await waitFor(() => expect(status()).toBe('BANNER 3 IS ON THE MAP, STRAIGHT AHEAD.'));
    expect(cuts).toEqual([['KEPT', { kind: 'banner', cell: 2 }, 'zoom', 2]]);
    expect(sent).toEqual([{ url: '/api/sign-art/banner/2', method: 'PUT', auth: 'Bearer gm', body: { fit: 'zoom', across: '2', light: '#112233', picture: 'a file', original: 'a file' } }]);
    expect(onShow).toHaveBeenCalledWith({ kind: 'banner', cell: 2 });
    say([own()]);
    expect(within(screen.getByRole('group', { name: 'How BANNER 3 fits' })).getByRole('button', { name: 'ZOOM TO FIT' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('img', { name: 'BANNER 3, yours' }).style.backgroundImage).toContain('cut.webp');
  });

  it('stays on the screen as it grows by how the picture fits, and the sign\'s buttons are in sight', async () => {
    const seen = vi.fn(), tall = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => (screen.queryByRole('slider') ? 700 : screen.queryByRole('group', { name: /fits$/ }) ? 600 : 400));
    Element.prototype.scrollIntoView = seen;
    open([own()], { x: 10, y: window.innerHeight - 450 });
    const top = () => parseFloat((screen.getByText('SIGN_ART.EXE').closest('.win95-window') as HTMLElement).style.top);
    expect(top()).toBe(window.innerHeight - 450);
    expect(seen).not.toHaveBeenCalled();
    await userEvent.click(button('How BANNER 3 fits'));
    expect(top()).toBe(window.innerHeight - 600);
    expect(seen.mock.contexts[0]).toContainElement(button('Put back BANNER 3'));
    expect(seen).toHaveBeenCalledWith({ block: 'nearest' });
    await userEvent.click(button('TILE'));
    expect(top()).toBe(window.innerHeight - 700);
    tall.mockRestore();
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  it('another picture for the same sign keeps how the last one fit, and it says when no sign here has it', async () => {
    onShow.mockReturnValue(false);
    open([own({ fit: 'tile', across: 5 })]);
    await pick('Replace BANNER 3', PNG);
    await waitFor(() => expect(status()).toBe('BANNER 3 IS SET. NO SIGN ON THIS MAP SHOWS IT.'));
    expect(cuts[0].slice(2)).toEqual(['tile', 5]);
  });

  it('a company\'s tall sign goes to its own place, after the eight words', async () => {
    open();
    await userEvent.click(screen.getByRole('tab', { name: 'TALL' }));
    await pick('Replace TALL SIGN 10', PNG);
    await waitFor(() => expect(sent[0]?.url).toBe('/api/sign-art/corp/1'));
  });

  it('FIT cuts the kept picture again without sending it, and the button is pressed at once', async () => {
    const say = open([own()]);
    await userEvent.click(button('How BANNER 3 fits'));
    await userEvent.click(button('FILL'));
    expect(button('FILL')).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(status()).toBe('BANNER 3 IS SAVED.'));
    expect(vi.mocked(cut.openPicture)).toHaveBeenCalledWith('/uploads/sign_art/whole.webp');
    expect(cuts).toEqual([[PICTURE, { kind: 'banner', cell: 2 }, 'fill', 2]]);
    expect(sent[0].body).not.toHaveProperty('original');
    say([own({ fit: 'fill' })]);
    await userEvent.click(button('How BANNER 3 fits'));
    expect(screen.queryByRole('group', { name: 'How BANNER 3 fits' })).toBeNull();
  });

  it('TILES ACROSS saves once, where the slider stopped', async () => {
    open([own({ fit: 'tile' })]);
    await userEvent.click(button('How BANNER 3 fits'));
    const slider = screen.getByRole('slider');
    for (const value of ['3', '4', '6']) fireEvent.change(slider, { target: { value } });
    expect(screen.getByText(/TILES ACROSS: 6/)).toBeInTheDocument();
    await waitFor(() => expect(status()).toBe('BANNER 3 IS SAVED.'));
    expect(sent.map(s => s.body!.across)).toEqual(['6']);
  });

  it('PUT BACK does it at once, PUT ALL BACK asks first', async () => {
    const say = open([own(), own({ kind: 'neon', cell: 0 })]);
    await userEvent.click(button('Put back BANNER 3'));
    await waitFor(() => expect(status()).toBe('BANNER 3 IS THE APP\'S OWN AGAIN.'));
    expect(sent).toEqual([{ url: '/api/sign-art/banner/2', method: 'DELETE', auth: 'Bearer gm' }]);
    await userEvent.click(button('PUT ALL BACK'));
    expect(screen.getByText('PUT ALL 2 BACK? YOUR PICTURES LEAVE THE SERVER.')).toBeInTheDocument();
    await userEvent.click(button('KEEP THEM'));
    expect(sent).toHaveLength(1);
    await userEvent.click(button('PUT ALL BACK'));
    await userEvent.click(button('PUT ALL BACK'));
    await waitFor(() => expect(sent[1]).toEqual({ url: '/api/sign-art', method: 'DELETE', auth: 'Bearer gm' }));
    say([]);
    await waitFor(() => expect(button('PUT ALL BACK')).toBeDisabled());
  });

  it('says why when it isn\'t a picture, can\'t be opened, or the server refuses, and the fit goes back', async () => {
    open([own()]);
    await pick('Replace BANNER 1', new File(['x'], 'a.gif', { type: 'image/gif' }));
    expect(status()).toBe('THAT IS NOT A PNG, JPG OR WEBP PICTURE.');
    vi.mocked(cut.openPicture).mockRejectedValueOnce(new Error('No picture'));
    await pick('Replace BANNER 1', PNG);
    await waitFor(() => expect(status()).toBe('THAT PICTURE COULD NOT BE OPENED.'));
    expect(sent).toEqual([]);
    answer = { ok: false, error: 'GM only' };
    await userEvent.click(button('How BANNER 3 fits'));
    await userEvent.click(button('WHOLE PICTURE'));
    await waitFor(() => expect(status()).toBe('GM ONLY'));
    expect(button('ZOOM TO FIT')).toHaveAttribute('aria-pressed', 'true');
    // And the next one still goes.
    answer = { ok: true };
    await userEvent.click(button('FILL'));
    await waitFor(() => expect(status()).toBe('BANNER 3 IS SAVED.'));
  });
});
