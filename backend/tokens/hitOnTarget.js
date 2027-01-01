// A hit reaching its target (8b5c; approved mockup docs/mockups/damage-pipeline.html, section 5, answer 4: after the map's
// attack says HIT, the attacker's next DAMAGE roll from a line of gear goes to that target). What the hit comes to on it,
// each part against the target's resistances (systemBuilder/damageTaken.js), and, where APPLY DAMAGE is AUTO, taken off its
// health as the HEALTH folder's DAMAGE would be: one pool through tokens/poolHealth.js, any other model through the
// system's own rule on the sheet behind the token (systemBuilder/health.js). OFF only says it; CONFIRM keeps it waiting on
// the target until someone APPLYs or DISMISSes it (8b6b1, tokens/waitingHits.js). The log's words for the GM and, where an NPC's resistances are not all revealed, for the players; with
// the table's HIT TOTALS ON NPCS: GM ONLY, on unless switched off, players are told only that an NPC was hit (the user,
// 2026-11-25). Armor that takes damage off (systemBuilder/armorTakes.js, 2026-12-29) is the target's own, as it is when the hit is taken: what
// it uses up is written to the sheet with it, and a hit that waited is worked out again on APPLY (hitNow).

const { cryptoRng } = require('../utils/random');
const { parseTokenConditions } = require('./conditions');
const { poolAfter, whole } = require('./poolHealth');
const { mutateSheet } = require('../sheets/mutate');
const { applyDerived } = require('../sheets/templates');
const { applyHealthAction } = require('../systemBuilder/health');
const { resistancesOf } = require('../systemBuilder/choices');
const { worksOutOf, damageRulesOf, APPLY_DAMAGE_SETTING, WORK_OUT_SETTING, HIT_TOTALS_SETTING } = require('../systemBuilder/damageTypes');
const { REVEALED_KEY, REVEAL_ARMOR, revealedIn } = require('../systemBuilder/resistances');
const { revealedOnly } = require('../systemBuilder/resistancesShown');
const { guardOf, spentOn } = require('../systemBuilder/armorTakes');
const { damageTaken, takenWords, seenBy, NOT_APPLIED } = require('../systemBuilder/damageTaken');
const { HIDDEN } = require('../systemBuilder/tableRolls');
const { keepHit, rowWords, WAITING } = require('./waitingHits');
const { halved, SAVED_HALF, SAVED } = require('./sendTo');
const { noticeHealth } = require('./dyingTable');

/** How long a HIT waits for its damage (the mockup: "a minute without one, and it waits no more"). */
const HIT_WAITS_MS = 60_000;

/** The GM's note where players were told less, as a roll's hidden target's (tableRolls.js HIDDEN, 6c4h). */
const TOLD_LESS = HIDDEN.replace(/^ · /, '');

/** The table's APPLY DAMAGE, WORK OUT RESISTANCES and HIT TOTALS ON NPCS, as { key: value }. */
const tableSettings = (db, cb) => db.all('SELECT key, value FROM global_settings WHERE key IN (?, ?, ?)', [APPLY_DAMAGE_SETTING, WORK_OUT_SETTING, HIT_TOTALS_SETTING],
  (e, rows) => cb(Object.fromEntries((e ? [] : rows || []).map((r) => [r.key, r.value]))));

/**
 * The token a hit is on and the sheet behind it: a player's own in the game being played, or an NPC's by its link. Calls
 * back { row, player, sheet }, or null where the token is gone.
 */
const targetOf = (db, targetId, system, cb) => {
  db.get('SELECT id, name, shape, owner, controllers, hp_current, hp_max, hp_temp, conditions FROM locations WHERE id = ?', [targetId], (err, row) => {
    if (err || !row) return cb(null);
    const player = row.shape === 'rhombus' && !!row.owner;
    const done = (e, s) => cb({ row, player, sheet: e ? null : s || null });
    if (player) return db.get('SELECT id, data FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0', [row.owner, system], done);
    db.get(`SELECT cs.id, cs.data FROM npc_sheet_links l JOIN character_sheets cs ON cs.id = l.sheet_id WHERE l.location_id = ? AND cs.system = ?`,
      [row.id, system], done);
  });
};

