// Picking on the sheet, over the socket (7a3a): `choicesAction` with { kind, list, option, level, from }
// or { kind: 'use', feature, spent }, { kind: 'pool', feature, level, spent } (9d1b) or { kind: 'recovery', pool, spent } (R2a), for the caller's own character; the GM may name another
// player's with `username`. What may be done, and by whom, is systemBuilder/picking.js's; this stores
// it through the sheet queue (sheets/mutate.js), works the numbers out again, and tells every screen
// the sheet changed, as a field edit does. A refusal goes back to the one who asked, in words. A
// feature changing the token's maximum moves the token too (systemBuilder/tokenMax.js, 7a5a3).
//
// { kind: 'gauge', gauge, way: 'more' | 'less', amount } (2026-12-23) is − or + on stress, sanity and the like (systemBuilder/gauges.js),
// by a number or dice, a line for its player and the GM alone; its points are sheets/gaugePoints.js's.
//
// { kind: 'roll', list, from } (7a5b2) is ROLL FOR IT: rolled on the secure dice inside the sheet's
// write queue, kept on the sheet, and a dice-log line for everyone, the tray throwing it as any roll.
//
// `restTake` with { rest } (R3a) takes one of the game's rests on the caller's own character, from
// their sheet: in a system whose rests are finished on each sheet; the GM may on anyone's, always.
//
// `creationAction` with { kind: 'open' | 'at' | 'finish', step } (7c2) moves a character through the
// guided new character, with { kind: 'place', step, stat, value } (7c3b) puts a number on a stat, and
// with { kind: 'roll', step } (7c3c) rolls a step's stats on the secure dice, inside the sheet's write
// queue, written to the log and thrown in the tray as ROLL FOR IT is (systemBuilder/creation.js). A stat
// can move the token's maximum, so it follows, as a pick's does. FINISH gives out their kits (7c4b) in the
// same write, so they land once, with the game's catalogues loaded first (sheets/kitGiving.js), and pays in
// their starting money (7c4d) once that write has stood, as it comes only from there. What the options they
// hold give (7c4e) comes the same way, and { kind: 'giftRoll', option, id } rolls an option's money.
// The GM's START OVER (7c5) takes back what FINISH gave the same way round: items in the write, money
// after it, stopping at 0 as it may be spent. Clearing the name, it renames their token too.
//
// `itemAction` with { kind: 'wear' | 'takeOff' | 'attune' | 'end' | 'install' | 'uninstall', item }, (9d6d3a) { kind: 'useMaterials', item, on }, or the GM's { kind: 'slots', slot, count } (7e3):
// wearing and attuning an item on the sheet, checked by systemBuilder/items.js; a worn item's bonus on the token's maximum
// moves the token, as a pick's does.
//
// `spendAction` with { kind: 'buy', buy, target } or the GM's { kind: 'undo' | 'approve' | 'decline', entry } (7f2a2): XP
// spent from the system's price list, kept in the sheet's ledger, checked by systemBuilder/spendXp.js; a stat bought can move
// the token's maximum, as a pick's does.
//
// `improveAction` with { kind: 'mark', stat, on } (7f3a1): IMPROVE BY USE's mark on a stat ticked or cleared by hand, the
// player's own or the GM's for the player they name.
//
// `countAction` with { kind: 'spend' | 'reload', line, column, from? } (8a4a): a gear line's COUNT spent one by its button, or
// filled by RELOAD from a carried line (systemBuilder/gearCounts.js); answered by ack alone, which lists the lines to ask
// between or says why not, said on the line that asked.
//
// `castFromPool` with { item, feature, level } (9d3a3, systemBuilder/casting.js): a spell cast, its pool paid, a line in the log
// ("Wren cast MAGIC MISSILE · SPELL SLOTS at 1st level"); its damage is rolled after as any gear line's is. Answered (9d6a2)
// { ok, above }: how many levels above its own it was cast, for that roll's PER LEVEL ABOVE dice.
// `recoverySpend` with { pool, count } (R2a) spends recovery dice with a roll (sheets/recover.js).
// In a system leaving spending to the GM, a player spends or ticks them off only while the GM has
// spending open (recovery.js maySpend); the GM always may.

