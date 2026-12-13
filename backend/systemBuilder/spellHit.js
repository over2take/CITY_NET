// A spell's hit and DC from its caster's class (9d6e1b; approved mockup docs/mockups/class-spell-hit.html, 2026-12-12, all A).
// A class says once, on its casting pool, what its spells roll to hit and what their saves are against (castingPools.js
// `hit` and `dc`, 9d6e1a). Each spell says where its own come from:
//
//   spell_hit: { from: 'class', mod: 8 }   // ROLLS TO HIT with the caster's class's SPELL HIT, plus a MODIFIER (none: 0)
//   spell_hit: { from: 'own' }             // OWN HIT: the formula in the spell's HIT column, whoever casts it
//   spell_hit: { from: 'none' }            // no attack: CAST rolls its damage only, as a save spell
//   spell_dc:  { from: 'class', mod: 1 }   // its SAVE's DC: the caster's class's SAVE DC, plus a DC MODIFIER
//   spell_dc:  { from: 'own', formula: '8 + @wits_mod' } // OWN DC
//
// Said nothing (answer 1A), a spell is as it was before: OWN HIT where its HIT column has a formula, else no attack; and its
// SAVE's words alone, no DC worked out. Only on a spell (an item of a type cast from the casting pools). Pure: checks and reads.

const { typeNamed, typesOf, valueProblem, CASTS } = require('./itemTypes');

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** Where a spell's hit comes from: its caster's class, its own HIT, or none. */
const HIT_FROM = ['class', 'own', 'none'];
/** Where its save's DC comes from: its caster's class, or its own formula. */
const DC_FROM = ['class', 'own'];
/** The most a MODIFIER adds or takes away, and the longest OWN DC formula. */
const LIMITS = { mod: 100, formula: 200 };
const HIT_KEYS = new Set(['from', 'mod']);
const DC_KEYS = new Set(['from', 'mod', 'formula']);
const ANY_NAME = { known: () => true, refused: (n) => `@${n}` };

/** A type's HIT column (9d6e1b): a DICE column whose id is `hit` or whose name is HIT, as CAST rolls first. */
const isHit = (c) => !!c && c.kind === 'dice' && (c.id === 'hit' || String(c.label || '').trim().toUpperCase() === 'HIT');

/** Whether an item is a spell: of a type cast from the casting pools. */
const isSpell = (definition, item) => CASTS.includes(typeNamed(definition, item.type).cast);

/** An item's own HIT formula, where its type has a HIT column and the item a value that fits it; else null. */
const ownHitOf = (definition, item) => {
  const type = typesOf(definition).find((t) => t.id === typeNamed(definition, item.type).id);
  const column = type && type.columns.find(isHit);
  const value = column && isPlainObject(item.values) ? item.values[column.id] : undefined;
  return typeof value === 'string' && value.trim() && !valueProblem(column, value, ANY_NAME) ? value.trim() : null;
};

/** Where a spell's hit comes from, as it says or (answer 1A) as before: its own where it has a HIT typed, else none. */
const hitFromOf = (definition, item) => (isPlainObject(item.spell_hit) && HIT_FROM.includes(item.spell_hit.from)
  ? item.spell_hit.from
  : ownHitOf(definition, item) ? 'own' : 'none');

/** Whether a MODIFIER is one: a whole number within the most. */
const isMod = (v) => Number.isInteger(v) && Math.abs(v) <= LIMITS.mod;

/**
 * Problems with an item's `spell_hit` and `spell_dc`, pushed onto `problems`. `formula(text, where)` is the definition check's
 * own, for an OWN DC.
 */
const checkSpellCasting = (definition, item, where, problems, { formula, keys }) => {
  if (item.spell_hit === undefined && item.spell_dc === undefined) return;
  if (!isSpell(definition, item)) {
    for (const k of ['spell_hit', 'spell_dc']) if (item[k] !== undefined) problems.push({ where: `${where}, ${k}`, message: 'Only a spell, of a type cast from the casting pools' });
    return;
  }
  const h = item.spell_hit;
  if (h !== undefined) {
    if (!isPlainObject(h)) problems.push({ where: `${where}, spell_hit`, message: 'Where its hit comes from: class, own or none' });
    else {
      keys(h, HIT_KEYS, `${where}, spell_hit`, 'a spell\'s hit');
      if (!HIT_FROM.includes(h.from)) problems.push({ where: `${where}, spell_hit, from`, message: 'class (its caster\'s), own (its HIT) or none' });
      if (h.mod !== undefined) {
        if (h.from !== 'class') problems.push({ where: `${where}, spell_hit, mod`, message: 'Only added to the class\'s SPELL HIT' });
        else if (!isMod(h.mod)) problems.push({ where: `${where}, spell_hit, mod`, message: `A whole number from -${LIMITS.mod} to ${LIMITS.mod}` });
      }
    }
  }
  const d = item.spell_dc;
  if (d !== undefined) {
    if (!isPlainObject(d)) problems.push({ where: `${where}, spell_dc`, message: 'Where its save\'s DC comes from: class or own' });
    else {
      keys(d, DC_KEYS, `${where}, spell_dc`, 'a spell\'s DC');
      if (!DC_FROM.includes(d.from)) problems.push({ where: `${where}, spell_dc, from`, message: 'class (its caster\'s) or own (a formula)' });
      if (d.mod !== undefined) {
        if (d.from !== 'class') problems.push({ where: `${where}, spell_dc, mod`, message: 'Only added to the class\'s SAVE DC' });
        else if (!isMod(d.mod)) problems.push({ where: `${where}, spell_dc, mod`, message: `A whole number from -${LIMITS.mod} to ${LIMITS.mod}` });
      }
      if (d.from === 'own') {
        if (typeof d.formula === 'string' && d.formula.length > LIMITS.formula) problems.push({ where: `${where}, spell_dc, formula`, message: `At most ${LIMITS.formula} characters` });
        else formula(d.formula, `${where}, spell_dc, formula`);
      } else if (d.formula !== undefined) problems.push({ where: `${where}, spell_dc, formula`, message: 'Only an OWN DC has a formula' });
    }
  }
};

module.exports = { HIT_FROM, DC_FROM, LIMITS, isHit, isSpell, ownHitOf, hitFromOf, checkSpellCasting };
