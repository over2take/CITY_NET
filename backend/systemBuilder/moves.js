// Moves (approved mockup docs/mockups/actions-tab.html, section 3, 2026-12-16): what anyone can do without a weapon or a spell, in the
// game's own words: DASH, DODGE, HELP. Words to read on the sheet's ACTIONS tab, each with the kind of action it TAKES, if any; never a
// roll of its own. Off until switched on in the RULE LIBRARY.
//
//   moves: {
//     on: false,                                      // switched off, the rest kept; unsaid, on
//     list: [{ id: 'dash', label: 'DASH', text: 'Move your speed again this turn.', takes: 'action' }],
//   }
//
// Pure.

const { takesProblem, kindsShown, takesShown } = require('./actionKinds');

const LIMITS = { moves: 30, label: 40, text: 1000 };
const KEYS = new Set(['on', 'list']);
const MOVE_KEYS = new Set(['id', 'label', 'text', 'takes']);
const ID = /^[a-z][a-z0-9_]{0,63}$/;

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** Problems with a definition's `moves`, pushed onto `problems`. */
const checkMoves = (definition, problems) => {
  const m = definition.moves;
  if (m === undefined) return;
  const bad = (part, message) => problems.push({ where: `moves${part ? `, ${part}` : ''}`, message });
  if (!isPlainObject(m)) { bad('', 'Must say the moves'); return; }
  for (const key of Object.keys(m)) if (!KEYS.has(key)) bad(key, 'Not part of the moves');
  if (m.on !== undefined && typeof m.on !== 'boolean') bad('on', 'On or off');
  if (!Array.isArray(m.list)) { bad('list', 'Must be a list of moves'); return; }
  if (m.list.length > LIMITS.moves) bad('list', `At most ${LIMITS.moves} moves`);
  const ids = new Set();
  m.list.slice(0, LIMITS.moves).forEach((v, i) => {
    const where = isPlainObject(v) && typeof v.id === 'string' ? v.id : `move ${i + 1}`;
    if (!isPlainObject(v)) { bad(where, 'Must be a move'); return; }
    for (const key of Object.keys(v)) if (!MOVE_KEYS.has(key)) bad(`${where}, ${key}`, 'Not part of a move');
    if (typeof v.id !== 'string' || !ID.test(v.id)) bad(where, 'Ids use lowercase letters, digits and _, starting with a letter');
    else if (ids.has(v.id)) bad(where, 'Another move has this id already');
    else ids.add(v.id);
    if (typeof v.label !== 'string' || !v.label.trim() || v.label.trim().length > LIMITS.label) bad(`${where}, label`, `Needs a name, at most ${LIMITS.label} characters`);
    if (v.text !== undefined && (typeof v.text !== 'string' || v.text.length > LIMITS.text)) bad(`${where}, text`, `Words, at most ${LIMITS.text} characters`);
    const taking = takesProblem(definition, v.takes);
    if (taking) bad(`${where}, takes`, taking);
  });
};

/** What the sheet's ACTIONS tab is told of the game: its kinds of action, and its moves, each while its card is on. */
const actionsShown = (definition) => {
  const m = isPlainObject(definition) && isPlainObject(definition.moves) && definition.moves.on !== false && Array.isArray(definition.moves.list) ? definition.moves.list : [];
  return {
    kinds: kindsShown(definition),
    moves: m.filter((v) => isPlainObject(v) && typeof v.id === 'string').map((v) => ({ id: v.id, label: v.label || v.id,
      ...(typeof v.text === 'string' && v.text.trim() ? { text: v.text } : {}), ...takesShown(definition, v.takes) })),
  };
};

module.exports = { LIMITS, checkMoves, actionsShown };
