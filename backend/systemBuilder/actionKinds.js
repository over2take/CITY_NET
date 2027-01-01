// Kinds of action (approved mockup docs/mockups/actions-tab.html, 2026-12-16, all A): what doing something takes of a turn, named by
// the GM for their game: ACTION, BONUS ACTION and REACTION, or PRIMARY and SECONDARY. Off until switched on in the RULE LIBRARY.
//
//   action_kinds: {
//     on: false,                                          // switched off, the rest kept; unsaid, on
//     others: true,                                       // players see each other's pips in the tracker; unsaid, only their own
//     list: [{ id: 'action', label: 'ACTION',
//              count: '1 + @extra',                       // how many A TURN, a number or a formula of the character's; unsaid, 1;
//                                                        //   0, a tag alone, never counted: FREE, 1 MINUTE
//              color: '#ffcc00',                          // its tag's and its pips'; unsaid, one by its place
//              back: 'round' }],                          // COMES BACK at the start of the round; unsaid, of their own turn
//   }
//   type.takes / item.takes / feature.takes: 'action'     // what using it TAKES: one, or several, { kind: 'action', count: 2 }
//   a COUNT column's reload_takes, a move's takes: the same
//
// Everything starts at NONE. A type says it for all its things; an item may say its own, or 'none' where its type takes one. An action
// used never stops another of its kind (the user: a fighter has more than one attack): the sheet only counts them.
//
// Pure. The system's names are handed in, as CHOICES, which knows them, loads this.

const { rollAmount } = require('./tierRolls');

/** The colors a kind starts with by its place, mirrored in the browser (sheets/actionKinds.ts COLORS). */
const COLORS = ['#ffcc00', '#33bbff', '#ff66cc', '#ff7a33', '#66e066', '#b388ff', '#ffffff', '#00d5c0', '#ff5252', '#c8a27a'];
const LIMITS = { kinds: 10, label: 20, count: 200, takes: 20 };
/** What an item says where its type takes a kind and it takes none. */
const NONE = 'none';
const BACKS = ['turn', 'round'];
const KEYS = new Set(['on', 'list', 'others']);
const KIND_KEYS = new Set(['id', 'label', 'count', 'back', 'color']);
const COLOR = /^#[0-9a-f]{6}$/i;
const ID = /^[a-z][a-z0-9_]{0,63}$/;

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/** The game's kinds, those well formed enough to read, switched on or not: what a TAKES may name. */
const kindsOf = (definition) => list(isPlainObject(definition) && isPlainObject(definition.action_kinds) ? definition.action_kinds.list : undefined)
  .filter((k) => isPlainObject(k) && typeof k.id === 'string')
  .map((k) => ({ ...k, label: typeof k.label === 'string' && k.label.trim() ? k.label.trim() : k.id }));

/** The kinds while the rule is on, as a sheet draws them: each by name, with its color. None while it is off. */
const kindsShown = (definition) => {
  const kinds = kindsOf(definition);
  return kinds.length && definition.action_kinds.on !== false
    ? kinds.map((k, i) => ({ id: k.id, label: k.label, color: typeof k.color === 'string' && COLOR.test(k.color) ? k.color : COLORS[i % COLORS.length] })) : [];
};
/**
 * What using something takes, as a sheet is told it: { takes: { kind, count } }, the first of `says` that says anything (an item's
 * own, then its type's); nothing for NONE, for nothing said, or while the rule is off.
 */
const takesShown = (definition, ...says) => {
  const said = says.find((t) => t !== undefined);
  const { kind, count } = isPlainObject(said) ? said : { kind: said, count: 1 };
  return kindsShown(definition).some((k) => k.id === kind) ? { takes: { kind, count } } : {};
};

/** Problems with a definition's `action_kinds`, pushed onto `problems`. `names` tells the sheet's names, for A TURN's formula. */
const checkActionKinds = (definition, problems, names) => {
  const a = definition.action_kinds;
  if (a === undefined) return;
  const bad = (part, message) => problems.push({ where: `action_kinds${part ? `, ${part}` : ''}`, message });
  if (!isPlainObject(a)) { bad('', 'Must say the kinds of action'); return; }
  for (const key of Object.keys(a)) if (!KEYS.has(key)) bad(key, 'Not part of the kinds of action');
  if (a.on !== undefined && typeof a.on !== 'boolean') bad('on', 'On or off');
  if (a.others !== undefined && typeof a.others !== 'boolean') bad('others', 'On or off');
  if (!Array.isArray(a.list)) { bad('list', 'Must be a list of kinds'); return; }
  if (a.list.length > LIMITS.kinds) bad('list', `At most ${LIMITS.kinds} kinds of action`);
  const ids = new Set();
  const called = new Set();
  a.list.slice(0, LIMITS.kinds).forEach((k, i) => {
    const where = isPlainObject(k) && typeof k.id === 'string' ? k.id : `kind ${i + 1}`;
    if (!isPlainObject(k)) { bad(where, 'Must be a kind of action'); return; }
    for (const key of Object.keys(k)) if (!KIND_KEYS.has(key)) bad(`${where}, ${key}`, 'Not part of a kind of action');
    if (typeof k.id !== 'string' || !ID.test(k.id)) bad(where, 'Ids use lowercase letters, digits and _, starting with a letter');
    else if (k.id === NONE) bad(where, 'none is what takes no action: call it something else');
    else if (ids.has(k.id)) bad(where, 'Another kind has this id already');
    else ids.add(k.id);
    const label = typeof k.label === 'string' ? k.label.trim() : '';
    if (!label || label.length > LIMITS.label) bad(`${where}, label`, `Needs a name, at most ${LIMITS.label} characters`);
    // A file names a kind by its name, and NONE is what takes none.
    else if (same(label, NONE)) bad(`${where}, label`, 'NONE is what takes no action: call it something else');
    else if (called.has(label.toLowerCase())) bad(`${where}, label`, 'Another kind is called that already');
    else called.add(label.toLowerCase());
    if (k.count !== undefined) {
      const read = typeof k.count === 'string' && k.count.length <= LIMITS.count ? rollAmount(k.count, {}, names, () => 0) : { error: 'A number or a formula' };
      if ('error' in read) bad(`${where}, count`, read.error);
      else if ('blank' in read) bad(`${where}, count`, 'Needs a number or a formula');
      else if (read.dice.length) bad(`${where}, count`, 'A number or a formula, not dice');
    }
    if (k.back !== undefined && !BACKS.includes(k.back)) bad(`${where}, back`, 'turn or round');
    if (k.color !== undefined && !(typeof k.color === 'string' && COLOR.test(k.color))) bad(`${where}, color`, 'A color, like #ffcc00');
  });
};