const { stoppedBy } = require('../systemBuilder/thisTurn');
const { conditionsOnCharacter } = require('../tokens/thisTurn');
const crypto = require('crypto');
const { pickAction, rollLine } = require('../systemBuilder/picking');
const { withThrow, boardOf } = require('../utils/diceThrow');
const { syncTokenMax } = require('../systemBuilder/tokenMax');
const { maySpend, restingOf, OPEN_SETTING } = require('../systemBuilder/recovery');
const { creationAction, statRollLine } = require('../systemBuilder/creation');
const { levelAction, healthRollLine } = require('../systemBuilder/levelUp');
const { itemAction } = require('../systemBuilder/items');
const { castAction, castLine, castLineGm } = require('../systemBuilder/casting');
const { emitRoll } = require('../utils/rollSeen');
const { spendAction } = require('../systemBuilder/spendXp');
const { improveAction } = require('../systemBuilder/improveByUse');
const { valueOn, poolsOf } = require('../systemBuilder/choices');
const { healLine } = require('../systemBuilder/featureHealing');
const { useLine } = require('../systemBuilder/featureCost');
const { gearHeard } = require('../systemBuilder/sheetRoll');
const { keptToSend, keepHealing, healingShown, sendHealing } = require('../tokens/healing');
const { ownToken, putOnThemselves, tellPutOn } = require('../tokens/putOn');
const { spendCount, reloadCount } = require('../systemBuilder/gearCounts');
const { kitPatch, kitTakenBack } = require('../sheets/kitGiving');
const identity = require('../sheets/identity');
const { takeRest, takeNpcRest } = require('../sheets/rests');
const { maxMove, moveNpcMax } = require('../sheets/npcHealth');
const customSystems = require('../systemBuilder/runtime');
const { wornBySheet, NOTHING } = require('../sheets/npcConditions');
const { numbersIn, readsHealth } = require('../sheets/tokenNumbers');
const sheetTemplates = require('../sheets/templates');
const { mutateSheet, mutateSheetForUser } = require('../sheets/mutate');
const { spendRecovery } = require('../sheets/recover');
const { gaugesOf, changeLine } = require('../systemBuilder/gauges');
const { settleChange } = require('../sheets/gaugePoints');
const { sayPrivately } = require('../utils/privateLines');
const tokenAccess = require('../tokens/tokenAccess');

const KINDS = new Set(['pick', 'drop', 'clear', 'level', 'use', 'useFeature', 'heal', 'pool', 'recovery', 'roll', 'learn', 'unlearn', 'turn', 'turnUse', 'gauge']);
const COUNT_KINDS = new Set(['spend', 'reload']);
/**
 * What a player may do on an NPC the GM gave them (the user, 2026-12-15): use it, as their own and by a player's rules, never change
 * it. Its features' uses and its casting pools ticked; its gear worn, attuned and prepared. FIRE, RELOAD and CAST are all use.
 */
const USED_CHOICES = new Set(['use', 'useFeature', 'heal', 'pool', 'turn', 'turnUse', 'gauge']);
const USED_ITEMS = new Set(['wear', 'takeOff', 'attune', 'end', 'useMaterials']);
const LOG_COLOR = '#00ff00';
const cryptoRng = () => crypto.randomInt(0, 2 ** 32) / 2 ** 32;
/** The most recovery dice one spend rolls from a pool. */
const MOST_SPENT = 100;
const CLOSED = 'The GM hasn\'t opened spending recovery dice';
/** The tokens an NPC's rest names, as whole numbers; null where none are. */
const tokenIds = (at) => (Array.isArray(at) ? at.filter(Number.isInteger).slice(0, 100) : null);
const REST_AT_CALL = 'In this game, rests are taken when the GM calls them';

/** Whether the GM has spending recovery dice open. */
const spendingOpen = (db, cb) => db.get('SELECT value FROM global_settings WHERE key = ?', [OPEN_SETTING], (err, row) => cb(!err && !!row && row.value === '1'));

