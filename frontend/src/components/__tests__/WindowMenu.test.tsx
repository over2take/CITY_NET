import React from 'react';
import fs from 'fs';
import path from 'path';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { WindowMenu } from '../WindowMenu';

/** A right-click menu (2026-12-22, NPC_LIBRARY.EXE first). */

const show = (at = { x: 50, y: 60 }) => {
  const [onPick, onClose, outer] = [vi.fn(), vi.fn(), vi.fn()];
  render(<div onKeyDown={outer}><p>elsewhere</p>
    <WindowMenu label="GOBLIN" at={at} items={[{ key: 'open', label: 'OPEN', keys: 'ENTER' }, 'line', { key: 'move', label: 'MOVE TO' }, { key: 'delete', label: 'DELETE', danger: true }]} onPick={onPick} onClose={onClose} /></div>);
  return { onPick, onClose, outer, menu: screen.getByRole('menu', { name: 'GOBLIN' }) };
};
const item = (name: string) => screen.getByRole('menuitem', { name });
afterEach(() => vi.restoreAllMocks());

describe('WindowMenu', () => {
  it('its first is ready; the arrows walk it round, the pointer lights one', () => {
    const { menu, outer } = show();
    expect(document.activeElement).toBe(item('OPEN'));
    expect(item('OPEN').textContent).toBe('OPENENTER');
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(item('MOVE TO'));
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(item('DELETE'));
    expect(item('DELETE').style.background).toBe('var(--danger)');
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(item('OPEN'));
    fireEvent.keyDown(menu, { key: 'End' });
    expect(document.activeElement).toBe(item('DELETE'));
    fireEvent.keyDown(menu, { key: 'Home' });
    fireEvent.mouseEnter(item('MOVE TO'));
    expect(document.activeElement).toBe(item('MOVE TO'));
    expect(item('MOVE TO').style.background).toBe('var(--green)');
    expect(screen.getAllByRole('separator')).toHaveLength(1);
    // None of it reaches the window behind, though it is drawn from there.
    expect(outer).not.toHaveBeenCalled();
  });

  it('one picked: closed, then done', () => {
    const { onPick, onClose } = show();
    fireEvent.click(item('MOVE TO'));
    expect(onPick.mock.calls).toEqual([['move']]);
    expect(onClose.mock.invocationCallOrder[0]).toBeLessThan(onPick.mock.invocationCallOrder[0]);
  });

  it('closed by Esc, a click or a scroll anywhere else, or leaving the page; not by a press on it', () => {
    const { menu, onClose, onPick } = show();
    fireEvent.pointerDown(item('MOVE TO'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.pointerDown(screen.getByText('elsewhere'));
    fireEvent.scroll(screen.getByText('elsewhere'));
    fireEvent(window, new Event('blur'));
    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(4);
    expect(onPick).not.toHaveBeenCalled();
  });

  it('wholly on the screen, near a corner too', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 200, height: 150 } as DOMRect);
    const { menu } = show({ x: window.innerWidth - 10, y: window.innerHeight - 10 });
    expect([menu.style.left, menu.style.top]).toEqual([`${window.innerWidth - 208}px`, `${window.innerHeight - 158}px`]);
  });

  it('every theme: its variables only, and drawn in the theme\'s root', () => {
    for (const file of ['WindowMenu.tsx', 'NameBox.tsx']) {
      const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
      expect(source).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
      if (source.includes('createPortal')) expect(source).toContain('themeRoot()');
    }
  });
});