/** Why a TAKES isn't one, or null. `none`: an item's, which may say it takes none whatever its type does. */
const takesProblem = (definition, takes, { none = false } = {}) => {
  if (takes === undefined || (none && takes === NONE)) return null;
  const several = isPlainObject(takes);
  const kind = several ? takes.kind : takes;
  if (typeof kind !== 'string' || (several && Object.keys(takes).some((k) => !['kind', 'count'].includes(k)))) return `A kind of action${none ? ', none' : ''}, or nothing`;
  if (!kindsOf(definition).some((k) => k.id === kind)) return `No kind of action is called ${kind}`;
  return several && !(Number.isInteger(takes.count) && takes.count >= 1 && takes.count <= LIMITS.takes) ? `How many it takes: 1 to ${LIMITS.takes}` : null;
};

// ─── IN A FILE ──────────────────────────────────────────────────────────────

const TAKES = 'takes';
/** The column a file says it in: only in a game with kinds, and where no column of the type (`names`) has the name. */
const takesHeads = (definition, names = []) => (kindsOf(definition).length && !names.some((n) => same(n, TAKES)) ? [TAKES] : []);
/** A TAKES as a file says it: the kind's name, "ACTION x2" for two; NONE; blank for nothing said. */
const takesSaid = (definition, takes) => {
  if (takes === undefined) return '';
  if (takes === NONE) return NONE.toUpperCase();
  const { kind, count } = isPlainObject(takes) ? takes : { kind: takes, count: 1 };
  return `${(kindsOf(definition).find((k) => k.id === kind) || { label: kind }).label}${count > 1 ? ` x${count}` : ''}`;
};
/** A name and how many: "ACTION x2", read once no kind has the whole of it for its name. */
const SEVERAL = /^(.*\S)\s*[x×]\s*(\d+)$/i;
/**
 * A TAKES cell read over what was there (`had`): { takes } as it would be, undefined for nothing said, or { problem }. A blank cell
 * leaves it; - clears it. NONE is kept on an item, whose type may take one, and is nothing on a feature (`none` false).
 */
const takesFrom = (definition, text, had, { none = false } = {}) => {
  const kinds = kindsOf(definition);
  if (!text || !kinds.length) return { takes: had };
  if (text === '-') return { takes: undefined };
  if (same(text, NONE)) return { takes: none ? NONE : undefined };
  const find = (word) => kinds.find((k) => same(k.label, word) || same(k.id, word));
  const whole = find(text);
  if (whole) return { takes: whole.id };
  const [, word, many] = text.match(SEVERAL) || [];
  const kind = word && find(word);
  if (!kind) return { problem: `takes is ${[...kinds.map((k) => k.label), NONE.toUpperCase()].join(', ')}, not ${text}` };
  const count = Number(many);
  return count >= 1 && count <= LIMITS.takes ? { takes: count > 1 ? { kind: kind.id, count } : kind.id } : { problem: `takes is 1 to ${LIMITS.takes} of ${kind.label}, not ${many}` };
};
/** A thing with its TAKES as a file's row has it; nothing kept for nothing said. Gives the change as the importers say one, or null. */
const writeTakes = (definition, thing, takes) => {
  const part = { part: TAKES, from: takesSaid(definition, thing.takes), to: takesSaid(definition, takes) };
  if (part.from === part.to) return null;
  if (takes === undefined) delete thing.takes; else thing.takes = takes;
  return part;
};

/** Whether players see each other's pips in the initiative tracker (2026-12-17, the user asked); unsaid, only their own. */
const othersSeen = (definition) => isPlainObject(definition) && isPlainObject(definition.action_kinds) && definition.action_kinds.others === true;

module.exports = { othersSeen, COLORS, LIMITS, NONE, TAKES, kindsOf, kindsShown, takesShown, checkActionKinds, takesProblem, takesHeads, takesFrom, writeTakes };
