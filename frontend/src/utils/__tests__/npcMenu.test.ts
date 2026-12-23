import { describe, it, expect } from 'vitest';
import { menuFor, type MenuOn } from '../npcMenu';

/** What each right-click menu of NPC_LIBRARY.EXE offers (2026-12-22; approved mockup docs/mockups/npc-library.html). */

const said = (m: MenuOn, pasting = false) => menuFor(m, pasting).map((i) => (i === 'line' ? '-' : `${i.label}${i.keys ? ` [${i.keys}]` : ''}`));

describe('the menus', () => {
  it('on one NPC, all there is; what can\'t be done now is left out', () => {
    const npc = { on: 'npc' as const, many: 1, picked: 1, open: true, place: 'enemy' as const, token: true };
    expect(said(npc, true)).toEqual(['OPEN SHEET [ENTER]', 'PLACE AS ENEMY', 'ATTACH TO THE SELECTED TOKEN', '-', 'CUT [CTRL+X]', 'COPY [CTRL+C]', 'MOVE TO', 'RENAME [F2]', '-', 'DELETE [DEL]']);
    expect(said({ ...npc, open: false, place: 'friendly', token: false })[0]).toBe('PLACE AS FRIENDLY');
    // Nothing in the first part: no line first.
    expect(said({ ...npc, open: false, place: null, token: false })[0]).toBe('CUT [CTRL+X]');
  });

  it('on several: nothing that is for one; PLACE for as many as it places', () => {
    const many = { on: 'npc' as const, many: 1, picked: 10, open: true, place: 'enemy' as const, token: true };
    // HOW MANY of each counts too.
    const labels = (picked: number, each: number) => menuFor({ ...many, picked, many: each }, false).flatMap((i) => (i !== 'line' && i.key === 'place' ? [i.label] : []));
    expect([labels(1, 1), labels(1, 3), labels(2, 5), labels(2, 6)]).toEqual([['PLACE AS ENEMY'], ['PLACE 3 AS ENEMY'], ['PLACE 10 AS ENEMY'], []]);
    expect(said(many)).toEqual(['PLACE AS ENEMY', '-', 'CUT [CTRL+X]', 'COPY [CTRL+C]', 'MOVE TO', '-', 'DELETE [DEL]']);
    expect(said({ ...many, picked: 11 })[0]).toBe('CUT [CTRL+X]');
  });

  it('on a folder and a header: up and down as far as there is; PASTE with something to paste', () => {
    expect(said({ on: 'folder', at: 0, of: 2 }, true)).toEqual(['+ NEW NPC HERE', '+ NEW HEADER', 'PASTE [CTRL+V]', '-', 'RENAME [F2]', 'MOVE DOWN', '-', 'DELETE FOLDER']);
    expect(said({ on: 'folder', at: 1, of: 2 })).toEqual(['+ NEW NPC HERE', '+ NEW HEADER', '-', 'RENAME [F2]', 'MOVE UP', '-', 'DELETE FOLDER']);
    expect(said({ on: 'header', at: 1, of: 3, count: 2 }, true)).toEqual(['+ NEW NPC HERE', 'PICK EVERYONE HERE', 'PASTE HERE', '-', 'RENAME', 'MOVE UP', 'MOVE DOWN', '-', 'DELETE HEADER']);
    expect(said({ on: 'header', at: 0, of: 1, count: 0 })).toEqual(['+ NEW NPC HERE', '-', 'RENAME', '-', 'DELETE HEADER']);
  });

  it('on the empty space', () => {
    expect(said({ on: 'space', folder: true, headers: 2, rows: 3 }, true)).toEqual(['+ NEW NPC', '+ NEW HEADER', '+ NEW FOLDER', '-', 'CLOSE ALL HEADERS', 'OPEN ALL HEADERS', 'PASTE [CTRL+V]', 'PICK ALL [CTRL+A]']);
    expect(said({ on: 'space', folder: false, headers: 0, rows: 0 })).toEqual(['+ NEW NPC', '+ NEW FOLDER']);
  });

  it('on a player\'s character: PLAY and REMOVE for one put away, BRING BACK for the dead; several only become NPCs', () => {
    const c = { on: 'character' as const, picked: 1, open: true, away: true, dead: true };
    expect(said(c, true)).toEqual(['OPEN SHEET [ENTER]', 'PLAY', 'BRING BACK', 'TURN INTO AN NPC', '-', 'REMOVE [DEL]']);
    expect(said({ ...c, away: false, dead: false })).toEqual(['OPEN SHEET [ENTER]', 'TURN INTO AN NPC']);
    expect(said({ ...c, picked: 2, away: false, dead: false })).toEqual(['TURN INTO AN NPC']);
    expect(said({ ...c, open: false })[0]).toBe('PLAY');
  });

  it('what deletes is marked', () => {
    const red = (m: MenuOn) => menuFor(m, true).filter((i) => i !== 'line' && i.danger).map((i) => (i as { key: string }).key);
    expect(red({ on: 'npc', many: 1, picked: 1, open: true, place: 'enemy', token: true })).toEqual(['delete']);
    expect(red({ on: 'character', picked: 1, open: true, away: true, dead: true })).toEqual(['delete']);
    expect(red({ on: 'folder', at: 0, of: 1 })).toEqual(['delete']);
    expect(red({ on: 'header', at: 0, of: 1, count: 1 })).toEqual(['delete']);
  });
});
