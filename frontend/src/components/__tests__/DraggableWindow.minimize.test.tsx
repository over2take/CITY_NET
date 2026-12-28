import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { DraggableWindow } from '../DraggableWindow';
import { InBuilderContext, putBack, setSidebarEdge } from '../windowFocus';
import { useWindowOpen } from '../../hooks/useWindowOpen';
import { TextSizeContext } from '../../hooks/useTextSize';

/** Minimized to its title bar and put back (approved mockup docs/mockups/minimize.html), and kept beside the sidebar (both 2026-12-27). */

type Props = Partial<React.ComponentProps<typeof DraggableWindow>>;
/** A window as App keeps one, its place in state. `at()` is where it is. */
let at = { x: 0, y: 0 };
function One({ start = { x: 100, y: 200 }, ...props }: Props & { start?: { x: number; y: number } }) {
  const [pos, setPos] = useState(start);
  React.useEffect(() => { at = pos; }, [pos]);
  return <DraggableWindow title="A.EXE" onClose={vi.fn()} {...props} pos={pos} setPos={setPos}>{props.children ?? <input aria-label="note" defaultValue="" />}</DraggableWindow>;
}
const win = (name = 'A.EXE') => screen.getByText(name).closest('.win95-window') as HTMLElement;
const bar = (name = 'A.EXE') => screen.getByText(name).closest('.win95-title-bar') as HTMLElement;
const minimize = () => fireEvent.click(screen.getByRole('button', { name: 'MINIMIZE' }));
const back = () => fireEvent.click(screen.getByRole('button', { name: 'PUT_BACK' }));
const contents = () => document.querySelector('.win95-content') as HTMLElement;
const isMin = () => contents().style.display === 'none';

/** Every window 300 by 200, or 120 by 30 minimized, on a screen of 1000 by 700. */
const sizes = () => {
  const small = (el: HTMLElement) => (el.querySelector('.win95-content') as HTMLElement | null)?.style.display === 'none';
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return small(this) ? 120 : wide; });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return small(this) ? 30 : 200; });
};
let wide = 300;
const screenIs = (w: number, h: number) => { window.innerWidth = w; window.innerHeight = h; };

beforeEach(() => { localStorage.clear(); wide = 300; screenIs(1000, 700); });
afterEach(() => { act(() => setSidebarEdge(0)); cleanup(); vi.restoreAllMocks(); });

