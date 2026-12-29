// What a feature's reroll says on the sheet (rollAgain.js), beside the other CHANGES A ROLL: "Dice showing 1 or less roll again on Attack".
// Never its workings: dice a formula picks are only "dice", and the button after a roll says which. The names in its formulas as the sheet calls them.

const { isDamage, isOffer } = require('./rollAgain');
const { typesOf } = require('./itemTypes');

/** A DAMAGE's column in words: "Weapons" or "Weapons, Two hands". */
const columnSaid = (definition, column) => {
  const [typeId, columnId] = column.split('.');
  const type = typesOf(definition).find((t) => t.id === typeId);
  const col = type && type.columns.find((c) => c.id === columnId);
  return [type ? type.label || type.id : typeId, ...(col ? [col.label || col.id] : [])].join(', ');
};

/** One of them in words; `roll` the roll it names. */
const againShown = (definition, c, roll) => {
  const { needsText } = require('./choices');
  const on = isDamage(c) ? `${c.damage === 'any' ? '' : `${c.damage} `}damage${c.column ? ` (${columnSaid(definition, c.column)})` : ''}` : (roll && roll.label) || c.roll;
  const when = typeof c.if === 'string' ? ` if ${needsText(definition, c.if)}` : '';
  const kept = c.keep === 'better' ? ', keeping the better' : '';
  if (isOffer(c)) return `${c.offer === 'die' ? `Add ${c.add.includes('(') ? 'dice' : needsText(definition, c.add)}` : `Roll again${kept}`}, after seeing it, on ${on}${when}`;
  return `Dice showing ${needsText(definition, c.again)} or less roll again${kept} on ${on}${when}`;
};

module.exports = { againShown };
