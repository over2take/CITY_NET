// What an item says beside its columns (approved mockup docs/mockups/spells-attacks-rerolls.html, parts 2 and 3, 2026-12-29), each only where
// its type has what it is about, and each unsaid as it always was:
//
//   temp: true                       // its HEALING gives temporary health, in a game whose health takes it
//   higher_every: 2                  // PER LEVEL ABOVE comes once for every 2 levels above its own, not at each
//   targets: { count: 1, more: 1 }   // a spell's TARGETS, and how many more for each level above: said on CAST and in the log
//
// Who the targets are stays the table's. Pure.

const { typesOf, typeNamed } = require('./itemTypes');
const { takesTemp } = require('./health');

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const LIMITS = { every: 20, targets: 99 };
const from1 = (n, most) => Number.isInteger(n) && n >= 1 && n <= most;

const typeOf = (definition, item) => typesOf(definition).find((t) => t.id === typeNamed(definition, item.type).id);
const givesTemp = (definition, type) => type.columns.some((c) => c.kind === 'heal') && takesTemp(isPlainObject(definition.core) ? definition.core.health : null);
const hasHigher = (type) => type.columns.some((c) => c.kind === 'per_level');
const isCast = (type) => type.cast === 'pools';

/** Problems with an item's `temp`, `higher_every` and `targets`, pushed onto `problems`. */
const checkHigher = (definition, item, where, problems, { keys }) => {
  const type = typeOf(definition, item);
  if (!type) return;
  if (item.temp !== undefined) {
    if (item.temp !== true) problems.push({ where: `${where}, temp`, message: 'On, or nothing' });
    else if (!givesTemp(definition, type)) problems.push({ where: `${where}, temp`, message: 'Only an item whose type has a HEALING column, in a game whose health is hit points' });
  }
  if (item.higher_every !== undefined) {
    if (!hasHigher(type)) problems.push({ where: `${where}, higher_every`, message: 'Only an item whose type has a PER LEVEL ABOVE column' });
    else if (!from1(item.higher_every, LIMITS.every)) problems.push({ where: `${where}, higher_every`, message: `Every 1 to ${LIMITS.every} levels` });
  }
  if (item.targets !== undefined) {
    const t = item.targets;
    if (!isCast(type)) problems.push({ where: `${where}, targets`, message: 'Only a spell, cast from the casting pools' });
    else if (!isPlainObject(t)) problems.push({ where: `${where}, targets`, message: 'How many, and how many more for each level above' });
    else {
      keys(t, new Set(['count', 'more']), `${where}, targets`, 'a spell\'s targets');
      if (!from1(t.count, LIMITS.targets)) problems.push({ where: `${where}, targets`, message: `From 1 to ${LIMITS.targets}` });
      if (t.more !== undefined && !from1(t.more, LIMITS.targets)) problems.push({ where: `${where}, targets, more`, message: `From 1 to ${LIMITS.targets}, or nothing` });
    }
  }
};

/** Whether an item's HEALING gives temporary health. */
const tempOf = (definition, item) => { const type = item && item.temp === true ? typeOf(definition, item) : null; return !!type && givesTemp(definition, type); };
/** How many levels above its own its PER LEVEL ABOVE comes at: each, unsaid. */
const everyOf = (item) => (item && from1(item.higher_every, LIMITS.every) ? item.higher_every : 1);
/** How many targets a spell has, cast `above` levels over its own; null where it doesn't say. */
const targetsOf = (item, above = 0) => {
  const t = item && isPlainObject(item.targets) ? item.targets : null;
  return t && from1(t.count, LIMITS.targets) ? t.count + (from1(t.more, LIMITS.targets) ? t.more * Math.max(0, above) : 0) : null;
};
/** As it is said: "3 TARGETS". */
const targetsSaid = (n) => (n === null ? null : `${n} TARGET${n === 1 ? '' : 'S'}`);

/** What the sheet is told of them. */
const higherShown = (definition, item) => ({
  ...(tempOf(definition, item) ? { temp: true } : {}), ...(everyOf(item) > 1 ? { higher_every: item.higher_every } : {}), ...(targetsOf(item) === null ? {} : { targets: item.targets }),
});

// A file's cells for them: a column only where the type has what it is about and no column of its own by that name.
const TEMP = 'temporary', EVERY = 'every', TARGETS = 'targets', MORE = 'targets more';
const higherHeads = (definition, type) => {
  const named = new Set(type.columns.map((c) => String(c.label || c.id).trim().toLowerCase()));
  return [...(givesTemp(definition, type) ? [TEMP] : []), ...(hasHigher(type) ? [EVERY] : []), ...(isCast(type) ? [TARGETS, MORE] : [])].filter((h) => !named.has(h));
};
/** Them as a file says them, for its preview and what it reads back. */
const cellsOf = (item) => ({
  [TEMP]: item && item.temp === true ? 'yes' : '', [EVERY]: item && item.higher_every !== undefined ? String(item.higher_every) : '',
  [TARGETS]: item && isPlainObject(item.targets) ? String(item.targets.count) : '', [MORE]: item && isPlainObject(item.targets) && item.targets.more !== undefined ? String(item.targets.more) : '',
});
/** A row's cells read: { to: { head: text } } with '' for one cleared, only those it says; or { problem }. */
const higherFrom = (definition, type, row, clearing, had) => {
  const to = {};
  for (const head of higherHeads(definition, type)) {
    const said = (row.get(head) || '').trim().toLowerCase();
    if (!said) continue;
    if (clearing(said) || (head === TEMP && said === 'no')) { to[head] = ''; continue; }
    if (head === TEMP) { if (said !== 'yes') return { problem: `temporary is yes or no, not ${said}` }; to[head] = 'yes'; continue; }
    const most = head === EVERY ? LIMITS.every : LIMITS.targets;
    if (!/^\d+$/.test(said) || !from1(Number(said), most)) return { problem: `${head} is a number from 1 to ${most}, not ${said}` };
    to[head] = String(Number(said));
  }
  if (to[MORE] && !(to[TARGETS] ?? cellsOf(had)[TARGETS])) return { problem: 'targets more needs targets' };
  return { to };
};
/** Written on an item, what its type no longer has taken off: what changed, for the preview. */
const writeHigher = (definition, item, { to = {} } = {}) => {
  const type = typeOf(definition, item);
  if (type && !givesTemp(definition, type)) delete item.temp;
  if (type && !hasHigher(type)) delete item.higher_every;
  if (type && !isCast(type)) delete item.targets;
  const was = cellsOf(item);
  const now = { ...was, ...to };
  if (!now[TARGETS]) now[MORE] = '';
  if (now[EVERY] === '1') now[EVERY] = '';
  if (now[TEMP]) item.temp = true; else delete item.temp;
  if (now[EVERY]) item.higher_every = Number(now[EVERY]); else delete item.higher_every;
  if (now[TARGETS]) item.targets = { count: Number(now[TARGETS]), ...(now[MORE] ? { more: Number(now[MORE]) } : {}) }; else delete item.targets;
  return Object.keys(was).filter((h) => was[h] !== now[h]).map((part) => ({ part, from: was[part], to: now[part] }));
};

module.exports = { LIMITS, checkHigher, tempOf, everyOf, targetsOf, targetsSaid, higherShown, higherHeads, higherFrom, writeHigher };