describe('minimized', () => {
  it('only its title bar is left, as narrow as its name, and what was in it stays', () => {
    render(<One windowStyle={{ width: '600px', minWidth: '400px', height: '400px', minHeight: '300px', display: 'flex' }} titleControls={<button>IMPORT</button>} centerTitle="MIDDLE" onToggleNotifications={vi.fn()} />);
    const note = screen.getByLabelText('note');
    fireEvent.change(note, { target: { value: 'half a word' } });
    minimize();
    expect(isMin()).toBe(true);
    const s = win().style;
    expect([s.width, s.minWidth, s.height, s.minHeight, s.display]).toEqual(['max-content', '0px', 'auto', '0px', 'block']);
    expect(s.maxWidth).toContain('420px');
    expect(screen.getByText('IMPORT').parentElement!.style.display).toBe('none');
    expect(screen.queryByText('MIDDLE')).toBeNull();
    back();
    expect(isMin()).toBe(false);
    expect([win().style.width, win().style.height, win().style.display]).toEqual(['600px', '400px', 'flex']);
    expect(screen.getByText('IMPORT').parentElement!.style.display).toBe('contents');
    expect(screen.getByText('MIDDLE')).toBeInTheDocument();
    // The same box, not one made again.
    expect(screen.getByLabelText('note')).toBe(note);
    expect(note).toHaveValue('half a word');
  });

  it('a double-click on its title does the same, not one on a button in it', () => {
    render(<One titleControls={<button>IMPORT</button>} />);
    fireEvent.doubleClick(screen.getByText('IMPORT'));
    expect(isMin()).toBe(false);
    fireEvent.doubleClick(screen.getByText('A.EXE'));
    expect(isMin()).toBe(true);
    fireEvent.doubleClick(screen.getByText('A.EXE'));
    expect(isMin()).toBe(false);
  });

  it('one made larger by hand is that size again', () => {
    render(<One windowStyle={{ width: '600px', height: '400px', resize: 'both' }} />);
    // The browser writes it so when its corner is dragged.
    win().style.width = '712px'; win().style.height = '333px';
    minimize();
    expect([win().style.width, win().style.resize]).toEqual(['max-content', 'none']);
    back();
    expect([win().style.width, win().style.height, win().style.resize]).toEqual(['712px', '333px', 'both']);
  });

  it('grown by the TEXT SIZE it is as narrow too', () => {
    render(<TextSizeContext.Provider value={1.5}><One /></TextSizeContext.Provider>);
    minimize();
    expect([win().style.width, win().style.display, isMin()]).toEqual(['max-content', 'block', true]);
  });

  it('it is not the focused one, and Esc closes the next instead; put back, it is in front', () => {
    const closed = vi.fn(), other = vi.fn();
    render(<><One title="B.EXE" onClose={other}><i /></One><One onClose={closed} /></>);
    fireEvent.click(bar().querySelector('.win95-min-btn') as HTMLElement);
    expect(win()).toHaveClass('inactive');
    expect(win('B.EXE')).not.toHaveClass('inactive');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect([closed.mock.calls.length, other.mock.calls.length]).toEqual([0, 1]);
    back();
    expect(win()).not.toHaveClass('inactive');
    expect(win('B.EXE')).toHaveClass('inactive');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('put back, it is in front of one opened after it', () => {
    render(<><One /><One title="B.EXE"><i /></One></>);
    fireEvent.click(bar().querySelector('.win95-min-btn') as HTMLElement);
    back();
    expect(win()).not.toHaveClass('inactive');
  });

  it('closed while minimized, it is whole the next time, though it stayed mounted', () => {
    const onClose = vi.fn();
    render(<One onClose={onClose} />);
    minimize();
    fireEvent.click(screen.getByText('×'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(isMin()).toBe(false);
  });

  it('news makes its title blink, only while it is minimized', () => {
    const { rerender } = render(<One news />);
    expect(bar()).not.toHaveClass('unread-flash');
    minimize();
    expect(bar()).toHaveClass('unread-flash');
    rerender(<One />);
    expect(bar()).not.toHaveClass('unread-flash');
  });

  it('is put back when asked for in front, and when it is about something else', async () => {
    const { rerender } = render(<One title="SITE.EXE · BAR" />);
    minimize();
    rerender(<One title="SITE.EXE · DOCK" />);
    expect(isMin()).toBe(false);
    minimize();
    await act(async () => { rerender(<One title="SITE.EXE · DOCK" raiseOn={1} />); });
    expect(isMin()).toBe(false);
  });

  it('put back near an edge it moves in to be seen whole; minimized again it is where it was', () => {
    sizes();
    render(<One />);
    minimize();
    fireEvent.mouseDown(bar(), { clientX: 100, clientY: 200 });
    fireEvent.mouseMove(window, { clientX: 5000, clientY: 5000 });
    fireEvent.mouseUp(window);
    expect(at).toEqual({ x: 880, y: 670 });
    back();
    expect(at).toEqual({ x: 700, y: 500 });
    minimize();
    expect(at).toEqual({ x: 880, y: 670 });
  });
});

describe('the buttons that open windows (useWindowOpen)', () => {
  it('a minimized one is open but not showing; opening it puts it back, closing it closes it', () => {
    const { result } = renderHook(() => useWindowOpen('A.EXE'));
    const [open, showing] = [() => result.current[0], () => result.current[2]];
    expect([open(), showing()]).toEqual([false, false]);
    act(() => result.current[1](true));
    render(<><One title="A.EXE · WREN" /><One title="B.EXE"><i /></One></>);
    expect([open(), showing()]).toEqual([true, true]);
    fireEvent.click(bar('B.EXE').querySelector('.win95-min-btn') as HTMLElement);
    expect(showing()).toBe(true);
    fireEvent.click(bar('A.EXE · WREN').querySelector('.win95-min-btn') as HTMLElement);
    expect([open(), showing()]).toEqual([true, false]);
    act(() => result.current[1](false));
    expect([open(), isMin()]).toEqual([false, true]);
    act(() => result.current[1](true));
    expect([open(), showing(), isMin()]).toEqual([true, true, false]);
    // Only the one asked for.
    expect(bar('B.EXE').querySelector('[aria-label="PUT_BACK"]')).not.toBeNull();
    act(() => putBack());
    expect(bar('B.EXE').querySelector('[aria-label="PUT_BACK"]')).toBeNull();
  });

  it('by its whole title where one program has several; a window gone is not minimized any more', () => {
    const { result } = renderHook(() => useWindowOpen('SHEET.EXE · WREN'));
    act(() => result.current[1](true));
    const { unmount } = render(<One title="SHEET.EXE · WREN [ADMIN]" />);
    minimize();
    expect(result.current[2]).toBe(true);
    unmount();
    const mine = render(<One title="SHEET.EXE · WREN" />);
    minimize();
    expect(result.current[2]).toBe(false);
    mine.unmount();
    expect(result.current[2]).toBe(true);
  });
});

describe('beside the sidebar', () => {
  beforeEach(sizes);
  const dragTo = (x: number) => { fireEvent.mouseDown(bar(), { clientX: at.x, clientY: at.y }); fireEvent.mouseMove(window, { clientX: x, clientY: 200 }); fireEvent.mouseUp(window); };

  it('never opened, remembered or dragged over it', () => {
    act(() => setSidebarEdge(50));
    localStorage.setItem('citynet_window_pos', JSON.stringify({ 'A.EXE': { x: 10, y: 60 }, 'B.EXE': { x: 300, y: 60 } }));
    const other = render(<One title="B.EXE" start={{ x: 20, y: 0 }} />);
    expect(at).toEqual({ x: 300, y: 60 });
    other.unmount();
    render(<One />);
    expect(at).toEqual({ x: 50, y: 60 });
    dragTo(400);
    expect(at.x).toBe(400);
    dragTo(-300);
    expect(at.x).toBe(50);
  });

  it('its panel opening moves over only what it would cover, back again when it shuts', () => {
    act(() => setSidebarEdge(50));
    render(<One start={{ x: 100, y: 200 }} />);
    act(() => setSidebarEdge(371));
    expect(at.x).toBe(371);
    act(() => setSidebarEdge(50));
    expect(at.x).toBe(100);
    // Moved meanwhile, it stays where it was put.
    act(() => setSidebarEdge(371));
    dragTo(500);
    act(() => setSidebarEdge(50));
    expect(at.x).toBe(500);
  });

  it('a smaller screen moves it in, and a larger one back', () => {
    render(<One start={{ x: 600, y: 200 }} />);
    act(() => { screenIs(700, 700); window.dispatchEvent(new Event('resize')); });
    expect(at.x).toBe(400);
    act(() => { screenIs(1000, 700); window.dispatchEvent(new Event('resize')); });
    expect(at.x).toBe(600);
  });

  it('too wide to fit beside it, it goes over it just as far as it must, its × on the screen', () => {
    wide = 800;
    act(() => setSidebarEdge(371));
    render(<One start={{ x: 0, y: 0 }} />);
    expect(at.x).toBe(200);
    act(() => setSidebarEdge(50));
    expect(at.x).toBe(50);
  });

  it('the builder covers the sidebar, so its own windows have the whole screen', () => {
    act(() => setSidebarEdge(371));
    render(<InBuilderContext.Provider value><One start={{ x: 20, y: 200 }} /></InBuilderContext.Provider>);
    expect(at.x).toBe(20);
  });
});
