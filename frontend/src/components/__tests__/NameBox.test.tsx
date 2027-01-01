import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { NameBox } from '../NameBox';

/** A name typed in place (2026-12-22, NPC_LIBRARY.EXE): Enter and clicking away save it, Esc doesn't. */

const show = (props: Partial<React.ComponentProps<typeof NameBox>> = {}) => {
  const all = { label: 'Name', value: 'Goblin', most: 60, onSave: vi.fn(), onDone: vi.fn(), ...props };
  const outer = vi.fn();
  render(<div onKeyDown={outer}><NameBox {...all} /></div>);
  return { ...all, outer, box: screen.getByLabelText('Name') as HTMLInputElement };
};
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });

describe('NameBox', () => {
  it('[>] at its end saves it, once, the box keeping the focus until then; faint with nothing to save', () => {
    const { box, onSave, onDone } = show();
    const go = screen.getByRole('button', { name: 'Save the name' });
    type(box, '  ');
    expect(go).toBeDisabled();
    type(box, 'Orc');
    // Not prevented, the press would take the focus and leaving the box would save it first.
    expect(fireEvent.mouseDown(go)).toBe(false);
    fireEvent.click(go);
    fireEvent.blur(box);
    expect(onSave.mock.calls).toEqual([['Orc']]);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('[>] with again: emptied for the next one, ready to type', () => {
    const { box, onSave, onDone } = show({ value: '', again: true });
    type(box, 'Bat');
    fireEvent.click(screen.getByRole('button', { name: 'Save the name' }));
    expect(onSave.mock.calls).toEqual([['Bat']]);
    expect(box).toHaveValue('');
    expect(document.activeElement).toBe(box);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('a click in it is not one on its row', () => {
    const row = vi.fn();
    render(<div onClick={row} onDoubleClick={row}><NameBox label="Row" value="Orc" most={9} onSave={vi.fn()} onDone={vi.fn()} /></div>);
    fireEvent.click(screen.getByLabelText('Row'));
    fireEvent.doubleClick(screen.getByLabelText('Row'));
    fireEvent.click(screen.getByRole('button', { name: 'Save the name' }));
    expect(row).not.toHaveBeenCalled();
  });

  it('ready to be typed over; Enter saves it once, tidied, though it loses the focus going away', () => {
    const { box, onSave, onDone, outer } = show();
    expect(document.activeElement).toBe(box);
    expect([box.selectionStart, box.selectionEnd]).toEqual([0, 6]);
    type(box, '  Goblin King ');
    fireEvent.keyDown(box, { key: 'Enter' });
    fireEvent.blur(box);
    expect(onSave.mock.calls).toEqual([['Goblin King']]);
    expect(onDone).toHaveBeenCalledTimes(1);
    // Its keys are its own.
    expect(outer).not.toHaveBeenCalled();
  });

  it('clicking away saves it; Esc, no change, or nothing typed saves nothing', () => {
    const away = show();
    type(away.box, 'Orc');
    fireEvent.blur(away.box);
    expect(away.onSave.mock.calls).toEqual([['Orc']]);
    expect(away.onDone).toHaveBeenCalledTimes(1);
    for (const [typed, key] of [['Orc', 'Escape'], ['Goblin', 'Enter'], ['  ', 'Enter']]) {
      document.body.innerHTML = '';
      const one = show();
      type(one.box, typed);
      fireEvent.keyDown(one.box, { key });
      fireEvent.blur(one.box);
      expect(one.onSave, typed).not.toHaveBeenCalled();
      expect(one.onDone).toHaveBeenCalledTimes(1);
    }
  });

  it('again: Enter saves and empties it for the next; with nothing typed it ends', () => {
    const { box, onSave, onDone } = show({ value: '', again: true });
    type(box, 'Rat');
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(box).toHaveValue('');
    type(box, 'Bat');
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(onSave.mock.calls).toEqual([['Rat'], ['Bat']]);
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
