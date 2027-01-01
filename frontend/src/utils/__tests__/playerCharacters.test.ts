import { describe, it, expect } from 'vitest';
import { byPlayer, characterName, healthWords, removeWords, stateWords, type PlayerCharacter } from '../playerCharacters';

/** PLAYER CHARACTERS in NPC_LIBRARY.EXE as rows and words (Phase 9, 2026-12-22; approved mockup docs/mockups/dead-characters.html). */

const one = (id: number, username: string, name: string, more: Partial<PlayerCharacter> = {}): PlayerCharacter =>
  ({ id, username, name, portrait_url: null, playing: false, hp_current: 7, hp_max: 20, state: null, ...more });

describe('the words on one', () => {
  it('being played or not, and down or dead', () => {
    expect([stateWords({ playing: true, state: null }), stateWords({ playing: false, state: 'dead' }), stateWords({ playing: true, state: 'dying' }), stateWords({ playing: true, state: 'stable' })])
      .toEqual(['PLAYING', 'PUT AWAY · DEAD', 'PLAYING · DOWN', 'PLAYING · DOWN']);
  });

  it('health, a dash with none kept, 0 where only a maximum is; no name yet', () => {
    expect([healthWords({ hp_current: 7, hp_max: 20 }), healthWords({ hp_current: 0, hp_max: 20 }), healthWords({ hp_current: null, hp_max: 20 }), healthWords({ hp_current: null, hp_max: null })])
      .toEqual(['7/20', '0/20', '0/20', '—']);
    expect([characterName({ name: 'Wren' }), characterName({ name: '' })]).toEqual(['WREN', 'NO NAME YET']);
  });

  it('removing one, with a file to keep where the game has them', () => {
    expect(removeWords(one(1, 'kes', 'Wren'), true)).toBe('REMOVE WREN FOR GOOD? Their sheet, gear and money go, and this can\'t be undone. OPEN them to EXPORT a copy first.');
    expect(removeWords(one(1, 'kes', 'Wren'), false)).toBe('REMOVE WREN FOR GOOD? Their sheet, gear and money go, and this can\'t be undone.');
  });
});

describe('by player', () => {
  it('a header each, in the order they come, whichever is played: its id is the same, and no NPC header\'s', () => {
    const wren = one(4, 'kes', 'Wren', { state: 'dead', hp_current: 0 });
    const moss = one(9, 'kes', 'Moss', { playing: true });
    const dash = one(6, 'Sam', 'Dash', { playing: true, portrait_url: '/d.png' });
    const groups = byPlayer([moss, wren, dash]);
    expect(groups.map((g) => [g.header, g.rows.map((r) => r.npc_label)])).toEqual([[{ id: -4, name: 'kes' }, ['MOSS', 'WREN']], [{ id: -6, name: 'Sam' }, ['DASH']]]);
    expect(byPlayer([wren, moss])[0].header?.id).toBe(-4);
    expect(groups[0].rows[1]).toMatchObject({ id: 4, folder: 'kes', header_id: -4, shown: { hp: '0/20', state: 'PUT AWAY · DEAD', dead: true } });
    expect(groups[1].rows[0]).toMatchObject({ portrait_url: '/d.png', shown: { state: 'PLAYING', dead: false } });
  });
});
