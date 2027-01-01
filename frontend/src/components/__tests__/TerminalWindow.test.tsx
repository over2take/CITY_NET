/**
 * The shared terminal layout, for the parts the building window does not already exercise:
 * a window with one folder, arrow keys while a field has focus, and buttons that are
 * disabled or dangerous.
 */

import React, { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { TerminalWindow, useFolder, type TerminalFolder, type TerminalAction } from '../TerminalWindow';

function Harness({ folders, actions = [], resetKey = 1 }: { folders: TerminalFolder[]; actions?: TerminalAction[]; resetKey?: number }) {
  const [open, setOpen] = useFolder(folders, resetKey);
  const [text, setText] = useState('');
  return (
    <TerminalWindow title="TEST" pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()}
      folders={folders} open={open} onOpen={setOpen} actions={actions} panelMode="controls">
      <span>open: {open}</span>
      <input aria-label="field" value={text} onChange={(e) => setText(e.target.value)} />
    </TerminalWindow>
  );
}

const TWO: TerminalFolder[] = [{ id: 'a', label: 'ALPHA' }, { id: 'b', label: 'BETA' }];
const keys = (k: string) => fireEvent.keyDown(screen.getByLabelText('TEST information'), { key: k });

describe('folders', () => {
  it('opens the first, and walks with the arrow keys', () => {
    render(<Harness folders={TWO} />);
    expect(screen.getByText('open: a')).toBeInTheDocument();
    keys('ArrowDown');
    expect(screen.getByText('open: b')).toBeInTheDocument();
  });

  it('leaves the arrows to a text field that has focus', () => {
    render(<Harness folders={TWO} />);
    fireEvent.keyDown(screen.getByLabelText('field'), { key: 'ArrowDown' });
    expect(screen.getByText('open: a')).toBeInTheDocument();
  });

  it('shows no key hint when there is nothing to move between', () => {
    render(<Harness folders={[{ id: 'only', label: 'ONLY' }]} />);
    expect(screen.queryByText('UP, DOWN: select folder')).toBeNull();
    keys('ArrowDown');
    expect(screen.getByText('open: only')).toBeInTheDocument();
  });

  it('falls back to the first folder when the open one disappears', () => {
    const { rerender } = render(<Harness folders={TWO} />);
    keys('ArrowDown');
    rerender(<Harness folders={[TWO[0]]} />);
    expect(screen.getByText('open: a')).toBeInTheDocument();
  });

  it('starts over when the subject changes', () => {
    const { rerender } = render(<Harness folders={TWO} resetKey={1} />);
    keys('ArrowDown');
    rerender(<Harness folders={TWO} resetKey={2} />);
    expect(screen.getByText('open: a')).toBeInTheDocument();
  });
});

describe('buttons', () => {
  it('can be disabled, and a dangerous one looks it', () => {
    const purge = vi.fn();
    render(<Harness folders={TWO} actions={[
      { key: 'x', label: 'LOCKED', onClick: vi.fn(), disabled: true },
      { key: 'p', label: 'PURGE', onClick: purge, tone: 'danger' },
    ]} />);
    expect(screen.getByRole('button', { name: 'LOCKED' })).toBeDisabled();
    const btn = screen.getByRole('button', { name: 'PURGE' });
    expect(btn.style.color).toBe('var(--danger)');
    fireEvent.click(btn);
    expect(purge).toHaveBeenCalledOnce();
  });
});

describe('the panel\'s height (8a7c2)', () => {
  const panel = (panelHeight?: string) => {
    render(
      <TerminalWindow title="LIST" pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} folders={TWO} open="a" onOpen={vi.fn()}
        panelMode="list" panelHeight={panelHeight}>
        <span>rows</span>
      </TerminalWindow>,
    );
    return screen.getByRole('tabpanel').style;
  };

  it('a window that says its own is that tall, whatever it holds', () => {
    const style = panel('min(78vh, 760px)');
    expect(style.minHeight).toBe('min(78vh, 760px)');
    expect(style.maxHeight).toBe('min(78vh, 760px)');
  });

  it('one that doesn\'t is as tall as what it holds, as every window was', () => {
    const style = panel();
    expect(style.minHeight).toBe('0px');
    expect(style.maxHeight).toBe('min(66vh, 680px)');
  });
});

describe('the folders level with the box (2026-12-12, "the tabs are too high")', () => {
  // jsdom lays nothing out: each part says where it is, as a browser would.
  const at = (top: number) => ({ top, bottom: top + 20, left: 0, right: 100, width: 100, height: 20, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
  const placed = (panelTop: number, tabsTop: number) => {
    const real = HTMLElement.prototype.getBoundingClientRect;
    const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute('role') === 'tabpanel') return at(panelTop);
      if (this.getAttribute('role') === 'tablist') return at(tabsTop + (parseFloat(this.style.marginTop) || 0));
      return real.call(this);
    });
    return spy;
  };
  const withHeader = () => render(
    <TerminalWindow title="BOOK" pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} folders={TWO} open="a" onOpen={vi.fn()}
      header={<span>SPELLS · PREPARED 1 OF 2</span>}>
      <span>a spell</span>
    </TerminalWindow>,
  );

  it('a header over the box and nothing over the folders: they drop to the box\'s top', () => {
    const spy = placed(46, 0);
    withHeader();
    expect(screen.getByRole('tablist', { name: 'Folders' }).style.marginTop).toBe('46px');
    spy.mockRestore();
  });

  it('measured again on a resize, they stay dropped: the drop already made isn\'t counted twice', () => {
    const heard: (() => void)[] = [];
    vi.stubGlobal('ResizeObserver', class { constructor(fn: () => void) { heard.push(fn); } observe() {} disconnect() {} });
    const spy = placed(46, 0);
    withHeader();
    const tabs = screen.getByRole('tablist', { name: 'Folders' });
    expect(tabs.style.marginTop).toBe('46px');
    act(() => heard.forEach((fn) => fn()));
    expect(tabs.style.marginTop).toBe('46px');
    spy.mockRestore();
    vi.unstubAllGlobals();
  });

  it('a picture already lower than the box\'s top: they stay where they are', () => {
    const spy = placed(46, 120);
    withHeader();
    expect(screen.getByRole('tablist', { name: 'Folders' }).style.marginTop).toBe('0px');
    spy.mockRestore();
  });
});

