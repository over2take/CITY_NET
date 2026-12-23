import { useEffect, useImperativeHandle } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, createEvent } from '@testing-library/react';
import { useNpcMapDrop, type NpcMapDrag } from '../useNpcMapDrop';
import { NpcDropWords } from '../../components/NpcMapDrop';
import type { MapSpot } from '../../utils/mapDrop';

/** The map as somewhere NPCs can be let go (Phase 9): what letting go does beside the pointer, and only what the library drags taken. */

const at = vi.hoisted(() => ({ spot: null as MapSpot | null }));
vi.mock('../../utils/mapDrop', () => ({ spotAt: () => at.spot }));

const GROUND: MapSpot = { at: { tx: 3, tz: -4 }, token: null };
const TOKEN: MapSpot = { at: { tx: 3, tz: -4 }, token: 42 };
const app: { set: (what: NpcMapDrag | null) => void } = { set: () => {} };
function Map() {
  const { zone, words, drawn, setDrag } = useNpcMapDrop();
  useImperativeHandle(drawn, () => () => ({}) as never, []);
  useEffect(() => { app.set = setDrag; }, [setDrag]);
  return <><div data-testid="map" {...zone} /><NpcDropWords into={words} /></>;
}
const map = () => screen.getByTestId('map');
/** Dragged over: whether it can be let go there. */
const over = () => !fireEvent.dragOver(map());
const drop = () => { const e = createEvent.drop(map()); fireEvent(map(), e); return e.defaultPrevented; };
const words = () => screen.queryByTestId('npc-drop-words');
const drag = (): NpcMapDrag & { drop: ReturnType<typeof vi.fn> } => ({ words: (on) => (on ? 'GIVE IT' : 'PLACE IT'), drop: vi.fn() });

beforeEach(() => { at.spot = GROUND; });

describe('useNpcMapDrop', () => {
  it('nothing of the library\'s being dragged, nothing is taken', () => {
    render(<Map />);
    expect(over()).toBe(false);
    expect(drop()).toBe(false);
    expect(words()).toBeNull();
  });

  it('what letting go does, on the ground and on a token, until it leaves or is over nowhere; let go, the library told where', () => {
    render(<Map />);
    const what = drag();
    app.set(what);
    expect(over()).toBe(true);
    expect(words()!.textContent).toBe('PLACE IT');
    expect(words()!.style.color).toBe('var(--green)');
    at.spot = TOKEN;
    over();
    expect(words()!.textContent).toBe('GIVE IT');
    expect(words()!.style.color).toBe('var(--warning)');
    fireEvent.dragLeave(map());
    expect(words()).toBeNull();
    over();
    at.spot = null;
    expect(over()).toBe(false);
    expect(words()).toBeNull();
    expect(drop()).toBe(false);
    expect(what.drop).not.toHaveBeenCalled();
    at.spot = TOKEN;
    over();
    expect(drop()).toBe(true);
    expect(what.drop).toHaveBeenCalledExactlyOnceWith(TOKEN);
    expect(words()).toBeNull();
  });

  it('let go elsewhere, or stopped, the words go', () => {
    render(<Map />);
    app.set(drag());
    over();
    fireEvent.dragEnd(window);
    expect(words()).toBeNull();
    over();
    expect(words()).not.toBeNull();
    fireEvent.dragLeave(map());
    app.set(null);
    expect(over()).toBe(false);
  });
});