/**
 * `amount` taken off a token as the HEALTH folder's DAMAGE takes it: one pool through tokens/poolHealth.js (every copy of a
 * player's token), any other model through the system's own rule on the sheet as it is when written. Calls back
 * { ok: true, owner } (`owner` a player whose token changed) or { ok: false, error }. AUTO's hit and APPLY alike (8b6b1). `kind`
 * 'heal' gives it back as HEAL does instead (a death save's natural, 8c1b2).
 */
const takeOff = (db, { system, health, target: { row, player, sheet }, amount, kind = 'damage' }, cb) => {
  const writeToken = (t) => {
    const [sql, params] = player
      ? ['UPDATE locations SET hp_current = ?, hp_max = ?, hp_temp = ? WHERE shape = "rhombus" AND owner = ?', [t.current, t.max, t.temp, row.owner]]
      : ['UPDATE locations SET hp_current = ?, hp_max = ?, hp_temp = ? WHERE id = ?', [t.current, t.max, t.temp, row.id]];
    db.run(sql, params, (e) => {
      // Down, or hurt while down, under the game's dying rule (8c1b1).
      if (!e) noticeHealth(db, { locationId: row.id, hurt: kind === 'damage' && amount > 0 });
      cb(e ? { ok: false, error: 'Could not be saved' } : { ok: true, owner: player ? row.owner : null });
    });
  };
  const token = { current: row.hp_current, max: row.hp_max, temp: row.hp_temp };
  // Temporary health (2026-12-28) is the token's own whatever the model: the higher of the two, never added.
  if (kind === 'temp') return writeToken({ ...poolAfter(token, 'heal', 0), temp: Math.max(whole(token.temp), amount) });
  if (!health || health.model === 'pool') return writeToken(poolAfter(token, kind, amount));
  // Nothing got through: no other model takes a hit of none, and there is nothing to change.
  if (kind === 'damage' && amount <= 0) return cb({ ok: true, owner: player ? row.owner : null });
  // Another model: its rule on the sheet as it is when written, as the HEALTH folder's DAMAGE.
  const act = { kind, amount };
  if (!sheet) {
    const result = applyHealthAction(health, { current: token.current, max: token.max, temp: token.temp }, {}, act);
    if (!result.ok) return cb({ ok: false, error: result.error });
    if (Object.keys(result.sheetPatch).length) return cb({ ok: false, error: 'This token has no sheet to keep that on' });
    return writeToken(result.token);
  }
  let result = null;
  mutateSheet(db, sheet.id, (d) => {
    result = applyHealthAction(health, token, d, act);
    if (!result.ok) return undefined;
    const next = { ...d, ...result.sheetPatch };
    applyDerived(system, next);
    return next;
  }, (e) => {
    if (e || !result) return cb({ ok: false, error: 'Could not read the sheet' });
    if (!result.ok) return cb({ ok: false, error: result.error });
    writeToken(result.token);
  });
};

/** What a hit used up of its target's armor, written to its sheet as it is then. cb() always: the hit itself is taken by now. */
const useUp = (db, { system, definition, sheet, spend }, cb) => {
  if (!sheet || !spend || !spend.length) return cb();
  mutateSheet(db, sheet.id, (d) => {
    const next = spentOn(definition, d, spend);
    applyDerived(system, next);
    return next;
  }, (e) => { if (e) console.error('[hits] armor not worn down:', e.message); cb(); });
};

/**
 * A hit worked out on its target: `parts` as rolled, `worked` the target's resistances, `data` its sheet, `counts` and `critical` the
 * weapon's against its armor, `rolls` what its armor rolled for this hit already, `rng` for the rest. { taken, of, seen, knownArmor, rolls,
 * guarded, say, through }: `say` its words, the GM's and the players', `through` the same hit with other parts.
 */