/** Registered once per connection by sockets/index.js, with what it already knows of the caller. */
const registerChoicesHandlers = (socket, { io, db, userSockets, isAdminSocket, getGameSystem, getShopSystem, withMoney, sendBankUpdate, connections = new Map(), isGmSocket = () => false, sayDone = () => {}, rng = cryptoRng }) => {
  /** The color a character's lines in the log have: their token's, an NPC's its own or that of the first it is linked to. */
  const tokenColor = ({ username, npc }, cb) => {
    const [sql, args] = npc
      ? ['SELECT COALESCE(cs.token_color, loc.color) AS color FROM npc_sheet_links l JOIN locations loc ON loc.id = l.location_id JOIN character_sheets cs ON cs.id = l.sheet_id WHERE l.sheet_id = ? ORDER BY loc.id LIMIT 1', [npc.id]]
      : ["SELECT color FROM locations WHERE shape = 'rhombus' AND owner = ? ORDER BY id LIMIT 1", [username]];
    db.get(sql, args, (e, token) => cb((token && typeof token.color === 'string' && token.color) || LOG_COLOR));
  };
  /**
   * The sheet acted on, read, changed and written with nothing between: the player's, or the NPC's (2026-12-15). An NPC's tokens' max
   * health then moves by what the change made of it (sheets/npcHealth.js), kept on `who` for sheetChanged to tell. It is changed as its
   * token's conditions leave it, and written without them (sheets/npcConditions.js). What reads hit points reads the token's, a player's too
   * (sheets/tokenNumbers.js).
   */
  const changeSheet = (who, change, cb) => {
    const { username, system, npc, definition } = who;
    if (!npc) {
      const write = (worn) => mutateSheetForUser(db, { username, system }, (data) => {
        const done = change(worn.wear(data));
        return done ? worn.bare(done) : done;
      }, cb);
      if (!readsHealth(definition, sheetTemplates.getLinkedFields(system))) return write(NOTHING);
      return db.get("SELECT hp_current, hp_max, hp_temp, melee_ac, ranged_ac FROM locations WHERE shape = 'rhombus' AND owner = ? ORDER BY (battle_map_id IS NULL) DESC, id LIMIT 1", [username],
        (e, token) => write(numbersIn(customSystems, system, (!e && token) || null)));
    }
    let by = 0;
    return mutateSheet(db, npc.id, (data) => {
      const was = JSON.parse(JSON.stringify(data));
      const { worn = NOTHING } = npc;
      const done = change(worn.wear(data));
      const next = done ? worn.bare(done) : done;
      if (next) by = maxMove(definition, was, next);
      return next;
    }, (err, stored) => (err || !stored ? cb(err, stored) : moveNpcMax(db, npc.id, by, (moved) => { who.moved = moved; cb(err, stored); })));
  };
  /** Told once it is written: the player's token brought in step (7a5a3), and whoever has the sheet open. */
  const sheetChanged = ({ username, system, npc, moved: tokens }) => {
    if (npc) {
      if (tokens) io.emit('dataUpdated', { isRhombusOnly: true });
      return io.emit('sheetUpdated', { npc_id: npc.id, system });
    }
    return syncTokenMax(db, system, username, (moved) => {
      if (moved) io.emit('dataUpdated', { isRhombusOnly: true });
      io.emit('sheetUpdated', { username, system });
    });
  };
  /** A roll on the sheet said to everyone (7a5b2): a dice-log line, and the roll thrown in the tray. An NPC's (2026-12-15) is the GM's in the log, by the NPC's name. */
  const announceRoll = (username, stored, rolled, lineOf, board, npc = null) => {
    const who = (stored && typeof stored.name === 'string' && stored.name.trim()) || (npc ? npc.label : username);
    const line = lineOf(who, rolled);
    // Dice of one size, or a reroll's of several (7d5c).
    const results = rolled.results || { [rolled.sides]: rolled.rolls };
    tokenColor({ username, npc }, (color) => {
      db.run('INSERT INTO dice_rolls (username, total, results, color, historyString) VALUES (?, ?, ?, ?, ?)', [username, rolled.total, JSON.stringify(results), color, line], (err) => {
        if (err) console.error('[choices] roll not logged:', err.message);
      });
      io.emit('diceRollBroadcast', withThrow({
        userName: who, account: username, results, modifiers: [], color, total: rolled.total, historyString: line,
        board: boardOf(board),
      }));
    });
  };
  /** A kept healing given to the one who rolled it, on their own token: what sendHealing answers, its lines said by the asker; null where they have none. */
  const healThemselves = async (who, kept, locationId) => {
    const info = userSockets.get(socket.id);
    const token = await ownToken(db, { username: who.username, npc: who.npc, locationId });
    if (!token) return null;
    const done = await sendHealing(db, { system: who.system, health: customSystems.health(who.system), offered: customSystems.conditionsIn(who.system), rollId: kept.roll_id, targets: [{ locationId: token.id }], gm: true, user: info.userName });
    if (!done.ok) return null;
    for (const h of done.healed) if (h.owner) io.emit('sheetUpdated', { username: h.owner });
    // Every map told, too.
    await tellPutOn(db, { io, runtime: customSystems }, done.healed.filter((h) => h.putOn && h.owner).map((h) => h.owner), done.healed.filter((h) => h.putOn && !h.owner).map((h) => h.token));
    return done;
  };
  /**
   * A feature's healing (2026-12-15) said to everyone, its dice thrown, and kept for the one who pressed HEAL, or the GM, to send to who
   * it heals, as a spell's is (tokens/healing.js). One that heals THEMSELVES (2026-12-28) goes to their own token at once, and only waits to be
   * sent where they have none.
   */
  const announceHealing = (who, stored, made, locationId) => {
    const info = userSockets.get(socket.id);
    const name = (stored && typeof stored.name === 'string' && stored.name.trim()) || (who.npc ? who.npc.label : identity.displayName(who.username));
    const heard = gearHeard({ ...made, history: healLine(name, made) });
    tokenColor(who, (color) => {
      db.run('INSERT INTO dice_rolls (username, total, results, color, historyString) VALUES (?, ?, ?, ?, ?)', [info.userName, made.value, JSON.stringify(heard.results), color, heard.historyString], function logged(err) {
        if (err) console.error('[choices] healing not logged:', err.message);
        const said = withThrow({ userName: name, account: info.userName, color, ...heard, ...(made.points ? { quiet: true } : {}) });
        const tell = (data) => emitRoll(io, connections, isGmSocket, data, (s) => (userSockets.get(s.id) || {}).userName ?? null);
        const healing = err ? null : keptToSend(made, customSystems.health(who.system));
        if (!healing) return tell(said);
        const kept = { roll_id: this.lastID, system: who.system, ...healing, from_name: name, by_user: info.userName };
        return keepHealing(db, kept).then(async () => {
          const done = made.heals === 'self' ? await healThemselves(who, kept, locationId).catch((e) => { console.error('[choices] healing not given:', e.message); return null; }) : null;
          tell({ ...said, healing: { user: info.userName, heal: done ? done.shown : healingShown(kept) } });
          for (const h of done ? done.healed : []) sayDone(info, { words: h.words, players: h.players || null });
        }, () => tell(said));
      });
    });
  };
  /**
   * The caller, the character they act on, and the running system's definition, or a refusal sent:
   * `none` in words when the game is a built-in one. With `npcs`, the GM may name an NPC's sheet (`npc_id`, 2026-12-15: "NPC
   * sheets shouldn't be much different from a player's"), given as `npc` { id, label }; an action without it never takes one, so
   * it can't fall on the GM's own sheet instead. `used(payload)` says whether a player the GM gave the NPC to may do it too: one
   * of the tokens its sheet is on must be theirs to control (tokens/tokenAccess.js), so never an enemy.
   */
  const withCaller = (payload, refused, go, none = 'This game has no choices to pick from', { npcs = false, used = () => false } = {}) => {
    const info = userSockets.get(socket.id);
    if (!info || !info.userName) return;
    const refuse = (error) => socket.emit(refused, { error });
    const gm = isAdminSocket(socket);
    // A player acts on their own character only; the GM on any player's they name.
    const username = gm && typeof payload.username === 'string' && payload.username ? payload.username : info.userName;
    getGameSystem((err, system) => {
      if (err) return;
      const definition = customSystems.definitionOf(system);
      if (!definition) return refuse(none);
      if (payload.npc_id === undefined || payload.npc_id === null) return go({ gm, username, system, definition, refuse, npc: null });
      if (!gm && !used(payload)) return refuse('Only the GM changes an NPC\'s sheet');
      if (!npcs) return refuse('NPCs don\'t do that yet');
      return db.get('SELECT id, npc_label FROM character_sheets WHERE id = ? AND is_npc = 1 AND system = ?', [payload.npc_id, system], (e, row) => {
        if (e || !row) return refuse('No such NPC in this game');
        const act = () => wornBySheet(db, { runtime: customSystems, system, sheetId: row.id, locationId: payload.location_id })
          .then((worn) => go({ gm, username: info.userName, system, definition, refuse, npc: { id: row.id, label: row.npc_label || 'An NPC', worn } }));
        if (gm) return act();
        return db.all('SELECT loc.shape, loc.owner, loc.controllers FROM npc_sheet_links l JOIN locations loc ON loc.id = l.location_id WHERE l.sheet_id = ?', [row.id],
          (e2, tokens) => (!e2 && tokens.some((t) => tokenAccess.controls(t, info.userName)) ? act() : refuse('The GM hasn\'t given you this NPC')));
      });
    });
  };
  /** A line in the log with nothing rolled, `lineOf` given the character's name; `made`, a feature used whose condition is sent to who they pick from it. */
  const sayLine = (who, stored, lineOf, made = null) => {
    const info = userSockets.get(socket.id);
    const name = (stored && typeof stored.name === 'string' && stored.name.trim()) || (who.npc ? who.npc.label : identity.displayName(who.username));
    const line = lineOf(name);
    tokenColor(who, (color) => {
      db.run('INSERT INTO dice_rolls (username, total, results, color, historyString) VALUES (?, ?, ?, ?, ?)', [who.username, 0, '{}', color, line], function logged(err) {
        if (err) console.error('[choices] use not logged:', err.message);
        const said = withThrow({ userName: name, account: who.username, results: {}, modifiers: [], color, total: 0, historyString: line, quiet: true });
        const tell = (data) => emitRoll(io, connections, isGmSocket, data, (s) => (userSockets.get(s.id) || {}).userName ?? null);
        const sends = err || !made ? null : keptToSend(made, null);
        if (!sends || !info) return tell(said);
        const kept = { roll_id: this.lastID, system: who.system, ...sends, from_name: name, by_user: info.userName };
        return keepHealing(db, kept).then(() => tell({ ...said, healing: { user: info.userName, heal: healingShown(kept) } }), () => tell(said));
      });
    });
  };
  /** A thing used while its kind is stopped (2026-12-17): "WREN used CUTLASS · while STUNNED". */
  const sayStopped = (who, stored, held) => sayLine(who, stored, (name) => `${name} used ${held.thing} · while ${held.stoppedBy}`);
  /** − or + on stress, sanity and the like (2026-12-23): said to the character's player and the GM, dice and all, then what it does at once. */
  const sayGauged = (who, before, stored, gauged) => {
    const name = (typeof stored.name === 'string' && stored.name.trim()) || (who.npc ? who.npc.label : identity.displayName(who.username));
    const results = {};
    for (const d of gauged.dice) results[d.sides] = [...(results[d.sides] || []), ...d.rolls];
    sayPrivately([{
      line: changeLine(name, gauged), userName: name, ...(who.npc ? { seenBy: '' } : { seenBy: who.username, account: who.username }),
      ...(gauged.dice.length ? { results, total: gauged.total } : {}),
    }]);
    const id = who.npc ? Promise.resolve(who.npc.id)
      : new Promise((ok) => db.get('SELECT id FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0', [who.username, who.system], (e, row) => ok(row ? row.id : null)));
    id.then((sheetId) => { if (sheetId) settleChange(db, { io, runtime: customSystems, sheetId, before, after: stored }); });
  };
  /** Goes on only while the caller may spend recovery dice. */
  const whileSpending = (definition, gm, refuse, go) => spendingOpen(db, (open) => (maySpend(definition, { gm, open }) ? go() : refuse(CLOSED)));

  socket.on('choicesAction', (payload) => {
    if (!payload || typeof payload !== 'object' || !KINDS.has(payload.kind)) return;
    withCaller(payload, 'choicesRefused', (who) => {
      const { gm, username, definition, system, refuse, npc } = who;
      const act = (stopped = new Map()) => {
        let error = null;
        let rolled = null;
        let healed = null;
        let used = null;
        let held = null;
        let gauged = null;
        let before = null;
        changeSheet(who, (data) => {
          if (payload.kind === 'gauge') before = { ...data };
          const done = pickAction(definition, data, payload, { gm, rng, stopped });
          held = done.stoppedBy ? done : null;
          if (!done.ok) { error = done.error; return undefined; }
          rolled = done.rolled || null;
          healed = done.healed || null;
          used = done.used || null;
          gauged = done.gauged || null;
          sheetTemplates.applyDerived(system, done.data);
          return done.data;
        }, (err2, stored) => {
          if (error) return refuse(error);
          if (err2) return refuse('That character has no sheet yet');
          if (!stored) return undefined;
          if (rolled) announceRoll(username, stored, rolled, rollLine, String(rolled.list.one || rolled.list.id).toUpperCase(), npc);
          // What it PUTS ON themselves (2026-12-28) goes on first, for its line to say.
          const made = healed || used;
          if (made) {
            const putting = made.putsOn && !made.putsOn.picked
              ? putOnThemselves(db, { io, runtime: customSystems, system, who: { username, npc, locationId: payload.location_id } }, made.putsOn) : Promise.resolve(null);
            putting.catch((e) => { console.error('[choices] condition not put on:', e.message); return null; }).then((on) => {
              if (healed) announceHealing(who, stored, { ...healed, on }, payload.location_id);
              else sayLine(who, stored, (name) => useLine(name, { ...used, on }), used);
            });
          }
          if (gauged) sayGauged(who, before, stored, gauged);
          // Used while stopped (2026-12-17; approved mockup actions-tab, Q14 A): said, once a thing, for the GM to rule on.
          if (held) sayStopped(who, stored, held);
          return sheetChanged(who);
        });
      };
      if (payload.kind === 'gauge' && npc && !gaugesOf(definition).some((g) => g.id === payload.gauge && g.npcs)) return refuse('NPCs don\'t have that in this game');
      if (payload.kind === 'turnUse') {
        return conditionsOnCharacter(db, npc ? { npcSheetId: npc.id, locationId: payload.location_id } : { username }).then((on) => act(stoppedBy(definition, on)), () => act());
      }
      return payload.kind === 'recovery' ? whileSpending(definition, gm, refuse, act) : act();
    }, undefined, { npcs: true, used: (p) => USED_CHOICES.has(p.kind) });
  });

  socket.on('creationAction', (payload) => {
    if (!payload || typeof payload !== 'object') return;
    withCaller(payload, 'choicesRefused', ({ gm, username, system, definition, refuse }) => getShopSystem(() => {
      let error = null;
      let rolls = [];
      let pay = [];
      let takeMoney = [];
      let restarted = false;
      mutateSheetForUser(db, { username, system }, (data) => {
        const done = creationAction(definition, data, payload, { rng, gm });
        if (!done.ok) { error = done.error; return undefined; }
        rolls = done.rolls || (done.rolled ? [done.rolled] : []);
        pay = done.pay || [];
        takeMoney = done.takeMoney || [];
        restarted = done.restarted === true;
        if (done.items && done.items.length) Object.assign(done.data, kitPatch(system, done.items, done.data));
        if (done.takeItems) Object.assign(done.data, kitTakenBack(done.takeItems, done.data));
        // Worked out as any save is, so a list asked first already knows what isn't met.
        if (done.data) sheetTemplates.applyDerived(system, done.data);
        return done.data;
      }, (err2, stored) => {
        if (error) return refuse(error);
        if (err2) return refuse('That character has no sheet yet');
        if (!stored) return undefined;
        for (const rolled of rolls) announceRoll(username, stored, rolled, statRollLine, rolled.label);
        for (const { id, amount } of pay) {
          withMoney(id ? { currency: id } : {}, (money) => money.add(username, amount, (e) => {
            if (e) console.error('[creation] starting money not paid:', e.message);
            sendBankUpdate(username);
          }));
        }
        for (const { id, amount } of takeMoney) {
          withMoney(id ? { currency: id } : {}, (money) => money.get(username, (e, account) => {
            const take = Math.min(amount, account ? account.balance : 0);
            if (e || take <= 0) return;
            money.add(username, -take, (e2) => {
              if (e2) console.error('[creation] starting money not taken back:', e2.message);
              sendBankUpdate(username);
            });
          }));
        }
        const settled = () => syncTokenMax(db, system, username, (moved) => {
          if (moved) io.emit('dataUpdated', { isRhombusOnly: true });
          io.emit('sheetUpdated', { username, system });
        });
        if (!restarted) return settled();
        return identity.syncToken(db, system, username, (renamed) => {
          if (renamed) io.emit('dataUpdated', { isRhombusOnly: true });
          settled();
        });
      });
    }), 'This game has no guided new character');
  });

  // Going up a level (7d2b): the player's own, or the GM's for the player they name.
  socket.on('levelAction', (payload) => {
    if (!payload || typeof payload !== 'object') return;
    withCaller(payload, 'choicesRefused', (who) => {
      const { gm, username, system, definition, refuse, npc } = who;
      let error = null;
      let rolled = null;
      changeSheet(who, (data) => {
        const done = levelAction(definition, data, payload, { gm, rng });
        if (!done.ok) { error = done.error; return undefined; }
        rolled = done.rolled || null;
        sheetTemplates.applyDerived(system, done.data);
        return done.data;
      }, (err2, stored) => {
        if (error) return refuse(error);
        if (err2) return refuse('That character has no sheet yet');
        if (!stored) return undefined;
        // A level's health rolled (7d5b): in the log and the tray, for the table to see.
        if (rolled) announceRoll(username, stored, rolled, healthRollLine, 'HEALTH', npc);
        return sheetChanged(who);
      });
    }, 'Levels here are typed in', { npcs: true });
  });

  // Wearing and attuning an item (7e3): the player's own, or the GM's for the player they name.
  socket.on('itemAction', (payload) => {
    if (!payload || typeof payload !== 'object') return;
    withCaller(payload, 'choicesRefused', (who) => {
      const { gm, system, definition, refuse } = who;
      let error = null;
      changeSheet(who, (data) => {
        // An install's limit read on the sheet as it is now (7e4).
        const done = itemAction(definition, data, payload, { gm, readValue: (text) => valueOn(definition, data, text), pools: poolsOf(definition, data) });
        if (!done.ok) { error = done.error; return undefined; }
        sheetTemplates.applyDerived(system, done.data);
        return done.data;
      }, (err2, stored) => {
        if (error) return refuse(error);
        if (err2) return refuse('That character has no sheet yet');
        if (!stored) return undefined;
        return sheetChanged(who);
      });
    }, 'This game has no items', { npcs: true, used: (p) => USED_ITEMS.has(p.kind) });
  });

  // CAST (9d3a3): the pool paid on the sheet as it is now, then a line in the log with no dice, as a dying line has.
  // Answered (9d3c) once the line is in the log, so the sheet rolls the spell's DAMAGE after it: { ok } or { ok: false, error }.
  // Its materials (9d6d): what was missing or is used goes on the GM's line alone (utils/rollSeen.js), kept for the history.
  socket.on('castFromPool', (payload, ack) => {
    if (!payload || typeof payload !== 'object') return;
    const answer = (a) => { if (typeof ack === 'function') ack(a); };
    withCaller(payload, 'choicesRefused', (by) => {
      const { gm, username, system, definition, refuse: told, npc } = by;
      const refuse = (error) => { told(error); answer({ ok: false, error }); };
      let error = null;
      let cast = null;
      changeSheet(by, (data) => {
        const done = castAction(definition, data, payload, { gm });
        if (!done.ok) { error = done.error; return undefined; }
        cast = done;
        sheetTemplates.applyDerived(system, done.data);
        return done.data;
      }, (err2, stored) => {
        if (error) return refuse(error);
        if (err2) return refuse('That character has no sheet yet');
        if (!cast) return undefined;
        if (npc) sheetChanged(by); else io.emit('sheetUpdated', { username, system });
        const who = (stored && typeof stored.name === 'string' && stored.name.trim()) || (npc ? npc.label : identity.displayName(username));
        const line = castLineGm(who, cast);
        const players = line === castLine(who, cast) ? null : castLine(who, cast);
        return tokenColor(by, (color) => {
          db.run('INSERT INTO dice_rolls (username, total, results, color, historyString, players_history) VALUES (?, ?, ?, ?, ?, ?)', [username, 0, '{}', color, line, players], (err3) => {
            if (err3) console.error('[choices] cast not logged:', err3.message);
            emitRoll(io, connections, isGmSocket, withThrow({ userName: who, account: username, results: {}, modifiers: [], color, total: 0, historyString: line, quiet: true,
              ...(players ? { players: { historyText: players } } : {}) }));
            answer({ ok: true, above: cast.above });
          });
        });
      });
    }, 'This game has no spells', { npcs: true, used: () => true });
  });

  // A gear line's COUNT (8a4a): FIRE (or the button its column names) spends one, RELOAD fills it from a carried line. With
  // several to reload from and none named, nothing is written and the ack says which there are, to ask.
  socket.on('countAction', (payload, ack) => {
    if (!payload || typeof payload !== 'object' || !COUNT_KINDS.has(payload.kind)) return;
    const answer = (a) => { if (typeof ack === 'function') ack(a); };
    const from = Number.isInteger(payload.from) ? payload.from : undefined;
    withCaller(payload, 'choicesRefused', (who) => {
      const { system, definition } = who;
      let done = null;
      changeSheet(who, (data) => {
        done = payload.kind === 'spend'
          ? spendCount(definition, data, payload.line, payload.column)
          : reloadCount(definition, data, payload.line, payload.column, from);
        if (!done.ok) return undefined;
        // Worked out as any save is (8a5d1): a RELOAD using a line up changes what is carried.
        sheetTemplates.applyDerived(system, done.data);
        return done.data;
      }, (err2, stored) => {
        if (done && done.ask) return answer({ ok: false, ask: done.ask });
        // Said on the line that asked (8a4b), not again under the gear's items as choicesRefused would.
        if (done && !done.ok) return answer({ ok: false, error: done.error });
        if (err2) return answer({ ok: false, error: 'That character has no sheet yet' });
        if (!stored) return undefined;
        answer({ ok: true, now: done.now, most: done.most });
        return who.npc ? sheetChanged(who) : io.emit('sheetUpdated', { username: who.username, system });
      });
    }, 'This game has no items', { npcs: true, used: () => true });
  });

  // Spending XP (7f2a2): the player's own purchases, or the GM's for the player they name, and the GM settling them.
  socket.on('spendAction', (payload) => {
    if (!payload || typeof payload !== 'object') return;
    withCaller(payload, 'choicesRefused', (who) => {
      const { gm, system, definition, refuse } = who;
      let error = null;
      changeSheet(who, (data) => {
        const done = spendAction(definition, data, payload, { gm });
        if (!done.ok) { error = done.error; return undefined; }
        sheetTemplates.applyDerived(system, done.data);
        return done.data;
      }, (err2, stored) => {
        if (error) return refuse(error);
        if (err2) return refuse('That character has no sheet yet');
        if (!stored) return undefined;
        return sheetChanged(who);
      });
    }, 'XP isn\'t spent in this game', { npcs: true });
  });

  // IMPROVE BY USE's mark ticked or cleared by hand (7f3a1).
  socket.on('improveAction', (payload) => {
    if (!payload || typeof payload !== 'object') return;
    withCaller(payload, 'choicesRefused', (who) => {
      const { username, system, definition, refuse, npc } = who;
      let error = null;
      changeSheet(who, (data) => {
        const done = improveAction(definition, data, payload);
        if (!done.ok) { error = done.error; return undefined; }
        return done.data;
      }, (err2, stored) => {
        if (error) return refuse(error);
        if (err2) return refuse('That character has no sheet yet');
        if (stored) io.emit('sheetUpdated', npc ? { npc_id: npc.id, system } : { username, system });
        return undefined;
      });
    }, 'Stats don\'t improve by use in this game', { npcs: true });
  });

  socket.on('restTake', (payload, ack) => {
    if (!payload || typeof payload !== 'object' || typeof payload.rest !== 'string') return;
    withCaller(payload, 'restRefused', async ({ gm, username, system, definition, refuse, npc }) => {
      if (!gm && restingOf(definition).finish !== 'sheet') return refuse(REST_AT_CALL);
      try {
        // An NPC's (2026-12-15), on the tokens named: with several and none named, the asker is told which there are.
        const done = npc ? await takeNpcRest(db, io, { system, definition, restId: payload.rest, npc, at: tokenIds(payload.at) }) : await takeRest(db, io, { system, definition, restId: payload.rest, username, by: gm ? 'gm' : 'player' });
        if (done.error) refuse(done.error);
        else if (done.ask && typeof ack === 'function') ack({ ask: done.ask });
      } catch (e) {
        console.error('[rests] rest not taken:', e.message);
        refuse('The rest could not be taken');
      }
      return undefined;
    }, 'This game\'s rests are its own buttons', { npcs: true });
  });

  socket.on('recoverySpend', (payload, ack) => {
    if (!payload || typeof payload !== 'object' || typeof payload.pool !== 'string') return;
    const count = Number(payload.count);
    if (!Number.isInteger(count) || count < 1 || count > MOST_SPENT) return;
    withCaller(payload, 'recoveryRefused', ({ gm, username, system, definition, refuse, npc }) => whileSpending(definition, gm, refuse, async () => {
      try {
        const done = await spendRecovery(db, io, { system, definition, username, pool: payload.pool, count, npc, at: Number.isInteger(payload.at) ? payload.at : null });
        // An NPC's, its sheet on several tokens: the asker is told which there are to heal.
        if (done.ask) { if (typeof ack === 'function') ack({ ask: done.ask }); } else if (!done.ok) refuse(done.error);
      } catch (e) {
        console.error('[recovery] spend failed:', e.message);
        refuse('The dice could not be spent');
      }
    }), 'This game has no recovery dice', { npcs: true });
  });
};

module.exports = { registerChoicesHandlers, CLOSED, REST_AT_CALL };
