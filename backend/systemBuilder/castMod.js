// A caster's MODIFIER (approved mockup docs/mockups/features-and-dice.html, part 4, 2026-12-28): what a class adds where a spell says "and your
// modifier". Said once on its casting pool (castingPools.js `mod`), or on a feature that casts with ITS OWN (learns.js `with`), a formula read
// on the character. An item's DAMAGE, HEALING and other dice then read it as @cast_mod: "1d8 + @cast_mod" is the caster's own, for whichever
// class casts it, picked as its HIT and DC are (gearRolls.js castModOf).
//
// Only in a game that says a MODIFIER somewhere; in any other @cast_mod is a slip, said as one. A stat or formula of the game's own with that
// name stays the game's.

const { improvementsOf } = require('./improvements');

const CAST_MOD = 'cast_mod';
const CAST_MOD_LABEL = 'The caster\'s modifier';
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v.filter(isPlainObject) : []);

/** A feature's MODIFIERs, as typed: its casting pool's, and the spells' it gives. */
const modsOf = (feature) => [feature.pool, isPlainObject(feature.learns) ? feature.learns.with : null]
  .map((x) => (isPlainObject(x) && typeof x.mod === 'string' ? x.mod.trim() : '')).filter(Boolean);

/** Every MODIFIER a game's features say, in order: read once for each definition. */
const readIn = new WeakMap();
const castModsIn = (definition) => {
  if (!isPlainObject(definition)) return [];
  if (!readIn.has(definition)) {
    const items = isPlainObject(definition.items) ? list(definition.items.list) : [];
    readIn.set(definition, [...[...list(definition.choices).flatMap((c) => list(c.options)), ...items].flatMap((o) => list(o.features)), ...improvementsOf(definition).filter(isPlainObject)].flatMap(modsOf));
  }
  return readIn.get(definition);
};

/** The names an item's dice may read, for a check: the sheet's (`names`, a Set or Map), and @cast_mod where a class says its MODIFIER. */
const diceKnown = (definition, names) => (n) => names.has(n) || (n === CAST_MOD && castModsIn(definition).length > 0);

module.exports = { CAST_MOD, CAST_MOD_LABEL, castModsIn, diceKnown };