const workHit = ({ definition, name, player, data, parts, half = false, worked, workOut, gmOnly, counts = null, critical = false, rolls = {}, rng = null }) => {
  const guard = guardOf(definition, data, { counts, critical, rolls, rng });
  const through = (list) => damageTaken(list, worked, { worksOut: worksOutOf(definition), workOut }, guard);
  // SEND TO's HALF (8b7a, answer 2 A): each part halved before its resistances, said against the roll's whole total.
  const taken = through(half ? halved(parts) : parts);
  const of = half ? damageTaken(parts, null, { worksOut: {}, workOut: false }).rolled : taken.rolled;
  // The players' words: an NPC's resistances and armor only as revealed, and nothing of what it took where the table keeps that
  // to the GM (on unless the table switched it off); a player's character's all.
  const revealed = revealedIn(data[REVEALED_KEY]);
  const knownArmor = player || (!gmOnly && revealed.includes(REVEAL_ARMOR));
  const seen = gmOnly ? { taken: seenBy(taken, {}).taken, total: false } : seenBy(taken, player ? null : revealedOnly(worked, revealed), knownArmor);
  // The GM's line says when players were told less, as a roll's hidden target does (6c4h).
  // What it took last, in either; the GM's notes it was told less before that.
  const lead = half ? [SAVED_HALF] : [];
  const theirLead = half ? [seen.total ? SAVED_HALF : SAVED] : [];
  const say = (verb, notes = []) => {
    const words = takenWords(name, taken, { verb, notes, lead, of });
    const players = takenWords(name, seen.taken, { verb, total: seen.total, notes, lead: theirLead, of });
    return players === words ? { words } : { words: takenWords(name, taken, { verb, notes: [...notes, TOLD_LESS], lead, of }), players };
  };
  return { taken, of, seen, knownArmor, lead, rolls: guard ? guard.rolls : {}, guarded: !!guard, say, through };
};

const dataOf = (sheet) => { try { return sheet ? JSON.parse(sheet.data || '{}') : {}; } catch { return {}; } };

/**
 * A hit that waited, as its target's armor is now (2026-12-29): what it takes, its words, and `uses`, what each way of taking it uses up,
 * { full, half } of { spend, used }. One that met no armor when it was made is as it was kept. `rng` rolls the DICE of armor put on since.
 */
const hitNow = (definition, target, hit, rng = null) => {
  let kept = null;
  try { kept = hit.armor ? JSON.parse(hit.armor) : null; } catch { kept = null; }
  if (!kept || !definition) return hit;
  const now = workHit({ ...kept, definition, name: hit.target_name, player: target.player, data: dataOf(target.sheet), rng });
  const said = now.say('WOULD TAKE', [WAITING]);
  const saved = typeof hit.save === 'string' ? now.through(halved(kept.parts)) : null;
  const uses = (taken) => ({ spend: taken.spend || [], used: taken.armor ? [...taken.armor.soaks, ...taken.armor.wears] : [] });
  return {
    ...hit, taken: now.taken.taken, words: rowWords(hit.target_name, said.words), players: said.players ? rowWords(hit.target_name, said.players) : null,
    totals_hidden: now.seen.total ? 0 : 1, ...(saved ? { half_taken: saved.taken } : {}),
    knownArmor: now.knownArmor, uses: { full: uses(now.taken), ...(saved ? { half: uses(saved) } : {}) },
  };
};

/**
 * `made` a DAMAGE roll (gearRolls.js rollGear), `targetId` the token the HIT was on, `from` who made it ({ name, what, user }:
 * "KES", "Flame Tongue", their account). Calls back { targetName, applied, waiting?, words, players?, owner? }: `words` the
 * GM's, `players` the players' only where they are told less, `owner` a player whose token changed, `waiting` a hit kept
 * under CONFIRM (8b6b1). Nothing (null) where the target is gone. SEND TO (8b7a): `half` a target that saved, each part
 * halved before its resistances; `dry` only what it would take ({ targetName, taken, rolled, words }), kept and taken nowhere.
 * `made.armor` how armor counts against the weapon, `critical` whether the hit was one, for armor that wears down on it.
 * `save` (9d6c3a; approved mockup save-spell-target, answer 1 A): a SAVE's words, the hit kept for the GM's ALL / HALF / NONE even
 * where damage is applied at once, as only the table knows whether the target saved; with what HALF would take.
 */
