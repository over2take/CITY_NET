// An item renamed by a new version carries to the gear it is on (the user, 2026-12-15: "what if an item or spell is unique"). A line
// finds its item by name (itemTypes.js lineColumns), so an Axe made GREAT AXE in the builder left everyone's Axe with none of what
// it gave: a damage typed on the line stayed, its range and ammo went. The item's id stays through a rename, so both versions
// say which it was. Pure: sheets/reworkSheets.js does it as a version is published or installed.

const { linesOf, typeNamed } = require('./itemTypes');

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const key = (s) => (typeof s === 'string' ? s.trim().toLowerCase() : '');
const itemsOf = (definition) => (isPlainObject(definition) && isPlainObject(definition.items) && Array.isArray(definition.items.list) ? definition.items.list : [])
  .filter((i) => isPlainObject(i) && typeof i.id === 'string' && key(i.label));

/**
 * The items `after` calls something else than `before` did: by the old name, { to, type }, the new one and the type it was. Where
 * two had one old name, the first, as a line finds it. Empty with nothing before, or nothing renamed.
 */
const renamesBetween = (before, after) => {
  const now = new Map(itemsOf(after).map((i) => [i.id, i.label.trim()]));
  const out = new Map();
  for (const i of itemsOf(before)) {
    if (!out.has(key(i.label))) out.set(key(i.label), { to: now.get(i.id) ?? null, type: typeNamed(before, i.type).id });
  }
  return new Map([...out].filter(([was, { to }]) => to !== null && key(to) !== was));
};

/**
 * The sheet with each line of a renamed item called by its new name, everything else on the line as it was. All at once, so two
 * items that swapped names swap. A line made another type than its item's is something of its own, and keeps its name. The
 * same data where nothing changes.
 */
const withRenames = (data, renames) => {
  if (!isPlainObject(data) || !renames.size) return data;
  let changed = false;
  const rows = linesOf(data).map((line) => {
    // One renamed by its player keeps their name (2026-12-17).
    const to = isPlainObject(line) && !(typeof line.item === 'string' && line.item) ? renames.get(key(line.name)) : undefined;
    if (!to || (typeof line.type === 'string' && line.type !== to.type)) return line;
    changed = true;
    return { ...line, name: to.to };
  });
  return changed ? { ...data, inventory: Array.isArray(data.inventory) ? rows : JSON.stringify(rows) } : data;
};

module.exports = { renamesBetween, withRenames };
