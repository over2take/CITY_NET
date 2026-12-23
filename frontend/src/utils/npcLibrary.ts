// NPC_LIBRARY.EXE's rules (the user, 2026-11-24: "a way of selecting a specific generated or created NPC on demand"):
// FIND across the library, every word matching the NPC's name or folder; and PLACE, a new enemy or friendly token at the
// middle of the view, on the battle map and floor being looked at, named for the NPC, then linked to its sheet. And the window's
// (2026-12-22, approved mockup docs/mockups/npc-library.html): its folders, what the open one holds, how a list is sorted and
// what a click picks. Pure: the window and App draw and send it.

export interface NpcRow {
  id: number;
  npc_label: string;
  folder: string | null;
  portrait_url: string | null;
  updated_at: string;
  /** What a token placed for it starts with (the server's list): a token using it already, else its sheet's; none. */
  hp_max?: number | null;
  /** How many tokens on the map use its sheet. */
  on_map?: number;
}

/** The NPCs whose name or folder holds every word typed, in the order they were; all of them with nothing typed. */
export const npcsFound = (npcs: NpcRow[], query: string): NpcRow[] => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return npcs;
  return npcs.filter((n) => {
    const text = `${n.npc_label} ${n.folder ?? ''}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
};

export type PlaceAs = 'enemy' | 'friendly';

/** The battle map and floor being looked at, if any: a placed token goes there, as one made from the admin panel does. */
export interface BattleShown { locationId: number; currentFloorIndex: number }

/** A new token for `npc`, as the admin panel's NEW ENEMY or NEW FRIENDLY makes one, named for it, at `at`, at full HP where it has some. */
export const placedToken = (npc: Pick<NpcRow, 'npc_label' | 'hp_max'>, as: PlaceAs, at: { tx: number; tz: number }, battle?: BattleShown | null) => ({
  name: npc.npc_label, description: '', npcs: '', x: at.tx, y: 0, z: at.tz,
  width: 1.875, height: 1.875, depth: 1.875,
  shape: as === 'enemy' ? 'enemy_rhombus' : 'friendly_rhombus',
  color: as === 'enemy' ? 'var(--danger)' : '#00ccff',
  isFavorite: false, isDanger: false, owner: 'SYSTEM', polyCount: 5,
  battle_map_id: battle?.locationId ?? null,
  floor_index: battle?.currentFloorIndex ?? null,
  ...(npc.hp_max ? { hp_current: npc.hp_max, hp_max: npc.hp_max } : {}),
});

/** As many tokens as PLACE makes at once. */
export const PLACE_MOST = 10;

/** Where the nth token PLACEd at once goes: the first where the view is, the rest beside it in rows of five, none on another. */
export const placeSpot = (at: { tx: number; tz: number }, n: number) => ({ tx: at.tx + (n % 5) * 2.5, tz: at.tz + Math.floor(n / 5) * 2.5 });

// ---- the window's folders

/** The two folders always there; every other's id is its name in capitals, as it is shown, after "f:". */
export const ALL = '@all';
export const UNFILED = '@none';

/** A folder as the server keeps it (backend/sheets/npcFolders.js), in the GM's order. */
export interface KeptFolder { id: number; name: string }
/** `row`: its id on the server; none for one only an NPC names yet. */
export interface LibraryFolder { id: string; name: string; count: number; row?: number }

const folderText = (n: Pick<NpcRow, 'folder'>) => (n.folder ?? '').trim();
/** The folder an NPC is in. Two spellings of one name ("Gangs", "GANGS") are one folder, as they read the same. */
export const folderIdOf = (n: Pick<NpcRow, 'folder'>) => (folderText(n) ? `f:${folderText(n).toUpperCase()}` : UNFILED);

/** The GM's folders in their order, empty ones too; then any only an NPC names yet, by name. */
export const foldersOf = (npcs: NpcRow[], kept: KeptFolder[] = []): LibraryFolder[] => {
  const known = new Map<string, LibraryFolder>(kept.map((k) => { const id = folderIdOf({ folder: k.name }); return [id, { id, name: k.name, count: 0, row: k.id }]; }));
  const more = new Map<string, LibraryFolder>();
  for (const n of npcs) {
    const id = folderIdOf(n);
    if (id === UNFILED) continue;
    const f = known.get(id) ?? more.get(id);
    if (f) f.count += 1; else more.set(id, { id, name: folderText(n), count: 1 });
  }
  return [...known.values(), ...[...more.values()].sort((a, b) => a.id.localeCompare(b.id))];
};

/** The folders' order with `moving` put just above or below `by`; null where that changes nothing. */
export const orderWith = (order: number[], moving: number, by: number, where: 'before' | 'after'): number[] | null => {
  const rest = order.filter((id) => id !== moving);
  const at = rest.indexOf(by);
  if (at < 0 || rest.length === order.length) return null;
  rest.splice(where === 'before' ? at : at + 1, 0, moving);
  return rest.every((id, i) => id === order[i]) ? null : rest;
};

/** What deleting a folder asks. */
export const deleteFolderWords = (f: LibraryFolder) =>
  `DELETE THE FOLDER ${f.name.toUpperCase()}? ${f.count ? `${f.count === 1 ? 'Its NPC goes' : `Its ${f.count} NPCs go`} to UNFILED: none is deleted.` : 'It is empty.'}`;

/** The folder a typed name means: one there already however it is spelled, else a new one; null for none. */
export const folderNamed = (folders: LibraryFolder[], typed: string): string | null => {
  const name = typed.trim();
  return name ? folders.find((f) => f.id === folderIdOf({ folder: name }))?.name ?? name : null;
};

export type LibrarySort = 'name' | 'hp' | 'folder' | 'map';

/** Sorted by a column, those alike by name; `down` turns the whole list over. An NPC with no HP known counts as 0. */
export const sorted = (npcs: NpcRow[], by: LibrarySort, down = false): NpcRow[] => {
  const name = (a: NpcRow, b: NpcRow) => a.npc_label.localeCompare(b.npc_label, undefined, { numeric: true, sensitivity: 'base' }) || a.id - b.id;
  const first: Record<LibrarySort, (a: NpcRow, b: NpcRow) => number> = {
    name: () => 0,
    hp: (a, b) => (a.hp_max ?? 0) - (b.hp_max ?? 0),
    folder: (a, b) => folderText(a).toUpperCase().localeCompare(folderText(b).toUpperCase()),
    // Those in use first: what the column is pressed for.
    map: (a, b) => (b.on_map ?? 0) - (a.on_map ?? 0),
  };
  return [...npcs].sort((a, b) => (first[by](a, b) || name(a, b)) * (down ? -1 : 1));
};

/** What the open folder holds; every folder's, with something typed in FIND. */
export const listed = (npcs: NpcRow[], open: string, find: string): NpcRow[] => {
  if (find.trim()) return npcsFound(npcs, find);
  return open === ALL ? npcs : npcs.filter((n) => folderIdOf(n) === open);
};

/** What a click on `id` leaves picked: it alone; with Ctrl or its box, it added or let go; with Shift, all from the last one clicked. */
export const pickedAfter = (picked: number[], rows: number[], last: number | null, id: number, how: { add?: boolean; range?: boolean }): number[] => {
  if (how.range && last !== null && rows.includes(last) && rows.includes(id)) {
    const [from, to] = [rows.indexOf(last), rows.indexOf(id)].sort((a, b) => a - b);
    return rows.slice(from, to + 1);
  }
  if (how.add) return picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
  return [id];
};

/** "GOBLIN", or "3 NPCS". */
export const named = (npcs: Pick<NpcRow, 'npc_label'>[]) => (npcs.length === 1 ? npcs[0].npc_label.toUpperCase() : `${npcs.length} NPCS`);

/** What deleting these asks. */
export const deleteWords = (npcs: NpcRow[]) => {
  const tokens = npcs.reduce((n, x) => n + (x.on_map ?? 0), 0);
  return `DELETE ${named(npcs)}? This can't be undone.${tokens ? ` ${tokens} ${tokens === 1 ? 'token on the map stays' : 'tokens on the map stay'}, with no sheet.` : ''}`;
};
