// An NPC's max health as its sheet changes (the user, 2026-12-15): a level raised, Tough picked, Might typed. A player has one sheet and
// one character, whose maximum is set outright (systemBuilder/tokenMax.js); one NPC sheet may be behind several tokens, five
// goblins, each with the health the GM gave it. So every token of the sheet goes up or down by as much as the sheet did, each
// keeping the damage it has taken: 4 of 10, five more, is 9 of 15.
//
// One at 0 is down, and stays down: a level for the rest is no healing. One still up is never brought to 0 by a level taken
// back. Only in the game running, whose health is on the tokens, and only while it has token health on.

const { partOn } = require('../systemBuilder/parts');
const { bonusOf } = require('../systemBuilder/tokenMax');
const { healthBase, healthByLevel } = require('../systemBuilder/healthLevels');

/**
 * What the formula or per level's makes of a sheet; null where the game works neither out. With no class yet, per level's counts each
 * level 1, its least: none of it is health the NPC has, so its first class gives all it gives, 8 for a d8 and not 7.
 */
const baseOf = (definition, data) => {
  const levels = healthByLevel(definition, data);
  return levels && levels.levels.every((l) => l.die === null && !l.set && !l.base) ? 0 : healthBase(definition, data);
};

/**
 * How far a sheet's tokens' maximum moves from `before` to `after`: in one definition, or (a version published) from `was` to it. What the
 * formula or per level's makes of it counts only where both versions work it out: a game that starts to adds nothing to the health
 * the GM gave its NPCs. The picks' and gear's bonus always does. Nothing while either has token health off.
 */
const maxMove = (definition, before, after, was = definition) => {
  if (!partOn(definition, 'token_health') || !partOn(was, 'token_health')) return 0;
  const [from, to] = [baseOf(was, before), baseOf(definition, after)];
  return Math.round((from === null || to === null ? 0 : to - from) + bonusOf(definition, after) - bonusOf(was, before));
};

/** Every NPC token of the sheet moved `by`. cb(moved), whether any was. */
const moveNpcMax = (db, sheetId, by, cb = () => {}) => {
  if (!by) return cb(false);
  // In SQLite every SET reads the row as it was.
  return db.run(`UPDATE locations SET hp_max = MAX(0, COALESCE(hp_max, 0) + ?),
    hp_current = CASE WHEN COALESCE(hp_current, 0) <= 0 AND COALESCE(hp_max, 0) > 0 THEN COALESCE(hp_current, 0)
      ELSE MIN(MAX(1, COALESCE(hp_current, 0) + ?), MAX(0, COALESCE(hp_max, 0) + ?)) END
    WHERE shape IN ('enemy_rhombus', 'friendly_rhombus') AND id IN (SELECT location_id FROM npc_sheet_links WHERE sheet_id = ?)`, [by, by, by, sheetId],
  function moved(err) { if (err) console.error('[npc health] not moved:', err.message); cb(!err && this.changes > 0); });
};

/** The NPC's tokens on the map, for asking which: { id, name, current, max }. */
const tokensOf = (db, sheetId) => new Promise((ok, no) => db.all(
  `SELECT l.id, l.name, l.hp_current, l.hp_max, l.hp_temp, l.conditions, COALESCE(cs.token_color, l.color) AS color FROM npc_sheet_links k JOIN locations l ON l.id = k.location_id
   JOIN character_sheets cs ON cs.id = k.sheet_id WHERE k.sheet_id = ? AND l.shape IN ('enemy_rhombus', 'friendly_rhombus') ORDER BY l.id`, [sheetId], (e, rows) => (e ? no(e) : ok(rows || []))));
/** As the GM is asked: which of them. */
const askOf = (tokens) => tokens.map((t) => ({ id: t.id, name: t.name || 'NPC', current: t.hp_current ?? 0, max: t.hp_max ?? 0 }));

module.exports = { maxMove, moveNpcMax, tokensOf, askOf };
