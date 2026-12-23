// A character's own file in the browser (Phase 9; approved mockup docs/mockups/dead-characters.html, section 4): telling one
// from any other JSON in IMPORT.EXE, the words both windows say, and asking the server over the socket, which makes the file
// and reads it back (backend/sheets/characterFile.js). Games made in the builder.

import { isCustomSystem } from './customTemplates';

/** The key a character's file is known by (backend/systemBuilder/characterFile.js FORMAT). */
export const CHARACTER_FORMAT = 'citynet_character';

/** One line of EXPORT.EXE: what they have right now, and what the file holds. */
export interface ExportRow { label: string; now: string; file: string }
export type ExportAnswer = { ok: true; filename: string; name: string; is: string; rows: ExportRow[]; file: Record<string, unknown> } | { ok: false; error: string };

/** Who is in a file, and who they would replace. */
export interface CharacterPreview {
  ok: true; name: string; is: string; max: number | null; hp: string; items: number; money: string[];
  /** The character being played now, or null with none named yet. */
  over: string | null;
  /** The version of the system it was saved on, and the one here. */
  version: number | null; here: number | null;
  /** They have no token on the map, so the file's maximum would be lost. */
  noToken?: boolean;
  /** Why it can't be brought in over them just now, and why not as a new one. */
  refused?: string;
  noNew?: string;
}
export type PreviewAnswer = CharacterPreview | { ok: false; error: string };
export type BringAnswer = { ok: true; name: string } | { ok: false; error: string };

/** Whether a character's sheet can be saved to a file, under `system`. */
export const canExport = (system: string | null | undefined): boolean => isCustomSystem(system);

/** Whether some JSON is a character's file, rather than a filled-in template or a stat block. */
export const isCharacterFile = (raw: unknown): raw is Record<string, unknown> =>
  !!raw && typeof raw === 'object' && !Array.isArray(raw) && (raw as Record<string, unknown>)[CHARACTER_FORMAT] !== undefined;

/** "WREN · SOLDIER 4 · 38 HP · 3 ITEMS". */
export const whoLine = (p: CharacterPreview): string => [
  p.name.toUpperCase(), p.is, p.max ? `${p.max} ${p.hp}` : '', `${p.items} ${p.items === 1 ? 'ITEM' : 'ITEMS'}`,
].filter(Boolean).join(' · ');

/** What else to know before bringing them in: money that isn't paid in, another version, and of OVER, that the one played is replaced. */
export const beforeBringing = (p: CharacterPreview): string[] => [
  ...(p.over ? [p.noNew ? `${p.over} is replaced. To keep them, EXPORT them first.` : `As a new character, ${p.over} is put away as they are. Over ${p.over}, they are replaced.`] : []),
  ...(p.noToken ? [`There is no token on the map to give their ${p.max} ${p.hp} to. Place one first to keep it.`] : []),
  ...(p.money.length ? [`Money in the file: ${p.money.join(', ')}. It isn't paid in.`] : []),
  ...(p.version !== null && p.here !== null && p.version !== p.here ? [`Saved on version ${p.version} of this system. This table plays version ${p.here}.`] : []),
];

/** The smallest a socket has to be for asking. */
export interface AsksSocket { emit: (event: string, payload: unknown, ack: (answer: unknown) => void) => unknown }

/** Ask the server and wait for its answer, saying so where none comes. `username` for the GM on a player's character. */
export const askCharacter = <T,>(socket: AsksSocket | null | undefined, event: 'exportCharacter' | 'previewCharacter' | 'importCharacter' | 'playCharacter' | 'newCharacter' | 'listCharacters' | 'readCharacter' | 'deleteCharacter', payload: { username?: string; name?: string; file?: unknown; id?: number; asNew?: boolean }, wait = 15_000): Promise<T | { ok: false; error: string }> =>
  new Promise((resolve) => {
    if (!socket) { resolve({ ok: false, error: 'Not connected' }); return; }
    const timer = setTimeout(() => resolve({ ok: false, error: 'The server did not answer. If it was just updated, it needs restarting.' }), wait);
    socket.emit(event, payload, (answer) => { clearTimeout(timer); resolve(answer as T); });
  });
