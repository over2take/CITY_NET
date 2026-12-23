import { PLACE_MOST, type PlaceAs } from './npcLibrary';

// What each right-click menu of NPC_LIBRARY.EXE offers (2026-12-22, approved mockup docs/mockups/npc-library.html): on an NPC, on a
// folder, on a header, or on the empty space. Only what can be done now. Pure: the window draws it and does what is picked.

export interface MenuItem {
  key: string;
  label: string;
  /** The key that does the same, shown at its right. */
  keys?: string;
  danger?: boolean;
}

/** What was right-clicked, with what matters of it. */
export type MenuOn =
  /** `picked`: how many, it among them; `many`, how many tokens PLACE makes of each. */
  | { on: 'npc'; picked: number; many: number; open: boolean; place: PlaceAs | null; token: boolean }
  /** A player's character: `away`, one alone and put away; `dead`, one alone and dead. */
  | { on: 'character'; picked: number; open: boolean; away: boolean; dead: boolean }
  /** A folder of the GM's, or a header in one: `at` in the order, of `of`. */
  | { on: 'folder'; at: number; of: number }
  | { on: 'header'; at: number; of: number; count: number }
  /** `folder`: one of the GM's is open, with so many headers. `rows`: how many NPCs are shown. */
  | { on: 'space'; folder: boolean; headers: number; rows: number };

/** The menu, a line between its parts. `pasting`: something was cut or copied, and can be pasted where the window is. */
export const menuFor = (m: MenuOn, pasting: boolean): (MenuItem | 'line')[] => {
  const paste = pasting && { key: 'paste', label: m.on === 'header' ? 'PASTE HERE' : 'PASTE', ...(m.on === 'header' ? {} : { keys: 'CTRL+V' }) };
  const order = 'at' in m ? [m.at > 0 && { key: 'up', label: 'MOVE UP' }, m.at < m.of - 1 && { key: 'down', label: 'MOVE DOWN' }] : [];
  const parts: (MenuItem | false)[][] = {
    npc: () => {
      if (m.on !== 'npc') return [];
      const one = m.picked === 1;
      return [
        [one && m.open && { key: 'open', label: 'OPEN SHEET', keys: 'ENTER' }, !!m.place && m.picked * m.many <= PLACE_MOST && { key: 'place', label: `PLACE ${m.many > 1 ? `${m.picked * m.many} ` : ''}AS ${m.place.toUpperCase()}` },
          one && m.token && { key: 'attach', label: 'ATTACH TO THE SELECTED TOKEN' }],
        [{ key: 'cut', label: 'CUT', keys: 'CTRL+X' }, { key: 'copy', label: 'COPY', keys: 'CTRL+C' }, { key: 'move', label: 'MOVE TO' }, one && { key: 'rename', label: 'RENAME', keys: 'F2' }],
        [{ key: 'delete', label: 'DELETE', keys: 'DEL', danger: true }],
      ];
    },
    character: () => (m.on !== 'character' ? [] : [
      [m.picked === 1 && m.open && { key: 'open', label: 'OPEN SHEET', keys: 'ENTER' }, m.away && { key: 'play', label: 'PLAY' }, m.dead && { key: 'back', label: 'BRING BACK' }, { key: 'npc', label: 'TURN INTO AN NPC' }],
      [m.away && { key: 'delete', label: 'REMOVE', keys: 'DEL', danger: true }],
    ]),
    folder: () => [
      [{ key: 'new', label: '+ NEW NPC HERE' }, { key: 'header', label: '+ NEW HEADER' }, paste],
      [{ key: 'rename', label: 'RENAME', keys: 'F2' }, ...order],
      [{ key: 'delete', label: 'DELETE FOLDER', danger: true }],
    ],
    header: () => [
      [{ key: 'add', label: '+ NEW NPC HERE' }, m.on === 'header' && m.count > 0 && { key: 'pick', label: 'PICK EVERYONE HERE' }, paste],
      [{ key: 'rename', label: 'RENAME' }, ...order],
      [{ key: 'delete', label: 'DELETE HEADER', danger: true }],
    ],
    space: () => (m.on !== 'space' ? [] : [
      [{ key: 'new', label: '+ NEW NPC' }, m.folder && { key: 'header', label: '+ NEW HEADER' }, { key: 'folder', label: '+ NEW FOLDER' }],
      [m.headers > 0 && { key: 'shut', label: 'CLOSE ALL HEADERS' }, m.headers > 0 && { key: 'unshut', label: 'OPEN ALL HEADERS' }, paste, m.rows > 0 && { key: 'all', label: 'PICK ALL', keys: 'CTRL+A' }],
    ]),
  }[m.on]();
  return parts.map((part) => part.filter((i): i is MenuItem => !!i)).filter((part) => part.length).flatMap((part, i) => (i ? ['line' as const, ...part] : part));
};
