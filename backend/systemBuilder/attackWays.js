// MELEE or RANGED (approved mockup docs/mockups/weapon-animations.html, 2026-12-22): how a thing attacks, said by its item type
// (`attacks: 'ranged'`) and by one item over it, as TAKES is. It decides what the HIT plays on the map and the tag on its ACTIONS line;
// never the defense it is rolled against (answer 6 A: one, as before). A type saying nothing is RANGED where it is a type of spells or
// holds ammunition, else MELEE (answer 5 A), so a game made before this has its guns shoot at once. Pure; frontend
// sheets/attackWays.ts mirrors it.
// ANIMATION (the same mockup, sections 2 and 3): which of twelve the hit plays, on a type and on one item over it; a type starts with its
// way's, SLASH or SHOT, and an item turned the other way from its type starts with that way's.

const WAYS = ['melee', 'ranged'];
/** What a file's column is called, and the builder's field. */
const ATTACKS = 'attacks';
/** The animations, by id, as they are named in the builder and in a file; and what each way starts with. */
const ANIMATIONS = {
  slash: 'SLASH', stab: 'STAB', smash: 'SMASH', shot: 'SHOT', arrow: 'ARROW', burst: 'BURST', beam: 'BEAM', blast: 'BLAST',
  lightning: 'LIGHTNING STRIKE', fire: 'FIRE STRIKE', ice: 'ICE STRIKE', water: 'WATER STRIKE',
};
const STARTS = { melee: 'slash', ranged: 'shot' };
const ANIMATION = 'animation';

const list = (v) => (Array.isArray(v) ? v : []);
const word = (v) => String(v ?? '').trim().toUpperCase();

/** A type's HIT column (9d6e1b): a DICE column whose id is `hit` or whose name is HIT, as CAST rolls first. */
const isHit = (c) => !!c && c.kind === 'dice' && (c.id === 'hit' || word(c.label) === 'HIT');
/** Whether a COUNT is ammunition: it reloads from an item, is called AMMO, or its button is FIRE; not a potion's uses. */
const isAmmo = (c) => !!c && c.kind === 'count' && (list(c.reload).length > 0 || c.id === 'ammo' || word(c.label) === 'AMMO' || word(c.button) === 'FIRE');

/** Whether a type's things can attack: it has a HIT or a DAMAGE. Only then is it asked, shown or in a file. */
const canAttack = (type) => list(type && type.columns).some((c) => isHit(c) || (!!c && c.kind === 'damage'));
/** How a type attacks: as it says, else as it starts. */
const typeAttacks = (type) => (WAYS.includes(type.attacks) ? type.attacks : type.cast === 'pools' || list(type.columns).some(isAmmo) ? 'ranged' : 'melee');
/** How one item of it attacks: its own, else its type's. */
const itemAttacks = (type, item) => (item && WAYS.includes(item.attacks) ? item.attacks : typeAttacks(type));

const isAnimation = (id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(ANIMATIONS, id);
/** What a hit with a type's things plays: the one picked, else as its way starts. */
const typeAnimation = (type) => (isAnimation(type.animation) ? type.animation : STARTS[typeAttacks(type)]);
/** What a hit with one item plays: its own; else its type's, or its way's start where it attacks the other way. */
const itemAnimation = (type, item) => {
  if (item && isAnimation(item.animation)) return item.animation;
  const way = itemAttacks(type, item);
  return way === typeAttacks(type) ? typeAnimation(type) : STARTS[way];
};

/**
 * What a line of a sheet plays by: its own ATTACKS and ANIMATION, as an NPC tier's own attack has them (tierBrings.js, 2026-12-29), over
 * its item's. Its own ATTACKS leaves its item's animation, which went with the item's way.
 */
const playsOfLine = (line, item) => {
  const way = line && WAYS.includes(line.attacks) ? line.attacks : undefined;
  return { attacks: way ?? (item || {}).attacks, animation: line && isAnimation(line.animation) ? line.animation : way ? undefined : (item || {}).animation };
};

/** Why an ANIMATION doesn't fit, or null. */
const animationProblem = (id) => (id === undefined || isAnimation(id) ? null : `One of ${Object.keys(ANIMATIONS).join(', ')}, or nothing`);
/** Why an ATTACKS doesn't fit, or null. */
const attacksProblem = (attacks) => (attacks === undefined || WAYS.includes(attacks) ? null : 'melee or ranged, or nothing');

/** The columns an ITEMS file says them in: only for a type that can attack, and where no column of its own has the name. */
const attacksHeads = (type) => (canAttack(type) ? [ATTACKS, ANIMATION].filter((h) => !list(type.columns).some((c) => word(c.label || c.id) === word(h))) : []);
/** An ATTACKS cell read over what was there: { attacks }, undefined for as its type; a blank leaves it, - clears it; or { problem }. */
const attacksFrom = (text, had) => {
  const said = String(text ?? '').trim().toLowerCase();
  if (!said) return { attacks: had };
  if (said === '-') return { attacks: undefined };
  return WAYS.includes(said) ? { attacks: said } : { problem: `attacks is melee or ranged, not ${text}` };
};
/** An ANIMATION cell read over what was there, as an ATTACKS cell is: its name, STRIKE left off or not. */
const animationFrom = (text, had) => {
  const said = word(text).replace(/\s+/g, ' ');
  if (!said) return { animation: had };
  if (said === '-') return { animation: undefined };
  const id = Object.keys(ANIMATIONS).find((k) => ANIMATIONS[k] === said || word(k) === said);
  return id ? { animation: id } : { problem: `animation is one of ${Object.values(ANIMATIONS).join(', ').toLowerCase()}, not ${text}` };
};
/** What an ITEMS file's row says of both, over an item it is already on: { attacks, animation }, or { problem }. */
const playsFrom = (type, row, had) => {
  const heads = attacksHeads(type);
  const cell = (h) => (heads.includes(h) ? row.get(h) : '');
  const attacks = attacksFrom(cell(ATTACKS), had && had.attacks);
  const animation = animationFrom(cell(ANIMATION), had && had.animation);
  return { ...attacks, ...animation };
};
/** An item with both as a file's row has them. Gives the changes, as the importer says them. */
const writePlays = (item, said) => [ATTACKS, ANIMATION].filter((key) => item[key] !== said[key]).map((key) => {
  const shown = (v) => (!v ? '' : key === ANIMATION ? ANIMATIONS[v].toLowerCase() : v);
  const part = { part: key, from: shown(item[key]), to: shown(said[key]) };
  if (said[key] === undefined) delete item[key]; else item[key] = said[key];
  return part;
});

module.exports = { playsOfLine, WAYS, ATTACKS, isHit, canAttack, typeAttacks, itemAttacks, attacksProblem, attacksHeads, attacksFrom, ANIMATIONS, STARTS, typeAnimation, itemAnimation, animationProblem, animationFrom, playsFrom, writePlays };
