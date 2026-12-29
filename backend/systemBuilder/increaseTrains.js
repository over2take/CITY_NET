// An INCREASE that leaves stats out, and one that trains what goes with the stat it raises (approved mockup
// docs/mockups/spells-attacks-rerolls.html, part 6, 2026-12-29):
//
//   increase: { points: 2, most: 1, stats: 'abilities', not: ['charm'] }          // any of ABILITIES but CHARM
//   increase: { points: 1, trains: { group: 'saves', step: 1 } }                  // the save tied to the stat raised is held at that rank, at least
//
// What goes with a stat is each stat of the group whose TIE is it, held as a rank (ranks.js). Pure.

const { rankedStatsOf } = require('./ranks');

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v : []);
const groupsOf = (definition) => list(definition.stats).filter((g) => isPlainObject(g) && typeof g.id === 'string' && Array.isArray(g.stats));
const statsIn = (group) => group.stats.filter((s) => isPlainObject(s) && typeof s.id === 'string');

/** Problems with an increase's BUT NOT, pushed onto `problems`. */
const checkNot = (definition, inc, where, problems) => {
  if (inc.not === undefined) return;
  const at = `${where}, not`;
  const from = new Set(groupsOf(definition).filter((g) => inc.stats === undefined || g.id === inc.stats).flatMap(statsIn).map((s) => s.id));
  if (!Array.isArray(inc.not) || !inc.not.length) problems.push({ where: at, message: 'One or more of the stats it is from, or nothing' });
  else if (new Set(inc.not).size !== inc.not.length) problems.push({ where: at, message: 'A stat named twice' });
  else if (inc.not.some((id) => !from.has(id))) problems.push({ where: at, message: 'Not one of the stats it is from' });
  else if (inc.not.length === from.size) problems.push({ where: at, message: 'Leaves no stat to raise' });
};

/** The stats of a group held as ranks and tied to a stat, each with its ranks. */
const tiedIn = (definition, groupId) => {
  const ranks = new Map(rankedStatsOf(definition).map(({ stat, ranks: r }) => [stat.id, r]));
  return groupsOf(definition).filter((g) => g.id === groupId).flatMap(statsIn).filter((s) => typeof s.tie === 'string' && ranks.has(s.id)).map((s) => ({ id: s.id, tie: s.tie, ranks: ranks.get(s.id) }));
};

/** Problems with its ALSO TRAINS. */
const checkTrains = (definition, inc, where, problems, keys) => {
  if (inc.trains === undefined) return;
  const at = `${where}, trains`;
  if (!isPlainObject(inc.trains)) { problems.push({ where: at, message: 'Must say which stats, and to what rank' }); return; }
  keys(inc.trains, new Set(['group', 'step']), at, 'what it trains');
  const tied = tiedIn(definition, inc.trains.group);
  if (!tied.length) problems.push({ where: `${at}, group`, message: 'A group with stats held as a rank and tied to another stat' });
  else if (!Number.isInteger(inc.trains.step) || inc.trains.step < 1 || inc.trains.step >= Math.max(...tied.map((t) => t.ranks.list.length))) problems.push({ where: `${at}, step`, message: 'One of their ranks, above the lowest' });
};

/** What it trains, or null: { step, by: { stat: [what goes with it] }, group and rank by name }. */
const trainsOf = (definition, inc) => {
  if (!isPlainObject(inc.trains) || !Number.isInteger(inc.trains.step)) return null;
  const tied = tiedIn(definition, inc.trains.group);
  if (!tied.length) return null;
  const by = {};
  for (const t of tied) (by[t.tie] || (by[t.tie] = [])).push(t.id);
  const group = groupsOf(definition).find((g) => g.id === inc.trains.group);
  const rank = tied.map((t) => t.ranks.list[inc.trains.step]).find(Boolean);
  return { step: inc.trains.step, by, group: String(group.label || group.id), rank: rank ? rank.name : '' };
};

module.exports = { checkNot, checkTrains, trainsOf };
