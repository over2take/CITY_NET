import type { LibraryGroup, NpcRow } from './npcLibrary';

// PLAYER CHARACTERS in NPC_LIBRARY.EXE (Phase 9; approved mockup docs/mockups/dead-characters.html, 2026-12-22): every player's
// characters, under a header each, the one being played first and the rest put away until the GM removes them. Pure: the server's
// list (backend/sheets/playerCharacters.js) as the library's own rows and headers, and the words on them.

/** The folder's id, always the first. */
export const PLAYERS = '@players';

export interface PlayerCharacter {
  id: number;
  username: string;
  /** '' till they have one. */
  name: string;
  portrait_url: string | null;
  portrait_crop?: string | null;
  playing: boolean;
  hp_current: number | null;
  hp_max: number | null;
  state: 'dying' | 'stable' | 'dead' | null;
}

export const characterName = (c: Pick<PlayerCharacter, 'name'>) => (c.name || 'No name yet').toUpperCase();

/** PLAYING or PUT AWAY, and DEAD or DOWN where they are. */
export const stateWords = (c: Pick<PlayerCharacter, 'playing' | 'state'>) =>
  [c.playing ? 'PLAYING' : 'PUT AWAY', c.state === 'dead' ? 'DEAD' : c.state ? 'DOWN' : ''].filter(Boolean).join(' · ');

/** "7/20"; a dash with no health kept. */
export const healthWords = (c: Pick<PlayerCharacter, 'hp_current' | 'hp_max'>) => (c.hp_max === null ? '—' : `${c.hp_current ?? 0}/${c.hp_max}`);

/** Each player's, in the order they come. A header's id is its player's oldest character's, below 0, apart from every header of an NPC folder. */
export const byPlayer = (all: PlayerCharacter[]): LibraryGroup[] => {
  const groups = new Map<string, PlayerCharacter[]>();
  for (const c of all) groups.set(c.username, [...(groups.get(c.username) ?? []), c]);
  return [...groups].map(([name, theirs]) => {
    const header = { id: -Math.min(...theirs.map((c) => c.id)), name };
    return { header, rows: theirs.map((c): NpcRow => ({
      id: c.id, npc_label: characterName(c), folder: c.username, portrait_url: c.portrait_url, portrait_crop: c.portrait_crop, updated_at: '', header_id: header.id,
      shown: { hp: healthWords(c), state: stateWords(c), dead: c.state === 'dead' },
    })) };
  });
};

/** What removing one asks. `file`: this game's characters can be saved to one first. */
export const removeWords = (c: PlayerCharacter, file: boolean) =>
  `REMOVE ${characterName(c)} FOR GOOD? Their sheet, gear and money go, and this can't be undone.${file ? ' OPEN them to EXPORT a copy first.' : ''}`;
