// Improvements (8L1; approved mockup docs/mockups/feature-at-levels.html, 2026-12-02): what a character gets again
// and again as they go up, made once on LEVELS. D&D's Ability Score Improvement (2 points to abilities, or a feat
// instead), Pathfinder's boosts, a talent every 2 levels. The user, 2026-12-02: "we should be defining ASI sooner
// in the system process and they can just add it to the level under a class level they want ASIs".
//
//   levels: { improvements: [
//     { id: 'asi', label: 'Ability Score Improvement', text: 'Words for the table.',
//       increase: { points: 2, most: 2, stats: 'abilities', cap: 20, instead: 'feats' },  // POINTS, or POINTS OR A PICK
//       // or choice: 'talents' (A PICK), with choice_count as a feature's
//       on: 'class' },                                  // ON EACH CLASS (as when absent): each class says its levels
//     { id: 'boost', label: 'Ability Boosts', increase: { points: 4, most: 1 }, on: 'all', at: { every: 5, from: 5 } },
//   ] }                                                 // ONE FOR ALL: by character level, its levels here
//
//   and on a levelled list's option: improvements: { asi: [4, 6, 8, 12, 14, 16, 19] }, or { asi: { every: 4, from: 4 } }
//
// TURN INTO AN IMPROVEMENT (8L4): copies of one feature, a class's at each level, made one improvement. It keeps each copy's
// id for the class and level it was at, was: { fighter: { 4: 'asi', 8: 'asi_8' } }, so the time there runs under that id and
// every point spent and feat picked on a sheet stays where it is, before PUBLISH and after, with nothing on a sheet written.
//
// Its levels are LISTED (whole levels, each once) or EVERY n LEVELS FROM m. What it gives is checked as a feature's
// INCREASE and OPENS A LIST are (choices.js checkChoices), its id in the one set options and features share, so
// has(asi) reads whether a character has had it at least once.
//
// The game runs it as features (runtime.js, as house rules are applied there): one for each time it comes, at its
// level, on each class that places it, or on a list everyone has at the character's total level for ONE FOR ALL.
// Each time has its own id, `asi@fighter@8` (`asi@8` by character level), never a name the builder gives, so each is
// spent, or picked under, on its own, and everything a feature does already (LEVEL UP's increases, picks under it,
// the sheet) works for it unchanged.

const LIMITS = { improvements: 30, level: 30, label: 40 };
// `learns` (9d4a): LEARNS SPELLS, as a feature's (learns.js), on each copy: 2 more spells at each Mage level.
const KEYS = new Set(['id', 'label', 'text', 'increase', 'choice', 'choice_count', 'learns', 'on', 'at', 'was']);
const ONS = ['class', 'all'];
const EVERY_KEYS = new Set(['every', 'from']);
/** The list ONE FOR ALL improvements are held on as the game runs: no list the builder makes starts with _. */
const ALL_LIST = '_improvements';

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const whole = (v, least, most) => Number.isInteger(v) && v >= least && v <= most;

/** A definition's improvements, the entries well formed enough to read. */
const improvementsOf = (definition) => list(isPlainObject(definition) && isPlainObject(definition.levels) ? definition.levels.improvements : undefined)
  .filter((i) => isPlainObject(i) && typeof i.id === 'string');

/** Where an improvement's levels are set: on each class, as when it says nothing, or one for all. */
const onOf = (imp) => (ONS.includes(imp.on) ? imp.on : 'class');

/** The levels a placement names, low to high, each once: LISTED or EVERY n FROM m, within 1 to `top`. */
const levelsAt = (at, top = LIMITS.level) => {
  if (Array.isArray(at)) return [...new Set(at.filter((n) => whole(n, 1, top)))].sort((a, b) => a - b);
  if (!isPlainObject(at) || !whole(at.every, 1, LIMITS.level) || !whole(at.from, 1, LIMITS.level)) return [];
  const out = [];
  for (let n = at.from; n <= top; n += at.every) out.push(n);
  return out;
};

/** What's wrong with a placement's levels, pushed onto `problems` at `where`. */
const checkAt = (at, where, problems) => {
  if (Array.isArray(at)) {
    if (!at.length) problems.push({ where, message: 'Needs a level' });
    if (at.length > LIMITS.level) problems.push({ where, message: `At most ${LIMITS.level} levels` });
    if (at.some((n) => !whole(n, 1, LIMITS.level))) problems.push({ where, message: `Levels from 1 to ${LIMITS.level}` });
    else if (new Set(at).size !== at.length) problems.push({ where, message: 'Each level once' });
    return;
  }
  if (!isPlainObject(at)) { problems.push({ where, message: 'Its levels: a list of levels, or every so many from one' }); return; }
  for (const key of Object.keys(at)) if (!EVERY_KEYS.has(key)) problems.push({ where: `${where}, ${key}`, message: 'Not part of every so many levels' });
  if (!whole(at.every, 1, LIMITS.level)) problems.push({ where: `${where}, every`, message: `Every 1 to ${LIMITS.level} levels` });
  if (!whole(at.from, 1, LIMITS.level)) problems.push({ where: `${where}, from`, message: `From a level of 1 to ${LIMITS.level}` });
};

