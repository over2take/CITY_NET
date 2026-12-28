// What the ? beside each tool of the CITY tab says (docs/mockups/city-tab.html, approved 2026-12-24).
export const CITY_TOOL_HELP = {
  ADD_NEW_STRUCTURE: 'Place one building: pick a shape or a ready-made one, then size, name and describe it.',
  COMBINE_STRUCTURES: 'Click several buildings on the map to make them one structure that moves, copies and is named as one. It can be kept in your library to use again.',
  BLOCK_GEN: 'Fill one city block with buildings at once. Drag it into place, then commit it.',
  DRAW_ROADS: 'Draw streets and overpasses by dragging on the map.',
  DRAW_WATER: "Draw a river, lake or pond by dragging along its edge. It is saved when you let go.",
  PLANTING_TREES: 'While it is on, each click on the map plants holo trees. TREES_PER_CLICK says how many.',
  MNG_DISTRICT: 'Group buildings into a district with a name and a color.',
  CUSTOM_SIGNS: 'Put your own words anywhere on the map, as a sign.',
  BATCH_SELECT_DELETE: 'Click several buildings, then delete them together.',
  PURGE_ROADS: 'Erase streets and overpasses one at a time, a whole road at once, or all of them.',
  PURGE_ALL_WATER: 'Delete every river, lake and pond. Asks first.',
  CLEAR_MAP: "Empty the map: buildings, streets, water, signs, districts and NPC tokens. Players' tokens and your saved maps stay. Asks first, and UNDO can't bring it back.",
};

/** What MAP_SETTINGS says beside its name while it is shut or open: the scale, and what is on. More than one is only counted. */
export function settingsNote(scale: number | string, on: Record<string, boolean>): string {
  const names = Object.keys(on).filter(name => on[name]);
  return `${scale} FT${names.length ? ` · ${names.length > 1 ? `${names.length} ON` : names[0]}` : ''}`;
}