const hitOnTarget = (db, { system, definition, health, targetId, made, from = {}, half = false, dry = false, save = null, critical = false, rng = cryptoRng }, cb) => {
  targetOf(db, targetId, system, (target) => {
    if (!target) return cb(null);
    const { row, player, sheet } = target;
    tableSettings(db, (settings) => {
      const data = dataOf(sheet);
      const conditionIds = parseTokenConditions(row.conditions).map((c) => c.id);
      const worked = resistancesOf(definition, data, conditionIds);
      const rules = damageRulesOf(definition, settings);
      const saving = typeof save === 'string' && save.trim() !== '';
      // Applied at once elsewhere, a SAVE's waits; a game that applies nothing still applies nothing.
      const apply = saving && rules.apply === 'auto' ? 'confirm' : rules.apply;
      const rolledParts = Array.isArray(made.parts) && made.parts.length ? made.parts : [{ value: made.value }];
      // A player's token by its character, the sheet's name (the user, 2026-11-30: "use the character name not the player for
      // the damage"), so SEND TO's list and the log say SAM, never the account; an NPC's by its token.
      const named = player && typeof data.name === 'string' ? data.name.trim() : '';
      const name = named || row.name || 'THE TARGET';
      const hit = {
        parts: rolledParts, half, worked, workOut: rules.workOut, gmOnly: !player && settings[HIT_TOTALS_SETTING] !== '0',
        // SEND TO's kept on each part (sendTo.js).
        counts: made.armor || rolledParts.map((p) => p.armor).find(Boolean) || null,
        // One its own dice made a critical (diceCriticals.js) is one to armor too.
        critical: critical || rolledParts.some((p) => p.critical),
      };
      // DICE that only a real hit rolls: SEND TO's picker says them unrolled.
      const { taken, of, seen, lead, rolls, guarded, say, through } = workHit({ ...hit, definition, name, player, data, rng: dry ? null : rng });
      // SEND TO's picker (8b7a): what it would take, kept and taken nowhere, in the GM's words (no note of the players').
      if (dry) return cb({ targetName: name, applied: false, taken: taken.taken, rolled: of, words: takenWords(name, taken, { verb: 'WOULD TAKE', lead, of }) });
      // CONFIRM (8b6b1; answer 1 A): kept on the target, worked out now, until someone APPLYs or DISMISSes it.
      if (apply === 'confirm') {
        const said = say('WOULD TAKE', [WAITING]);
        // A SAVE's: what a made save leaves, each part halved before its resistances, as SEND TO's HALF.
        const halfTaken = saving ? through(halved(rolledParts)).taken : null;
        return keepHit(db, {
          location_id: row.id, system, target_name: name, taken: taken.taken, rolled: of,
          from_name: String(from.name || 'SOMEONE'), what: String(from.what || 'DAMAGE'),
          words: rowWords(name, said.words), players: said.players ? rowWords(name, said.players) : null,
          totals_hidden: seen.total ? 0 : 1, by_user: from.user || null,
          ...(saving ? { save: save.trim(), half_taken: halfTaken } : {}),
          // How it was worked out, to do it again on APPLY: a hit before it may use the armor up first.
          ...(guarded ? { armor: JSON.stringify({ ...hit, rolls }) } : {}),
        }, (e, hitId) => cb(e
          ? { targetName: name, applied: false, ...say('WOULD TAKE', [NOT_APPLIED.confirm]) }
          // Its id, for the tray's line to name it (8w1).
          : { targetName: name, applied: false, waiting: true, hitId, ...said }));
      }
      if (apply !== 'auto') return cb({ targetName: name, applied: false, ...say('WOULD TAKE', [NOT_APPLIED[apply]]) });
      takeOff(db, { system, health, target, amount: taken.taken }, (done) => useUp(db, { system, definition, sheet, spend: done.ok ? taken.spend : null }, () => cb(done.ok
        ? { targetName: name, applied: true, ...say('TAKES'), ...(done.owner ? { owner: done.owner } : {}) }
        : { targetName: name, applied: false, ...say('WOULD TAKE', [done.error === 'Could not be saved' ? 'NOT APPLIED: COULD NOT BE SAVED' : `NOT APPLIED: ${String(done.error).toUpperCase()}`]) })));
    });
  });
};

module.exports = { hitOnTarget, hitNow, useUp, targetOf, takeOff, HIT_WAITS_MS };
