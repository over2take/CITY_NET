import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { SheetRenderer } from '../SheetRenderer';
import type { SheetTemplate } from '../../sheets/types';

/**
 * A sheet's sections remember being closed (the user, 2026-12-09, of the CHARACTER tab: "it doesn't seem to remember what
 * sections I collapsed and they reopen when I open the tab again"): kept in this browser by game, so a section closed stays
 * closed when the sheet is drawn again, in that game only.
 */

const template = (id: string): SheetTemplate => ({
  id, name: id, tabs: ['STATS'],
  sections: [
    { id: 'notes', label: 'NOTES', layout: 'single', tab: 'STATS', fields: [{ id: 'note', label: 'Note', type: 'text' }] },
    { id: 'more', label: 'MORE', layout: 'single', tab: 'STATS', fields: [{ id: 'other', label: 'Other', type: 'text' }] },
  ],
} as never);
const draw = (game: string) => render(<SheetRenderer template={template(game)} data={{} as never} onFieldChange={() => {}} />);
const head = (label: string) => screen.getByRole('button', { name: new RegExp(`─── ${label} ───`) });

describe('a sheet\'s folds', () => {
  it('a section closed stays closed when the sheet is drawn again; opened, open', () => {
    draw('game_a');
    expect(head('NOTES').textContent).toMatch(/^▾/);
    fireEvent.click(head('NOTES'));
    expect(head('NOTES').textContent).toMatch(/^▸/);
    cleanup();
    draw('game_a');
    expect(head('NOTES').textContent).toMatch(/^▸/);
    expect(head('MORE').textContent).toMatch(/^▾/);
    fireEvent.click(head('NOTES'));
    cleanup();
    draw('game_a');
    expect(head('NOTES').textContent).toMatch(/^▾/);
  });

  it('by game: another game\'s NOTES as it was; what was kept unreadable, every section open', () => {
    draw('game_a');
    fireEvent.click(head('NOTES'));
    cleanup();
    draw('game_b');
    expect(head('NOTES').textContent).toMatch(/^▾/);
    // Closing one in game_b keeps game_a's.
    fireEvent.click(head('MORE'));
    cleanup();
    draw('game_a');
    expect(head('NOTES').textContent).toMatch(/^▸/);
    expect(head('MORE').textContent).toMatch(/^▾/);
    cleanup();
    localStorage.setItem('city.sheetSectionsShut', 'not json');
    draw('game_a');
    expect(head('NOTES').textContent).toMatch(/^▾/);
    cleanup();
    for (const kept of ['notes', { notes: true }]) {
      localStorage.setItem('city.sheetSectionsShut', JSON.stringify({ game_a: kept }));
      draw('game_a');
      expect(head('NOTES').textContent).toMatch(/^▾/);
      cleanup();
    }
  });
});
