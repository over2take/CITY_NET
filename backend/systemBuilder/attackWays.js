// MELEE or RANGED (approved mockup docs/mockups/weapon-animations.html, 2026-12-22): how a thing attacks, said by its item type
// (`attacks: 'ranged'`) and by one item over it, as TAKES is. It decides what the HIT plays on the map and the tag on its ACTIONS line;
// never the defense it is rolled against (answer 6 A: one, as before). A type saying nothing is RANGED where it is a type of spells or
// holds ammunition, else MELEE (answer 5 A), so a game made before this has its guns shoot at once. Pure; frontend
// sheets/attackWays.ts mirrors it.

const WAYS = ['melee', 'ranged'];
/** What a file's column is called, and the builder's field. */
const ATTACKS = 'attacks';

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

/** Why an ATTACKS doesn't fit, or null. */
const attacksProblem = (attacks) => (attacks === undefined || WAYS.includes(attacks) ? null : 'melee or ranged, or nothing');

/** The column an ITEMS file says it in: only for a type that can attack, and where no column of its own has the name. */
const attacksHeads = (type) => (canAttack(type) && !list(type.columns).some((c) => word(c.label || c.id) === 'ATTACKS') ? [ATTACKS] : []);
/** An ATTACKS cell read over what was there: { attacks }, undefined for as its type; a blank leaves it, - clears it; or { problem }. */
const attacksFrom = (text, had) => {
  const said = String(text ?? '').trim().toLowerCase();
  if (!said) return { attacks: had };
  if (said === '-') return { attacks: undefined };
  return WAYS.includes(said) ? { attacks: said } : { problem: `attacks is melee or ranged, not ${text}` };
};
/** An item with its ATTACKS as a file's row has it. Gives the change as the importer says one, or null. */
const writeAttacks = (item, attacks) => {
  if (item.attacks === attacks) return null;
  const part = { part: ATTACKS, from: item.attacks || '', to: attacks || '' };
  if (attacks === undefined) delete item.attacks; else item.attacks = attacks;
  return part;
};

module.exports = { WAYS, ATTACKS, isHit, canAttack, typeAttacks, itemAttacks, attacksProblem, attacksHeads, attacksFrom, writeAttacks };