/** The id a copy had at a class's level, kept when it was turned into this improvement (8L4), or null. */
const wasId = (imp, optionId, level) => {
  const kept = isPlainObject(imp.was) && isPlainObject(imp.was[optionId]) ? imp.was[optionId][level] : undefined;
  return typeof kept === 'string' ? kept : null;
};

/** The feature an improvement is at one level, with its own id. */
const featureAt = (imp, id, level) => ({
  id, label: imp.label, ...(typeof imp.text === 'string' ? { text: imp.text } : {}), at: level, improvement: imp.id,
  ...(isPlainObject(imp.increase) ? { increase: imp.increase } : {}),
  ...(typeof imp.choice === 'string' ? { choice: imp.choice } : {}),
  ...(imp.choice_count !== undefined ? { choice_count: imp.choice_count } : {}),
  ...(isPlainObject(imp.learns) ? { learns: imp.learns } : {}),
});

/**
 * The definition as the game runs it (runtime.js): each class's improvements as features of that class, one at each
 * of its levels, and ONE FOR ALL's on a list everyone has. The same definition, untouched, with none.
 */
const withImprovements = (definition) => {
  const imps = improvementsOf(definition);
  if (!imps.length) return definition;
  const byClass = new Map(imps.filter((i) => onOf(i) === 'class').map((i) => [i.id, i]));
  const choices = list(definition.choices).map((c) => {
    if (!isPlainObject(c) || c.levelled !== true || !Array.isArray(c.options)) return c;
    return {
      ...c,
      options: c.options.map((o) => {
        if (!isPlainObject(o) || typeof o.id !== 'string' || !isPlainObject(o.improvements)) return o;
        const added = Object.entries(o.improvements).filter(([id]) => byClass.has(id))
          .flatMap(([id, at]) => levelsAt(at).map((level) => featureAt(byClass.get(id), wasId(byClass.get(id), o.id, level) || `${id}@${o.id}@${level}`, level)));
        return added.length ? { ...o, features: [...list(o.features), ...added] } : o;
      }),
    };
  });
  const all = imps.filter((i) => onOf(i) === 'all')
    .flatMap((i) => levelsAt(i.at).map((level) => featureAt(i, `${i.id}@${level}`, level)))
    .sort((a, b) => a.at - b.at);
  if (all.length) {
    // On the sheet (8L3): IMPROVEMENTS, every character has these, LEVEL with the character's level.
    choices.push({ id: ALL_LIST, one: 'Improvement', many: 'Improvements', picked: 'everyone', options: [{ id: ALL_LIST, label: 'Level', features: all }] });
  }
  return { ...definition, choices };
};

/** The improvements a class places, ON EACH CLASS, as a file names them: by name. */
const classImprovementsOf = (definition) => improvementsOf(definition).filter((i) => onOf(i) === 'class');
const sameName = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/**
 * A class's improvements as CHOICES' IMPORT writes them in one cell (8L2b), in the order LEVELS has them:
 * "Ability Score Improvement: 4 8 12 16 19; Talent: every 2 from 2". The frontend's DOWNLOAD THIS LIST writes the same.
 */
const improvementsText = (definition, placed) => classImprovementsOf(definition)
  .filter((i) => isPlainObject(placed) && placed[i.id] !== undefined)
  .map((i) => {
    const at = placed[i.id];
    return `${i.label || i.id}: ${Array.isArray(at) ? at.join(' ') : isPlainObject(at) ? `every ${at.every} from ${at.from}` : ''}`;
  }).join('; ');

/**
 * A cell read back (8L2b): { placed } by each improvement's id, or { error } naming the first part that doesn't read. Each
 * part is a name, a colon, and LISTED levels (4 8 12, or 4, 8, 12) or EVERY n FROM m.
 */
const improvementsFrom = (definition, text) => {
  const placed = {};
  for (const part of String(text).split(';').map((p) => p.trim()).filter(Boolean)) {
    const colon = part.lastIndexOf(':');
    const name = colon < 0 ? part : part.slice(0, colon).trim();
    const levels = colon < 0 ? '' : part.slice(colon + 1).trim();
    const imp = classImprovementsOf(definition).find((i) => sameName(i.label || i.id, name));
    if (!imp) return { error: `${name}: no improvement ON EACH CLASS is called that` };
    const every = /^every\s+(\d+)\s+(?:levels?\s+)?from\s+(\d+)$/i.exec(levels);
    let at = null;
    if (every) at = { every: Number(every[1]), from: Number(every[2]) };
    else if (/^\d+(?:[\s,]+\d+)*$/.test(levels)) at = levels.split(/[\s,]+/).map(Number);
    const wrong = [];
    if (at) checkAt(at, '', wrong);
    if (!at || wrong.length) return { error: `${name}: levels like 4 8 12, or every 4 from 4${wrong.length ? ` (${wrong[0].message.toLowerCase()})` : ''}` };
    if (placed[imp.id] !== undefined) return { error: `${name}: named twice` };
    placed[imp.id] = at;
  }
  return { placed };
};

module.exports = { LIMITS, KEYS, ONS, ALL_LIST, improvementsOf, classImprovementsOf, onOf, levelsAt, checkAt, wasId, withImprovements, improvementsText, improvementsFrom };