describe('folders someone makes, however many (2026-12-22)', () => {
  const show = (more: Partial<React.ComponentProps<typeof TerminalWindow>>) => render(
    <TerminalWindow title="LIB" pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} folders={TWO} open="a" onOpen={vi.fn()} {...more}><span>rows</span></TerminalWindow>,
  );

  it('a column of its own height scrolls, the open one marked down its edge in place of the line to the box', () => {
    const onDragStart = vi.fn();
    show({ foldersHeight: '200px', underFolders: <button>+ MORE</button>, folders: [TWO[0], { ...TWO[1], tab: { draggable: true, onDragStart } }] });
    // What is under the folders doesn't scroll with them; a tab takes what it is given.
    expect(screen.getByRole('tablist', { name: 'Folders' }).contains(screen.getByRole('button', { name: '+ MORE' }))).toBe(false);
    fireEvent.dragStart(screen.getByRole('tab', { name: 'BETA' }));
    expect(onDragStart).toHaveBeenCalledOnce();
    expect(screen.getByRole('tab', { name: 'ALPHA' }).draggable).toBeFalsy();
    const tabs = screen.getByRole('tablist', { name: 'Folders' });
    expect(tabs.style.maxHeight).toBe('200px');
    expect(tabs.style.overflowY).toBe('auto');
    const open = screen.getByRole('tab', { name: 'ALPHA' });
    expect(open.querySelector('span[aria-hidden]')).toBeNull();
    expect(open.style.boxShadow).toContain('inset');
    expect(screen.getByRole('tab', { name: 'BETA' }).style.boxShadow).toBe('none');
  });

  it('the folder opened is brought into a column that scrolls, whichever way; one in sight moves nothing', () => {
    const box = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 100, width: 100, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
    const tops: Record<string, number> = { ALPHA: -50, BETA: 230 };
    const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.getAttribute('role') === 'tablist' ? box(0, 200) : box(tops[this.textContent ?? ''] ?? 0, 30);
    });
    const props = { title: 'LIB', pos: { x: 0, y: 0 }, setPos: vi.fn(), onClose: vi.fn(), folders: TWO, onOpen: vi.fn(), foldersHeight: '200px' };
    const { rerender } = render(<TerminalWindow {...props} open="b"><span>rows</span></TerminalWindow>);
    const column = screen.getByRole('tablist', { name: 'Folders' });
    expect(column.scrollTop).toBe(60);
    rerender(<TerminalWindow {...props} open="a"><span>rows</span></TerminalWindow>);
    expect(column.scrollTop).toBe(10);
    tops.BETA = 100;
    rerender(<TerminalWindow {...props} open="b"><span>rows</span></TerminalWindow>);
    expect(column.scrollTop).toBe(10);
    spy.mockRestore();
  });

  it('a folder\'s own parts beside and under its tab, which the arrows pass over; the window\'s own keys come first', () => {
    const onOpen = vi.fn();
    const onKeys = vi.fn((e: React.KeyboardEvent) => { if (e.key === 'Delete') e.preventDefault(); if (e.key === 'ArrowUp') e.preventDefault(); });
    const contentRef = React.createRef<HTMLDivElement>();
    render(<TerminalWindow title="LIB" pos={{ x: 0, y: 0 }} setPos={vi.fn()} onClose={vi.fn()} open="a" onOpen={onOpen} onKeys={onKeys} keysHint="F2: rename" contentRef={contentRef}
      folders={[{ ...TWO[0], beside: <button>▶</button>, under: <button>CELLAR</button> }, TWO[1]]}><span>rows</span></TerminalWindow>);
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'CELLAR' })).toBeInTheDocument();
    expect(screen.getByText('UP, DOWN: select folder · F2: rename')).toBeInTheDocument();
    expect(contentRef.current!.contains(screen.getByRole('button', { name: '▶' }))).toBe(true);
    fireEvent.keyDown(contentRef.current!, { key: 'ArrowUp' });
    expect(onOpen).not.toHaveBeenCalled();
    fireEvent.keyDown(contentRef.current!, { key: 'ArrowDown' });
    expect(onOpen).toHaveBeenCalledWith('b');
    expect(onKeys).toHaveBeenCalledTimes(2);
  });

  it('every other window as it was', () => {
    show({});
    expect(screen.getByRole('tablist', { name: 'Folders' }).style.maxHeight).toBe('');
    expect(screen.getByRole('tab', { name: 'ALPHA' }).querySelector('span[aria-hidden]')).not.toBeNull();
    expect(screen.getByRole('tab', { name: 'ALPHA' }).style.boxShadow).toBe('');
  });
});
