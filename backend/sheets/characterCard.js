// What a character's card in MY_CHARACTERS.EXE says of them (Phase 9; approved mockup docs/mockups/dead-characters.html, 2026-12-22):
// "LEVEL 4 | DWARF | SOLDIER". In a game made in the builder, their level, what they took from the lists that give one (a species, a
// background), and their classes. In a built-in one, the fields its sheet has under the name (frontend sheets/templates, subtitleFields).

const runtime = require('../systemBuilder/runtime');
const { choicesOf, heldOf } = require('../systemBuilder/choices');
const { creatingNow } = require('../systemBuilder/creation');

const FIELDS = { cyberpunk_red: ['role'], cities_without_number: ['background'], shadowrun_6e: ['metatype', 'role'], generic: ['concept'] };
/** The most a card has room for from lists that give one. */
const MOST_ONES = 2;

const said = (v) => String(v ?? '').trim().toUpperCase().slice(0, 40);
const whole = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);
/** A list a character takes one of on their own, as a species or a background is, not a feat, which more can follow. */
const givesOne = (c) => c.levelled !== true && c.again !== true && (c.picks === undefined || c.picks === 1) && (c.picked === undefined || c.picked === 'own');

/** The words under a character's name, each part of them apart; [] for one with none yet. */
const cardWords = (system, data) => {
  const definition = runtime.definitionOf(system);
  if (!definition) return [...(system === 'cities_without_number' && whole(data.level) ? [`LEVEL ${whole(data.level)}`] : []), ...(FIELDS[system] || []).map((f) => said(data[f]))].filter(Boolean);
  const held = heldOf(definition, data).filter((p) => p.active);
  const classes = held.filter((p) => p.list.levelled === true && Number.isInteger(p.level));
  const level = classes.length ? classes.reduce((n, p) => n + p.level, 0) : choicesOf(definition).some((c) => c.levelled === true) ? null : whole(data.level);
  const label = (p) => said(p.option.label || p.option.id);
  return [
    ...(level ? [`LEVEL ${level}`] : []),
    ...held.filter((p) => givesOne(p.list)).slice(0, MOST_ONES).map(label),
    ...(classes.length ? [classes.map(label).join(', ')] : []),
  ].filter(Boolean);
};

/** Whether they are still being made: blank, or stopped partway through NEW_CHARACTER.EXE. */
const beingMade = (system, data) => {
  const definition = runtime.definitionOf(system);
  return !Object.keys(data).length || (!!definition && !!creatingNow(definition, data));
};

module.exports = { cardWords, beingMade };
