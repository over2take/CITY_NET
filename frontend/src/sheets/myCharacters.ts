// MY_CHARACTERS.EXE (Phase 9; approved mockup docs/mockups/dead-characters.html, 2026-12-22): the words on a player's own characters'
// cards, from what the server lists (backend/sheets/characterLibrary.js), and the picture behind one. Pure but for the two requests.

export interface MyCharacter {
  id: number;
  /** '' till they have one. */
  name: string;
  portrait: string | null;
  /** Where CROP.EXE has the face (utils/portraitCrop.ts). */
  crop?: string | null;
  backdrop: string | null;
  playing: boolean;
  /** "LEVEL 4", "DWARF", "SOLDIER". */
  words: string[];
  /** Blank, or partway through NEW_CHARACTER.EXE. */
  making: boolean;
  hp_current: number | null;
  hp_max: number | null;
  state: 'dying' | 'stable' | 'dead' | null;
}

/** `hp` the game's word for health; `held` why another can't be played just now, `noNew` why none can be begun, `noDelete` why none can be deleted: null where they can. */
export type MyCharacters = { ok: true; characters: MyCharacter[]; most: number; hp: string; held: string | null; noNew: string | null; noDelete: string | null };

/** As it is on their sheet, in its own case (the user, 2026-12-22: "Jeff should be Jeff not JEFF"). */
export const nameOn = (c: Pick<MyCharacter, 'name'>) => c.name || 'NO NAME YET';

/** Under the name: "LEVEL 4 | DWARF | SOLDIER". */
export const wordsOn = (c: Pick<MyCharacter, 'words' | 'making'>) => (c.making ? 'NOT FINISHED' : c.words.join(' | '));

/** The strip under the picture: where they are, and whether they are down. */
export const stateOn = (c: Pick<MyCharacter, 'playing' | 'making' | 'state'>) => {
  if (c.state === 'dead') return c.playing ? '⚠ DEAD · PLAYING' : '⚠ DEAD';
  if (c.making) return c.playing ? 'BEING MADE' : 'PUT AWAY';
  return [c.playing ? 'PLAYING NOW' : 'PUT AWAY', c.state ? 'DOWN' : ''].filter(Boolean).join(' · ');
};

/** "7/20 HP"; '' with none kept, or while they are being made. */
export const healthOn = (c: Pick<MyCharacter, 'hp_current' | 'hp_max' | 'making'>, hp: string) =>
  (c.making || c.hp_max === null ? '' : `${c.hp_current ?? 0}/${c.hp_max} ${hp}`);

const said = async (res: Response) => { const body = await res.json().catch(() => null); return res.ok ? null : String(body?.error ?? 'The picture could not be kept. It may be too big'); };
const at = (id: number) => `/api/sheets/backdrop?character=${id}`;

/** `file` set behind character `id`'s card, or with null taken off. Resolves to why not, or null. */
export const setBackdrop = async (token: string, id: number, file: File | null): Promise<string | null> => {
  const headers = { Authorization: `Bearer ${token}` };
  try {
    if (!file) return await said(await fetch(at(id), { method: 'DELETE', headers }));
    const body = new FormData();
    body.append('backdrop', file);
    return await said(await fetch(at(id), { method: 'POST', headers, body }));
  } catch { return 'Could not reach the server'; }
};
