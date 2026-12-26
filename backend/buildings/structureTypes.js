// What kind of place a structure is: one of the PREMADE STRUCTURES it was picked from, or the kind of block the city
// generator put it on. How busy a street is goes by it (2026-12-26).
//
// A generated building says so in its name, and lost it as soon as a GM renamed it; one placed by hand never said. So it
// has a column. Not `classification`: that puts a building in the list of styles for its kind.

const STRUCTURE_TYPES = new Set(['CORPO', 'URBAN', 'SLUMS', 'INDUSTRIAL', 'LANDMARK', 'MARKETS', 'CUSTOM', 'PARK']);

/** The type of a location as it is given or stored: what it says, else what its name says. Null for a part, a token, or a building of the GM's own. */
const structureTypeOf = (loc) => {
  if (loc.parent_id || /rhombus$/.test(loc.shape || '')) return null;
  if (STRUCTURE_TYPES.has(loc.structure_type)) return loc.structure_type;
  const name = typeof loc.name === 'string' ? loc.name.trim() : '';
  return STRUCTURE_TYPES.has(name) ? name : null;
};

module.exports = { STRUCTURE_TYPES, structureTypeOf };
