/**
 * Which loader a battle map goes to.
 *
 * The scene was one component calling `useLoader` unconditionally; it is now two, chosen
 * by extension, because `useLoader` suspends until the picture is there and a video has a
 * texture from the start — so the video path must not take it. That decision is the whole change, and it had no
 * coverage at all: the app smoke test mocks this component away entirely.
 *
 * Both failure modes are silent. A loop sent to `TextureLoader` renders as nothing, and a
 * still sent to the video path renders as nothing while also holding a video element.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

const PICTURE = { image: { width: 400, height: 200 } };
const useLoader = Object.assign(vi.fn<(...asked: unknown[]) => unknown>(() => PICTURE), { clear: vi.fn() });
const stream = vi.hoisted(() => ({ on: false }));

vi.mock('@react-three/fiber', () => ({
  useLoader: Object.assign((...args: unknown[]) => useLoader(...args), { clear: (...args: unknown[]) => useLoader.clear(...args) }),
  useThree: () => ({ controls: null, size: { width: 800, height: 600 } }),
  useFrame: () => {},
}));
vi.mock('@react-three/drei', () => ({
  OrthographicCamera: () => null,
  CameraControls: React.forwardRef(() => null),
  Html: ({ children, style }: { children: React.ReactNode; style: React.CSSProperties }) => <div data-testid="words" style={style}>{children}</div>,
}));
vi.mock('../streamerMode', () => ({ get IS_SPECTATOR() { return stream.on; } }));

import { BattleMapScene } from '../BattleMapScene';

let videosMade: any[];
let realCreate: typeof document.createElement;

beforeEach(() => {
  useLoader.mockReset().mockReturnValue(PICTURE);
  useLoader.clear.mockReset();
  stream.on = false;
  videosMade = [];
  realCreate = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation(((tag: string, ...rest: any[]) => {
    const el: any = realCreate(tag as any, ...(rest as []));
    if (tag === 'video') {
      el.play = vi.fn(() => Promise.resolve());
      el.pause = vi.fn();
      el.load = vi.fn();
      videosMade.push(el);
    }
    return el;
  }) as any);
});

afterEach(() => vi.restoreAllMocks());

describe('BattleMapScene', () => {
  it('loads a still map as a texture, as it always has', () => {
    render(<BattleMapScene mapUrl="/uploads/battle_maps/abc.png" />);
    expect(useLoader).toHaveBeenCalled();
    expect(useLoader.mock.calls[0][1]).toBe('/uploads/battle_maps/abc.png');
    expect(videosMade).toHaveLength(0);
  });

  it('plays an animated map instead of loading it as a texture', () => {
    render(<BattleMapScene mapUrl="/uploads/battle_maps/abc.webm" />);
    expect(useLoader).not.toHaveBeenCalled();
    expect(videosMade).toHaveLength(1);
    expect(videosMade[0].loop).toBe(true);
    expect(videosMade[0].muted).toBe(true);
  });

  it('sends an unknown extension down the path every existing map takes', () => {
    // A map from before any of this, or one that arrived another way, must not become a
    // video element on the strength of not being recognised.
    render(<BattleMapScene mapUrl="/uploads/battle_maps/abc" />);
    expect(useLoader).toHaveBeenCalled();
    expect(videosMade).toHaveLength(0);
  });
});

// Until 2026-12-27 the wait for the picture went up to the page: no click on anything was answered meanwhile, and a picture that could not be
// had left the page blank.
describe('a battle map without its picture', () => {
  const A = '/uploads/battle_maps/a.png', B = '/uploads/battle_maps/b.png', LOOP = '/uploads/battle_maps/a.webm';
  /** A page with the map in it, whose own parts go on. */
  const page = (mapUrl: string) => <><p>THE REST</p><BattleMapScene mapUrl={mapUrl} /></>;
  const map = () => document.querySelector('meshbasicmaterial');
  const words = () => screen.queryByTestId('words');
  const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  /** One picture on its way, to be let go. */
  const onItsWay = () => {
    let here = false, tell = () => {};
    const coming = new Promise<void>((ok) => { tell = ok; });
    useLoader.mockImplementation(() => { if (!here) throw coming; return PICTURE; });
    return () => act(async () => { here = true; tell(); await coming; });
  };
  beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { vi.useRealTimers(); });

  it('waits by itself, saying so if it takes a moment, and is there once the picture is', async () => {
    const arrive = onItsWay();
    render(page(A));
    expect(screen.getByText('THE REST')).toBeVisible();
    await wait(200);
    expect(words()).toBeNull();
    await wait(200);
    expect(screen.getByRole('status')).toHaveTextContent('LOADING THE MAP…');
    // Nothing to press in it: the map behind it has the mouse.
    expect(words()!.style.pointerEvents).toBe('none');
    expect(map()).toBeNull();
    await arrive();
    expect(map()).not.toBeNull();
    expect(words()).toBeNull();
  });

  it('one that can not be had says so at once, and TRY AGAIN asks for it anew', () => {
    useLoader.mockImplementation(() => { throw new Error('Could not load'); });
    render(page(A));
    expect(screen.getByText('THE REST')).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent("THE MAP'S PICTURE DID NOT LOAD.");
    expect(words()!.style.pointerEvents).toBe('auto');
    // What failed is remembered as failed until it is let go of.
    expect(useLoader.clear).toHaveBeenCalledWith(expect.anything(), A);
    useLoader.mockReturnValue(PICTURE).mockImplementation(() => PICTURE);
    fireEvent.click(screen.getByRole('button', { name: 'TRY AGAIN' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(map()).not.toBeNull();
  });

  it('another level of the building is not held back by one that failed', () => {
    useLoader.mockImplementation((_, url) => { if (url === A) throw new Error('Could not load'); return PICTURE; });
    const { rerender } = render(page(A));
    expect(screen.getByRole('alert')).toBeVisible();
    rerender(page(B));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(map()).not.toBeNull();
  });

  it('an animated one says the same, until its first picture or its failure', async () => {
    render(page(LOOP));
    await wait(400);
    expect(screen.getByRole('status')).toHaveTextContent('LOADING THE MAP…');
    act(() => { videosMade[0].dispatchEvent(new Event('error')); });
    expect(screen.getByRole('alert')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'TRY AGAIN' }));
    expect(videosMade).toHaveLength(2);
    expect(screen.queryByRole('alert')).toBeNull();
    act(() => { videosMade[1].dispatchEvent(new Event('loadeddata')); });
    await wait(400);
    expect(words()).toBeNull();
  });

  it('the stream shows none of these words', async () => {
    stream.on = true;
    useLoader.mockImplementation(() => { throw new Error('Could not load'); });
    render(page(A));
    render(page(LOOP));
    await wait(400);
    expect(words()).toBeNull();
  });
});
