const jwt = require('jsonwebtoken');
const { isMainAdmin } = require('../middleware/auth');
const bank = require('../bank/accounts');
const viewSettings = require('../viewSettings');
const bankCurrencies = require('../bank/currencies');
const moneyRules = require('../bank/moneyRules');
const { cryptoRng } = require('../utils/random');
const { withThrow, boardOf } = require('../utils/diceThrow');
const { registerInitiativeHandlers } = require('./initiative');
const { registerChoicesHandlers } = require('./choices');
const { registerCharacterFileHandlers } = require('./characterFile');
const { registerCharacterLibraryHandlers } = require('./characterLibrary');
const { stillPlayed, claimHealth } = require('../sheets/characterLibrary');
const { registerTurnAskHandlers } = require('./turnAsks');
const { registerTurnPipHandlers } = require('./turnPips');
const sheetTemplates = require('../sheets/templates');
const { mutateSheet, mutateSheetForUser, patchSheet, setAfterWrite } = require('../sheets/mutate');
const { bandConditionHook } = require('../sheets/bandConditions');
const { gaugePointsHook } = require('../sheets/gaugePoints');
const { setPrivateSayer, sayPrivately } = require('../utils/privateLines');
const cyberware = require('../sheets/cyberware');
const { ownToken } = require('../sheets/ownToken');
const sheetRolls = require('../sheets/rolls');
const { becauseOf, conditionsSay, criticalFor, criticalOf, criticalOn, judgeHit, struckBy, verdictOf, LOWEST } = require('../systemBuilder/criticals');
const { gearSaidWith, lineCritical, lineHits, linePlays, rollGear, readGearDice, readGearLines } = require('../systemBuilder/gearRolls');
const { withChanges, keepColumns, PLAYERS_GEAR_SETTING } = require('../systemBuilder/uniqueLines');
const rollEngine = require('../sheets/rollEngine');
const sheetAttack = require('../sheets/attack');
const cyberEffects = require('../sheets/cyberwareEffects');
const attackCwn = require('../sheets/attackCwn');
const cwnPharma = require('../sheets/cwnPharma');
const skillplugs = require('../sheets/cwnSkillplugs');
const awardXpModule = require('../sheets/awardXp');
const tokenControl = require('./tokenControl');
const tokenAccess = require('../tokens/tokenAccess');
const { parseTokenConditions, onTokenWhole } = require('../tokens/conditions');
const attackSr6 = require('../sheets/attackSr6');
const npcTiers = require('../sheets/npcTiers');
const customSystems = require('../systemBuilder/runtime');
const { withUpload, lockedWhileCreating, withGmSet, kitsGivable, pastStart } = require('../systemBuilder/creation');
const { markedByRoll } = require('../systemBuilder/improveByUse');
const { itemsGivable } = require('../systemBuilder/items');
const { lockedByLevels } = require('../systemBuilder/levelUp');
const { XP_KEY, keepsXp, HEALTH_BASE_KEY } = require('../systemBuilder/levels');
const { withUploadedHealth } = require('../systemBuilder/healthLevels');
const { xpFrom, withImportedPicks } = require('../systemBuilder/sheetImport');
const { inventoryAdded } = require('../sheets/inventoryImport');
const tableRolls = require('../systemBuilder/tableRolls');
const { emitRoll, historyFor } = require('../utils/rollSeen');
const { onThem } = require('../systemBuilder/conditionChanges');
const { wornOn } = require('../sheets/npcConditions');
const { numbersIn, shownWith } = require('../sheets/tokenNumbers');
const { settleChange } = require('../sheets/gaugePoints');
const { moveAfter, movesAnything } = require('../systemBuilder/afterRoll');
const { hitOnTarget, hitNow, useUp, targetOf, takeOff, HIT_WAITS_MS } = require('../tokens/hitOnTarget');
const { setAnnouncer: setDyingAnnouncer, rollDeathSave, turnGoesBy, stabilizeToken, byHandToken } = require('../tokens/dyingTable');
const { luckRuleOf, LUCK_KEY } = require('../systemBuilder/luck');
const { POOLS_KEY } = require('../systemBuilder/castingPools');
const { fieldRoll, fieldHeard, gearHeard, luckSpent, costsPaid } = require('../systemBuilder/sheetRoll');
const { givenRoll, saidWith } = require('../systemBuilder/givenRoll');
const { createLastRolls, keeping, keptRoll, offersShown, takeOffer, extraHeard } = require('../systemBuilder/rollOffers');
const { hitsOn, mayApply, shownTo, appliedWords, dismissedWords, keepHit, rowWords, onLine, waitingOnLines, waitingTokens } = require('../tokens/waitingHits');
const { healableGear, keptToSend, keepHealing, healingShown, healingsOf, healPreview, sendHealing } = require('../tokens/healing');
const { tellPutOn, putOnThemselves } = require('../tokens/putOn');
const { sendableGear, sendableField, targetsOf, sentWords, sendShown, keepSendable, sendsOf, claimSend, nameSend, dropSend } = require('../tokens/sendTo');
const { hitKept, hitSays, wonBy } = require('../systemBuilder/skillHit');
const { attackAsProblem, characterKey, createAttacksWaiting, createHitsWaiting, isToHit } = require('../tokens/attackAs');
const { damageRulesOf, BUILT_IN_APPLY_SETTING } = require('../systemBuilder/damageTypes');
const { notTakenTail } = require('../systemBuilder/damageTaken');
const { healthView } = require('../systemBuilder/healthView');
const { syncTokenMax } = require('../systemBuilder/tokenMax');
const { defenseRuleOf } = require('../systemBuilder/sheetDefense');
const { sheetDefenseHook, syncTokenDefense, typeDefense } = require('../tokens/sheetDefense');
const headshots = require('../sheets/headshots');
const identity = require('../sheets/identity');
const vehicleState = require('../sheets/vehicleState');
const vehicleSystems = require('../sheets/vehicleSystems');
const ram = require('../sheets/ram');
const enemyVehicles = require('../sheets/enemyVehicles');
const buildingTypes = require('../buildingTypes');
const { typesOf, ownTypes, typeShelvesAt, boughtAt } = require('../systemBuilder/itemTypes');
const { namesOf } = require('../systemBuilder/choices');
// The merged catalogue: what the app ships with, plus whatever a GM uploaded.
const shopPrices = require('../shops/catalogueStore');
const { ownStock, againstItems } = require('../shops/ownItems');
const { itemsFromLines } = require('../systemBuilder/itemsFromCatalogue');
const systemsStore = require('../systemBuilder/store');
const { itemsOf, LIMITS: ITEM_LIMITS } = require('../systemBuilder/items');
// And the running game's own items, priced and IN SHOPS (8a7a3a), under the uploaded lines.
shopPrices.setOwnSource((system) => ownStock(customSystems.definitionOf(system)));
const catalogueDb = require('../shops/catalogueDb');
const catalogueParse = require('../shops/catalogueParse');
const shopPurchase = require('../shops/purchase');
const shopCheckout = require('../shops/checkout');
const { tradeFor, buyRefusal } = require('../shops/spellTrade');
const shopOwned = require('../shops/owned');
const shopSell = require('../shops/sell');
const shopBuyback = require('../shops/buyback');
const locationShops = require('../shops/locationShops');
const { shopsOpen } = require('../shops/availability');
const giving = require('../sheets/giving');
const givenList = require('../sheets/givenList');
const { givable } = require('../shops/give');
const shopGive = require('../shops/give');
const systemDice = require('../dice/systemDice');
const { withSentAt } = require('../chatTime');

const SECRET = process.env.JWT_SECRET;

const userSockets = new Map();
let activeNPCs = [];

// Rolls whose outcome mutates visible sheet state (death saves, stabilize)
// broadcast first and apply the consequences after the client's dice
// animation, so banners don't spoil the result mid-roll. Tests set
// DICE_ANIM_MS=0 to skip the wait.
const DICE_ANIM_MS = Number(process.env.DICE_ANIM_MS ?? 5000);

// CWN stabilize checks resolve after the animation delay - block re-rolls on
// the same target while one is in flight.
const stabilizeInFlight = new Set();

// Streamer mode: spectator sockets are read-only observers, invisible to the game.
// requestQuickSheet is spectator-allowed by design: it only ever returns
// server-filtered public fields, so stream viewers can see who's who.
const SPECTATOR_ALLOWED_EVENTS = new Set(['identify', 'requestDiceHistory', 'requestQuickSheet']);

const formatMeasurementPayload = (data, userName, socketId) => ({
  owner: userName ? userName : socketId,
  start: data.start,
  end: data.end,
  color: data.color || '#00ff00',
  battle_map_id: data.battle_map_id || null,
  floor_index: data.floor_index !== undefined ? data.floor_index : null,
  map_scale_multiplier: data.map_scale_multiplier || 5,
  view: data.view,
  locationId: data.locationId,
  isFinal: data.isFinal
});

module.exports = (io, db, { elevatedUsers, emitUpdate, recordAction }) => {
  registerInitiativeHandlers(io, db, { emitUpdate });
  // A band's condition follows every write to a sheet (8a5d1), what stress or sanity does at its points (2026-12-23), and a token's defense
  // where it is the sheet's (2026-12-28).
  setAfterWrite(bandConditionHook({ io, runtime: customSystems }), gaugePointsHook({ io, runtime: customSystems }), sheetDefenseHook({ io, runtime: customSystems }));

  /**
   * Bring the running system's uploaded catalogues into memory.
   *
   * Done once at boot and again whenever the game system changes, because the store holds
   * one system at a time - only one game is being played, and carrying every system's
   * uploads would mean threading a system id through every price lookup for a distinction
   * nothing can observe.
   *
   * A failure is deliberately quiet. The store falls back to the tables that ship with the
   * app, so shops still work; they just do not carry what the GM added, which is a better
   * way to be wrong than refusing to open.
   */
  const loadCatalogues = () => {
    db.get(`SELECT value FROM global_settings WHERE key = 'game_system'`, (err, row) => {
      const system = (!err && row && row.value) || sheetTemplates.DEFAULT_SYSTEM;
      catalogueDb.refresh(db, system, (refreshErr) => {
        if (refreshErr) console.warn('Uploaded catalogues could not be read:', refreshErr.message);
      });
    });
  };
  loadCatalogues();
  // Streamer mode: last director state, replayed to spectators when they join.
  let directorState = null;

  // Every socket connected now, so a roll whose target is kept from players can be sent to each
  // their own (6c4h, utils/rollSeen.js); and whose is the GM's (the main admin's, not an editor's).
  const connections = new Map();
  const isGmSocket = (s) => !!userSockets.get(s.id)?.isAdmin;
  /** Whether a line kept for some (`dice_rolls.seen_by`, 8c1b1) reaches this socket: the GM's every one, a player's their own. */
  const seesLine = (s, seenBy) => seenBy === null || seenBy === undefined || isGmSocket(s) || (!!seenBy && userSockets.get(s.id)?.userName === seenBy);

  // Dying at the table (8c1b1, tokens/dyingTable.js): the map redrawn where a token's state changed, and each line said to
  // the token's player and the GM alone (the count is theirs, the mockup's answer 5), kept for the history as that (sayPrivately).
  setDyingAnnouncer(({ lines, changed, owner }) => {
    if (changed) {
      emitUpdate({ isRhombusOnly: true });
      if (owner) io.emit('sheetUpdated', { username: owner });
    }
    sayPrivately(lines);
  });
  // A line for some alone (utils/privateLines.js): what dying says, and stress, sanity and the like.
  setPrivateSayer(({ line, seenBy, account, userName, results, total }) => new Promise((said) => {
    const who = userName || line.split(' · ')[0];
    // A death save (8c1b2), or stress by dice, comes with its dice, thrown in the tray; any other line has none.
    const data = { userName: who, account: account || who, results: results || {}, modifiers: [], color: '#00ff00', total: total || 0, historyString: line, ...(results ? {} : { quiet: true }) };
    db.run('INSERT INTO dice_rolls (username, total, results, color, historyString, seen_by) VALUES (?, ?, ?, ?, ?, ?)', [data.account, data.total, JSON.stringify(data.results), data.color, line, seenBy], (e) => {
      if (e) console.error('[private lines] Could not keep a line:', e.message);
      // Sent as every roll's is, with its throw (an empty one for a line with no dice).
      for (const s of connections.values()) if (seesLine(s, seenBy)) s.emit('diceRollBroadcast', withThrow(data));
      said();
    });
  }));

  // Attack system: one pending attack per window (socket). Cleared on roll, cancel, or disconnect; a sheet in its own tab rolls for
  // the one its person picked on the map (2026-12-23, tokens/attackAs.js).
  // { targetId, attackType: 'melee' | 'ranged', ac }
  // Their sheets are told what it is aimed at does to a HIT (2026-12-29), each time their attacks change.
  const tellAims = (userName) => userSockets.forEach((who, id) => {
    if (who && who.userName === userName) io.to(id).emit('attackAims', pendingAttacks.aims(id, userName));
  });
  const pendingAttacks = createAttacksWaiting((userName) => tellAims(userName));
  // A HIT in a game made in the builder, waiting a minute for its attacker's DAMAGE from a line of gear (8b5c), one per
  // character (8b6a, tokens/attackAs.js): account -> 'self' or 'npc:<token>' -> { targetId, until }. Taken by that
  // character's damage, from any window of theirs, or let go by its next attack, a MISS, CANCEL or their last window closing.
  const hitsWaiting = createHitsWaiting();
  // The last roll each person may roll again or add to (systemBuilder/rollOffers.js).
  const lastRolls = createLastRolls();

  // ── Radio Feed ────────────────────────────────────────────────────────────────
  let musicState = {
    playing: false,
    trackId: null,
    src: null,
    name: null,
    position: 0,
    shuffle: false,
    loop: false,
  };
  // Per play-cycle set of socket IDs that have reported musicReady.
  let musicReadySet = new Set();
  let musicReadyTimeout = null;

  const startPlayback = (position) => {
    musicState.playing = true;
    musicState.position = position;
    const payload = { position, timestamp: Date.now() };
    io.emit('musicPlay', payload);
  };

  const resolveReady = () => {
    if (musicReadyTimeout) { clearTimeout(musicReadyTimeout); musicReadyTimeout = null; }
    musicReadySet.clear();
    startPlayback(musicState.position);
  };

  const isAdminSocket = (socket) => {
    const info = userSockets.get(socket.id);
    return !!info && (info.isAdmin || elevatedUsers.has(info.userName));
  };

  /**
   * Send to every connection signed in as `username`, and to nobody else.
   *
   * For what only that person may see. A grant of editor rights carries a working token, and
   * it used to go out with io.emit: every connected client received it, and any of them could
   * copy it and act as the editor. The client only ever used the one addressed to itself, so
   * sending it there alone changes nothing for the person being granted.
   */
  const emitToUser = (username, event, data) => {
    userSockets.forEach((info, id) => {
      if (info && info.userName === username) io.to(id).emit(event, data);
    });
  };

  /** Send to every connection of the GM's (the main admin's), and to nobody else: SEND TO's (8b7a). */
  const emitToGm = (event, data) => {
    userSockets.forEach((info, id) => {
      if (info && info.isAdmin) io.to(id).emit(event, data);
    });
  };

  // Players asking to edit a building or a bridge, by name, until the GM or an editor answers: a request used to be passed on once, so a GM away,
  // reloading or reconnecting just then never had it. In memory, like the grants themselves: a restart forgets both.
  const editRequests = new Map();
  const isHere = (username) => [...userSockets.values()].some((info) => info.userName === username);
  /** The requests waiting, whole, to everyone who can answer them; only those whose player is here to be let in. */
  const tellEditRequests = () => {
    const waiting = [...editRequests.values()].filter((r) => isHere(r.userId));
    userSockets.forEach((info, id) => {
      if (info.isAdmin || elevatedUsers.has(info.userName)) io.to(id).emit('editingRequests', waiting);
    });
  };

  const buildActiveUsers = () => {
    const userMap = new Map();
    userSockets.forEach((info) => {
      userMap.set(info.userName, { ...info, isTemporaryAdmin: elevatedUsers.has(info.userName) });
    });
    activeNPCs.forEach(npc => {
      userMap.set(npc.userName, { userName: npc.userName, isAdmin: false, isTemporaryAdmin: false, isNPC: true, isActive: npc.isActive });
    });
    return Array.from(userMap.values());
  };

  const broadcastActiveUsers = () => {
    io.emit('activeUsersUpdated', buildActiveUsers());
  };

  /**
   * Tell everyone a player's balance, from their account in the running system (bank/accounts.js:
   * one per player per system). An account that does not exist yet is opened at zero, as before.
   * A custom system with currencies of its own also tells every currency's balance and debt, the
   * main one first (bank/currencies.js); the fields before it are the main currency's, as always.
   */
  const sendBankUpdate = (username) => {
    bank.activeSystem(db, (sErr, system) => {
      // A system with the bank off has no balances to tell (its accounts are kept, untouched).
      if (sErr || !customSystems.partIn(system, 'bank')) return;
      bank.ensure(db, username, system, (err, row) => {
        if (err || !row) return;
        const update = { username, balance: row.balance, debt: row.debt, firstPayDone: !!row.first_pay_done, highRollerDone: !!row.high_roller_done };
        if (!customSystems.currenciesIn(system).length) return io.emit('bankUpdate', update);
        bankCurrencies.all(db, username, system, (cErr, list) => io.emit('bankUpdate', cErr ? update : { ...update, currencies: list }));
      });
    });
  };

  /**
   * Run `fn(system)` with the running system, the one whose accounts money moves in. Never while
   * that system has the bank off (a custom system's choice, systemBuilder/parts.js): no money
   * moves, and every account stays as it was for when the bank is turned back on.
   */
  const withBankSystem = (fn) => bank.activeSystem(db, (err, system) => {
    if (!err && customSystems.partIn(system, 'bank')) fn(system);
  });

  /**
   * Run `fn(money)` with the account a money handler acts on (3c2a3), and its rules
   * (bank/moneyRules.js). Under a built-in system, or a custom one with no currencies of its own,
   * it is the running system's single account on today's rules. Under a custom system with
   * currencies it is the one the message names (`currency`), or the main one, on that currency's
   * debt and negative switches; a currency the system lacks moves nothing. `money` reads (get)
   * and moves (adjust, put, add) that account.
   */
  const withMoney = (data, fn) => withBankSystem((system) => {
    const list = customSystems.currenciesIn(system);
    if (!list.length) {
      return fn({
        system, currency: null, rules: moneyRules.BUILT_IN,
        get: (user, cb) => bank.get(db, user, system, cb),
        adjust: (user, moved, cb) => bank.adjust(db, user, system, moved, cb),
        put: (user, balance, debt, cb) => bank.put(db, user, system, balance, debt, cb),
        add: (user, amount, cb) => bank.addToBalance(db, user, system, amount, cb),
      });
    }
    const id = data && typeof data.currency === 'string' ? data.currency : list[0].id;
    const currency = list.find((c) => c.id === id);
    if (!currency) return;
    fn({
      system, currency, rules: moneyRules.rulesFor(currency),
      get: (user, cb) => bankCurrencies.get(db, user, system, id, cb),
      adjust: (user, moved, cb) => bankCurrencies.adjust(db, user, system, id, moved, cb),
      put: (user, balance, debt, cb) => bankCurrencies.put(db, user, system, id, balance, debt, cb),
      add: (user, amount, cb) => bankCurrencies.addToBalance(db, user, system, id, amount, cb),
    });
  });

  // Load NPCs from DB on startup
  db.all('SELECT username, isActive FROM fake_users', (err, rows) => {
    if (err) { console.error('Error loading fake_users:', err.message); return; }
    if (rows) {
      activeNPCs = rows.map(r => ({ userName: r.username, isActive: r.isActive === 1 }));
      console.log('Loaded NPCs from DB:', activeNPCs);
      broadcastActiveUsers();
    }
  });

  const spectatorCount = () => ({ count: io.sockets?.adapter.rooms.get('spectators')?.size || 0 });
  const broadcastSpectatorCount = () => io.emit('spectatorCount', spectatorCount());

  io.on('connection', (socket) => {
    connections.set(socket.id, socket);
    // Spectators are read-only: drop every incoming event except the allowlist.
    socket.use(([event], next) => {
      if (socket.isSpectator && !SPECTATOR_ALLOWED_EVENTS.has(event)) return;
      next();
    });

    socket.on('requestDiceHistory', () => {
      // Newest first by when each was kept: two rolls in one second (a HIT's to-hit and its damage, 8b5c) keep their order.
      db.all('SELECT * FROM dice_rolls ORDER BY timestamp DESC, id DESC LIMIT 50', (err, rows) => {
        if (!err && rows) {
          // Each their own line where a roll's target was kept from players (6c4h).
          const gm = isGmSocket(socket);
          // The last five this person may read: a line kept for some (a dying token's, 8c1b1) only theirs.
          const lines = rows.filter((r) => seesLine(socket, r.seen_by)).slice(0, 5).reverse();
          // The GM's lines that may be sent on, with where each went (SEND TO, 8b7a); nobody else's.
          const ids = lines.map((r) => r.id);
          // A line a hit waits under says which roll it is (8w1), for the tray to ask whether this person may APPLY it.
          const withWaiting = (cb) => (ids.length
            ? db.all(`SELECT DISTINCT roll_id FROM waiting_hits WHERE roll_id IN (${ids.map(() => '?').join(', ')})`, ids, (e, w) => cb(new Set(e ? [] : (w || []).map((x) => x.roll_id))))
            : cb(new Set()));
          withWaiting((waits) => {
            // And those of a HEALING this person may send (2026-12-15): its roller's, and every one the GM's.
            const reader = userSockets.get(socket.id);
            const done = (sends) => healingsOf(db, ids, { gm, user: (reader && reader.userName) || null }).then((heals) => socket.emit('diceRollHistory', lines.map(r => ({
              userName: r.username, total: r.total, results: JSON.parse(r.results), color: r.color, historyString: historyFor(r, gm),
              ...(sends.has(r.id) ? { send: sends.get(r.id) } : {}),
              ...(heals.has(r.id) ? { heal: heals.get(r.id) } : {}),
              ...(waits.has(r.id) ? { rollId: r.id } : {}),
              // Their own last roll, with what it still offers them (2026-12-29): the tray it opened reads it here.
              ...(reader && lastRolls.on(reader.userName, r.id) ? { account: r.username, offer: lastRolls.on(reader.userName, r.id) } : {}),
            }))));
            if (!gm) return done(new Map());
            sendsOf(db, ids, done);
          });
        }
      });
    });

    /** The map's SIDEWALKS and SIGNAGE as the GM left them, to this one signing in: it used to see them only if they changed while it was here. */
    const tellViewSettings = () => viewSettings.read(db, (settings) => socket.emit('viewSettingsUpdated', settings));

    // An edit request sent while the player's connection was down arrives as they reconnect, before this says who they are: it waits here.
    let askedEarly = null;
    /**
     * Ask to edit a building or a bridge, as whoever this connection is signed in as, never a name in the message. One each: the last asked for.
     * The two are numbered apart, so the request says which it is.
     */
    const askToEdit = (data) => {
      const kind = ['bridgeId', 'locationId'].find((key) => data?.[key] !== undefined && data[key] !== null);
      if (!kind) return;
      const userName = userSockets.get(socket.id)?.userName;
      if (!userName) { askedEarly = data; return; }
      editRequests.set(userName, { userId: userName, userName, [kind]: data[kind], locationName: data.locationName });
      tellEditRequests();
    };

    socket.on('identify', (data) => {
      let info = typeof data === 'string' ? { userName: data, isAdmin: false } : data;

      // Streamer mode spectator: read-only, invisible to presence/chat, no rhombus.
      // Safe to bypass Secure Mode because the socket.use guard drops all mutations.
      if (info.spectator) {
        socket.isSpectator = true;
        socket.join('spectators');
        console.log(`Spectator connected: ${socket.id}`);
        if (directorState) socket.emit('directorUpdate', directorState);
        tellViewSettings();
        // Send the current roster directly — spectators join silently (no
        // broadcastActiveUsers), but player rhombuses only render for owners
        // present in the active users list.
        socket.emit('activeUsersUpdated', buildActiveUsers());
        broadcastSpectatorCount();
        return;
      }

      // Settle whether this really is an admin before anything reads the flag.
      //
      // `isAdmin` arrives as a plain field in the client's payload, so on its own it is
      // a claim and nothing more. This block used to sit *below* the Secure Mode check,
      // which meant the check was branching on the unverified claim: sending
      // `{ isAdmin: true }` with no token skipped the player-token requirement entirely,
      // and only afterwards was the claim resolved to false. The result was a connection
      // with no admin rights, which is correct, on a server that was supposed to admit
      // nobody without an approved account, which is not. Resolving first means the
      // Secure Mode check below reads a verified value.
      if (info.isAdmin && info.token) {
        try {
          const verified = jwt.verify(info.token, SECRET);
          // The GM's own login only. A player's login token verifies too, and used to pass
          // here as "not temporary", which made any player a socket admin.
          if (!isMainAdmin(verified)) info.isAdmin = false;
        } catch (err) {
          console.warn(`User ${info.userName} claimed admin but provided invalid token.`);
          info.isAdmin = false;
        }
      } else {
        info.isAdmin = false;
      }
      delete info.token;

      // Secure Mode: verify player token before allowing connection
      if (process.env.SECURE_MODE === 'true' && !info.isAdmin) {
        if (!info.playerToken) {
          socket.emit('authError', { message: 'Player token required' });
          socket.disconnect(true);
          return;
        }
        try {
          const verified = jwt.verify(info.playerToken, SECRET);
          if (verified.role !== 'player' || verified.username !== info.userName) throw new Error('Invalid token');
        } catch {
          socket.emit('authError', { message: 'Invalid or expired player token' });
          socket.disconnect(true);
          return;
        }
      }
      delete info.playerToken;

      console.log(`User identified: ${info.userName} (Admin: ${info.isAdmin})`);
      userSockets.set(socket.id, info);
      // Until now anything asked of this socket as a person was dropped: this says ask again.
      socket.emit('identified');
      // A stream opened before the GM signed in, or reloaded: told only as one came or went, their page said NO_FEEDS and MIRROR did nothing.
      if (info.isAdmin) socket.emit('spectatorCount', spectatorCount());
      tellViewSettings();
      broadcastActiveUsers();
      if (askedEarly) { askToEdit(askedEarly); askedEarly = null; } else if (editRequests.size) tellEditRequests();

      // Warm the display-name cache (sheet handle/name) for roll broadcasts
      if (info.userName) {
        getGameSystem((e, system) => {
          if (e) return;
          identity.refresh(db, system, info.userName);
          // Push the vehicle roster rather than waiting to be asked. A client that asks
          // the moment its socket connects is asking before it has been identified, and
          // the request is dropped — which left the window empty until the next sheet
          // save happened to refresh it.
          //
          // Both halves of this were wrong for a second system and had to be fixed
          // together: the gate only fired for CWN, and the call took no system so it read
          // CWN sheets whatever was live. Under Cyberpunk that meant a player who had not
          // added a vehicle of their own saw an empty window even with other people's cars
          // on the roster — nothing had happened yet to trigger a refresh for them.
          if (vehicleSystems.hasVehicles(system)) {
            vehicleState.roster(db, (data) => socket.emit('vehicleRoster', data), system);
          }
        });
        // The shop catalogues, for the same reason as the roster: the window asks when
        // its socket connects, before it is identified, and that request is dropped.
        // Outside CWN the uploads are all a shop has, so a player who was never sent
        // them walked into every shop and found it empty.
        sendCatalogues();
      }

      db.all('SELECT * FROM chat_logs ORDER BY timestamp DESC, id DESC LIMIT 50', (err, rows) => {
        if (!err) socket.emit('chatHistory', rows.reverse().map(withSentAt));
      });

      socket.emit('musicState', musicState);

      db.get('SELECT id, battle_map_id FROM locations WHERE shape = "rhombus" AND owner = ?', [info.userName], (err, row) => {
        if (row) {
          if (row.battle_map_id === -1) {
            db.run('UPDATE locations SET battle_map_id = NULL, floor_index = NULL WHERE id = ?', [row.id], function(updateErr) {
              if (!updateErr) emitUpdate({ isRhombusOnly: true });
            });
          }
          io.emit('rhombusAppearing', { id: row.id, owner: info.userName });
        }
      });
    });

    socket.on('sendMessage', (data) => {
      const actualInfo = userSockets.get(socket.id);
      const actualUserName = actualInfo?.userName;
      const isPrimaryAdmin = actualInfo?.isAdmin;
      if (data.sender !== actualUserName && !elevatedUsers.has(actualUserName) && !isPrimaryAdmin) {
        data.sender = actualUserName || 'Unknown';
      }
      const timestamp = new Date().toISOString();
      db.run('INSERT INTO chat_logs (sender, text, timestamp) VALUES (?, ?, ?)', [data.sender, data.text, timestamp], function(err) {
        if (!err) {
          io.emit('receiveMessage', { id: this.lastID, ...data, timestamp });
        }
      });
    });

    socket.on('grantElevatedAccess', (data) => {
      try {
        const verified = jwt.verify(data.adminToken, SECRET);
        if (isMainAdmin(verified)) {
          elevatedUsers.add(data.targetUser);
          const tempToken = jwt.sign({ username: data.targetUser, isTemporary: true }, SECRET, { expiresIn: '12h' });
          console.log(`Admin ${verified.username} granted temporary access to ${data.targetUser}`);
          emitToUser(data.targetUser, 'accessGranted', { targetUser: data.targetUser, token: tempToken });
          broadcastActiveUsers();
        }
      } catch (err) { console.warn('Unauthorized attempt to grant access:', err.message); }
    });

    socket.on('revokeElevatedAccess', (data) => {
      try {
        const verified = jwt.verify(data.adminToken, SECRET);
        if (isMainAdmin(verified)) {
          elevatedUsers.delete(data.targetUser);
          console.log(`Admin ${verified.username} revoked temporary access from ${data.targetUser}`);
          io.emit('accessRevoked', { targetUser: data.targetUser });
          broadcastActiveUsers();
        }
      } catch (err) { console.warn('Unauthorized attempt to revoke access:', err.message); }
    });

    socket.on('surrenderAccess', (data) => {
      try {
        const verified = jwt.verify(data.token, SECRET);
        if (verified && verified.isTemporary) {
          elevatedUsers.delete(verified.username);
          console.log(`User ${verified.username} surrendered temporary access`);
          io.emit('accessRevoked', { targetUser: verified.username });
          broadcastActiveUsers();
        }
      } catch (err) {}
    });

    socket.on('createNPC', (data) => {
      try {
        const verified = jwt.verify(data.adminToken, SECRET);
        if (isMainAdmin(verified)) {
          db.run('INSERT INTO fake_users (username, isActive) VALUES (?, 1)', [data.npcName], function(err) {
            if (!err) {
              activeNPCs.push({ userName: data.npcName, isActive: true });
              broadcastActiveUsers();
            }
          });
        }
      } catch (err) { console.warn('Unauthorized attempt to create NPC:', err.message); }
    });

    socket.on('toggleNPCStatus', (data) => {
      try {
        const verified = jwt.verify(data.adminToken, SECRET);
        if (isMainAdmin(verified)) {
          db.run('UPDATE fake_users SET isActive = ? WHERE username = ?', [data.isActive ? 1 : 0, data.npcName], function(err) {
            if (!err) {
              const npc = activeNPCs.find(n => n.userName === data.npcName);
              if (npc) { npc.isActive = data.isActive; broadcastActiveUsers(); }
            }
          });
        }
      } catch (err) { console.warn('Unauthorized attempt to toggle NPC:', err.message); }
    });

    socket.on('deleteNPC', (data) => {
      try {
        const verified = jwt.verify(data.adminToken, SECRET);
        if (isMainAdmin(verified)) {
          db.run('DELETE FROM fake_users WHERE username = ?', [data.npcName], function(err) {
            if (!err) {
              activeNPCs = activeNPCs.filter(n => n.userName !== data.npcName);
              broadcastActiveUsers();
            }
          });
        }
      } catch (err) { console.warn('Unauthorized attempt to delete NPC:', err.message); }
    });

    // As in the global chat: the GM and an editor speak as whoever they like, anyone else as themselves.
    socket.on('sendPrivateMessage', (data) => {
      const me = userSockets.get(socket.id);
      if (!me || !data) return;
      if (data.sender !== me.userName && !me.isAdmin && !elevatedUsers.has(me.userName)) data.sender = me.userName;
      db.run('INSERT INTO private_messages (sender, recipient, text) VALUES (?, ?, ?)', [data.sender, data.recipient, data.text], function(err) {
        if (!err) {
          db.get('SELECT * FROM private_messages WHERE id = ?', [this.lastID], (err, row) => {
            if (row) {
              const formattedMsg = withSentAt(row);
              const targetSockets = new Set();
              const involvesNPC = activeNPCs.some(n => n.userName === data.sender || n.userName === data.recipient);
              userSockets.forEach((info, socketId) => {
                if (info.userName === data.sender || info.userName === data.recipient) targetSockets.add(socketId);
                if (involvesNPC && info.isAdmin) targetSockets.add(socketId);
              });
              targetSockets.forEach(id => io.to(id).emit('receivePrivateMessage', formattedMsg));
            }
          });
        }
      });
    });

    // Read by the two it is between, and by the GM, whose NPCs' messages are theirs to answer.
    socket.on('getPrivateHistory', (data) => {
      const me = userSockets.get(socket.id);
      if (!me || !data || (!me.isAdmin && me.userName !== data.user1 && me.userName !== data.user2)) return;
      db.all(`SELECT * FROM private_messages WHERE (sender = ? AND recipient = ?) OR (sender = ? AND recipient = ?) ORDER BY timestamp DESC, id DESC LIMIT 50`,
        [data.user1, data.user2, data.user2, data.user1], (err, rows) => {
          if (!err) {
            socket.emit('privateHistory', {
              targetUser: data.originalTab || data.user2,
              history: rows.reverse().map(withSentAt)
            });
          }
        });
    });

    socket.on('updateNotifications', (data) => {
      db.run('UPDATE locations SET notifications_enabled = ? WHERE owner = ? AND shape = "rhombus"', [data.enabled ? 1 : 0, data.userName]);
    });

    socket.on('updateViewSettings', (data) => {
      if (!isAdminSocket(socket) || !data) return;
      io.emit('viewSettingsUpdated', viewSettings.save(db, data));
    });

    socket.on('requestEditing', askToEdit);

    // Approving, denying and ending an edit are the GM's (or a granted editor's) buttons in the
    // admin panel. They had no check, so any player could send approveEditing for themselves and
    // become an editor; the connection's verified sign-in now decides.
    socket.on('approveEditing', (data) => {
      if (!isAdminSocket(socket) || !data || !data.userId) return;
      // Left a moment ago: nobody to let in. Their request shows again once they are back.
      if (!isHere(data.userId)) { tellEditRequests(); return; }
      elevatedUsers.add(data.userId);
      editRequests.delete(data.userId);
      tellEditRequests();
      const tempToken = jwt.sign({ username: data.userId, isTemporary: true }, SECRET, { expiresIn: '12h' });
      emitToUser(data.userId, 'accessGranted', { targetUser: data.userId, token: tempToken, forEditing: true });
      io.emit('editingStarted', data);
      io.emit('editingApproved', data);
    });

    socket.on('denyEditing', (data) => {
      if (!isAdminSocket(socket) || !data) return;
      editRequests.delete(data.userId);
      tellEditRequests();
      io.emit('editingDenied', data);
    });
    socket.on('revokeEditing', (data) => { if (!isAdminSocket(socket) || !data) return; elevatedUsers.delete(data.userId); io.emit('editingStopped'); io.emit('editingRevoked', data); broadcastActiveUsers(); });
    socket.on('editingFinished', (data) => { if (data?.userId) elevatedUsers.delete(data.userId); io.emit('editingStopped'); });

    socket.on('requestRhombusPurge', (data) => {
      console.log(`Cinematic Purge Requested for owner: ${data.owner}, id: ${data.id}`);
      // Look up the real rhombus id so the fade event matches on all clients.
      const lookupCol = data.id ? 'id' : 'owner';
      const lookupVal = data.id || data.owner;
      db.get(`SELECT id, owner, battle_map_id, floor_index FROM locations WHERE shape = "rhombus" AND ${lookupCol} = ?`, [lookupVal], (err, row) => {
        if (!err && row) {
          io.emit('rhombusFading', { id: row.id, owner: row.owner });
        }
        // Give the 3s animation time to finish before unmounting via dataUpdated.
        setTimeout(() => {
          if (data.id) {
            db.run('UPDATE locations SET battle_map_id = -1, floor_index = -1 WHERE id = ? AND shape = "rhombus"', [data.id], function(err2) {
              if (!err2 && this.changes > 0) {
                // The GM's own REMOVE can be undone. A player's isn't the GM's change, and would sit in front of it.
                if (row && isAdminSocket(socket)) {
                  recordAction('location_update_batch', { data: [{ id: row.id, old_data: { battle_map_id: row.battle_map_id, floor_index: row.floor_index } }] });
                }
                emitUpdate({ isRhombusOnly: true });
              }
            });
          } else if (data.owner) {
            db.run('UPDATE locations SET battle_map_id = -1, floor_index = -1 WHERE owner = ? AND shape = "rhombus"', [data.owner], function(err2) {
              if (!err2 && this.changes > 0) emitUpdate({ isRhombusOnly: true });
            });
          }
        }, 3500);
      });
    });

    socket.on('requestInstantRhombusPurge', (data) => {
      console.log(`Instant Purge Requested for ID: ${data.id}`);
      db.run('UPDATE locations SET battle_map_id = -1, floor_index = -1 WHERE id = ? AND shape = "rhombus"', [data.id], function(err) {
        // The app's own doing, on the way into a battle map: nothing for UNDO.
        if (!err && this.changes > 0) emitUpdate({ isRhombusOnly: true });
      });
    });

    /**
     * Hand a friendly NPC to some players, or to everyone.
     *
     * Admin only, and it never costs the admin anything: the grant adds movers, it does not
     * transfer the token. Only friendly NPCs can carry one - `tokenControl` refuses the
     * write for any other shape rather than storing a grant that would silently do nothing.
     */
    socket.on('setTokenControl', (data) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.isAdmin) return;
      const id = Number(data && data.id);
      if (!Number.isInteger(id)) return;
      db.get('SELECT id, shape FROM locations WHERE id = ?', [id], (err, row) => {
        if (err || !row) return;
        if (!tokenControl.isGrantable(row)) {
          return socket.emit('tokenControlDenied', { id, reason: 'Only friendly NPCs can be shared.' });
        }
        const stored = tokenControl.serialize({ all: data.all, users: data.users });
        db.run('UPDATE locations SET controllers = ? WHERE id = ?', [stored, id], (updateErr) => {
          if (updateErr) return;
          emitUpdate({ isRhombusOnly: true });
          io.emit('tokenControlChanged', { id, ...tokenControl.describe({ ...row, controllers: stored }) });
        });
      });
    });

    socket.on('moveRhombus', (data) => {
      const info = userSockets.get(socket.id);
      if (!info) return;
      db.get('SELECT owner, shape, controllers FROM locations WHERE id = ?', [data.id], (err, row) => {
        if (err || !row) return;
        if (tokenControl.canMove(row, info)) {
          db.run('UPDATE locations SET x = ?, z = ? WHERE id = ?', [data.x, data.z, data.id], function(updateErr) {
            if (!updateErr) emitUpdate({ isRhombusOnly: true });
          });
        }
      });
    });

    // moveRhombusPath: saves the final position and broadcasts waypoints to
    // all OTHER clients so they animate along the same path.
    socket.on('moveRhombusPath', (data) => {
      const info = userSockets.get(socket.id);
      if (!info) return;
      const { id, waypoints } = data; // waypoints: [{x,z}, ...], last entry is the final position
      if (!Array.isArray(waypoints) || waypoints.length === 0) return;
      const final = waypoints[waypoints.length - 1];
      db.get('SELECT owner, shape, controllers FROM locations WHERE id = ?', [id], (err, row) => {
        if (err || !row) return;
        if (tokenControl.canMove(row, info)) {
          db.run('UPDATE locations SET x = ?, z = ? WHERE id = ?', [final.x, final.z, id], function(updateErr) {
            if (!updateErr) {
              // Broadcast path to everyone else; mover already animated locally.
              // emitUpdate is intentionally omitted here — it would snap localPos to the
              // final position on observer clients, killing the path animation mid-flight.
              // The DB is already correct; late-joiners get the right position on initial load.
              socket.broadcast.emit('rhombusPath', { id, waypoints });
            }
          });
        }
      });
    });

    socket.on('battle_map_enter', (data) => {
      const info = userSockets.get(socket.id);
      if (info) { info.currentBattleMapId = data.locationId; info.currentFloorIndex = data.floorIndex; broadcastActiveUsers(); }
    });

    socket.on('battle_map_leave', () => {
      const info = userSockets.get(socket.id);
      if (info) { info.currentBattleMapId = null; info.currentFloorIndex = null; broadcastActiveUsers(); }
    });

    socket.on('admin_force_floor_change', (data) => {
      const info = userSockets.get(socket.id);
      if (info && info.isAdmin) {
        userSockets.forEach(user => {
          if (Number(user.currentBattleMapId) === Number(data.locationId)) user.currentFloorIndex = data.floorIndex;
        });
        io.emit('force_floor_change', data);
        broadcastActiveUsers();
      }
    });

    // A battle map floor's start positions (the GM's SAVE and LOAD on the map), tested and mended by 8a9c2: a save with no list
    // of positions threw inside the handler, and a player saved in two places got two tokens made.
    socket.on('save_battle_map_default', (data) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.isAdmin || !data || !Array.isArray(data.positions)) return;
      const positions = data.positions.filter((pos) => pos && Number.isFinite(pos.x) && Number.isFinite(pos.z));
      db.serialize(() => {
        db.run('DELETE FROM battle_map_defaults WHERE location_id = ? AND floor_index = ?', [data.locationId, data.floorIndex]);
        const stmt = db.prepare('INSERT INTO battle_map_defaults (location_id, floor_index, rhombus_id, rhombus_owner, is_enemy, x, z) VALUES (?, ?, ?, ?, ?, ?, ?)');
        positions.forEach(pos => {
          let enemyVal = 0;
          if (pos.isEnemy) enemyVal = 1;
          else if (pos.isFriendly) enemyVal = 2;
          stmt.run([data.locationId, data.floorIndex, pos.id || null, pos.userName || null, enemyVal, pos.x, pos.z]);
        });
        stmt.finalize();
      });
    });

    socket.on('load_battle_map_default', (data) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.isAdmin || !data) return;
      db.all('SELECT * FROM battle_map_defaults WHERE location_id = ? AND floor_index = ?', [data.locationId, data.floorIndex], (err, rows) => {
        if (err || !rows) return;
        // The players' tokens looked up first, then every move written in order, then everyone told.
        db.all("SELECT id, owner FROM locations WHERE shape = 'rhombus'", [], (pErr, players) => {
          if (pErr) return;
          const playerIdOf = new Map((players || []).map((p) => [p.owner, p.id]));
          const made = new Set();
          const updates = [];
          const placed = [];
          db.serialize(() => {
            rows.forEach(row => {
              if (row.is_enemy === 1 || row.is_enemy === 2) {
                db.run('UPDATE locations SET x = ?, z = ? WHERE id = ?', [row.x, row.z, row.rhombus_id]);
                updates.push({ id: row.rhombus_id, x: row.x, z: row.z, isEnemy: row.is_enemy === 1, isFriendly: row.is_enemy === 2 });
                return;
              }
              const id = playerIdOf.get(row.rhombus_owner);
              if (id !== undefined) {
                db.run('UPDATE locations SET x = ?, z = ? WHERE id = ?', [row.x, row.z, id]);
              } else if (!made.has(row.rhombus_owner)) {
                // A player with no token yet: one made where they start, once.
                made.add(row.rhombus_owner);
                db.run('INSERT INTO locations (name, x, y, z, shape, owner, color, width, height, depth) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                  [row.rhombus_owner, row.x, 0.1, row.z, 'rhombus', row.rhombus_owner, '#00ff00', 3.75, 3.75, 3.75],
                  function (e) { if (!e) placed.push({ username: row.rhombus_owner, tokenId: this.lastID }); });
              }
              updates.push({ userName: row.rhombus_owner, x: row.x, z: row.z, isEnemy: false, isFriendly: false });
            });
            // Each new one with the health kept with their character (sheets/characterLibrary.js), then everyone told.
            db.run('SELECT 1', () => getGameSystem(async (sErr, system) => {
              if (!sErr) for (const p of placed) await claimHealth(db, io, { system, ...p });
              io.emit('default_loaded', { locationId: data.locationId, floorIndex: data.floorIndex, updates });
              emitUpdate({ isRhombusOnly: true });
            }));
          });
        });
      });
    });

    socket.on('battle_map_move', (data) => {
      const info = userSockets.get(socket.id);
      if (info && info.currentBattleMapId) {
        io.emit('battle_map_moved', { userName: info.userName, x: data.x, z: data.z, locationId: info.currentBattleMapId, floorIndex: info.currentFloorIndex });
      }
    });

    socket.on('ping_location', (data) => {
      const info = userSockets.get(socket.id);
      io.emit('location_pinged', {
        owner: info ? info.userName : socket.id,
        x: data.x, y: data.y, z: data.z,
        color: data.color || '#ff0000',
        size: data.size || 1,
        battle_map_id: data.battle_map_id || null,
        floor_index: data.floor_index !== undefined ? data.floor_index : null
      });
    });

    socket.on('drawMeasurement', (data) => {
      const info = userSockets.get(socket.id);
      io.emit('measurementUpdated', formatMeasurementPayload(data, info ? info.userName : null, socket.id));
    });

    // An attack picked on the map answered by its to-hit (6c4d2, 8b5c): a d20 in DICE_ROLLER, or a gear line's HIT from the
    // sheet (the user, 2026-12-01). HIT or MISS against what it was aimed at; a HIT waits for its character's damage (8b5c,
    // 8b6a), from now, in place of that character's last; a MISS lets it go. Said in the log (the user, 2026-11-25): the target
    // and HIT or MISS, what it was against the GM's alone. Gives what each line adds. Its first die (`die`: { face, sides }) under the
    // game's criticals (`rule`, criticals.js criticalFor; none, its total alone) may make it CRITICAL, kept with the hit for its damage, as may
    // the target's condition (`on`, criticals.js criticalOn), said to everyone: they see it on the token.
    // `made` a gear line's HIT (skillHit.js): one that is a skill's roll says itself whether it was critical, and one to stay under whether it hit;
    // `says` whether the GM reads what it hit by, which its damage may.
    const settleAttack = (attack, total, rule = null, die = {}, on = null, { made = { dice: [], value: total }, says = false } = {}) => {
      const { won, says: called } = hitSays(made);
      const by = wonBy(made, attack.ac);
      const judged = judgeHit(rule, { total, against: attack.ac, ...die, on, won, says: called, ...(won === null ? {} : { by }) });
      const { hit, critical } = judged;
      const kept = hitKept(made, { hit, against: attack.ac });
      if (hit) hitsWaiting.set(attack.userName, characterKey(attack.as), { targetId: attack.targetId, critical, won: kept, until: Date.now() + HIT_WAITS_MS });
      else hitsWaiting.letGo(attack.userName, characterKey(attack.as));
      const verdict = verdictOf(judged);
      // The lowest face missing is everyone's to read; the highest hitting a defense it fell short of, the GM's (criticals.js judgeHit).
      const because = becauseOf(judged);
      const heard = becauseOf({ because: judged.because === LOWEST ? LOWEST : null, by: judged.by });
      const aimedAt = ` → ${String(attack.targetName || 'THE TARGET').toUpperCase()}`;
      const versus = won === null ? ` · VS ${attack.defense || 'AC'} ${attack.ac}` : '';
      return { hit, critical, won: kept, gmTail: `${aimedAt}${versus} · ${verdict}${because}${hit && says ? ` · BY ${by}` : ''}`, playersTail: `${aimedAt} · ${verdict}${heard}`, board: boardOf('TO HIT', verdict) };
    };
    /** The condition on an attack's target that makes a hit made `way` by a character with sheet `data` critical, or null; asked only in a game with one that does. */
    const criticalOnTarget = (definition, attack, way, data, cb) => {
      if (!conditionsSay(definition)) return cb(null);
      return db.get('SELECT conditions FROM locations WHERE id = ?', [attack.targetId], (err, row) => {
        cb(err || !row ? null : criticalOn(definition, parseTokenConditions(row.conditions).map((c) => c.id), way, data));
      });
    };
    /**
     * The game's criticals for an attack answered by a plain d20, read on its attacker's sheet (their own, or the NPC's they attack AS), or
     * on none where they have no sheet, and its target's condition that makes a hit critical; null in a game that says nothing of them, a built-in one always.
     */
    const criticalsFor = (attack, cb) => getGameSystem((err, system) => {
      const definition = err ? null : customSystems.definitionOf(system);
      if (!criticalOf(definition)) return cb(null);
      const [sql, params] = attack.as != null
        ? ['SELECT cs.data, loc.conditions, loc.hp_current, loc.hp_max, loc.hp_temp, loc.melee_ac, loc.ranged_ac FROM npc_sheet_links l JOIN character_sheets cs ON cs.id = l.sheet_id JOIN locations loc ON loc.id = l.location_id WHERE l.location_id = ? AND cs.is_npc = 1 AND cs.system = ?', [attack.as, system]]
        : ['SELECT data FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0', [attack.userName, system]];
      return db.get(sql, params, (e, row) => {
        let data = {};
        try { data = JSON.parse((!e && row && row.data) || '{}'); } catch { /* read on none */ }
        const token = attack.as != null ? Promise.resolve(row || null) : new Promise((ok) => {
          db.get("SELECT hp_current, hp_max, hp_temp, melee_ac, ranged_ac FROM locations WHERE shape = 'rhombus' AND owner = ? ORDER BY (battle_map_id IS NULL) DESC LIMIT 1", [attack.userName], (e2, mine) => ok((!e2 && mine) || null));
        });
        token.then((on) => (attack.as != null ? wornOn(db, { runtime: customSystems, system, token: on }) : numbersIn(customSystems, system, on))).then((worn) => {
          const seen = worn.wear(data);
          criticalOnTarget(definition, attack, attack.attackType, seen, (on) => cb(criticalFor(definition, seen), on));
        });
      });
    });
    /** The attack's animation for everyone: from the attacker's token on the target's map to the target, HIT (CRITICAL) or MISS. */
    const announceAttack = (attack, hit, total, critical = false) => {
      const info = userSockets.get(socket.id);
      // The attacker's rhombus on the same map as the target (players get one rhombus per battle map + world).
      const onBattleMap = attack.targetBattleMapId !== null && attack.targetBattleMapId !== undefined;
      const attackerSql = attack.as != null ? 'SELECT id, x, z FROM locations WHERE id = ?' : onBattleMap
        ? 'SELECT id, x, z FROM locations WHERE shape = "rhombus" AND owner = ? AND battle_map_id = ? AND floor_index = ?'
        : 'SELECT id, x, z FROM locations WHERE shape = "rhombus" AND owner = ? AND battle_map_id IS NULL';
      const attackerParams = attack.as != null ? [attack.as] : onBattleMap
        ? [info ? info.userName : null, attack.targetBattleMapId, attack.targetFloorIndex]
        : [info ? info.userName : null];
      db.get(attackerSql, attackerParams, (posErr, attackerRow) => {
        io.emit('attackResult', {
          hit,
          critical,
          // The window it was picked in, whose ATTACK ROLL box this ends, wherever it was rolled.
          attackerId: attack.window,
          attackerName: info ? info.userName : 'Unknown',
          targetId: attack.targetId,
          targetName: attack.targetName,
          attackType: attack.attackType,
          // Which animation, and its color's damage type (systemBuilder/attackWays.js); none for a plain d20.
          animation: attack.animation ?? null,
          damageType: attack.damageType ?? null,
          roll: total,
          ac: attack.ac,
          attackerPos: attackerRow ? { x: attackerRow.x, z: attackerRow.z } : null,
          // Their token, so a melee one is drawn dashing in and back.
          attackerToken: attackerRow ? attackerRow.id : null,
          targetPos: { x: attack.targetX, z: attack.targetZ },
          isBattleMap: onBattleMap,
        });
      });
    };

    socket.on('requestDiceRoll', (data) => {
      const { userName, diceCounts, modifiers, color } = data;
      lastRolls.drop((userSockets.get(socket.id) || {}).userName);
      const results = {};
      let diceTotal = 0;
      const rollParts = [];
      const allRolls = [];
      let firstDie = {};

      for (const [sides, count] of Object.entries(diceCounts)) {
        const s = parseInt(sides);
        const c = parseInt(count);
        if (c > 0) {
          rollParts.push(`${c}d${s}`);
          results[s] = [];
          for (let i = 0; i < c; i++) {
            const roll = Math.floor(cryptoRng() * s) + 1;
            results[s].push(roll);
            // With several kinds, the biggest: a d4 beside the d20 is a bonus.
            if (!(firstDie.sides >= s)) firstDie = { face: roll, sides: s };
            allRolls.push(roll);
            diceTotal += roll;
          }
        }
      }

      const modTotal = modifiers.reduce((a, b) => a + b, 0);
      const grandTotal = diceTotal + modTotal;
      let mathExpression = rollParts.join('+');
      if (modifiers.length > 0) mathExpression += ' ' + modifiers.map(m => m > 0 ? `+ ${m}` : `- ${Math.abs(m)}`).join(' ');

      // A roll made for an attack picked on the map is its to-hit (6c4d2), taken now so one roll answers it; made as an NPC
      // (ATTACK AS, 8b6a), the log names it as a built-in game's sheet attack does: "OGRE (The GM) rolled".
      const attack = pendingAttacks.get(socket.id);
      if (attack) pendingAttacks.delete(socket.id);
      const roller = attack && attack.asName ? `${attack.asName} (${identity.displayName(userName)})` : identity.displayName(userName);
      const diceBreakdown = allRolls.join('+');
      let finalString = `${roller} rolled ${mathExpression} [(${diceBreakdown})`;
      if (modTotal !== 0) finalString += ` ${modTotal > 0 ? '+' : '-'} ${Math.abs(modTotal)}`;
      finalString += ` = ${grandTotal}]`;

      const say = (rule, on = null) => {
        const settled = attack ? settleAttack(attack, grandTotal, rule, firstDie, on) : null;
        const hit = !!settled && settled.hit;
        const history = settled ? `${finalString}${settled.gmTail}` : finalString;
        const players = settled ? { historyText: `${finalString}${settled.playersTail}`, board: settled.board } : null;
        const broadcastData = {
          userName: identity.displayName(userName), account: userName, results, modifiers, color, total: grandTotal, historyString: history,
          ...(players ? { players } : {}),
        };
        db.run('INSERT INTO dice_rolls (username, total, results, color, historyString, players_history) VALUES (?, ?, ?, ?, ?, ?)',
          [userName, grandTotal, JSON.stringify(results), color, history, players ? players.historyText : null], (err) => {
            if (err) console.error('Error saving dice roll:', err);
            const board = settled ? { board: settled.board } : {};
            emitRoll(io, connections, isGmSocket, withThrow({ ...broadcastData, ...board }));
            // If this player had a pending attack, resolve it.
            if (attack) announceAttack(attack, hit, grandTotal, settled.critical);
          });
      };
      if (attack) criticalsFor(attack, say); else say(null);
    });

    socket.on('requestCustomDiceRoll', (data) => {
      const { userName, dieId, count, color } = data;
      lastRolls.drop((userSockets.get(socket.id) || {}).userName);
      const c = Math.max(1, Math.min(parseInt(count) || 1, 20));

      /** Roll a resolved { name, faces } and broadcast the result. */
      const rollAndBroadcast = ({ name, faces }) => {
        if (!Array.isArray(faces) || faces.length === 0) return;

        const rolledFaces = [];
        const landed = [];
        for (let i = 0; i < c; i++) {
          const idx = Math.floor(cryptoRng() * faces.length);
          rolledFaces.push(faces[idx].value);
          landed.push(idx);
        }

        // Only sum when every rolled face is a number; mixed or symbolic dice
        // report their faces verbatim with no total.
        const allNumeric = rolledFaces.every(v => v !== '' && !isNaN(Number(v)));
        const total = allNumeric ? rolledFaces.reduce((sum, v) => sum + Number(v), 0) : 0;
        const historyString = allNumeric
          ? `${identity.displayName(userName)} rolled ${c}×${name} [(${rolledFaces.join('+')}) = ${total}]`
          : `${identity.displayName(userName)} rolled ${c}×${name} [${rolledFaces.join(', ')}]`;

        // `results` is keyed by die name, not by side count as standard rolls
        // are, so the tray is told the shape to render via `diceSides`.
        const results = { [name]: rolledFaces };
        const diceSides = { [name]: faces.length };
        // Faces that aren't all numbers are what the tray's board says (6c4d1): APPLE · PEACH.
        const board = allNumeric ? null : { words: rolledFaces.map((v) => String(v).toUpperCase()).join(' · ') };
        const broadcastData = { userName: identity.displayName(userName), account: userName, results, diceSides, modifiers: [], color, total, historyString, ...(board ? { board } : {}) };

        db.run('INSERT INTO dice_rolls (username, total, results, color, historyString) VALUES (?, ?, ?, ?, ?)',
          [userName, total, JSON.stringify(results), color, historyString], (err2) => {
            if (err2) console.error('Error saving custom dice roll:', err2);
            io.emit('diceRollBroadcast', withThrow(broadcastData, { kinds: { [name]: { faces: faces.map((f) => ({ text: String(f.value) })), landed } } }));
          });
      };

      // A running custom system's own die (6c4a): rolled by the table's engine from the published
      // system, its symbols counted, into the same log and tray.
      if (typeof dieId === 'string' && dieId.startsWith('own:')) {
        getGameSystem((err, system) => {
          const definition = err ? null : customSystems.definitionOf(system);
          if (!definition) return;
          const made = tableRolls.rollMenuDice({ definition, dieId: dieId.slice(4), count: c, rng: cryptoRng, who: identity.displayName(userName) });
          if (!made || !made.ok) return;
          const broadcastData = { userName: identity.displayName(userName), account: userName, results: made.results, diceSides: made.diceSides, modifiers: [], color, total: made.total, historyString: made.historyText, ...(made.board ? { board: made.board } : {}) };
          db.run('INSERT INTO dice_rolls (username, total, results, color, historyString) VALUES (?, ?, ?, ?, ?)',
            [userName, made.total, JSON.stringify(made.results), color, made.historyText], (err2) => {
              if (err2) console.error('Error saving system dice roll:', err2);
              io.emit('diceRollBroadcast', withThrow(broadcastData, made.own));
            });
        });
        return;
      }

      // Built-ins resolve from code; GM dice from the DB. Either way the
      // definition comes from the server, never from the client, so a player
      // cannot roll a die that does not exist or forge its face values.
      if (systemDice.isBuiltinId(dieId)) {
        const die = systemDice.byId(dieId);
        if (die) rollAndBroadcast(die);
        return;
      }

      db.get('SELECT * FROM custom_dice WHERE id = ?', [dieId], (err, row) => {
        if (err || !row) return;
        try {
          rollAndBroadcast({ name: row.name, faces: JSON.parse(row.faces) });
        } catch {
          /* malformed faces JSON — drop the roll rather than crash the socket */
        }
      });
    });

    socket.on('purgeDiceHistory', (data) => {
      if (!data.token) return;
      jwt.verify(data.token, SECRET, (err, decoded) => {
        if (err || !isMainAdmin(decoded)) return;
        db.run('DELETE FROM dice_rolls', (err) => {
          if (err) console.error('Error purging dice rolls:', err);
          io.emit('diceRollHistory', []);
        });
      });
    });

    // --- Banking ---
    socket.on('requestBankBalance', (data) => {
      if (data && data.username) sendBankUpdate(data.username);
    });

    // ── Character Sheets ─────────────────────────────────────────────────────
    // Player self-service goes through the socket (identity = the socket's
    // registered userName, never a payload field) so a client can only ever
    // fetch or edit its own full sheet. Admin access is via REST.

    const getGameSystem = (cb) => {
      db.get(`SELECT value FROM global_settings WHERE key = 'game_system'`, (err, row) => {
        cb(err, row ? row.value : sheetTemplates.DEFAULT_SYSTEM);
      });
    };

    /**
     * The running system, with the catalogues in memory known to be that system's.
     *
     * The store holds one system at a time and is reloaded when the system changes, but a
     * price is money, so the shop handlers check rather than trust that the reload landed.
     * A mismatch reloads before anything is priced: pricing a Cyberpunk RED purchase from
     * the CWN book would charge a real balance for an item that game never had.
     */
    const getShopSystem = (cb) => {
      getGameSystem((err, system) => {
        if (err) return cb(err);
        if (shopPrices.systemLoaded() === system) return cb(null, system);
        // A failed read still loads the system with nothing uploaded, so carrying on is
        // safe: the shop is emptier than it should be, never wrong.
        catalogueDb.refresh(db, system, () => cb(null, system));
      });
    };

    // Linked fields (declared per-template) live in other systems: token HP
    // in locations, cash in bank_accounts. Overlay their live values onto the
    // sheet data at read time - they are never stored in the sheet's JSON.
    const overlayLinkedData = (username, system, data, cb) => {
      const linked = sheetTemplates.getLinkedFields(system);
      const out = { ...data };
      /**
       * Hand back the sheet with its derived fields recomputed.
       *
       * They are written on save, so a sheet last saved before a derived field existed
       * carries nothing for it - and a blank number field reads as 0, which is a wrong
       * answer rather than an absent one. MOVE showed every existing character as 0
       * metres until they happened to edit something.
       *
       * In memory only, on the way out. Nothing is written here: the next ordinary save
       * persists it, and until then the sheet at least states the truth.
       */
      const done = (result, tokenRow) => {
        sheetTemplates.applyDerived(system, result);
        // And what reads the token's numbers, as every roll of theirs reads them (sheets/tokenNumbers.js).
        cb(wantsToken ? shownWith(customSystems, system, result, tokenRow) : result);
      };
      const wantsToken = Object.values(linked).some(s => sheetTemplates.TOKEN_SOURCES.has(s));
      const wantsCash = Object.values(linked).includes('bank_balance');
      const afterToken = (tokenRow) => {
        sheetTemplates.fillTokenFields(linked, tokenRow, out);
        if (!wantsCash) return done(out, tokenRow);
        // The account in this sheet's own system: a sheet shows the money of its game.
        bank.get(db, username, system, (err, account) => {
          Object.entries(linked).forEach(([fieldId, source]) => {
            if (source === 'bank_balance') out[fieldId] = account ? account.balance : 0;
          });
          done(out, tokenRow);
        });
      };
      if (!wantsToken) return afterToken(null);
      db.get(
        `SELECT hp_current, hp_max, hp_temp, melee_ac, ranged_ac FROM locations WHERE shape = 'rhombus' AND owner = ?
         ORDER BY (battle_map_id IS NULL) DESC LIMIT 1`,
        [username],
        (err, tokenRow) => afterToken(err ? null : tokenRow)
      );
    };

    // --- Vehicle seating ---
    //
    // Seating is shared: anyone can put anyone in a seat, because piling into a car is a
    // decision the table makes out loud and the window only records it. Getting *out* is
    // yours alone (or the GM's), and that is enforced here rather than by hiding a button
    // — a client can send whatever it likes.
    // Any system with vehicles, not CWN alone. The active system travels with the call:
    // only one is ever live, and a table that has played both should not find last
    // campaign's cars on this campaign's roster.
    const withVehicles = (cb) => getGameSystem((err, system) => {
      if (err || !vehicleSystems.hasVehicles(system)) return;
      cb(system);
    });

    /** Re-derive every badge and tell the room, so no one is looking at a stale car. */
    const afterSeatingChange = (usernames, system) => {
      vehicleState.syncAll(db, () => {
        usernames.filter(Boolean).forEach(u => io.emit('sheetUpdated', { username: u }));
        emitUpdate({ isRhombusOnly: true });
        io.emit('vehicleSeatingChanged');
      }, system);
    };

    socket.on('requestVehicleRoster', (payload) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.userName) return;
      withVehicles((system) => vehicleState.roster(
        db,
        (data) => socket.emit('vehicleRoster', data),
        system,
        // Which map the player is looking at, so the invite list offers the friendly NPCs
        // in front of them rather than every one in the city.
        { battleMapId: payload?.battleMapId ?? null, floorIndex: payload?.floorIndex ?? null },
      ));
    });

    socket.on('seatIn', (payload) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.userName || !payload) return;
      withVehicles((system) => {
        vehicleState.seatIn(db, {
          occupant: payload.occupant,
          owner: payload.owner,
          vehicleIndex: payload.vehicleIndex,
          seat: payload.seat,
          // Inviting a friendly NPC along instead of seating a person. Which token may be
          // invited is the resolver's call, not the client's.
          guestId: payload.guestId,
          system,
        }, (reason) => {
          if (reason) return socket.emit('vehicleSeatingError', { message: reason });
          afterSeatingChange([payload.occupant, payload.owner], system);
        });
      });
    });

    /**
     * Turn a friendly NPC out of a car.
     *
     * No permission check, unlike `seatOut`: that asymmetry protects a person's autonomy and
     * a token has none. So anyone may do this, which is what lets a GM undo whatever a
     * player has done with the invite.
     */
    socket.on('unseatGuest', (payload) => {
      if (!payload || !payload.guestId) return;
      withVehicles((system) => {
        vehicleState.unseatGuest(db, payload.guestId, () => afterSeatingChange([payload.owner], system));
      });
    });

    socket.on('seatOut', (payload) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.userName || !payload) return;
      const occupant = String(payload.occupant || '').trim();
      // The one asymmetry in the whole feature: anyone can seat you, only you get out.
      if (occupant !== info.userName && !isAdminSocket(socket)) {
        return socket.emit('vehicleSeatingError', { message: 'NOT_YOURS' });
      }
      withVehicles((system) => {
        vehicleState.seatOut(db, occupant, (reason) => {
          if (reason) return socket.emit('vehicleSeatingError', { message: reason });
          afterSeatingChange([occupant], system);
        }, system);
      });
    });

    socket.on('setVehicleMoving', (payload) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.userName || !payload) return;
      withVehicles((system) => {
        vehicleState.setMoving(db, {
          owner: payload.owner,
          vehicleIndex: payload.vehicleIndex,
          moving: !!payload.moving,
          system,
        }, (reason) => {
          if (reason) return socket.emit('vehicleSeatingError', { message: reason });
          afterSeatingChange([payload.owner], system);
        });
      });
    });

    // Damage and repair by hand. Unlike seating, which anyone may do to anyone, the hull
    // belongs to its owner — combat is what lets other people take a car apart.
    socket.on('setVehicleHp', (payload) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.userName || !payload) return;
      const owner = String(payload.owner || '').trim();
      if (owner !== info.userName && !isAdminSocket(socket)) {
        return socket.emit('vehicleSeatingError', { message: 'NOT_YOURS' });
      }
      withVehicles((system) => {
        vehicleState.adjustHp(db, {
          owner,
          vehicleIndex: payload.vehicleIndex,
          delta: payload.delta,
          system,
        }, (reason) => {
          if (reason) return socket.emit('vehicleSeatingError', { message: reason });
          afterSeatingChange([owner], system);
        });
      });
    });

    /**
     * Drive into something.
     *
     * No to-hit roll — driving into a thing is not an attack, it resolves and applies. The
     * ramming vehicle is never taken from the payload: it is whichever one the caller is
     * sitting in the driver's seat of, which is the entire permission model.
     */
    socket.on('ramVehicle', (payload) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.userName || !payload) return;
      withVehicles((system) => {
        const roll = rollEngine.executeRoll(
          rollEngine.resolveFormula(ram.RAM_FORMULA, {}),
          'sum',
          cryptoRng,
        );
        // The attack panel targets a token. Whether that resolves to a person or to the
        // car they are sitting in is the resolver's call, not the client's.
        const go = (targetUsername) => vehicleState.ram(db, {
          actor: info.userName,
          targetOwner: payload.owner,
          targetVehicleIndex: payload.vehicleIndex,
          targetUsername,
          damage: roll.total,
          system,
        }, (reason, out) => {
          if (reason) return socket.emit('vehicleSeatingError', { message: reason });

          // Both sides, always — the self-harm is the part a table forgets.
          let history =
            `${out.rammer.name} rams ${out.target.name} [${ram.RAM_FORMULA} = ${out.damage}] — ` +
            `both take ${out.damage}, no SP` +
            ` · ${out.rammer.name} ${out.rammerHp}/${out.rammer.hpMax}` +
            `${out.rammerWrecked ? ' WRECKED' : ''}` +
            ` · ${out.target.name} ${out.targetHp}/${out.target.hpMax ?? '?'}` +
            `${out.targetDown ? (out.target.isPerson ? ' DOWN' : ' WRECKED') : ''}`;
          if (out.injured.length) {
            history += ` · ${ram.RAM_INJURY} — ${out.injured.join(', ')} · GM: ROLL THE INJURY TABLE`;
          }
          history += out.movementContinues ? ' · movement continues' : ' · your vehicle stops';
          if (out.ridesAlong) history += ' · they may end up on your vehicle';

          db.run(
            'INSERT INTO dice_rolls (username, total, results, color, historyString) VALUES (?, ?, ?, ?, ?)',
            [info.userName, out.damage, JSON.stringify(roll.rolls), '#ff4444', history],
            () => {
              io.emit('diceRollBroadcast', withThrow({
                username: info.userName, total: out.damage, results: roll.rolls,
                color: '#ff4444', historyString: history,
                // What the rammed came to, as the log ends it (6c4d3).
                board: boardOf('RAM', out.targetDown ? (out.target.isPerson ? 'DOWN' : 'WRECKED') : null),
              }));
              afterSeatingChange([out.rammer.owner, payload.owner, targetUsername], system);
            }
          );
        });

        if (payload.targetId) {
          return db.get(
            `SELECT owner FROM locations WHERE id = ? AND shape = 'rhombus'`,
            [payload.targetId],
            (err, row) => (err || !row || !row.owner)
              ? socket.emit('vehicleSeatingError', { message: 'NO_SUCH_TARGET' })
              : go(row.owner),
          );
        }
        go(payload.username);
      });
    });

    /* ── Enemy vehicles ─────────────────────────────────────────────────────
     *
     * GM-only, which is what lets the whole thing skip the player path's permission
     * model: enemy pools and armour stay behind this gate, so there is nothing to
     * decide about what players may see. Attackers still get the cover badge on the
     * token, which already works.
     *
     * Keyed by NPC sheet id rather than username — see `enemyVehicles.js`.
     */
    const withEnemyVehicles = (cb) => {
      if (!isAdminSocket(socket)) return;
      withVehicles(cb);
    };

    /** Re-derive and tell the room, so nobody is looking at a stale enemy car. */
    const afterEnemyChange = (system) => {
      vehicleState.syncAll(db, () => {
        emitUpdate({ isRhombusOnly: true });
        io.emit('enemyVehiclesChanged');
      }, system);
    };

    socket.on('requestEnemyVehicles', (payload) => {
      withEnemyVehicles((system) =>
        enemyVehicles.roster(
          db,
          // Which map the GM is looking at. The vehicles have no position — they live on
          // sheets — but the tokens offered for their seats are filtered to this level.
          { battleMapId: payload?.battleMapId ?? null, floorIndex: payload?.floorIndex ?? null },
          (data) => socket.emit('enemyVehicles', data),
          system,
        ));
    });

    socket.on('seatEnemyToken', (payload) => {
      if (!payload) return;
      withEnemyVehicles((system) => {
        const done = (reason) => {
          if (reason) return socket.emit('vehicleSeatingError', { message: reason });
          afterEnemyChange(system);
        };
        // An empty pick means "empty this seat", which is a different statement from
        // seating nobody — the window sends the token it is removing.
        if (!payload.locationId) return enemyVehicles.unseatToken(db, payload.clearLocationId, done);
        enemyVehicles.seatToken(db, {
          locationId: payload.locationId,
          sheetId: payload.sheetId,
          vehicleIndex: payload.vehicleIndex,
          seat: payload.seat,
        }, done);
      });
    });

    socket.on('setEnemyVehicleHp', (payload) => {
      if (!payload) return;
      withEnemyVehicles((system) => {
        enemyVehicles.adjustHp(db, {
          sheetId: payload.sheetId,
          vehicleIndex: payload.vehicleIndex,
          delta: payload.delta,
          system,
        }, (reason) => {
          if (reason) return socket.emit('vehicleSeatingError', { message: reason });
          afterEnemyChange(system);
        });
      });
    });

    socket.on('setEnemyVehicleMoving', (payload) => {
      if (!payload) return;
      withEnemyVehicles((system) => {
        enemyVehicles.setMoving(db, {
          sheetId: payload.sheetId,
          vehicleIndex: payload.vehicleIndex,
          moving: !!payload.moving,
          system,
        }, (reason) => {
          if (reason) return socket.emit('vehicleSeatingError', { message: reason });
          afterEnemyChange(system);
        });
      });
    });

    // { peek: true } only reads (7d2b): what blinks on the rail mustn't make a sheet for someone with none, the GM
    // among them, or a long rest would count them as a character.
    socket.on('requestMySheet', (opts) => {
      const peek = opts?.peek === true;
      const info = userSockets.get(socket.id);
      if (!info || !info.userName) return;
      // Every answer carries the player's own token (8s3a), for the sheet's vitals strip; null with none on the map.
      // The rounds a condition has left only to the GM, as on the map.
      const sendSheet = (payload) => ownToken(db, info.userName, { rounds: !!info.isAdmin },
        (token) => socket.emit('sheetData', { ...payload, token }));
      getGameSystem((err, system) => {
        if (err) return;
        db.get(
          `SELECT * FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0`,
          [info.userName, system],
          (err2, row) => {
            if (err2) return;
            if (row) {
              overlayLinkedData(info.userName, system, JSON.parse(row.data || '{}'), (data) => {
                if (!vehicleSystems.hasVehicles(system)) return sendSheet({ ...row, data });
                // A gunner riding in someone else's car needs its mounts to fire them,
                // and cannot see the sheet those rows live on. Only the mounts travel.
                // Mounts are CWN's; Cyberpunk has none, so there is nothing to send.
                // The vehicle they are sitting in, so the sheet can show the badge:
                // occupancy is shared state now and no longer on the sheet itself.
                const withMounts = (next) => system === vehicleState.SYSTEM
                  ? vehicleState.getRideMounts(db, data, next)
                  : next(null);
                vehicleState.resolve(db, row.id, data, (inVehicle) => {
                withMounts((ride) => {
                  // Who you could be riding with. Anyone holding a sheet in this system,
                  // not just whoever is online: the car is read off their sheet, which
                  // exists whether or not they are currently connected.
                  db.all(
                    `SELECT username FROM character_sheets WHERE system = ? AND is_npc = 0 AND username != ? ORDER BY username`,
                    [system, info.userName],
                    (pErr, pRows) => {
                      const players = pErr || !pRows ? [] : pRows.map(r => r.username);
                      sendSheet({
                        ...row, data, ride, players,
                        inVehicle: inVehicle
                          ? { name: inVehicle.name, moving: inVehicle.moving, hp: inVehicle.hp, hpMax: inVehicle.hpMax }
                          : null,
                        // Ramming is the driver's action, so the attack panel needs to
                        // know whether this is the seat they are in.
                        driving: inVehicle && attackCwn.readOccupancy(data)?.seat === 'driver'
                          ? { name: inVehicle.name }
                          : null,
                      });
                    }
                  );
                });
                });
              });
            } else if (!peek) {
              // Auto-create a blank sheet on first open, carrying the portrait
              // over from the player's most recent sheet on another system
              db.get(
                `SELECT portrait_url, portrait_crop, token_ring FROM character_sheets WHERE username = ? AND is_npc = 0 ORDER BY updated_at DESC`,
                [info.userName],
                (err3, prev) => {
                  const portrait = prev ? prev.portrait_url : null;
                  db.run(
                    `INSERT INTO character_sheets (username, system, data, portrait_url, portrait_crop, token_ring) VALUES (?, ?, '{}', ?, ?, ?)`,
                    [info.userName, system, portrait, prev ? prev.portrait_crop : null, prev ? prev.token_ring : null],
                    function (err4) {
                      if (err4) return;
                      const newId = this.lastID;
                      overlayLinkedData(info.userName, system, {}, (data) => {
                        sendSheet({
                          id: newId, username: info.userName, system,
                          data, portrait_url: portrait, portrait_crop: prev ? prev.portrait_crop : null, is_npc: 0,
                        });
                      });
                    }
                  );
                }
              );
            }
          }
        );
      });
    });

    // Picking on a custom system's sheet (7a3a): who may do what is systemBuilder/picking.js's.
    // Their other characters, listed, played, begun or looked at. The last one's attack and HIT waiting for a roll go with them.
    const characters = {
      io, db, userSockets, isAdminSocket, getGameSystem,
      switched: (username) => {
        for (const [id, who] of userSockets) if (who.userName === username) pendingAttacks.delete(id);
        hitsWaiting.letGo(username, characterKey(null));
        sendBankUpdate(username);
      },
    };
    registerCharacterFileHandlers(socket, characters);
    registerCharacterLibraryHandlers(socket, characters);
    registerChoicesHandlers(socket, { io, db, userSockets, isAdminSocket, getGameSystem, getShopSystem, withMoney, sendBankUpdate, connections, isGmSocket, sayDone: (...said) => sayDone(...said) });
    // A condition's EACH TURN rolled by the player, or the GM for an NPC (8a9a2).
    registerTurnAskHandlers(socket, { io, db, userSockets, isAdminSocket, getGameSystem, emitUpdate });
    // THIS TURN's pips in INITIATIVE.EXE (2026-12-17): the GM everyone's, a player the characters'.
    registerTurnPipHandlers(socket, { db, userSockets, isAdminSocket, getGameSystem });

    socket.on('updateSheetField', (payload) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.userName) return;
      if (!payload || typeof payload.fieldId !== 'string') return;
      getGameSystem((err, system) => {
        if (err) return;
        stillPlayed(db, { system, username: info.userName, sheet: payload.sheet }, (still) => {
        if (!still) return;
        // A value the system gives the GM to set (a custom system's XP, say): the owner
        // sees it but cannot change it. The GM editing their own sheet still can.
        if (!sheetTemplates.playerMayEdit(system, payload.fieldId) && !isAdminSocket(socket)) return;
        // Linked fields are owned by other systems (token HP, bank) - never
        // stored in sheet JSON. The AC links are the writable ones: a sheet edit
        // routes to the player's token, keeping the token the source of truth.
        // Which columns it touches is the template's call - see acColumns.
        const linked = sheetTemplates.getLinkedFields(system);
        const linkSource = linked[payload.fieldId];
        if (linkSource === 'token_ac' || linkSource === 'token_ac_ranged') {
          const cols = sheetTemplates.acColumns(linked, { [payload.fieldId]: payload.value });
          if (!cols) return;
          // The sheet's own (2026-12-28): the GM's here, a player being refused above; the difference kept.
          if (defenseRuleOf(customSystems.definitionOf(system))) {
            db.get("SELECT id FROM locations WHERE shape = 'rhombus' AND owner = ? LIMIT 1", [info.userName], (e2, mine) => {
              if (!e2 && mine) typeDefense(db, { io, runtime: customSystems, tokenId: mine.id, to: { melee: cols.values[0], ranged: null } }).catch((e) => console.error('[defense]', e.message));
            });
            return;
          }
          db.run(
            `UPDATE locations SET ${cols.sets} WHERE shape = 'rhombus' AND owner = ?`,
            [...cols.values, info.userName],
            (e2) => {
              if (e2) return;
              emitUpdate({ isRhombusOnly: true });
              io.emit('sheetUpdated', { username: info.userName, system });
            }
          );
          return;
        }
        if (linkSource) return;
        // PLAYERS CHANGE GEAR (G6a): a player's inventory, with the switch off, is asked of the table first; the GM always may.
        const gearOff = payload.fieldId === 'inventory' && !isAdminSocket(socket)
          ? (done) => db.get('SELECT value FROM global_settings WHERE key = ?', [PLAYERS_GEAR_SETTING], (e, row) => done(!e && !!row && row.value === '0'))
          : (done) => done(false);
        gearOff((keepGear) => {
        // Through the queue rather than a bare read-then-write: a GM applying damage to
        // this same sheet while the player types would otherwise build its new blob from
        // data this edit had already replaced, and one of the two changes would vanish
        // with nothing reported. See sheets/mutate.js.
        let stunOverflow = 0;
        mutateSheetForUser(
          db,
          { username: info.userName, system },
          (data) => {
            // A stat set some way other than typing, while the character is being made (7c3b): a
            // number placed can't be typed over. Nothing to write, and the sheet shows it locked.
            if (!isAdminSocket(socket) && (lockedWhileCreating(customSystems.definitionOf(system), data).has(payload.fieldId) || lockedByLevels(customSystems.definitionOf(system), data).has(payload.fieldId))) return undefined;
            // A rank past where a new character may start (7f1c2): the GM's to give.
            if (!isAdminSocket(socket) && pastStart(customSystems.definitionOf(system), data, payload.fieldId, payload.value)) return undefined;
            // The inventory: which lines are their item made unique, and by whom and when (G5a), from what was stored.
            // With PLAYERS CHANGE GEAR off, a player's lines keep their columns as stored (G6a).
            const sent = keepGear && customSystems.definitionOf(system) ? keepColumns(data.inventory, payload.value, customSystems.definitionOf(system)) : payload.value;
            // The GM typing over a stat a new character's step sets (9d2a fix): theirs, and the step counts it done. Only the
            // GM gets here with one: a player's is refused above.
            Object.assign(data, withGmSet(customSystems.definitionOf(system), data, [payload.fieldId]));
            data[payload.fieldId] = payload.fieldId === 'inventory'
              ? withChanges(customSystems.definitionOf(system), data.inventory, sent, { by: info.userName, gm: isAdminSocket(socket) })
              : payload.value;
            // If the changed field is a max, clamp the paired current field.
            const curField = sheetTemplates.getMaxPairs(system)[payload.fieldId];
            if (curField && data[curField] !== undefined) {
              const newMax = Number(payload.value);
              if (Number(data[curField]) > newMax) data[curField] = newMax;
            }
            // Recompute derived fields (CP:R: EMP = Humanity / 10)
            sheetTemplates.applyDerived(system, data, payload.fieldId);
            // SR6: stun past the Stun Monitor overflows into Physical damage
            // (token HP). Clamp the track and carry the excess.
            if (system === 'shadowrun_6e' && payload.fieldId === 'stun_current') {
              const mon = Number(data.stun_monitor) || 0;
              const val = Number(data.stun_current) || 0;
              if (mon > 0 && val > mon) {
                stunOverflow = val - mon;
                data.stun_current = mon;
              }
            }
            return data;
          },
          (err3, data) => {
                if (err3 || !data) return;
                // Sheet name/description are the single source of truth for
                // the player's token label and info window - mirror them.
                if (payload.fieldId === identity.nameField(system) || payload.fieldId === 'description') {
                  identity.syncToken(db, system, info.userName, (changed) => {
                    if (changed) emitUpdate({ isRhombusOnly: true });
                  });
                }
                // Same for a single vehicle field edited on the sheet: everyone aboard is
                // looking at a badge derived from it.
                if (vehicleSystems.hasVehicles(system) && payload.fieldId.startsWith('vehicle')) {
                  vehicleState.syncAll(db, () => emitUpdate({ isRhombusOnly: true }), system);
                }
                // SR6 stun overflow lands on the token's Physical track, and the open sheets are told once it has
                // (8s3a: they showed the HP from before it).
                if (stunOverflow > 0) {
                  db.run(
                    `UPDATE locations SET hp_current = MAX(0, COALESCE(hp_current, 0) - ?)
                     WHERE shape = 'rhombus' AND owner = ?`,
                    [stunOverflow, info.userName],
                    () => { emitUpdate({ isRhombusOnly: true }); io.emit('sheetUpdated', { username: info.userName }); }
                  );
                }
                // CWN: armor fields drive the token AC (base + capped DEX
                // mod + shield). Only while armor_ac is set - otherwise the
                // token AC stays hand-managed.
                const effAc = system === 'cities_without_number' ? sheetTemplates.cwnEffectiveAc(data) : null;
                if (effAc !== null) {
                  db.run(
                    `UPDATE locations SET melee_ac = ?, ranged_ac = ? WHERE shape = 'rhombus' AND owner = ?`,
                    [effAc.melee, effAc.ranged, info.userName],
                    () => {
                      emitUpdate({ isRhombusOnly: true });
                      io.emit('sheetUpdated', { username: info.userName, system });
                    }
                  );
                } else {
                  // A custom system's feature may read what changed (a stat, a level) and move
                  // the token's maximum with it (systemBuilder/tokenMax.js, 7a5a3).
                  syncTokenMax(db, system, info.userName, (moved) => {
                    if (moved) emitUpdate({ isRhombusOnly: true });
                    io.emit('sheetUpdated', { username: info.userName, system });
                  });
                }
          }
        );
        });
        });
      });
    });

    // Bulk-apply imported fields to the caller's own sheet (import flow).
    // Same rules as updateSheetField, one write: linked fields refused,
    // derived fields recomputed.
    socket.on('importSheetFields', (payload) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.userName) return;
      if (!payload || typeof payload.fields !== 'object' || payload.fields === null) return;
      // Cyberware arrives as rows beside the fields, because it lives in one array rather
      // than a field per piece. An import of nothing but chrome is still an import.
      const cyber = Array.isArray(payload.cyberware) ? payload.cyberware.map(cyberware.normaliseRow) : null;
      getGameSystem((err, system) => {
        if (err) return;
        const linked = sheetTemplates.getLinkedFields(system);
        // The GM's values are left out of a player's import or batch edit, as from a single
        // edit: uploading a sheet does not set your own XP.
        const gm = isAdminSocket(socket);
        const definition = customSystems.definitionOf(system);
        // Their own XP only in a whole upload, where characters earn it (7d2c) or spend it (7f2a1), and only a whole amount.
        const uploadsXp = (k, v) => k === XP_KEY && payload.replace === true && keepsXp(definition) && xpFrom(v) !== null;
        const entries = Object.entries(payload.fields)
          .filter(([k, v]) => !linked[k] && (gm || sheetTemplates.playerMayEdit(system, k) || uploadsXp(k, v))
            && (typeof v === 'string' || typeof v === 'number'))
          // XP kept as a number, however it was written.
          .map(([k, v]) => [k, k === XP_KEY && xpFrom(v) !== null ? xpFrom(v) : v]);
        // A custom system's upload can name its picks too (7c6), checked again as they are written.
        const picks = definition && payload.picks && typeof payload.picks === 'object' ? payload.picks : null;
        if (entries.length === 0 && !cyber && !picks) return;
        // Through the queue: an import replaces the whole sheet, so a concurrent edit
        // does not merely lose a field, it disappears entirely. The occupancy carried
        // across a replace has to be read at write time too, or a player seated during
        // the import is turned out of their car by it.
        mutateSheetForUser(
          db,
          { username: info.userName, system },
          (existing) => {
            // A replace starts from empty rather than merging, so a skill dropped on the
            // source does not linger and a weapon row that no longer exists does not keep
            // its damage. What survives is state that is not character data at all:
            // occupancy says which car this player is sitting in, and re-importing a sheet
            // is not a statement about that. Dropping them would turn someone out of a
            // vehicle mid-session with no message. Nor are a custom system's GM-only fields
            // (4h2c): no upload carries them (its importer leaves them out), so a player's import
            // would otherwise wipe what the GM wrote there.
            const data = payload.replace
              ? Object.fromEntries(
                  Object.entries(existing).filter(([k]) => vehicleState.OCCUPANCY_FIELDS.includes(k)
                    || !sheetTemplates.playerMayEdit(system, k)),
                )
              : existing;
            // An upload made during the guided new character finishes it (7c2): taken as it is.
            // A batch edit leaves alone what a player may not type just now (7c3b).
            const locked = gm || payload.replace ? new Set() : new Set([...lockedWhileCreating(customSystems.definitionOf(system), existing), ...lockedByLevels(customSystems.definitionOf(system), existing)]);
            const allowed = entries.filter(([k, v]) => !locked.has(k) && (gm || payload.replace || !pastStart(customSystems.definitionOf(system), existing, k, v)));
            if (payload.replace) Object.assign(data, withUpload(customSystems.definitionOf(system), data));
            // The GM's batch, as their typing above (9d2a fix): a stat changed on a new character's step is theirs.
            if (gm && !payload.replace) Object.assign(data, withGmSet(customSystems.definitionOf(system), data, allowed.filter(([k, v]) => existing[k] !== v).map(([k]) => k)));
            allowed.forEach(([k, v]) => { data[k] = v; });
            sheetTemplates.applyDerivedAll(system, data, allowed.map(([k]) => k));
            if (cyber) data[cyberware.FIELD] = cyber;
            // A custom system's upload is the whole character (7c6), but for the inventory, which it adds to.
            if (definition && payload.replace) {
              if (existing.inventory !== undefined) data.inventory = inventoryAdded(existing.inventory, data.inventory);
              const whole = withImportedPicks(definition, data, picks, { whole: true });
              delete data._rolled;
              Object.assign(data, whole);
              // Its maximum the base for the levels it has, where health is per level (7d7c), once its picks say the level.
              const health = withUploadedHealth(definition, data, payload.fields[HEALTH_BASE_KEY]);
              Object.keys(data).forEach((k) => { if (!(k in health)) delete data[k]; });
              Object.assign(data, health);
              sheetTemplates.applyDerived(system, data);
            }
            // A PDF or a pasted block offers one line of cyberware, since a paper form
            // cannot hold rows. Read it into rows here rather than keeping a field the
            // template no longer has — and never over rows that already arrived, which
            // the Companion path fills in with costs this line cannot carry.
            // The printed form's numbered boxes, gathered into rows and then dropped. Both
            // systems store chrome as the same kind of row, so one gatherer reads both
            // forms - only the column labels differ, and those are the PDF's business.
            if (system === 'cyberpunk_red' || system === 'cities_without_number') {
              const fromForm = cyberware.fromFormFields(data);
              Object.keys(data).filter(cyberware.isFormField).forEach((k) => { delete data[k]; });
              if (fromForm.length && !Array.isArray(data[cyberware.FIELD])) {
                data[cyberware.FIELD] = fromForm;
              }
            }
            if (system === 'cyberpunk_red' && typeof data.cyberware_notes === 'string') {
              const fromLine = cyberware.fromNotes(data.cyberware_notes);
              if (fromLine.length && !Array.isArray(data[cyberware.FIELD])) {
                data[cyberware.FIELD] = fromLine;
              }
              delete data.cyberware_notes;
            }
            return data;
          },
          (err3, data) => {
                if (err3 || !data) return;
                if (entries.some(([k]) => k === identity.nameField(system) || k === 'description')) {
                  identity.syncToken(db, system, info.userName, (changed) => {
                    if (changed) emitUpdate({ isRhombusOnly: true });
                  });
                }
                const effAc = system === 'cities_without_number' ? sheetTemplates.cwnEffectiveAc(data) : null;
                const finish = () => syncTokenMax(db, system, info.userName, (moved) => {
                  if (moved) emitUpdate({ isRhombusOnly: true });
                  io.emit('sheetUpdated', { username: info.userName, system });
                  socket.emit('sheetImportApplied', { count: entries.length });
                });
                // Editing a vehicle changes what every badge showing it should say —
                // including the badges of passengers, whose sheets were not touched.
                if (vehicleSystems.hasVehicles(system) && entries.some(([k]) => k.startsWith('vehicle'))) {
                  return vehicleState.syncAll(db, () => {
                    emitUpdate({ isRhombusOnly: true });
                    if (effAc === null) return finish();
                    db.run(
                      `UPDATE locations SET melee_ac = ?, ranged_ac = ? WHERE shape = 'rhombus' AND owner = ?`,
                      [effAc.melee, effAc.ranged, info.userName], () => finish()
                    );
                  }, system);
                }
                if (effAc !== null) {
                  db.run(
                    `UPDATE locations SET melee_ac = ?, ranged_ac = ? WHERE shape = 'rhombus' AND owner = ?`,
                    [effAc.melee, effAc.ranged, info.userName],
                    () => { emitUpdate({ isRhombusOnly: true }); finish(); }
                  );
                } else {
                  finish();
                }
          }
        );
      });
    });

    // Roll a sheet field. Server-authoritative: the client sends only the
    // fieldId - the formula and the stat values come from the server-side
    // roll map and the STORED sheet, so a client can't inflate a roll. The
    // result flows through the same insert + broadcast as manual dice.
    /**
     * The sheet a roll is made from (4b5b3; asked for by the user 2026-10-07): the roller's own,
     * or, given an NPC token's `location_id`, that NPC's. The GM rolls for any NPC; a player only
     * for a friendly NPC the GM gave them (tokens/tokenAccess.js controls); anyone else is ignored,
     * as an unknown roll always was. `hp` is the token's current HP, for the wound penalties;
     * `forName` names the NPC in the log ("Ash rolled Shoot for Rex"); `updated` is what tells open
     * windows the sheet changed (LUCK spent, a jack locked); `tokenId` is the NPC's token, where an
     * attack from it starts (null for the roller's own token); `conditions` the token's, as stored
     * (none without a token). An NPC's `row` is its sheet as those conditions leave it (sheets/npcConditions.js), never written so:
     * `worn` puts them on the sheet as it is stored, and takes them off again; so too the token's hit points and defense, for what reads them
     * (sheets/tokenNumbers.js), an NPC's or a player's.
     */
    const rollSheetOf = (info, payload, system, cb) => {
      // What was typed under ✎ to be read may read them too, before it is on any sheet.
      const how = { also: [payload.text, payload.texts].map((t) => JSON.stringify(t ?? '')).join(' ') };
      /** Answered with the sheet as `worn` leaves it. */
      const answer = (worn, found) => {
        let { row } = found;
        try { if (worn.any) row = { ...row, data: JSON.stringify(worn.wear(JSON.parse(row.data || '{}'))) }; } catch { /* as it is stored */ }
        return cb({ ...found, worn, row });
      };
      const noToken = payload.location_id === undefined || payload.location_id === null;
      // The GM's NPC opened from the library (`npc_id`, 2026-12-15): rolled from its sheet, as its token where it is on one alone;
      // on none, or several, no token's hit or health is guessed at.
      if (noToken && payload.npc_id !== undefined && payload.npc_id !== null) {
        if (!isAdminSocket(socket)) return;
        db.get('SELECT id, npc_label, data FROM character_sheets WHERE id = ? AND is_npc = 1 AND system = ?', [payload.npc_id, system], (e, row) => {
          if (e || !row) return;
          db.all('SELECT location_id FROM npc_sheet_links WHERE sheet_id = ? LIMIT 2', [row.id], (e2, links) => {
            if (!e2 && links.length === 1) return rollSheetOf(info, { ...payload, location_id: links[0].location_id }, system, cb);
            let name = row.npc_label;
            try { name = JSON.parse(row.data || '{}').name || row.npc_label; } catch { /* its label */ }
            return answer(numbersIn(customSystems, system, null, how), { row, hp: null, forName: name || 'an NPC', updated: { npc_id: row.id, system }, tokenId: `sheet:${row.id}`, conditions: [] });
          });
        });
        return;
      }
      if (noToken) {
        db.get(`SELECT id, data FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0`, [info.userName, system], (e, row) => {
          if (e || !row) return;
          db.get(`SELECT hp_current, hp_max, hp_temp, melee_ac, ranged_ac, conditions FROM locations WHERE shape = 'rhombus' AND owner = ?
                  ORDER BY (battle_map_id IS NULL) DESC LIMIT 1`, [info.userName], (e2, hpRow) => {
            answer(numbersIn(customSystems, system, (!e2 && hpRow) || null, how), { row, hp: !e2 && hpRow ? hpRow.hp_current : null, forName: null, updated: { username: info.userName, system }, tokenId: null,
              conditions: !e2 && hpRow ? parseTokenConditions(hpRow.conditions) : [] });
          });
        });
        return;
      }
      // A token with no NPC sheet linked for this system (a player's, or none at all) is ignored
      // below, as is one the roller may not roll for.
      db.get(`SELECT id, name, shape, owner, controllers, hp_current, hp_max, hp_temp, melee_ac, ranged_ac, conditions FROM locations WHERE id = ?`, [payload.location_id], (e, loc) => {
        if (e || !loc) return;
        if (!isAdminSocket(socket) && !tokenAccess.controls(loc, info.userName)) return;
        db.get(`SELECT cs.id, cs.data FROM npc_sheet_links l JOIN character_sheets cs ON cs.id = l.sheet_id
                WHERE l.location_id = ? AND cs.is_npc = 1 AND cs.system = ?`, [loc.id, system], (e2, row) => {
          if (e2 || !row) return;
          let name = loc.name;
          try { name = JSON.parse(row.data || '{}').name || loc.name; } catch { /* the token's name */ }
          wornOn(db, { runtime: customSystems, system, token: loc, how }).then((worn) => answer(worn, {
            row, hp: loc.hp_current, forName: name || 'an NPC', updated: { npc_id: row.id, system }, tokenId: loc.id, conditions: parseTokenConditions(loc.conditions),
          }));
        });
      });
    };

    /**
     * Who rolls or reads (2026-12-12, the user: the GM's view of a player's sheet "should be the same as the user view in case the
     * GM needs to play as them"): the asker; or, for the GM naming a player (`username`, no token named), that player, so the
     * roll is from their sheet and in the log as theirs, as when they roll it themselves.
     */
    const rollerOf = (payload) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.userName) return info;
      const named = payload && typeof payload === 'object' && typeof payload.username === 'string' ? payload.username.trim() : '';
      if (!named || named === info.userName || !isAdminSocket(socket) || (payload.location_id !== undefined && payload.location_id !== null)) return info;
      return { ...info, userName: named };
    };

    // A line's DAMAGE or DICE as typed under ✎, read on the sheet it would roll from, without rolling (8a3c2): what the box's
    // words line says. The same sheet as ROLL (rollSheetOf: one's own, or an NPC one controls), answered to the asker alone.
    socket.on('readGearDice', (payload, ack) => {
      if (typeof ack !== 'function') return;
      const info = rollerOf(payload);
      if (!info || !info.userName || !payload || typeof payload !== 'object' || typeof payload.text !== 'string') return ack({ ok: false, error: 'Nothing to read' });
      const text = payload.text.slice(0, 200);
      getGameSystem((err, system) => {
        const definition = err ? null : customSystems.definitionOf(system);
        if (!definition) return ack({ ok: false, error: 'No built system is running' });
        rollSheetOf(info, payload, system, ({ row }) => {
          let data = {};
          try { data = JSON.parse(row.data || '{}'); } catch { /* read against nothing */ }
          ack(readGearDice(definition, data, text));
        });
      });
    });

    // Every DAMAGE and DICE on a sheet's gear read at once (8e1, gearRolls.js readGearLines): what each comes to on the sheet
    // ROLL would roll from, for the line's worked-out numbers and their ?, answered to the asker alone.
    socket.on('readGearLines', (payload, ack) => {
      if (typeof ack !== 'function') return;
      const info = rollerOf(payload);
      if (!info || !info.userName || !payload || typeof payload !== 'object') return ack({ ok: false, error: 'Nothing to read' });
      getGameSystem((err, system) => {
        const definition = err ? null : customSystems.definitionOf(system);
        if (!definition) return ack({ ok: false, error: 'No built system is running' });
        rollSheetOf(info, payload, system, ({ row }) => {
          let data = {};
          try { data = JSON.parse(row.data || '{}'); } catch { /* read against nothing */ }
          ack(readGearLines(definition, data, payload.texts));
        });
      });
    });

    /**
     * What the roll `id`, come to `result`, moves on the sheet it was made from (afterRoll.js), written at once: `say(words, moved)`, straight away
     * where it moves nothing. `on` is that sheet as rollSheetOf found it, `back` what the one before it moved, where this is one taken again.
     */
    const movedBy = ({ definition, system, row, worn, updated }, id, result, back, say) => {
      const npc = !updated.username;
      if (!movesAnything(definition, id, result, { npc, back })) { say([], []); return; }
      let done = null;
      let before = null;
      mutateSheet(db, row.id, (stored) => {
        before = { ...stored };
        done = moveAfter(definition, worn.wear(stored), id, result, { rng: cryptoRng, npc, back });
        const bare = worn.bare(done.data);
        sheetTemplates.applyDerived(system, bare);
        return bare;
      }, (e, stored) => {
        if (e || !stored) { say([], back); return; }
        io.emit('sheetUpdated', updated);
        // Its points do what they are set to: one it REACHES as any write's (sheets/mutate.js), one it CHANGES BY here, as − and + do.
        settleChange(db, { io, runtime: customSystems, sheetId: row.id, before, after: stored });
        say(done.words, done.moved);
      });
    };

    /** Who is behind a socket, for what a roll tells one person alone. */
    const nameOfSocket = (s) => (userSockets.get(s.id) || {}).userName ?? null;
    /**
     * A roll kept as its roller's last, and what its line offers them now: { offering } for its broadcast, or {}. `again` is what the one taken
     * is said and written with: { payload, info, say(taken), after?(sheet, made) }.
     */
    const offeredOn = (definition, sheet, user, last, again) => {
      const offers = offersShown(definition, sheet, last);
      const id = lastRolls.keep(user, last && { ...last, again });
      return offers.length ? { offering: { user, offer: { id, offers } } } : {};
    };

    // ROLL AGAIN, or a die added, on one's own last roll after seeing it (2026-12-29): paid for off the sheet as it is now, in the write
    // that checks it may be, and said as the roll was.
    socket.on('takeRollOffer', (asked, ack) => {
      const answer = (a) => { if (typeof ack === 'function') ack(a); };
      const user = nameOfSocket(socket);
      const gone = () => answer({ ok: false, error: 'That isn\'t offered on this roll any more' });
      const kept = user && asked && typeof asked === 'object' && typeof asked.feature === 'string' ? lastRolls.of(user, asked.id) : null;
      if (!kept) return gone();
      const { again } = kept;
      getGameSystem((err, system) => {
        const definition = err ? null : customSystems.definitionOf(system);
        if (!definition || system !== again.system) return gone();
        rollSheetOf(again.info, again.payload, system, ({ row, updated, worn }) => {
          let taken = null;
          mutateSheet(db, row.id, (stored) => {
            const last = lastRolls.of(user, asked.id);
            if (!last) return undefined;
            taken = takeOffer(definition, worn.wear(stored), last, asked.feature, cryptoRng);
            if (!taken.ok) return undefined;
            const after = (taken.counts && again.after && again.after(taken.data, taken.made)) || taken.data;
            taken.sheet = after;
            // Theirs from here on, so a second press before this is said takes nothing.
            lastRolls.keep(user, { ...taken.last, again });
            const bare = worn.bare(after);
            sheetTemplates.applyDerived(system, bare);
            return bare;
          }, (e) => {
            if (e || !taken) return gone();
            if (!taken.ok) return answer({ ok: false, error: taken.error });
            io.emit('sheetUpdated', updated);
            again.say(taken, offeredOn(definition, taken.sheet, user, taken.last, again));
            return answer({ ok: true });
          });
        });
      });
    });

    socket.on('requestSheetRoll', (payload, ack) => {
      const info = rollerOf(payload);
      if (!info || !info.userName) return;
      // Whose attacks and hits these are: the one asking, also where the GM rolls from a player's sheet.
      const roller = userSockets.get(socket.id).userName;
      // A gear roll is answered once in the log (9d6c2): { ok, hit }, `hit` whether it settled a waiting attack (null for none),
      // so CAST rolls a spell's DAMAGE after its HIT only where it didn't miss; { ok: false, error } where nothing was rolled.
      const answer = (a) => { if (typeof ack === 'function') ack(a); };
      // A line of gear's DAMAGE or DICE (8a3b) comes as { gear: { line, column } } in place of a field.
      const gear = payload && typeof payload === 'object' && payload.gear && typeof payload.gear === 'object' ? payload.gear : null;
      if (!payload || (typeof payload.fieldId !== 'string' && !gear)) return;
      getGameSystem((err, system) => {
        if (err) return;
        const custom0 = customSystems.definitionOf(system);
        if (gear) {
          if (!custom0) return;
          rollSheetOf(info, payload, system, ({ row, forName, tokenId, updated, conditions, worn }) => {
            let data;
            try { data = JSON.parse(row.data || '{}'); } catch { return; }
            // A spell's DAMAGE rolled after a cast higher (9d6a2): how many levels above, as CAST answered it.
            const above = Number.isInteger(gear.above) ? gear.above : 0;
            // A waiting attack's to-hit from the sheet (the user, 2026-12-01): a line's HIT, one d20 and what is added, rolled for
            // the character attacking (their own sheet, or the NPC's they attack AS), from the map's window or the sheet's own tab.
            const waitingAttack = pendingAttacks.answeredBy(socket.id, roller, characterKey(tokenId));
            // The DAMAGE of a critical hit still waiting rolls as one, once (criticals.js); never one aimed by itself, with no hit rolled.
            const rule = lineCritical(custom0, data, gear.line);
            // What it plays on the map: MELEE or RANGED, as the weapon or spell attacks (2026-12-22), whatever ⚔ ATTACK was sent as.
            const plays = linePlays(custom0, data, gear.line);
            const struck = rule && !(gear.aim === true && waitingAttack) && hitsWaiting.isCritical(roller, characterKey(tokenId)) ? struckBy(rule, plays.attackType, plays.spell) : {};
            // What its last HIT won by, for a DAMAGE that reads it (@hit_by): none for one aimed by itself, with no hit rolled.
            const own = lineHits(custom0, data, gear.line);
            const hitBy = gear.aim === true && waitingAttack ? undefined : hitsWaiting.wonWith(roller, characterKey(tokenId), own.key);
            const source = keeping(cryptoRng);
            const remake = (rng, how = {}) => rollGear(custom0, data, gear.line, gear.column, { rng, who: identity.displayName(info.userName), forName, above, ...struck,
              // What was picked beside its HIT (2026-12-29): ADVANTAGE, or whatever this game offers.
              changes: gear.changes,
              // And for one that is a skill's roll, all that skill's die asks for, against what it is aimed at.
              luck: gear.luck, conditions: onTokenWhole(customSystems.conditionsIn(system), conditions), against: waitingAttack ? waitingAttack.ac : null, hitBy, ...how });
            const made = remake(source.rng);
            if (!made.ok) return answer({ ok: false, error: made.error });
            // What the changes picked cost, off the sheet as it is now, as a field's roll takes it.
            if (made.spends && made.spends.length) patchSheet(db, row.id, (d) => costsPaid(d, made.spends), () => io.emit('sheetUpdated', updated));
            if (made.luck) mutateSheet(db, row.id, (d) => luckSpent(custom0, d, made.luck), (e5) => { if (!e5) io.emit('sheetUpdated', updated); });
            // A spell cast with no HIT (9d6c3a; approved mockup save-spell-target): its DAMAGE, sent aimed, uses the attack as a HIT
            // would, with nothing rolled to hit, so it reaches the target; the attack ends there, the animation drawn.
            const castAt = gear.aim === true && made.kind === 'damage' ? waitingAttack : null;
            if (castAt) {
              pendingAttacks.delete(castAt.window);
              hitsWaiting.set(roller, characterKey(castAt.as), { targetId: castAt.targetId, until: Date.now() + HIT_WAITS_MS });
              announceAttack({ ...castAt, ...plays }, true, made.value);
            }
            const aimed = isToHit(made) ? waitingAttack : null;
            if (aimed) pendingAttacks.delete(aimed.window);
            const color = typeof payload.color === 'string' ? payload.color : '#00ff00';
            // Who made it, by their character's name where the sheet has one (an NPC's is already its own).
            const character = typeof data.name === 'string' && data.name.trim() ? data.name.trim() : null;
            const from = { name: forName || character || identity.displayName(info.userName), what: made.line, user: info.userName };
            // `made` said: `hit`, what its damage did; `settled`, the attack it answered; `offered`, what may be done with it now, and `extra` the dice added;
            // `stands` false for one rolled again that the one before was kept over; `words`, what it moved.
            let moved = [];
            const send = (made, how = {}) => {
              if (!made.skill || how.stands === false) return sendNow(made, how);
              const { result, roll } = made.skill;
              return movedBy({ definition: custom0, system, row, worn, updated }, roll, how.settled ? { ...result, success: how.settled.hit } : result, moved,
                (words, now) => { moved = now; sendNow(made, { ...how, words }); });
            };
            const sendNow = (made, { hit = null, settled = null, offered = {}, extra = null, stands = true, words = [] } = {}) => {
              const tail = words.map((w) => ` · ${w}`).join('');
              if (made.toHit && stands) hitsWaiting.remember(roller, characterKey(tokenId), own.key, settled ? settled.won : hitKept(made));
              // IMPROVE BY USE, of the skill it was rolled with: what it was aimed at says whether it worked.
              if (made.skill && stands && updated.username) {
                const success = settled ? settled.hit : made.skill.result.success;
                mutateSheet(db, row.id, (d) => markedByRoll(custom0, d, made.field, success) || undefined, (e4, marked) => { if (!e4 && marked) io.emit('sheetUpdated', updated); });
              }
              const heard = extra ? extraHeard(gearHeard(made), extra) : gearHeard(made);
              const { results } = heard;
              // A HIT's damage (8b5c): what it did, said after the roll; the players' words where they differ.
              // After a SAVE's own line (9d6c3a), where it went goes on a line of its own.
              const to = made.history.includes('\n') ? '\n→ ' : ' → ';
              const history = `${settled ? `${made.history}${settled.gmTail}` : hit ? `${made.history}${to}${hit.words}` : made.history}${tail}`;
              const theirs = settled ? { historyText: `${made.players ? made.players.historyText : made.history}${settled.playersTail}`, board: settled.board }
                : hit && hit.players ? { historyText: `${made.history}${to}${hit.players}` } : made.players || null;
              const players = theirs && tail ? { ...theirs, historyText: `${theirs.historyText}${tail}` } : theirs;
              const broadcastData = {
                userName: identity.displayName(info.userName),
                account: info.userName,
                ...heard,
                color,
                historyString: history,
                ...(players ? { players } : {}),
                ...(settled ? { board: settled.board } : {}),
                ...offered,
              };
              // A skill's roll is thrown as one: its own dice, symbols and all.
              db.run(
                'INSERT INTO dice_rolls (username, total, results, color, historyString, players_history) VALUES (?, ?, ?, ?, ?, ?)',
                [info.userName, made.value, JSON.stringify(results), color, history, players ? players.historyText : null],
                function saved(err3) {
                  if (err3) console.error('Error saving gear roll:', err3);
                  else lastRolls.told(roller, offered.offering, this.lastID);
                  if (settled) announceAttack({ ...aimed, ...plays }, settled.hit, made.value, settled.critical);
                  answer({ ok: true, hit: settled ? settled.hit : null });
                  // A hit waiting under it (8w1): the line says which roll it is, tied to the hit first so the tray's ask finds it.
                  const rollId = !err3 && hit && hit.waiting ? this.lastID : null;
                  // A skill's roll is thrown as its own ROLL is, its own dice and symbols with it; typed dice land as they always have.
                  const landed = made.skill ? withThrow(broadcastData, extra ? undefined : made.skill.own) : broadcastData;
                  const lined = rollId ? { ...landed, rollId } : landed;
                  onLine(db, hit && hit.hitId, rollId, () => {
                    // A HEALING (2026-12-15), kept for its roller or the GM to send to who it heals.
                    const healing = err3 ? null : healableGear(made, customSystems.health(system));
                    if (healing) {
                      const kept = { roll_id: this.lastID, system, ...healing, from_name: from.name, by_user: info.userName };
                      return keepHealing(db, kept).then(() => ({ ...lined, healing: { user: info.userName, heal: healingShown(kept) } }), () => lined)
                        .then((said) => emitRoll(io, connections, isGmSocket, said, nameOfSocket));
                    }
                    // A DAMAGE that reached no target, kept for the GM to send on (8b7a).
                    return offerSend(err3 || hit ? null : this.lastID, sendableGear(made), { system, from: from.name, user: info.userName },
                      (gm) => emitRoll(io, connections, isGmSocket, gm ? { ...lined, gm } : lined, nameOfSocket));
                  });
                }
              );
            };
            // Only the hit of the character this sheet is (8b6a): one's own, or the NPC's it is rolled for.
            const waiting = made.kind === 'damage' ? hitsWaiting.take(roller, characterKey(tokenId)) : null;
            /** One said, answering the attack it was made for, where it was. */
            const settle = (one, said) => (aimed ? criticalOnTarget(custom0, aimed, plays.attackType, data, (on) => {
              send(one, { ...said, settled: settleAttack(aimed, one.value, rule, hitSays(one).die, on, { made: one, says: !!one.skill || own.reads }) });
            }) : send(one, said));
            const offered = offeredOn(custom0, data, roller, keptRoll(made, remake, source.draws), { system, info, payload, say: (taken, now) => {
              const one = gearSaidWith(taken.made, taken.words);
              const said = { offered: now, extra: taken.extra };
              // One that isn't kept leaves the attack as the one before answered it.
              return taken.counts ? settle(one, said) : send(one, { ...said, stands: false });
            } });
            if (aimed) return settle(made, { offered });
            if (!waiting) return send(made, { offered });
            hitOnTarget(db, { system, definition: custom0, health: customSystems.health(system), targetId: waiting.targetId, made, from, save: made.save || null, critical: !!struck.critical }, (hit) => {
              // Kept under CONFIRM (8b6b1): whoever shows the target's HEALTH reads it again.
              if (hit && hit.waiting) io.emit('waitingHitsChanged', { locationId: waiting.targetId });
              if (hit && hit.applied) {
                emitUpdate({ isRhombusOnly: true });
                if (hit.owner) io.emit('sheetUpdated', { username: hit.owner });
              }
              send(made, { hit, offered });
            });
          });
          return;
        }
        // A custom system's own rolls (6a2b): the roll its ROLLED BY gives the field, worked out
        // on the stored sheet with the server's secure dice, into the same log and tray.
        const custom = customSystems.definitionOf(system);
        if (custom) {
          rollSheetOf(info, payload, system, ({ row, forName, updated, conditions, tokenId, worn }) => {
            let data;
            try { data = JSON.parse(row.data || '{}'); } catch { return; }
            // The roll said to everyone and kept in the log; `sends`, what a feature's roll leaves to send to who they pick; `offered`, what may be
            // done with it now, and `extra` the dice added to it.
            const sayMade = (made, { sends = null, offered = {}, extra = null } = {}) => {
              const own = extra ? undefined : made.own;
              const color = typeof payload.color === 'string' ? payload.color : '#00ff00';
              const broadcastData = {
                userName: identity.displayName(info.userName),
                account: info.userName,
                color,
                // Its dice, the working and the board, and what players see where the target is kept from them (6c4h): each sent their own.
                ...(extra ? extraHeard(fieldHeard(made), extra) : fieldHeard(made)),
                ...offered,
              };
              db.run(
                'INSERT INTO dice_rolls (username, total, results, color, historyString, players_history) VALUES (?, ?, ?, ?, ?, ?)',
                [info.userName, made.total, JSON.stringify(broadcastData.results), color, made.historyText, made.players ? made.players.historyText : null],
                function saved(err3) {
                  if (err3) console.error('Error saving sheet roll:', err3);
                  else lastRolls.told(roller, offered.offering, this.lastID);
                  if (sends && !err3) {
                    // What it PUTS ON who they pick, sent from its line in the tray as a healing is.
                    const kept = { roll_id: this.lastID, system, ...sends, from_name: (typeof data.name === 'string' && data.name.trim()) || forName || identity.displayName(info.userName), by_user: info.userName };
                    const tell = (d) => emitRoll(io, connections, isGmSocket, withThrow(d, own), nameOfSocket);
                    keepHealing(db, kept).then(() => tell({ ...broadcastData, healing: { user: info.userName, heal: healingShown(kept) } }), () => tell(broadcastData));
                    return;
                  }
                  // A plain roll's total, kept for the GM to send on as damage of no type (8b7a).
                  const named = typeof data.name === 'string' && data.name.trim() ? data.name.trim() : null;
                  offerSend(err3 ? null : this.lastID, sendableField(made), { system, from: forName || named || identity.displayName(info.userName), user: info.userName },
                    (gm) => emitRoll(io, connections, isGmSocket, withThrow(gm ? { ...broadcastData, gm } : broadcastData, own), nameOfSocket));
                }
              );
            };
            // What the one taken after seeing it is said and written with: its line's end, and IMPROVE BY USE's mark.
            const source = keeping(cryptoRng);
            // What it moves on the sheet (afterRoll.js) is moved before it is said; taken again, what the one before moved is given back.
            let moved = [];
            const sayMoved = (made, words, how) => movedBy({ definition: custom, system, row, worn, updated }, made.roll, made.result, moved,
              (more, now) => { moved = now; sayMade(saidWith(made, [...words, ...more]), how); });
            const again = { system, info, payload, say: (taken, offered) => (taken.counts ? sayMoved : (one, words, how) => sayMade(saidWith(one, words), how))(taken.made, taken.words, { offered, extra: taken.extra }),
              after: (d, made) => (updated.username && payload.fieldId && markedByRoll(custom, d, payload.fieldId, made.result.success)) || d };
            // A roll a feature gives (2026-12-28, givenRoll.js): paid for in the same write, off the sheet as it is now.
            if (payload.given && typeof payload.given === 'object') {
              let given = null;
              let remake = null;
              mutateSheet(db, row.id, (stored) => {
                const d = worn.wear(stored);
                const make = (rng, how = {}) => givenRoll(custom, d, payload.given, {
                  fieldId: payload.fieldId, rollId: payload.rollId, changes: payload.changes, luck: payload.luck,
                  rng, who: identity.displayName(info.userName), forName, conditions: onTokenWhole(customSystems.conditionsIn(system), conditions), ...how,
                });
                remake = (rng, how) => { const r = make(rng, how); return r.ok ? r.made : r; };
                given = make(source.rng);
                if (!given.ok || given.data === d) return undefined;
                const kept = worn.bare(given.data);
                sheetTemplates.applyDerived(system, kept);
                return kept;
              }, async (e6, stored) => {
                if (e6 || !given) return;
                if (!given.ok) { socket.emit('choicesRefused', { error: given.error }); return; }
                if (stored) io.emit('sheetUpdated', updated);
                const whose = updated.npc_id ? { npc: { id: updated.npc_id }, locationId: tokenId } : { username: updated.username };
                const on = given.putsOn && !given.putsOn.picked
                  ? await putOnThemselves(db, { io, runtime: customSystems, system, who: whose }, given.putsOn).catch((e7) => { console.error('[sheet roll] condition not put on:', e7.message); return null; }) : null;
                sayMoved(given.made, [given.paid, on], { sends: keptToSend(given, null), offered: offeredOn(custom, given.data, roller, keptRoll(given.made, remake, source.draws), again) });
              });
              return;
            }
            // LUCK set aside on the strip (8c5a): spent on this roll, where the game's luck is on it and there are enough; refused
            // (nothing rolled) otherwise, as the strip only offers what may be spent. Worked out as TRY IT works it (8t1b, sheetRoll.js).
            const make = (rng, how = {}) => fieldRoll(custom, data, {
              fieldId: payload.fieldId, rollId: payload.rollId, changes: payload.changes, luck: payload.luck,
              rng, ...how, who: identity.displayName(info.userName), forName,
              // The token's conditions as the game runs them (6b3b): HURT -1 on all rolls; each with its number (8d1b3), for @value.
              conditions: onTokenWhole(customSystems.conditionsIn(system), conditions),
            });
            const rolled = make(source.rng);
            if (!rolled.ok) return;
            const { made } = rolled;
            // The points spent, off the sheet as it is now.
            if (rolled.luck) {
              mutateSheet(db, row.id, (d) => luckSpent(custom, d, rolled.luck), (e5) => {
                if (!e5) io.emit('sheetUpdated', updated);
              });
            }
            // IMPROVE BY USE (7f3a1): a player's stat rolled as MARKED BY says is marked, on the sheet as it is now.
            if (updated.username) {
              mutateSheet(db, row.id, (d) => markedByRoll(custom, d, payload.fieldId, made.result.success) || undefined, (e4, marked) => {
                if (!e4 && marked) io.emit('sheetUpdated', updated);
              });
            }
            // What the changes picked cost (6b3a): the stat changed on the sheet as it is now, as
            // CP:R's Luck is spent, and every window showing it told.
            if (made.spends.length) {
              patchSheet(
                db, row.id,
                (d) => costsPaid(d, made.spends),
                () => io.emit('sheetUpdated', updated)
              );
            }
            const remake = (rng, how) => { const r = make(rng, how); return r.ok ? r.made : r; };
            sayMoved(made, [], { offered: offeredOn(custom, data, roller, keptRoll(made, remake, source.draws), again) });
          });
          return;
        }
        const rollDef = sheetRolls.getRoll(system, payload.fieldId);
        if (!rollDef) return;
        db.get(`SELECT value FROM global_settings WHERE key = 'luck_negates_fumble'`, (lnErr, lnRow) => {
        const luckNegatesFumble = !lnErr && lnRow && lnRow.value === '1';
        rollSheetOf(info, payload, system, ({ row, hp, forName, updated }) => {
            const data = JSON.parse(row.data || '{}');
            // Declared LUCK: flat bonus and/or a 1-pip fumble shield. The
            // house rule (bonus spend also negates fumbles) is settings-gated.
            // Fumble negation (shield or bonus) only exists while the
            // house rule is on - off means a nat-1 always fumbles.
            const spend = sheetAttack.resolveLuckSpend(
              data.luck,
              Number.isInteger(payload.luck) ? payload.luck : 0,
              payload.luckNegate === true && luckNegatesFumble
            );
            const noFumble = spend.negate || (luckNegatesFumble && spend.bonus > 0);
            let outcome;
            let statField = null;
            try {
              // Skillplugs grant a skill while they are loaded (p64), overlaid on read the
              // way the chrome is, so the roll uses the better of the plug and what the
              // character earned. `withPlugs` hands back the same object when nothing is
              // running, so every other system and every unplugged character is untouched.
              const rollData = system === 'cities_without_number' ? skillplugs.withPlugs(data) : data;
              const resolved = rollEngine.resolveFormula(rollDef.formula, rollData, { allowNoDice: rollDef.shape === 'pool' });
              // First @field in the formula is the governing stat (armor
              // penalty applies to REF/DEX checks)
              const firstField = rollEngine.parseFormula(rollDef.formula).find(t => t.kind === 'field');
              statField = firstField ? firstField.field : null;
              if (spend.bonus > 0) resolved.modifiers.push({ label: 'luck', value: spend.bonus });
              resolved.modifiers.push(...sheetAttack.checkPenalties(data, statField, hp));
              // Chrome, as its own labelled term rather than folded into the stat, so the
              // breakdown says where the bonus came from.
              resolved.modifiers.push(...cyberEffects.formulaModifiers(data, rollDef.formula, system));
              outcome = rollEngine.executeRoll(resolved, rollDef.shape, cryptoRng, { noFumble });
              // The price of borrowed expertise. A natural 2 on a plug-augmented check is
              // an automatic failure "that no reroll ability can save", and the jack locks
              // up for the scene - so this overrides the total rather than modifying it,
              // and is deliberately checked AFTER the LUCK shield, which cannot save it.
              if (system === 'cities_without_number'
                  && skillplugs.crashes(data, 'skill', skillplugs.naturalOf(outcome, 'skill'))) {
                outcome = { ...outcome, critical: 'failure', plugCrash: true };
              }
            } catch (e) {
              return;
            }
            const luck = spend.total;
            const critTag = outcome.plugCrash ? ' — PLUG CRASH: AUTOMATIC FAILURE, JACK DOWN FOR THE SCENE'
              : outcome.critical === 'success' ? ' — CRITICAL!'
              : outcome.critical === 'failure' ? ' — FUMBLE!' : '';
            const luckTag = (spend.bonus > 0 ? ` (LUCK +${spend.bonus})` : '')
              + (spend.negate ? ' (LUCK: FUMBLE SHIELD)' : '');
            const woundTag = hp !== null && hp <= 0 ? ' (MORTALLY WOUNDED -4)'
              : hp !== null && Number(data.seriously_wounded) > 0 && hp <= Number(data.seriously_wounded) ? ' (WOUNDED -2)' : '';
            // A CWN save meets or beats the number on the sheet (sheets/rolls.js `target`, 6c4d3);
            // a crashed plug fails whatever the die says.
            const target = rollDef.target ? Number(data[rollDef.target]) : NaN;
            const met = Number.isFinite(target) && target > 0 ? !outcome.plugCrash && outcome.total >= target : null;
            const vsTag = met === null ? '' : ` — vs ${target}: ${met ? 'SUCCESS' : 'FAILURE'}`;
            const historyString =
              `${identity.displayName(info.userName)} rolled ${rollDef.label}${forName ? ` for ${forName}` : ''} [${outcome.breakdown} = ${outcome.total}]${luckTag}${woundTag}${vsTag}${critTag}`;
            // A crashed jack is down for the scene, so it has to outlive this roll.
            if (outcome.plugCrash) {
              patchSheet(
                db, row.id,
                { [skillplugs.LOCKED_FIELD]: true },
                () => io.emit('sheetUpdated', updated)
              );
            }
            // Spend the declared LUCK
            if (luck > 0) {
              // A subtraction, so it is computed against what the sheet says now rather
              // than against the copy this roll was resolved from.
              patchSheet(
                db,
                row.id,
                (d) => ({ luck: Math.max(0, (Number(d.luck) || 0) - luck) }),
                () => io.emit('sheetUpdated', updated)
              );
            }
            const color = typeof payload.color === 'string' ? payload.color : '#00ff00';
            const broadcastData = {
              userName: identity.displayName(info.userName),
              account: info.userName,
              results: outcome.rolls,
              modifiers: outcome.modTotal !== 0 ? [outcome.modTotal] : [],
              color,
              total: outcome.total,
              historyString,
              glitch: outcome.glitch ?? false,
              criticalGlitch: !!(outcome.glitch && outcome.critical === 'failure'),
              board: boardOf(rollDef.label.toUpperCase(), outcome.plugCrash ? 'PLUG CRASH' : met === null ? null : met ? 'SUCCESS' : 'FAILURE'),
            };
            db.run(
              'INSERT INTO dice_rolls (username, total, results, color, historyString) VALUES (?, ?, ?, ?, ?)',
              [info.userName, outcome.total, JSON.stringify(outcome.rolls), color, historyString],
              (err3) => {
                if (err3) console.error('Error saving sheet roll:', err3);
                io.emit('diceRollBroadcast', withThrow(broadcastData));
              }
            );
        });
        });
      });
    });

    // Roll an ability from an ability_list section. The client sends the
    // formula it built from the item's attr+die; the server resolves @field
    // references against the STORED sheet so attribute values can't be
    // spoofed by the client.
    socket.on('rollAbility', (payload) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.userName) return;
      if (!payload || typeof payload.formula !== 'string' || !payload.formula.trim()) return;
      const formula = payload.formula.trim();
      const label = typeof payload.label === 'string' && payload.label.trim() ? payload.label.trim() : 'Ability';
      const shape = formula.startsWith('pool:') ? 'pool' : 'normal';
      getGameSystem((err, system) => {
        if (err) return;
        rollSheetOf(info, payload, system, ({ row, forName }) => {
            const data = JSON.parse(row.data || '{}');
            let outcome;
            try {
              const resolved = rollEngine.resolveFormula(formula, data, { allowNoDice: shape === 'pool' });
              outcome = rollEngine.executeRoll(resolved, shape, cryptoRng);
            } catch (e) {
              return;
            }
            const historyString = `${identity.displayName(info.userName)} rolled ${label}${forName ? ` for ${forName}` : ''} [${outcome.breakdown} = ${outcome.total}]`;
            const broadcastData = {
              userName: identity.displayName(info.userName),
              account: info.userName,
              results: outcome.rolls,
              modifiers: outcome.modTotal !== 0 ? [outcome.modTotal] : [],
              color: '#00ff00',
              total: outcome.total,
              historyString,
              glitch: outcome.glitch ?? false,
              criticalGlitch: !!(outcome.glitch && outcome.critical === 'failure'),
              // Named by the window that rolled it (6c4d3), kept to a board's sensible length.
              board: boardOf(label.slice(0, 40).toUpperCase()),
            };
            db.run(
              'INSERT INTO dice_rolls (username, total, results, color, historyString) VALUES (?, ?, ?, ?, ?)',
              [info.userName, outcome.total, JSON.stringify(outcome.rolls), '#00ff00', historyString],
              () => io.emit('diceRollBroadcast', withThrow(broadcastData))
            );
        });
      });
    });

    // Resist Drain after casting a spell (SR6). Client sends the numeric DV
    // and the tradition secondary attribute (e.g. 'logic' for Hermetics). The
    // server rolls WIL + attr as a d6 pool, computes net drain = DV - hits
    // (min 0), and writes it to stun_current with overflow into Physical HP.
    socket.on('resistDrain', (payload) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.userName) return;
      const drainValue = Number(payload?.drainValue);
      const attr = typeof payload?.attr === 'string' ? payload.attr.trim() : '';
      const label = typeof payload?.label === 'string' && payload.label.trim() ? payload.label.trim() : 'Drain';
      if (!Number.isFinite(drainValue) || drainValue <= 0 || !attr) return;
      getGameSystem((err, system) => {
        if (err) return;
        db.get(
          `SELECT id, data FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0`,
          [info.userName, system],
          (err2, row) => {
            if (err2 || !row) return;
            const data = JSON.parse(row.data || '{}');
            // Resistance pool: WIL + tradition secondary attr (both from stored sheet)
            const formula = `pool:@willpower+@${attr}`;
            let outcome;
            try {
              const resolved = rollEngine.resolveFormula(formula, data, { allowNoDice: true });
              outcome = rollEngine.executeRoll(resolved, 'pool', cryptoRng);
            } catch (e) { return; }
            const netDrain = Math.max(0, drainValue - outcome.hits);
            // Apply net drain to stun track, overflow into Physical
            const stunMax = Number(data.stun_monitor) || 0;
            const stunCur = Number(data.stun_current) || 0;
            const stunAfter = stunCur + netDrain;
            let stunOverflow = 0;
            if (stunMax > 0 && stunAfter > stunMax) {
              stunOverflow = stunAfter - stunMax;
              data.stun_current = stunMax;
            } else {
              data.stun_current = stunAfter;
            }
            const drainTag = netDrain === 0 ? ' — no drain' : ` — ${netDrain} Stun damage${stunOverflow > 0 ? ` (${stunOverflow} overflow → Physical)` : ''}`;
            const historyString = `${identity.displayName(info.userName)} resists ${label} [${outcome.breakdown}]${drainTag}`;
            const broadcastData = {
              userName: identity.displayName(info.userName),
              account: info.userName,
              results: outcome.rolls,
              modifiers: [],
              color: '#ffcc00',
              total: outcome.hits,
              historyString,
              glitch: outcome.glitch ?? false,
              criticalGlitch: !!(outcome.glitch && outcome.critical === 'failure'),
              board: boardOf('DRAIN', netDrain === 0 ? 'NO DRAIN' : `${netDrain} STUN`),
            };
            patchSheet(
              db,
              row.id,
              // Drain is damage taken, so it accumulates against the current track rather
              // than replacing it with a figure worked out before the roll resolved.
              (d) => ({
                stun_current: Math.min(
                  Number(d.stun_monitor) || stunMax,
                  Math.max(0, (Number(d.stun_current) || 0) + netDrain),
                ),
              }),
              (err3) => {
                if (err3) return;
                db.run(
                  'INSERT INTO dice_rolls (username, total, results, color, historyString) VALUES (?, ?, ?, ?, ?)',
                  [info.userName, outcome.hits, JSON.stringify(outcome.rolls), '#ffcc00', historyString],
                  () => {
                    io.emit('diceRollBroadcast', withThrow(broadcastData));
                    // With overflow, the open sheets are told once the token's HP has changed too, not before it (8s3a).
                    if (stunOverflow > 0) {
                      db.run(
                        `UPDATE locations SET hp_current = MAX(0, COALESCE(hp_current, 0) - ?)
                         WHERE shape = 'rhombus' AND owner = ?`,
                        [stunOverflow, info.userName],
                        () => { io.emit('dataUpdated'); io.emit('sheetUpdated', { username: info.userName }); }
                      );
                    } else {
                      io.emit('sheetUpdated', { username: info.userName });
                    }
                  }
                );
              }
            );
          }
        );
      });
    });

    // Public card for another player's token. Server-filtered to the template's
    // public fields - combat-sensitive values never leave the server. Safe for
    // spectators (allowlisted above).
    socket.on('requestQuickSheet', (data) => {
      if (!data || !data.username) return;
      getGameSystem((err, system) => {
        if (err) return;
        db.get(
          `SELECT username, system, data, portrait_url FROM character_sheets
           WHERE username = ? AND system = ? AND is_npc = 0`,
          [data.username, system],
          (err2, row) => {
            if (err2) return;
            if (!row) return socket.emit('quickSheetData', { username: data.username, exists: false });
            socket.emit('quickSheetData', {
              username: row.username,
              system: row.system,
              portrait_url: row.portrait_url,
              exists: true,
              fields: sheetTemplates.filterPublicData(row.system, row.data),
            });
          }
        );
      });
    });

    // A token's health under a custom system's model, for its HEALTH folder (systemBuilder/
    // healthView.js). The full view, numbers and notes, goes to whoever may change that
    // token's health: the GM, a player granted editing, or the token's owner. Everyone else
    // gets the description. Over the socket rather than a route because the socket is where a
    // player's identity is known in every mode; a player in non-secure mode has no login to
    // send with a request. Answers only the asker.
    socket.on('requestHealthView', (data) => {
      const info = userSockets.get(socket.id);
      if (!info || !data || !Number.isInteger(Number(data.location_id))) return;
      const locationId = Number(data.location_id);
      getGameSystem((err, system) => {
        if (err) return;
        const health = customSystems.health(system);
        const reply = (view) => socket.emit('healthView', { location_id: locationId, ...view });
        if (!health) return reply({ model: null });
        db.get(`SELECT id, shape, owner, controllers, hp_current, hp_max, hp_temp FROM locations WHERE id = ?`, [locationId], (e2, loc) => {
          if (e2 || !loc || !RHOMBUS_SHAPES.includes(loc.shape)) return;
          const playerToken = loc.shape === 'rhombus' && !!loc.owner;
          // Whoever may change it sees it whole: the GM, the token's owner, and a player the GM
          // gave control of a friendly NPC (tokens/tokenAccess.js, 4b5b1).
          const full = isAdminSocket(socket) || (playerToken && loc.owner === info.userName) || tokenAccess.controls(loc, info.userName);
          const send = (row) => {
            let sheet = {};
            try { sheet = row ? JSON.parse(row.data || '{}') : {}; } catch { sheet = {}; }
            reply(healthView(health, { current: loc.hp_current, max: loc.hp_max, temp: loc.hp_temp }, sheet,
              { full, hpWord: customSystems.wordIn(system, 'hp', 'short', 'HP') }));
          };
          if (playerToken) {
            db.get(`SELECT data FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0`,
              [loc.owner, system], (e3, row) => send(e3 ? null : row));
          } else {
            db.get(`SELECT cs.data FROM npc_sheet_links l JOIN character_sheets cs ON cs.id = l.sheet_id
                    WHERE l.location_id = ? AND cs.system = ?`, [loc.id, system], (e3, row) => send(e3 ? null : row));
          }
        });
      });
    });

    /**
     * A token's conditions as this viewer may see them (4e2a2), under every system. Whoever may
     * change them (the GM, the token's owner, a player given a friendly NPC) gets the rounds left
     * and each condition's modifiers; everyone else gets which conditions, as the token list shows.
     */
    socket.on('requestTokenConditions', (data) => {
      const info = userSockets.get(socket.id);
      if (!info || !data || !Number.isInteger(Number(data.location_id))) return;
      const locationId = Number(data.location_id);
      db.get(`SELECT id, shape, owner, controllers, conditions FROM locations WHERE id = ?`, [locationId], (e1, loc) => {
        if (e1 || !loc || !RHOMBUS_SHAPES.includes(loc.shape)) return;
        const full = isAdminSocket(socket) || (loc.shape === 'rhombus' && !!loc.owner && loc.owner === info.userName) || tokenAccess.controls(loc, info.userName);
        const on = parseTokenConditions(loc.conditions);
        // Which, and each one's number (8d3a: everyone sees it, as on the map); the rounds left and the modifiers for whoever may change it.
        if (!full) return socket.emit('tokenConditions', { location_id: locationId, full: false, conditions: on.map(({ id, value }) => (value ? { id, value } : { id })) });
        getGameSystem((err, system) => {
          if (err) return;
          const offered = new Map(customSystems.conditionsIn(system).map((c) => [c.id, c]));
          // Each modifier with what it changes in the game's words (8d3a): SPEED, not its id.
          const def = customSystems.definitionOf(system);
          const names = def ? namesOf(def) : new Map();
          socket.emit('tokenConditions', {
            location_id: locationId,
            full: true,
            conditions: on.map((c) => ({ ...c, modifiers: offered.has(c.id) ? offered.get(c.id).modifiers.map((m) => (names.has(m.target) ? { ...m, label: names.get(m.target) } : m)) : [] })),
          });
        });
      });
    });

    // Admin: seed an NPC sheet from a token (enemy_rhombus / friendly_rhombus).
    // Creates a character_sheets row pre-filled with the token's name, description
    // and current HP, then links it to the location via npc_sheet_links.
    socket.on('generateNpcSheet', (data) => {
      const callerInfo = userSockets.get(socket.id);
      if (!callerInfo || (!callerInfo.isAdmin && !elevatedUsers.has(callerInfo.userName))) return;
      if (!data || !data.location_id) return;
      const { location_id } = data;
      db.get(`SELECT * FROM locations WHERE id = ?`, [location_id], (err, loc) => {
        if (err || !loc) return;
        getGameSystem((err2, system) => {
          if (err2) return;
          const label = loc.name || `Token #${location_id}`;
          // Tier package (per-system power level) seeds stats/skills/armor/
          // weapons plus token HP and DV. Systems without tiers keep the
          // bare token-mirroring sheet.
          // A custom system's tier is worked out for the level the GM chose (tierRolls.js);
          // the built-in ones take no level.
          const tier = npcTiers.buildTier(system, data.tier, data.level);
          const randomHeadshot = headshots.randomHeadshot(loc.shape);
          const sheetData = {
            name: loc.name || '',
            description: loc.description || '',
            ...(tier ? tier.data : {
              hp: loc.hp_current ?? loc.hp_max ?? 0,
              hp_max: loc.hp_max ?? 0,
            }),
          };
          // As a sheet made in the library is: a custom system's formulas, and where its stress or sanity starts, worked out at once.
          if (!sheetTemplates.isBuiltIn(system)) sheetTemplates.applyDerived(system, sheetData, null);
          const insertSheet = () => db.run(
            `INSERT INTO character_sheets (username, system, data, is_npc, npc_label, portrait_url)
             VALUES (?, ?, ?, 1, ?, ?)`,
            [callerInfo.userName, system, JSON.stringify(sheetData), label, randomHeadshot],
            function (err3) {
              if (err3) return;
              const sheetId = this.lastID;
              db.run(
                `INSERT INTO npc_sheet_links (location_id, sheet_id) VALUES (?, ?)
                 ON CONFLICT(location_id) DO UPDATE SET sheet_id = excluded.sheet_id`,
                [location_id, sheetId],
                (err4) => {
                  if (err4) return;
                  // Its defense is its sheet's, where the game says so.
                  syncTokenDefense(db, { io, runtime: customSystems, tokenId: location_id });
                  // Its token has a face now, on everyone's map.
                  emitUpdate({ isRhombusOnly: true });
                  socket.emit('npcSheetGenerated', { location_id, sheet_id: sheetId, system, npc_label: label, tier: tier ? tier.tierId : null, portrait_url: randomHeadshot, sheet_name: sheetData.name || null, sheet_description: sheetData.description || null });
                }
              );
            }
          );
          if (tier && system === 'cyberpunk_red') {
            // Tiered CP:R NPCs get their token tuned: HP pool + DVs.
            // Melee DV comes from the sheet (base + DEX + Evasion; base per
            // the take-10 house-rule toggle) - the GM can still override it
            // any time via EDIT_DV.
            db.get(`SELECT value FROM global_settings WHERE key = 'melee_dv_take10'`, (sErr, sRow) => {
              const meleeDv = sheetAttack.staticMeleeDv(tier.data, !sErr && sRow?.value === '1');
              db.run(
                `UPDATE locations SET hp_current = ?, hp_max = ?, melee_ac = ?, ranged_ac = ? WHERE id = ?`,
                [tier.hp, tier.hp, meleeDv, tier.dv.ranged, location_id],
                () => { emitUpdate({ isRhombusOnly: true }); insertSheet(); }
              );
            });
          } else if (tier) {
            // Other systems (CWN): the tier's own defense values stand - no
            // CP:R melee-DV formula, no take-10 house rule. A custom system's tier may
            // leave HP or defense out (null), which keeps the token's own; so does a custom
            // system with token health or combat turned off (3b6d).
            const hp = customSystems.partIn(system, 'token_health') ? tier.hp : null;
            const dv = customSystems.partIn(system, 'combat') ? tier.dv : { melee: null, ranged: null };
            db.run(
              `UPDATE locations SET hp_current = COALESCE(?, hp_current), hp_max = COALESCE(?, hp_max),
               melee_ac = COALESCE(?, melee_ac), ranged_ac = COALESCE(?, ranged_ac) WHERE id = ?`,
              [hp, hp, dv.melee, dv.ranged, location_id],
              () => { emitUpdate({ isRhombusOnly: true }); insertSheet(); }
            );
          } else {
            insertSheet();
          }
        });
      });
    });

    socket.on('markFirstPayDone', (data) => {
      if (!data || !data.username) return;
      withBankSystem((system) => bank.markFlag(db, data.username, system, 'first_pay_done', () => {}));
    });

    socket.on('markHighRollerDone', (data) => {
      if (!data || !data.username) return;
      withBankSystem((system) => bank.markFlag(db, data.username, system, 'high_roller_done', () => {}));
    });

    /**
     * Whose account a player-facing money handler may touch: their own, and only their own.
     *
     * These three used to read `data.username` - whatever name arrived in the message -
     * and act on that account. Nothing checked that the sender was that person, and the
     * socket middleware above only filters spectators, so any connected client could move
     * money in anybody's account by naming them.
     *
     * The identity comes from `userSockets`, which is populated at `identify` only after
     * the token is verified. `data.username` is now ignored rather than rejected, because
     * the bank window still sends it and the two behave identically for the only case
     * that was ever legitimate: a player acting on themselves.
     *
     * This is not the admin path. Admins move other people's money through
     * adminUpdateBank and adminPayPlayers, both of which verify an admin token.
     */
    const ownAccount = () => {
      const info = userSockets.get(socket.id);
      return info && info.userName ? info.userName : null;
    };

    /**
     * Tell the player why the bank did nothing: not enough to withdraw, or debt or a balance
     * below zero where the currency allows neither (bank/moneyRules.js reasons).
     */
    const refuseMoney = (action, reason, money) =>
      socket.emit('bankRefused', { action, reason, currency: money.currency ? money.currency.id : null });

    socket.on('withdrawFunds', (data) => {
      const username = ownAccount();
      if (!username || !data || !data.amount) return;
      const amount = parseFloat(data.amount);
      if (isNaN(amount) || amount <= 0) return;
      withMoney(data, (money) => money.get(username, (err, account) => {
        if (err) return;
        const plan = moneyRules.withdraw(account || { balance: 0, debt: 0 }, amount, money.rules);
        if (!plan.ok) return refuseMoney('withdraw', plan.reason, money);
        money.adjust(username, plan.moved, (err2) => {
          if (!err2) sendBankUpdate(username);
        });
      }));
    });

    socket.on('borrowFunds', (data) => {
      const username = ownAccount();
      if (!username || !data || !data.amount) return;
      const amount = parseFloat(data.amount);
      if (isNaN(amount) || amount <= 0) return;
      withMoney(data, (money) => {
        const plan = moneyRules.borrow(null, amount, money.rules);
        if (!plan.ok) return refuseMoney('borrow', plan.reason, money);
        money.adjust(username, plan.moved, (err) => {
          if (!err) sendBankUpdate(username);
        });
      });
    });

    socket.on('payDebt', (data) => {
      const username = ownAccount();
      if (!username || !data || !data.amount) return;
      const amount = parseFloat(data.amount);
      if (isNaN(amount) || amount <= 0) return;
      withMoney(data, (money) => money.get(username, (err, account) => {
        if (err || !account) return;
        const plan = moneyRules.payDebt(account, amount);
        if (!plan.ok) return;
        money.adjust(username, plan.moved, (err2) => {
          if (!err2) sendBankUpdate(username);
        });
      }));
    });

    /**
     * Check out a shop cart: everything bought and sold there, settled as one.
     *
     * The only way a player buys or sells: the cart. (A single BUY or SELL is a cart of one;
     * the buyFromShop / sellToShop handlers it replaced are gone.) Who is paying comes from the
     * verified socket, what things cost from the server's own prices, what the player owns
     * from their stored sheet. The account moves ONCE, by the difference between what is
     * bought and what is sold, and nothing moves unless every line is good - see
     * shops/checkout.js.
     *
     * Order of writes: the sheet loses what was sold before the bank changes, since being
     * paid and keeping the goods is the outcome worth ordering against. What was bought is
     * placed here too when the window asks (`place: true`, 8n6a): in the same write as the
     * sale, before the bank, in the game that took the money, and refused before anything is
     * charged when it won't fit (`no_room`). A window that doesn't ask still places it itself.
     */
    socket.on('checkoutShop', (data) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.userName) return;
      if (!data || data.locationId === undefined) return;

      const username = info.userName;
      const refuse = (reason, extra) =>
        socket.emit('shopCheckout', { ok: false, reason, ...(extra || {}) });
      const sells = Array.isArray(data.sells) ? data.sells : [];
      // The server places what is bought (8n6a), where the window asks it to.
      const places = data.place === true;

      /**
       * A checkout's changes onto the sheet as it is now, with what follows from them worked out, as an ordinary write does
       * (importSheetFields): a ring bought gives its features, one sold takes them away (8n6b; the sale's write skipped it).
       */
      const withDerivedPatch = (system, patch) => (current) => {
        const next = { ...current, ...patch };
        sheetTemplates.applyDerivedAll(system, next, Object.keys(patch));
        return next;
      };

      /**
       * The sheet's changes for a checkout planned as `lines`: the sale's, and with `places` what was bought, placed on the
       * sheet as the sale leaves it; null for none. Refused (and null back as `false`) when something bought won't fit.
       */
      const sheetPatch = (system, sheetData, sale, lines) => {
        const salePatch = sale ? sale.patch : {};
        if (!places) return sale ? salePatch : null;
        const placed = shopGive.placePurchases(system, lines, { ...sheetData, ...salePatch });
        if (!placed.ok) { refuse('no_room', { message: placed.reason, itemId: placed.itemId }); return false; }
        return { ...salePatch, ...placed.patch };
      };

      /**
       * The checkout in a custom system's currencies (3c2a4c, shops/checkout.js
       * planCheckoutInCurrencies): every catalogue priced in its own currency, every currency
       * the cart touches settled on its own account, a shortfall covered only as that currency
       * allows. `settle` and `expectedNet` come keyed by currency. As above, the sheet loses
       * what was sold before any account changes.
       */
      const checkoutInCurrencies = ({ system, catalogues, sale, sheetRow, sheetData }) => {
        bankCurrencies.all(db, username, system, (aErr, held) => {
          if (aErr) return refuse('no_account');
          const keyed = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : undefined);
          const plan = shopCheckout.planCheckoutInCurrencies({
            buys: data.buys,
            priceOf: shopPrices.priceOf,
            shelved: catalogues,
            sale,
            currencyOf: (catalogue) => customSystems.catalogueCurrencyIn(system, catalogue),
            accounts: Object.fromEntries(held.map((a) => [a.id, a])),
            settle: keyed(data.settle) || {},
            expectedNet: keyed(data.expectedNet),
          });
          if (!plan.ok) {
            const { ok, ...why } = plan;
            return refuse(plan.reason, why);
          }
          const pay = () => {
            const moves = Object.entries(plan.currencies);
            let left = moves.length;
            let failed = false;
            moves.forEach(([id, c]) => bankCurrencies.put(db, username, system, id, c.balance, c.debt, (wErr) => {
              if (failed) return;
              if (wErr) { failed = true; return refuse('write'); }
              left -= 1;
              if (left) return;
              sendBankUpdate(username);
              if (patch) io.emit('sheetUpdated', { username, system });
              socket.emit('shopCheckout', {
                ok: true,
                placed: places,
                buys: plan.lines,
                currencies: plan.currencies,
                sold: sale ? sale.sold : [],
                fromBody: sale ? sale.fromBody : 0,
              });
            }));
          };
          const patch = sheetPatch(system, sheetData, sale, plan.lines);
          if (patch === false) return;
          if (!patch) return pay();
          patchSheet(db, sheetRow.id, withDerivedPatch(system, patch), (pErr) => {
            if (pErr) return refuse('write');
            pay();
          });
        });
      };

      getShopSystem((sysErr, system) => {
        if (sysErr) return refuse('no_system');
        // Nothing to pay with or be paid in while the running system has the bank off.
        if (!customSystems.partIn(system, 'bank')) return refuse('no_bank');
        // A custom system that turned its shops off has none to buy from.
        if (!shopsOpen(system)) return refuse('no_shops');

        // The building's type in this game (8a7b3c1): the game's own shop it is here, else its shared type.
        locationShops.buildingIn(db, data.locationId, system,
          (err, found) => {
            const loc = found && { ...found, building_type: locationShops.typeIn(customSystems.definitionOf(system), found.building_type, found.shop) };
            // A building whose type this game turned off is not a shop here (it keeps the type,
            // for when the type comes back), and a catalogue it turned off is on no shelf.
            // A building of no type is no shop either (8a7b3c1; it used to get as far as "not sold").
            if (err || !loc || !loc.building_type || !customSystems.buildingIn(system, 'types', loc.building_type)) return refuse('no_shop');
            // And the shelf of each of the game's own item types sold at this kind of building (8a7a2, SOLD AT).
            const definition = customSystems.definitionOf(system);
            const catalogues = [
              ...buildingTypes.shelvedCatalogues(loc.building_type).filter((c) => customSystems.buildingIn(system, 'catalogues', c)),
              ...(definition ? typeShelvesAt(definition, loc.building_type) : []),
            ];
            // What it buys back (8a7b1b): what it sells, or with BUYS ANYTHING every shelf this game prices.
            const bought = boughtAt(definition, loc.building_type, catalogues,
              buildingTypes.CATALOGUES.filter((c) => c.shelved && customSystems.buildingIn(system, 'catalogues', c.id)).map((c) => c.id));
            if (!catalogues.length && !bought.length) return refuse('not_sold');

            db.all(
              'SELECT key, value FROM global_settings WHERE key IN (?, ?)',
              [shopPurchase.OVERDRAFT_RULE, shopBuyback.BUYBACK_SETTING],
              (rErr, rows) => {
                const setting = (key) => {
                  const row = !rErr && rows ? rows.find((r) => r.key === key) : null;
                  return row ? row.value : null;
                };
                const overdraftAllowed = setting(shopPurchase.OVERDRAFT_RULE) === '1';
                const globalPct = setting(shopBuyback.BUYBACK_SETTING);

                db.get(
                  `SELECT id, data FROM character_sheets
                   WHERE username = ? AND system = ? AND is_npc = 0`,
                  [username, system],
                  (sErr, sheetRow) => {
                    // A sheet is needed to sell from, and to place on (8n6a); buying placed by the window never needed one here.
                    let sale = null;
                    let sheetData = null;
                    if (sells.length || places) {
                      if (sErr || !sheetRow) return refuse('no_sheet');
                      try { sheetData = JSON.parse(sheetRow.data || '{}'); } catch { return refuse('no_sheet'); }
                    }
                    if (sells.length) {
                      sale = shopSell.planSale({
                        data: sheetData, items: sells, catalogues: bought,
                        locationPct: loc.buyback_pct, globalPct, system,
                      });
                      if (!sale.ok) return refuse(sale.reason, { itemId: sale.itemId, ...(sale.message ? { message: sale.message } : {}) });
                    }
                    // A spell outside their classes, or in their book already (9d3e, shops/spellTrade.js): refused before anything is charged.
                    if (definition && Array.isArray(data.buys) && data.buys.length) {
                      let mine = sheetData;
                      if (!mine) { try { mine = JSON.parse((sheetRow && sheetRow.data) || '{}'); } catch { mine = {}; } }
                      const no = buyRefusal(definition, mine, data.buys.map((b) => ({ name: b && shopPrices.labelOf(b.catalogue, b.itemId), qty: Number(b && b.qty), catalogue: b && b.catalogue, fields: b ? shopPrices.fieldsOf(b.catalogue, b.itemId) : {} })));
                      if (no) return refuse('not_for_them', { message: no });
                    }

                    // A custom system with currencies of its own prices each catalogue in its
                    // currency and settles each on its own account (3c2a4c).
                    if (customSystems.currenciesIn(system).length) {
                      return checkoutInCurrencies({ system, catalogues, sale, sheetRow, sheetData });
                    }

                    bank.get(db, username, system,
                      (bErr, account) => {
                        if (bErr) return refuse('no_account');
                        const plan = shopCheckout.planCheckout({
                          buys: data.buys,
                          priceOf: shopPrices.priceOf,
                          shelved: catalogues,
                          sale,
                          balance: account ? Number(account.balance) || 0 : 0,
                          debt: account ? Number(account.debt) || 0 : 0,
                          overdraftAllowed,
                          settle: data.settle,
                          expectedNet: data.expectedNet,
                        });
                        if (!plan.ok) {
                          const { ok, ...why } = plan;
                          return refuse(plan.reason, why);
                        }

                        const payBank = () => {
                          bank.put(db, username, system, plan.balance, plan.debt, (wErr) => {
                            if (wErr) return refuse('write');
                            sendBankUpdate(username);
                            if (patch) io.emit('sheetUpdated', { username, system });
                            // Placed here already where the window asked (8n6a); else the window places what was bought once it reads this.
                            socket.emit('shopCheckout', {
                              ok: true,
                              placed: places,
                              buys: plan.lines,
                              buyTotal: plan.buyTotal,
                              payout: plan.payout,
                              net: plan.net,
                              settled: plan.settled,
                              balance: plan.balance,
                              debt: plan.debt,
                              sold: sale ? sale.sold : [],
                              fromBody: sale ? sale.fromBody : 0,
                            });
                          });
                        };

                        const patch = sheetPatch(system, sheetData, sale, plan.lines);
                        if (patch === false) return;
                        if (!patch) return payBank();
                        patchSheet(db, sheetRow.id, withDerivedPatch(system, patch), (pErr) => {
                          if (pErr) return refuse('write');
                          payBank();
                        });
                      },
                    );
                  },
                );
              },
            );
          },
        );
      });
    });

    /**
     * What the shopper may buy and sell of a custom system's items (9d3e, shops/spellTrade.js), for the shop window to say before the
     * cart: { ok, buy: { name: { classes, no?, warn? } }, sell: { name: why not } }, of their own sheet.
     */
    socket.on('shopTrade', (_payload, ack) => {
      const info = userSockets.get(socket.id);
      if (typeof ack !== 'function') return;
      if (!info || !info.userName) return ack({ ok: false });
      getShopSystem((err, system) => {
        const definition = err ? null : customSystems.definitionOf(system);
        if (!definition) return ack({ ok: false });
        db.get('SELECT data FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0', [info.userName, system], (e, row) => {
          if (e || !row) return ack({ ok: false });
          let mine = {};
          try { mine = JSON.parse(row.data || '{}'); } catch { return ack({ ok: false }); }
          const shelved = typesOf(definition).flatMap((t) => shopPrices.entriesIn(`type:${t.id}`).map((l) => ({ name: l.name, catalogue: `type:${t.id}`, fields: l.fields })));
          ack({ ok: true, ...tradeFor(definition, mine, shopOwned.ownedItems(mine, system), shelved) });
        });
      });
    });

    /**
     * Read a catalogue a GM pasted or uploaded, and say what would happen.
     *
     * Nothing is stored. The same parser that would save it runs here, so what a GM is
     * shown in the preview is literally what they would get - a preview built from a
     * second, gentler implementation would be a preview that can lie.
     */
    /**
     * How a catalogue's prices are read under `system`: in each catalogue's currency for a
     * custom system with currencies of its own (3c2a4d), as they always were otherwise.
     */
    /**
     * How a catalogue is read in this game: its currencies' prices; a section per item type where it makes its own (8a7a1),
     * their dice read with its names; and every section known, so one that is neither a shelf nor a type is said.
     */
    const ownTypesIn = (system) => { const def = customSystems.definitionOf(system); return def && ownTypes(def) ? typesOf(def) : []; };
    const catalogueOptions = (system) => {
      const def = customSystems.definitionOf(system);
      const names = def ? namesOf(def) : new Map();
      return {
        ...(customSystems.currenciesIn(system).length ? { currencyOf: (catalogue) => customSystems.catalogueCurrencyIn(system, catalogue) } : {}),
        types: ownTypesIn(system),
        names: { known: (n) => names.has(n), refused: (n) => `@${n} isn't one of this system's names` },
        shelves: buildingTypes.CATALOGUES.map((c) => c.id),
      };
    };

    socket.on('previewCatalogue', (data) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.isAdmin) return;
      getGameSystem((sysErr, system) => {
        if (sysErr) return previewCatalogue(data, {}, null, null);
        // The draft, where ADD NEW LINES TO ITEMS would put them (8a7a4a); none for a built-in game.
        systemsStore.getSystem(db, system, (dErr, sys) => previewCatalogue(data, catalogueOptions(system), customSystems.definitionOf(system), dErr || !sys ? null : sys.draft));
      });
    });

    const previewCatalogue = (data, options, definition, draft) => {
      const read = catalogueParse.parseCatalogue(data && data.text, options);
      // Held against the game's own items (8a7a3c1): exact copies and items kept out of the shops left out, as the save does.
      const held = againstItems(read.sections, definition);
      const parsed = { ...read, sections: held.sections };

      // An id that already exists in the book is an override rather than an addition, and
      // the GM should be told before they save rather than after.
      // A type's section by its name (8a7a1): GUNS, not type:guns.
      const typeLabel = new Map((options.types || []).map((t) => [`type:${t.id}`, String(t.label || t.id).toUpperCase()]));
      const summary = Object.entries(parsed.sections).map(([catalogue, entries]) => ({
        catalogue,
        count: entries.length,
        overrides: shopPrices.overridesIn(catalogue, entries),
        ...(typeLabel.has(catalogue) ? { label: typeLabel.get(catalogue) } : {}),
      }));

      socket.emit('cataloguePreview', {
        format: parsed.format,
        sections: parsed.sections,
        problems: parsed.problems,
        notes: parsed.notes,
        summary,
        ...(held.onSale || held.leftOut.length || held.overrules.length ? { items: { onSale: held.onSale, overrules: held.overrules, leftOut: held.leftOut } } : {}),
        // What ADD NEW LINES TO ITEMS would add to the draft (8a7a4a), and how many it holds.
        ...(() => {
          const into = itemsFromLines(draft, held.sections);
          return into.added.length || into.skipped.length
            ? { toItems: { added: into.added.map(({ line, catalogue, name, type }) => ({ line, catalogue, name, type, price: (held.sections[catalogue] || []).find((e) => e.name === name)?.price })), skipped: into.skipped, have: itemsOf(draft).length, most: ITEM_LIMITS.items } }
            : {};
        })(),
      });
    };

    /**
     * Store a catalogue.
     *
     * Wholesale per catalogue, because re-uploading is how a GM removes a line. Only the
     * uploaded rows are touched: the tables the app ships with stay in code, so an update
     * still improves them.
     */
    socket.on('saveCatalogue', (data) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.isAdmin) return;
      const refuse = (reason) => socket.emit('catalogueSaved', { ok: false, reason });

      getGameSystem((sysErr, system) => {
        if (sysErr) return refuse('no_system');
        const read = catalogueParse.parseCatalogue(data && data.text, catalogueOptions(system));
        // As the preview said (8a7a3c1): a line that is exactly one of the game's items, or one kept out of the shops, isn't saved.
        const parsed = { ...read, sections: againstItems(read.sections, customSystems.definitionOf(system)).sections };
        const wanted = Object.keys(parsed.sections);
        if (!wanted.length) return refuse('empty');

        catalogueDb.replaceCatalogues(db, system, parsed.sections, (err) => {
          if (err) return refuse('write');
          // Back into memory, then out to everybody - the shop windows draw their
          // shelves from this and would otherwise show yesterday's catalogue.
          catalogueDb.refresh(db, system, () => {
            io.emit('cataloguesChanged', { system });
            const typeLabel = new Map(ownTypesIn(system).map((t) => [`type:${t.id}`, String(t.label || t.id).toUpperCase()]));
            const answer = (toItems) => socket.emit('catalogueSaved', {
              ok: true,
              saved: wanted.map((c) => ({ catalogue: c, count: parsed.sections[c].length, ...(typeLabel.has(c) ? { label: typeLabel.get(c) } : {}) })),
              problems: parsed.problems,
              ...(toItems ? { toItems } : {}),
            });
            // ADD NEW LINES TO ITEMS (8a7a4a): the new lines made items in the builder's draft, live once published.
            if (!(data && data.toItems === true)) return answer(null);
            systemsStore.getSystem(db, system, (dErr, sys) => {
              if (dErr || !sys) return answer({ ok: false, reason: 'no_draft', added: [], items: [] });
              const into = itemsFromLines(sys.draft, parsed.sections);
              if (!into.items.length) return answer({ ok: true, added: [], skipped: into.skipped, items: [] });
              const items = { ...(sys.draft.items || {}) };
              items.list = [...(Array.isArray(items.list) ? items.list : []), ...into.items];
              systemsStore.saveDraft(db, system, { ...sys.draft, items }, (sErr) => answer(sErr
                ? { ok: false, reason: 'write', added: [], items: [] }
                : { ok: true, added: into.added, skipped: into.skipped, items: into.items }));
            });
          });
        });
      });
    });

    /** Everything the shops currently sell, so a GM can download and edit it. */
    /**
     * Every catalogue as the running system's shops sell it, to this one socket.
     *
     * Through getShopSystem so the store is known to hold this system before it is read -
     * the same check a purchase makes, for the same reason.
     */
    const sendCatalogues = () => {
      getShopSystem((err, system) => {
        if (err) return;
        const out = {};
        for (const c of buildingTypes.CATALOGUES) out[c.id] = shopPrices.entriesIn(c.id);
        // Each of the game's own item types too (8a7a1), its lines with their columns, for DOWNLOAD CURRENT and the shops.
        for (const t of ownTypesIn(system)) out[`type:${t.id}`] = shopPrices.entriesIn(`type:${t.id}`);
        // And the game's items kept out of the shops, which no shelf shows but a shop of their type buys back (8a7a3c2).
        socket.emit('catalogues', { entries: out, buyback: ownStock(customSystems.definitionOf(system)).buyback });
      });
    };

    socket.on('requestCatalogues', () => {
      if (!userSockets.get(socket.id)) return;
      sendCatalogues();
    });

    /**
     * GIVE ITEM (4g2b; approved mockup docs/mockups/give-item.html): what the running game can
     * give, to the GM and granted editors only. Through getShopSystem, as a purchase reads it, so
     * the uploads held are this game's.
     */
    socket.on('requestGivable', () => {
      if (!isAdminSocket(socket)) return;
      getShopSystem((err, system) => {
        if (err) return socket.emit('givableItems', { ok: false, reason: 'no_system' });
        // A custom system can turn GIVE ITEM off (4g3, the give_items part): nothing to give then.
        if (!customSystems.partIn(system, 'give_items')) return socket.emit('givableItems', { ok: false, reason: 'give_off' });
        // Beside the shelves, a custom system's kits (7c4c): every one, as the GM can give anything.
        const kits = kitsGivable(customSystems.definitionOf(system) ?? {});
        // And its items (7e3b), to hand out as loot.
        const items = itemsGivable(customSystems.definitionOf(system) ?? {});
        socket.emit('givableItems', { ok: true, system, catalogues: [
          ...givable(system),
          ...(kits.length ? [{ catalogue: giving.KITS_CATALOGUE, items: kits }] : []),
          ...(items.length ? [{ catalogue: giving.ITEMS_CATALOGUE, items }] : []),
        ] });
      });
    });

    /**
     * Give an item, or preview where it would land: { catalogue, id, qty, players: [names],
     * npcs: [token ids], note, preview } (sheets/giving.js). The answer goes to the giver; each
     * player given it is told privately, on every screen they're signed in on.
     */
    socket.on('giveItem', (data) => {
      if (!isAdminSocket(socket)) return;
      const request = data && typeof data === 'object' ? data : {};
      const refuse = (reason) => socket.emit('itemGiven', { ok: false, reason });
      const problem = giving.requestProblem(request);
      if (problem) return refuse(problem);
      getShopSystem((err, system) => {
        if (err) return refuse('no_system');
        if (!customSystems.partIn(system, 'give_items')) return refuse('give_off');
        const notify = (username, notice) => emitToUser(username, 'itemReceived', notice);
        giving.giveItem(db, io, { ...request, preview: request.preview === true, system }, notify)
          .then(async (result) => {
            if (!result) return refuse('Not something this game can give.');
            if (result.preview) return socket.emit('itemGiven', { ok: true, ...result });
            // On the GIVEN list (4g2c). The gift is made either way: a list that couldn't be
            // written is said as null rather than the GIVE reported as failed.
            const to = result.recipients.filter((r) => r.given).map((r) => r.name);
            const given = await givenList.record(db, { system, by: userSockets.get(socket.id).userName, catalogue: result.item.catalogue, item: result.item.name, qty: result.qty, to, note: result.note })
              .catch((e) => { console.error('[giveItem] GIVEN list:', e.message); return null; });
            socket.emit('itemGiven', { ok: true, ...result, given });
          })
          .catch((e) => {
            console.error('[giveItem]', e.message);
            refuse('write');
          });
      });
    });

    /** The running game's GIVEN list, newest first: the GM and granted editors only. */
    socket.on('requestGiven', () => {
      if (!isAdminSocket(socket)) return;
      getGameSystem((err, system) => {
        if (err) return socket.emit('givenList', { ok: false, reason: 'no_system' });
        givenList.recent(db, system)
          .then((entries) => socket.emit('givenList', { ok: true, system, entries }))
          .catch(() => socket.emit('givenList', { ok: false, reason: 'read' }));
      });
    });

    socket.on('adminPayPlayers', (data) => {
      if (!data || !data.token || !Array.isArray(data.usernames) || data.totalAmount === undefined) return;
      jwt.verify(data.token, SECRET, (err, decoded) => {
        if (err) return;
        if (!isMainAdmin(decoded)) return;
        const count = data.usernames.length;
        if (count === 0) return;
        withMoney(data, (money) => {
          // Split, rounded up so nobody is short: to the cent in the app's money, and to a whole
          // smallest unit in a custom currency, whose amounts are whole (434 for $4.34).
          const share = parseFloat(data.totalAmount) / count;
          const amountPerPlayer = money.currency ? Math.ceil(share) : Math.ceil(share * 100) / 100;
          if (isNaN(amountPerPlayer) || amountPerPlayer <= 0) return;
          data.usernames.forEach((uname) => money.add(uname, amountPerPlayer, () => sendBankUpdate(uname)));
        });
      });
    });

    /**
     * Award or take back experience (CWN p44).
     *
     * Deliberately not the shape of adminPayPlayers above. Money is a pot the GM splits
     * between whoever was on the job; experience is per character, so each name gets the
     * full amount. Splitting it would mean a full party earned less each than a pair, and
     * the book says the opposite. The arithmetic and the rules live in sheets/awardXp.js.
     */
    socket.on('adminAwardXp', (data) => {
      if (!data || !data.token || !Array.isArray(data.usernames)) return;
      jwt.verify(data.token, SECRET, (err, decoded) => {
        if (err) return;
        if (!isMainAdmin(decoded)) return;
        getGameSystem((sysErr, system) => {
          if (sysErr) return;
          // Which column the table advances on, so the award can carry the level with it.
          db.get(`SELECT value FROM global_settings WHERE key = 'cwn_slow_advancement'`, (rErr, rRow) => {
          const rate = (!rErr && rRow && rRow.value === '1') ? 'slow' : 'fast';
          awardXpModule.awardXp(db, { system, definition: customSystems.definitionOf(system), usernames: data.usernames, amount: data.amount, rate, split: data.split === true }, (reason, results, given) => {
            if (reason) return socket.emit('xpAwardResult', { ok: false, reason });
            // Told to the GM who asked, so a name that did nothing is visible rather than
            // looking like the button missed.
            socket.emit('xpAwardResult', { ok: true, amount: given.each, left: given.left, results });
            // And to each player, whose sheet is showing an EXP bar that just moved.
            results.filter((r) => r.ok).forEach((r) => {
              io.emit('sheetUpdated', { username: r.username, system });
            });
          });
          });
        });
      });
    });

    /** A custom system's SET XP TO (7d2a): another number in place of what they have. */
    socket.on('adminSetXp', (data) => {
      if (!data || !data.token || !Array.isArray(data.usernames)) return;
      jwt.verify(data.token, SECRET, (err, decoded) => {
        if (err || !isMainAdmin(decoded)) return;
        getGameSystem((sysErr, system) => {
          if (sysErr) return;
          awardXpModule.setXp(db, { system, definition: customSystems.definitionOf(system), usernames: data.usernames, value: data.value }, (reason, results) => {
            if (reason) return socket.emit('xpAwardResult', { ok: false, reason });
            socket.emit('xpAwardResult', { ok: true, results });
            results.filter((r) => r.ok).forEach((r) => io.emit('sheetUpdated', { username: r.username, system }));
          });
        });
      });
    });

    /**
     * Move a character up or down a level.
     *
     * Its own message rather than a flag on the award: XP records what was earned, a
     * level is a decision made from it, and taking XP back does not un-level anyone -
     * the skill points and Focus that came with the level do not undo themselves.
     */
    socket.on('adminAdjustLevel', (data) => {
      if (!data || !data.token || !Array.isArray(data.usernames)) return;
      jwt.verify(data.token, SECRET, (err, decoded) => {
        if (err) return;
        if (!isMainAdmin(decoded)) return;
        getGameSystem((sysErr, system) => {
          if (sysErr) return;
          awardXpModule.adjustLevel(db, { system, definition: customSystems.definitionOf(system), applyDerived: sheetTemplates.applyDerived, usernames: data.usernames, delta: data.delta }, (reason, results) => {
            if (reason) return socket.emit('xpAwardResult', { ok: false, reason });
            socket.emit('xpAwardResult', { ok: true, levelChange: Number(data.delta), results });
            results.filter((r) => r.ok).forEach((r) => {
              // A level can move the token's maximum, by a class's feature.
              syncTokenMax(db, system, r.username, (moved) => {
                if (moved) io.emit('dataUpdated', { isRhombusOnly: true });
                io.emit('sheetUpdated', { username: r.username, system });
              });
            });
          });
        });
      });
    });

    socket.on('adminUpdateBank', (data) => {
      if (!data || !data.token || !data.username) return;
      jwt.verify(data.token, SECRET, (err, decoded) => {
        if (err || !isMainAdmin(decoded)) return;
        const balance = parseFloat(data.balance);
        const debt = parseFloat(data.debt);
        if (isNaN(balance) || isNaN(debt)) return;
        withMoney(data, (money) => {
          // Any numbers under a built-in system, as always; a custom currency's switches otherwise.
          const plan = moneyRules.setAccount(balance, debt, money.rules);
          if (!plan.ok) return refuseMoney('set', plan.reason, money);
          money.put(data.username, plan.balance, plan.debt, () => sendBankUpdate(data.username));
        });
      });
    });

    // --- Attack system ---
    socket.on('initiateAttack', (data) => {
      const info = userSockets.get(socket.id);
      if (!info || !data || !data.targetId || !data.attackType) return;
      // A game with combat turned off has no attacks (3b6b): none starts, so no roll resolves one.
      getGameSystem((sysErr, system) => {
        if (sysErr || !customSystems.partIn(system, 'combat')) return;
        // It starts as YOU (8b6a): your own last hit goes; an NPC's when its d20 is rolled, so the others' still wait.
        hitsWaiting.letGo(info.userName, characterKey(null));
        // A defense that is the sheet's is brought in step first, should anything have changed it unseen.
        if (!defenseRuleOf(customSystems.definitionOf(system))) return startAttack(data, system);
        syncTokenDefense(db, { io, runtime: customSystems, tokenId: data.targetId }).then(() => startAttack(data, system));
      });
    });

    /** What a to-hit is against, in the game's word (the sheets' tokenDefense label): DV, ARMOR, or AC. */
    const DEFENSE_WORDS = { cyberpunk_red: 'DV', shadowrun_6e: 'ARMOR' };
    const startAttack = (data, system) => {
      db.get('SELECT id, name, x, z, melee_ac, ranged_ac, shape, battle_map_id, floor_index, vehicle_state, conditions FROM locations WHERE id = ?', [data.targetId], (err, target) => {
        if (err || !target) return;
        const isRhombus = ['rhombus', 'enemy_rhombus', 'friendly_rhombus'].includes(target.shape);
        if (!isRhombus) return;
        const meleeAc = target.melee_ac !== null && target.melee_ac !== undefined ? target.melee_ac : 10;
        const rangedAc = target.ranged_ac !== null && target.ranged_ac !== undefined ? target.ranged_ac : meleeAc;
        // The car is what you are shooting at, so its AC is the number to show — quoting
        // the occupant's would be worse than showing nothing.
        let vehicle = null;
        try { vehicle = target.vehicle_state ? JSON.parse(target.vehicle_state) : null; } catch (e) { vehicle = null; }
        const ac = vehicle ? vehicle.ac : (data.attackType === 'ranged' ? rangedAc : meleeAc);
        const by = userSockets.get(socket.id);
        if (!by) return;
        pendingAttacks.set(socket.id, by.userName, { targetId: data.targetId, targetName: target.name, attackType: data.attackType, ac, defense: (vehicle ? null : DEFENSE_WORDS[system]) || 'AC', as: null, asName: null,
          // What the target's conditions pick on an attack against them (2026-12-29).
          onThem: onThem(onTokenWhole(customSystems.conditionsIn(system), parseTokenConditions(target.conditions))), targetX: target.x, targetZ: target.z, targetBattleMapId: target.battle_map_id, targetFloorIndex: target.floor_index });
        socket.emit('attackPending', { targetId: data.targetId, targetName: target.name, attackType: data.attackType, ac, vehicle });
        // Their sheet turns to ACTIONS, in this window and any other they have open (2026-12-17; approved mockup actions-tab, Q6 A).
        emitToUser(by.userName, 'attackAimed', { targetId: data.targetId });
      });
    };

    // A sheet just opened asks what its HIT is aimed at, being told only when that changes.
    socket.on('attackAimsAsk', () => { const who = userSockets.get(socket.id); if (who) socket.emit('attackAims', pendingAttacks.aims(socket.id, who.userName)); });

    socket.on('cancelAttack', () => {
      const info = userSockets.get(socket.id);
      const attack = pendingAttacks.get(socket.id);
      pendingAttacks.delete(socket.id);
      if (info) hitsWaiting.letGo(info.userName, characterKey(attack ? attack.as : null));
    });

    // Hits waiting under APPLY DAMAGE CONFIRM (8b6b1; mockup waiting-hits, answered 2026-11-25, tokens/waitingHits.js).
    /** Who is asking, as the routes' tokenAccess.callerOf says it: the GM (or an editor), or a named player. */
    const callerOfSocket = (info) => (isAdminSocket(socket) ? { editor: true, player: null } : { editor: false, player: info.userName });
    /** A line in the dice log saying what was done, no dice: the GM's words, and the players' where they are told less. */
    const sayDone = (info, said, hitId = null) => {
      const who = identity.displayName(info.userName);
      db.run('INSERT INTO dice_rolls (username, total, results, color, historyString, players_history) VALUES (?, ?, ?, ?, ?, ?)',
        [info.userName, 0, '{}', '#00ff00', said.words, said.players || null], function kept(e) {
          if (e) console.error('Error saving a waiting hit\'s line:', e);
          // A hit left waiting under this line (SEND TO's, 8w1): the line says which roll it is.
          const rollId = !e && Number.isInteger(hitId) ? this.lastID : null;
          onLine(db, hitId, rollId, () => emitRoll(io, connections, isGmSocket, withThrow({
            userName: who, account: info.userName, results: {}, modifiers: [], color: '#00ff00', total: 0, historyString: said.words, quiet: true,
            ...(said.players ? { players: { historyText: said.players } } : {}),
            ...(rollId ? { rollId } : {}),
          })));
        });
    };

    // The tray's lines whose hit still waits and the asker may APPLY (8w1; approved mockup waiting-hits-quicker, answer 1 A),
    // answered to them alone: [{ rollId, hitId, locationId }]. APPLY and DISMISS then go through waitingHitAct, which checks again.
    // The tokens the map's ! goes on for the asker (8w2; approved mockup waiting-hits-quicker, answer 2 A): a hit waits on each
    // that they may APPLY. Answered to them alone: { ok, ids }.
    socket.on('waitingTokens', (_payload, ack) => {
      if (typeof ack !== 'function') return;
      const info = userSockets.get(socket.id);
      if (!info || !info.userName) return ack({ ok: false, ids: [] });
      getGameSystem((err, system) => {
        if (err || !customSystems.definitionOf(system)) return ack({ ok: true, ids: [] });
        waitingTokens(db, system, callerOfSocket(info), (ids) => ack({ ok: true, ids }));
      });
    });

    socket.on('waitingOnLines', (payload, ack) => {
      if (typeof ack !== 'function') return;
      const info = userSockets.get(socket.id);
      if (!info || !info.userName || !payload || typeof payload !== 'object') return ack({ ok: false, lines: [] });
      getGameSystem((err, system) => {
        if (err || !customSystems.definitionOf(system)) return ack({ ok: true, lines: [] });
        waitingOnLines(db, payload.rollIds, system, callerOfSocket(info), (lines) => ack({ ok: true, lines }),
          (hit, done) => targetOf(db, hit.location_id, system, (target) => done(target ? hitNow(customSystems.definitionOf(system), target, hit) : hit)));
      });
    });

    // A token's waiting hits as the asker may see them (tokens/waitingHits.js shownTo), answered to them alone.
    socket.on('waitingHits', (payload, ack) => {
      if (typeof ack !== 'function') return;
      const info = userSockets.get(socket.id);
      if (!info || !info.userName || !payload || typeof payload !== 'object') return ack({ ok: false, error: 'Nothing to show' });
      getGameSystem((err, system) => {
        if (err || !customSystems.definitionOf(system)) return ack({ ok: false, error: 'No built system is running' });
        targetOf(db, payload.locationId, system, (target) => {
          if (!target) return ack({ ok: false, error: 'No such token' });
          const caller = callerOfSocket(info);
          hitsOn(db, target.row, system, (hits) => ack({ ok: true, ...shownTo(hits.map((h) => hitNow(customSystems.definitionOf(system), target, h)), { may: mayApply(target.row, caller), editor: isGmSocket(socket), user: info.userName }) }));
        });
      });
    });

    // REFILL LUCK (8c5a; the mockup's answer 7), the GM's, from the GAME tab: every player's character back to their most, by
    // letting go of what each kept. Answers { ok, refilled } (how many had spent some) or { ok: false, error }.
    socket.on('refillLuck', (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : (typeof payload === 'function' ? payload : () => {});
      if (!isGmSocket(socket)) return reply({ ok: false, error: 'The GM\'s to do' });
      getGameSystem((err, system) => {
        const rule = !err && luckRuleOf(customSystems.definitionOf(system));
        if (!rule) return reply({ ok: false, error: 'This game has no luck' });
        db.all('SELECT id, username, data FROM character_sheets WHERE system = ? AND is_npc = 0', [system], (e2, rows) => {
          if (e2) return reply({ ok: false, error: 'Could not be read' });
          const spent = (rows || []).filter((r) => { try { return Number.isInteger(JSON.parse(r.data || '{}')[LUCK_KEY]); } catch { return false; } });
          let left = spent.length;
          if (!left) return reply({ ok: true, refilled: 0 });
          for (const r of spent) {
            mutateSheet(db, r.id, (d) => { const next = { ...d }; delete next[LUCK_KEY]; sheetTemplates.applyDerived(system, next); return next; }, (e3) => {
              if (!e3) io.emit('sheetUpdated', { username: r.username });
              left -= 1;
              if (!left) reply({ ok: true, refilled: spent.length });
            });
          }
        });
      });
    });

    // REFILL POOLS (9d1b; mockup magic-pools, answer 4), the GM's, from the GAME tab: every player's character's casting pools
    // full again, whatever their own refill says, the one way back for a pool no rest refills. Answers { ok, refilled } (how
    // many had spent some) or { ok: false, error }.
    socket.on('refillPools', (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : (typeof payload === 'function' ? payload : () => {});
      if (!isGmSocket(socket)) return reply({ ok: false, error: 'The GM\'s to do' });
      getGameSystem((err, system) => {
        if (err || !customSystems.definitionOf(system)) return reply({ ok: false, error: 'No built system is running' });
        db.all('SELECT id, username, data FROM character_sheets WHERE system = ? AND is_npc = 0', [system], (e2, rows) => {
          if (e2) return reply({ ok: false, error: 'Could not be read' });
          const spent = (rows || []).filter((r) => {
            try { const p = JSON.parse(r.data || '{}')[POOLS_KEY]; return !!p && typeof p === 'object' && Object.keys(p).length > 0; } catch { return false; }
          });
          let left = spent.length;
          if (!left) return reply({ ok: true, refilled: 0 });
          for (const r of spent) {
            // Worked out as any save is (9d3e: the sheet's slots are drawn from that, and stayed spent).
            mutateSheet(db, r.id, (d) => { const next = { ...d }; delete next[POOLS_KEY]; sheetTemplates.applyDerived(system, next); return next; }, (e3) => {
              if (!e3) io.emit('sheetUpdated', { username: r.username });
              left -= 1;
              if (!left) reply({ ok: true, refilled: spent.length });
            });
          }
        });
      });
    });

    // DEATH SAVE (8c1b2; the mockup's answer 3): pressed by the token's player or the GM, rolled on the server
    // (tokens/dyingTable.js). An NPC's is the GM's alone. Answers { ok, error? }.
    socket.on('deathSave', (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      const info = userSockets.get(socket.id);
      if (!info || !info.userName || !payload || !Number.isInteger(Number(payload.locationId))) return reply({ ok: false, error: 'Which token?' });
      const gm = isGmSocket(socket);
      db.get('SELECT shape, owner FROM locations WHERE id = ?', [Number(payload.locationId)], (err, row) => {
        if (err || !row) return reply({ ok: false, error: 'No such token' });
        const own = row.shape === 'rhombus' && row.owner === info.userName;
        if (!gm && !own) return reply({ ok: false, error: 'Only their player or the GM rolls it' });
        rollDeathSave(db, { runtime: customSystems, hits: { targetOf, takeOff }, locationId: Number(payload.locationId), byGm: gm, who: identity.displayName(info.userName), account: info.userName, rng: cryptoRng })
          .then((done) => reply(done.ok ? { ok: true } : { ok: false, error: done.error }))
          .catch(() => reply({ ok: false, error: 'Could not be rolled' }));
      });
    });

    // A TURN GOES BY (8c1b2): the GM's, for a token down out of a fight (in one the tracker counts). Answers { ok, error? }.
    socket.on('dyingTurn', (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      if (!isGmSocket(socket)) return reply({ ok: false, error: 'The GM\'s to say' });
      if (!payload || !Number.isInteger(Number(payload.locationId))) return reply({ ok: false, error: 'Which token?' });
      turnGoesBy(db, { runtime: customSystems, locationId: Number(payload.locationId) })
        .then((done) => reply(done.ok ? { ok: true } : { ok: false, error: done.error }))
        .catch(() => reply({ ok: false, error: 'Could not be counted' }));
    });

    // STABILIZE (8c4a; the mockup's answer 4): someone else brings a token down back. A player with their own character's
    // roll; the GM as any token (`as`, as ATTACK AS picks one). Answers { ok, made?, error? }.
    socket.on('stabilize', (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      const info = userSockets.get(socket.id);
      if (!info || !info.userName || !payload || !Number.isInteger(Number(payload.locationId))) return reply({ ok: false, error: 'Which token?' });
      const gm = isGmSocket(socket);
      if (gm && !Number.isInteger(Number(payload.as))) return reply({ ok: false, error: 'Who helps?' });
      const cols = 'id, name, shape, owner, conditions';
      const [sql, args] = gm
        ? [`SELECT ${cols} FROM locations WHERE id = ? AND shape IN ('rhombus', 'friendly_rhombus', 'enemy_rhombus')`, [Number(payload.as)]]
        : [`SELECT ${cols} FROM locations WHERE shape = 'rhombus' AND owner = ? ORDER BY id LIMIT 1`, [info.userName]];
      db.get(sql, args, (err, helper) => {
        if (err || !helper) return reply({ ok: false, error: gm ? 'No such token to help' : 'Your character has no token on the map' });
        stabilizeToken(db, { runtime: customSystems, hits: { targetOf, takeOff }, io, locationId: Number(payload.locationId), helper: { row: helper }, byGm: gm, rng: cryptoRng })
          .then((done) => reply(done.ok ? { ok: true, made: done.made } : { ok: false, error: done.error }))
          .catch(() => reply({ ok: false, error: 'Could not be rolled' }));
      });
    });

    // STABLE or DEAD by hand (8c4a): the GM's alone. Answers { ok, error? }.
    socket.on('dyingByHand', (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      if (!isGmSocket(socket)) return reply({ ok: false, error: 'The GM\'s to say' });
      if (!payload || !Number.isInteger(Number(payload.locationId)) || !['stable', 'dead'].includes(payload.to)) return reply({ ok: false, error: 'Stable or dead' });
      byHandToken(db, { runtime: customSystems, locationId: Number(payload.locationId), to: payload.to })
        .then((done) => reply(done.ok ? { ok: true } : { ok: false, error: done.error }))
        .catch(() => reply({ ok: false, error: 'Could not be said' }));
    });

    // APPLY one, DISMISS one, or APPLY ALL oldest first (answer 2), by whoever may (mayApply). Each taken out of the table
    // before its damage is, so a second click applies nothing twice; one that can't be taken off is kept again. The log says
    // each; whoever shows the token's HEALTH is told to read it again.
    socket.on('waitingHitAct', (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      const info = userSockets.get(socket.id);
      // HALF (9d6c3a): a SAVE's hit, what a made save leaves.
      if (!info || !info.userName || !payload || typeof payload !== 'object' || !['apply', 'half', 'dismiss', 'apply_all'].includes(payload.act)) {
        return reply({ ok: false, error: 'Nothing to do' });
      }
      getGameSystem((err, system) => {
        if (err || !customSystems.definitionOf(system)) return reply({ ok: false, error: 'No built system is running' });
        targetOf(db, payload.locationId, system, (target) => {
          if (!target) return reply({ ok: false, error: 'No such token' });
          if (!mayApply(target.row, callerOfSocket(info))) return reply({ ok: false, error: 'Only the GM, or whoever plays it, applies its hits' });
          hitsOn(db, target.row, system, (hits) => {
            const chosen = payload.act === 'apply_all' ? hits : hits.filter((h) => h.id === payload.hitId);
            if (!chosen.length) return reply({ ok: false, error: 'No such hit waiting' });
            if (payload.act === 'half' && !Number.isInteger(chosen[0].half_taken)) return reply({ ok: false, error: 'Only a hit with a SAVE is taken by half' });
            const who = identity.displayName(info.userName);
            const health = customSystems.health(system);
            const changed = () => io.emit('waitingHitsChanged', { locationId: target.row.id });
            const step = (k, applied) => {
              if (k >= chosen.length) { changed(); return reply({ ok: true, done: applied }); }
              const kept = chosen[k];
              db.run('DELETE FROM waiting_hits WHERE id = ?', [kept.id], function taken(e) {
                // Already applied or dismissed by someone else: passed over.
                if (e || this.changes !== 1) return step(k + 1, applied);
                if (payload.act === 'dismiss') { sayDone(info, dismissedWords(kept, who)); return step(k + 1, applied + 1); }
                // Its token as it is now: the hit before it may have changed its health.
                targetOf(db, kept.location_id, system, (now) => {
                  if (!now) return step(k + 1, applied);
                  const half = payload.act === 'half';
                  // And its armor, which the hit before it may have used up.
                  const definition = customSystems.definitionOf(system);
                  const hit = hitNow(definition, now, kept, cryptoRng);
                  const { spend, used } = (hit.uses && hit.uses[half ? 'half' : 'full']) || {};
                  takeOff(db, { system, health, target: now, amount: half ? hit.half_taken : hit.taken }, (done) => {
                    if (!done.ok) {
                      const { id: _gone, created_at: _at, ...again } = kept;
                      return keepHit(db, again, () => { changed(); reply({ ok: false, error: done.error, done: applied }); });
                    }
                    useUp(db, { system, definition, sheet: now.sheet, spend }, () => {
                      sayDone(info, appliedWords(hit, who, { half, used, known: hit.knownArmor }));
                      emitUpdate({ isRhombusOnly: true });
                      if (done.owner) io.emit('sheetUpdated', { username: done.owner });
                      step(k + 1, applied + 1);
                    });
                  });
                });
              });
            };
            step(0, 0);
          });
        });
      });
    });

    // SEND TO (8b7a; approved mockup send-to, 2026-11-26). A damage roll that reached no target kept with its log line
    // (tokens/sendTo.js), the GM's copy of the line told it may be sent: `cb` given what only the GM is told of it, or null.
    const offerSend = (rollId, sendable, { system, from, user }, cb) => {
      if (!rollId || !sendable) return cb(null);
      const kept = { roll_id: rollId, system, what: sendable.what, from_name: String(from), by_user: user, total: sendable.total, parts: sendable.parts };
      keepSendable(db, kept, (e) => cb(e ? null : { send: sendShown({ ...kept, parts: JSON.stringify(kept.parts) }) }));
    };

    /** A kept roll the GM may send, in the game being played: calls back (problem) or (null, { system, definition, roll, parts }). */
    const sendableRoll = (payload, cb) => {
      const rollId = payload && Number.isInteger(payload.rollId) ? payload.rollId : null;
      if (!rollId) return cb('Nothing to send');
      getGameSystem((err, system) => {
        const definition = err ? null : customSystems.definitionOf(system);
        if (!definition) return cb('No built system is running');
        db.get('SELECT * FROM sendable_rolls WHERE roll_id = ?', [rollId], (e, roll) => {
          if (e || !roll) return cb('That roll can\'t be sent');
          if (roll.system !== system) return cb('That roll was made in another game');
          let parts = [];
          try { parts = JSON.parse(roll.parts || '[]'); } catch { parts = []; }
          cb(null, { system, definition, roll, parts });
        });
      });
    };

    // The picker's numbers (8b7a, for 8b7b): what each token would take of a kept roll, FULL or HALF, its resistances worked
    // out, and whether it went there already. Kept and taken nowhere; to the GM alone.
    socket.on('sendRollPreview', (payload, ack) => {
      if (typeof ack !== 'function') return;
      if (!isGmSocket(socket)) return ack({ ok: false, error: 'Only the GM sends a roll' });
      const checked = targetsOf(payload && payload.targets);
      if (!checked.ok) return ack(checked);
      sendableRoll(payload, (problem, found) => {
        if (problem) return ack({ ok: false, error: problem });
        const { system, definition, roll, parts } = found;
        db.all('SELECT location_id FROM roll_sends WHERE roll_id = ?', [roll.roll_id], (e, rows) => {
          const went = new Set((e ? [] : rows || []).map((r) => r.location_id));
          const health = customSystems.health(system);
          const each = [];
          const step = (k) => {
            if (k >= checked.targets.length) return ack({ ok: true, targets: each });
            const t = checked.targets[k];
            hitOnTarget(db, { system, definition, health, targetId: t.locationId, made: { value: roll.total, parts }, half: t.half, dry: true }, (hit) => {
              if (hit) each.push({ locationId: t.locationId, half: t.half, name: String(hit.targetName).toUpperCase(), taken: hit.taken, words: rowWords(hit.targetName, hit.words), sent: went.has(t.locationId) });
              step(k + 1);
            });
          };
          step(0);
        });
      });
    });

    // The GM's SEND (8b7a): a kept roll sent on to each token picked, FULL or HALF, each taken as the table applies damage
    // (under CONFIRM it waits on the target's HEALTH, answer 1 A), each said in the log after the roll's, players reading an
    // NPC's as HIT TOTALS ON NPCS allows. A token it went to already is passed over; one gone, too.
    socket.on('sendRoll', (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      const info = userSockets.get(socket.id);
      if (!info || !info.userName || !isGmSocket(socket)) return reply({ ok: false, error: 'Only the GM sends a roll' });
      const checked = targetsOf(payload && payload.targets);
      if (!checked.ok) return reply(checked);
      sendableRoll(payload, (problem, found) => {
        if (problem) return reply({ ok: false, error: problem });
        const { system, definition, roll, parts } = found;
        const health = customSystems.health(system);
        const from = { name: roll.from_name, what: roll.what, user: roll.by_user };
        const sent = [];
        let healthChanged = false;
        const step = (k) => {
          if (k >= checked.targets.length) {
            if (healthChanged) emitUpdate({ isRhombusOnly: true });
            // Every GM tray showing the line: SENT → each it went to.
            return sendsOf(db, [roll.roll_id], (shown) => {
              if (shown.has(roll.roll_id)) emitToGm('rollSent', shown.get(roll.roll_id));
              reply({ ok: true, sent });
            });
          }
          const t = checked.targets[k];
          claimSend(db, roll.roll_id, t.locationId, (first) => {
            if (!first) return step(k + 1);
            hitOnTarget(db, { system, definition, health, targetId: t.locationId, made: { value: roll.total, parts }, from, half: t.half }, (hit) => {
              if (!hit) return dropSend(db, roll.roll_id, t.locationId, () => step(k + 1));
              // Said as the log says it: SENT → GOBLIN A.
              const named = String(hit.targetName).toUpperCase();
              nameSend(db, roll.roll_id, t.locationId, named, () => {
                if (hit.waiting) io.emit('waitingHitsChanged', { locationId: t.locationId });
                if (hit.applied) {
                  healthChanged = true;
                  if (hit.owner) io.emit('sheetUpdated', { username: hit.owner });
                }
                sent.push(named);
                sayDone(info, { words: sentWords(roll, hit.words), players: hit.players ? sentWords(roll, hit.players) : null }, hit.waiting ? hit.hitId : null);
                step(k + 1);
              });
            });
          });
        };
        step(0);
      });
    });

    // HEALING sent to who it heals (2026-12-15; approved mockup healing-spells, tokens/healing.js): the picker's people, and the send,
    // its roller's or the GM's. Applied at once and said in the log, a line each.
    const asHealer = (payload, ack, go) => {
      const info = userSockets.get(socket.id);
      if (typeof ack !== 'function') return;
      if (!info || !info.userName || !payload || typeof payload !== 'object') return ack({ ok: false, error: 'Nothing to send' });
      getGameSystem((err, system) => {
        if (err || !customSystems.definitionOf(system)) return ack({ ok: false, error: 'No built system is running' });
        go(info, { system, rollId: payload.rollId, gm: isGmSocket(socket), user: info.userName }).catch((e) => {
          console.error('[healing]', e.message);
          ack({ ok: false, error: 'Could not be done' });
        });
      });
    };
    socket.on('healPreview', (payload, ack) => asHealer(payload, ack, async (info, asked) => ack(await healPreview(db, { ...asked, ids: payload.ids }))));
    socket.on('healRoll', (payload, ack) => asHealer(payload, ack, async (info, asked) => {
      const done = await sendHealing(db, { ...asked, health: customSystems.health(asked.system), offered: customSystems.conditionsIn(asked.system), targets: payload.targets });
      if (!done.ok) return ack(done);
      for (const h of done.healed) {
        if (h.owner) io.emit('sheetUpdated', { username: h.owner });
        sayDone(info, { words: h.words, players: h.players || null });
      }
      if (done.healed.some((h) => h.putOn)) await tellPutOn(db, { io, runtime: customSystems }, done.healed.filter((h) => h.putOn && h.owner).map((h) => h.owner), done.healed.filter((h) => h.putOn && !h.owner).map((h) => h.token));
      emitUpdate({ isRhombusOnly: true });
      // Every tray showing the line: who it healed, and what is left.
      emitToGm('rollHealed', done.shown);
      if (done.by) emitToUser(done.by, 'rollHealed', done.shown);
      return ack({ ok: true, healed: done.healed.map((h) => h.name) });
    }));

    // ATTACK AS (8b6a; mockup waiting-hits, section 1): who the attack picked on the map is made as. YOU, or an NPC with a
    // sheet in the target's scene that the asker may attack with (the GM any, a player those they control), never the
    // target; anything else is ignored. Its last hit still waits until its d20 is rolled: a HIT takes its place, a MISS
    // lets it go, so picking it by mistake and back loses nothing.
    socket.on('attackAs', (data) => {
      const info = userSockets.get(socket.id);
      const attack = pendingAttacks.get(socket.id);
      if (!info || !info.userName || !attack || !data || typeof data !== 'object') return;
      const id = data.locationId;
      if (id === null || id === undefined) { pendingAttacks.madeAs(socket.id); return; }
      getGameSystem((sysErr, system) => {
        if (sysErr) return;
        db.all('SELECT id, name, shape, owner, controllers, battle_map_id, floor_index FROM locations WHERE id IN (?, ?)', [id, Number(attack.targetId)], (err, rows) => {
          if (err || !rows || pendingAttacks.get(socket.id) !== attack) return;
          const token = rows.find((r) => r.id === id);
          const target = rows.find((r) => r.id === Number(attack.targetId));
          if (attackAsProblem({ token, target, isGm: isAdminSocket(socket), controls: !!token && tokenAccess.controls(token, info.userName) })) return;
          db.get(`SELECT cs.id, cs.data FROM npc_sheet_links l JOIN character_sheets cs ON cs.id = l.sheet_id
                  WHERE l.location_id = ? AND cs.is_npc = 1 AND cs.system = ?`, [id, system], (e2, sheet) => {
            if (e2 || !sheet || pendingAttacks.get(socket.id) !== attack) return;
            let name = token.name;
            try { name = JSON.parse(sheet.data || '{}').name || token.name; } catch { /* the token's name */ }
            pendingAttacks.madeAs(socket.id, { as: id, sheet: sheet.id, name: name || 'an NPC' });
          });
        });
      });
    });

    // ── CP:R attack flow ─────────────────────────────────────────────────────
    // Fully server-authoritative: the client names a target, one of its own
    // structured weapon rows, and whether the shot is aimed. Everything else
    // (to-hit formula, DV, damage dice, SP soak, ablation, HP write) resolves
    // against stored data.
    const RHOMBUS_SHAPES = ['rhombus', 'enemy_rhombus', 'friendly_rhombus'];

    /**
     * A roll into the log and every tray. `board` is what the tray's board says of it (6c4d2):
     * what it was for and, where the server decided one, what it came to, from boardOf.
     */
    const broadcastRoll = (userName, outcome, historyString, color, cb, board = null) => {
      const broadcastData = {
        userName: identity.displayName(userName),
        account: userName,
        results: outcome.rolls,
        modifiers: outcome.modTotal !== 0 ? [outcome.modTotal] : [],
        color,
        total: outcome.total,
        historyString,
        ...(board ? { board } : {}),
      };
      db.run(
        'INSERT INTO dice_rolls (username, total, results, color, historyString) VALUES (?, ?, ?, ?, ?)',
        [userName, outcome.total, JSON.stringify(outcome.rolls), color, historyString],
        () => { io.emit('diceRollBroadcast', withThrow(broadcastData)); if (cb) cb(); }
      );
    };

    // Defender armor lives on a sheet: the owner's player sheet for player
    // rhombi, or the linked NPC sheet for enemy/friendly tokens (their owner
    // field is set too, so branch on shape, not owner). Null when neither
    // exists (SP treated as 0).
    const getDefenderSheet = (target, system, cb) => {
      if (target.shape === 'rhombus' && target.owner) {
        db.get(
          `SELECT id, username, data, is_npc FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0`,
          [target.owner, system], (err, row) => cb(err ? null : row || null)
        );
      } else {
        db.get(
          `SELECT cs.id, cs.username, cs.data, cs.is_npc FROM npc_sheet_links l
           JOIN character_sheets cs ON cs.id = l.sheet_id WHERE l.location_id = ?`,
          [target.id], (err, row) => cb(err ? null : row || null)
        );
      }
    };

    // Apply damage to a token's HP: temp HP absorbs first (same rules as the
    // /health route). Player rhombi update every copy by owner.
    const applyTokenDamage = (target, amount, cb) => {
      let temp = target.hp_temp || 0;
      let current = target.hp_current === null || target.hp_current === undefined
        ? (target.hp_max || 0) : target.hp_current;
      let remaining = amount;
      if (temp > 0) {
        if (temp >= remaining) { temp -= remaining; remaining = 0; }
        else { remaining -= temp; temp = 0; }
      }
      current = Math.max(0, current - remaining);
      const done = () => {
        emitUpdate({ isRhombusOnly: true });
        if (target.owner) io.emit('sheetUpdated', { username: target.owner });
        cb(current);
      };
      if (target.shape === 'rhombus' && target.owner) {
        db.run('UPDATE locations SET hp_current = ?, hp_temp = ? WHERE shape = "rhombus" AND owner = ?',
          [current, temp, target.owner], done);
      } else {
        db.run('UPDATE locations SET hp_current = ?, hp_temp = ? WHERE id = ?',
          [current, temp, target.id], done);
      }
    };

    /**
     * The vehicle standing between a CWN defender and the shot, if any.
     *
     * `own:` needs no second lookup — the vehicle is on the defender's own sheet.
     * `ride:` reads the owner's sheet instead, which is what makes a car with four
     * people in it take damage once rather than four times.
     *
     * Calls back `null` for anything unreadable, including a wreck: a destroyed
     * vehicle stops being cover, so the people inside it become hittable again.
     */
    const resolveOccupiedVehicle = (defender, defenderData, cb) => {
      vehicleState.resolve(db, defender ? defender.id : null, defenderData, (vehicle) => {
        cb(vehicle ? { vehicle, sheetId: vehicle.sheetId } : null);
      });
    };

    /**
     * Damage to a vehicle lands on its owner's sheet, not on any occupant's token.
     *
     * Writes the whole data blob back because that is how sheets are stored; the read
     * that produced `ride.ownerData` happened in the same tick as this write.
     */
    const applyVehicleDamage = (ride, amount, cb) => {
      const newHp = Math.max(0, ride.vehicle.hp - Math.max(0, amount));
      // Re-read rather than writing back the copy the attack resolved against: the sheet
      // blob is stored whole, so a stale copy would silently undo any other edit made
      // between the roll and the damage landing.
      db.get(`SELECT username FROM character_sheets WHERE id = ?`, [ride.sheetId], (err, row) => {
        if (err || !row) return cb(newHp);
        // The re-read this comment already asked for, now with nothing able to slip
        // between it and the write.
        patchSheet(
          db,
          ride.sheetId,
          // Subtracted from the hull as it stands, so two shots arriving together do not
          // both take it from the same starting value and lose one of them.
          (d) => {
            const now = Number(d[ride.vehicle.hpField]);
            const from = Number.isFinite(now) ? now : ride.vehicle.hp;
            return { [ride.vehicle.hpField]: Math.max(0, from - Math.max(0, amount)) };
          },
          () => {
            io.emit('sheetUpdated', { username: row.username });
            // The badge carries the vehicle's HP, so a wreck has to stop showing as cover.
            //
            // No system argument on purpose, unlike every other syncAll: this is reached
            // only from the CWN interception path — Cyberpunk routes no damage through a
            // vehicle at all — so the CWN default is the right one rather than a missed
            // parameter.
            vehicleState.syncAll(db, () => {
              emitUpdate({ isRhombusOnly: true });
              cb(newHp);
            });
          }
        );
      });
    };

    // Shared attack scaffolding for sheet-driven systems (CWN, SR6):
    // fetch + validate the target token, and build the attackResult emitter
    // (attacker position resolved per map). Per-system handlers only supply
    // the rules — pools, DVs, damage.
    const getAttackTarget = (targetId, cb) => {
      db.get(
        `SELECT id, name, owner, x, z, melee_ac, ranged_ac, shape, battle_map_id, floor_index,
                hp_current, hp_max, hp_temp
         FROM locations WHERE id = ?`,
        [targetId],
        (err, target) => {
          if (err || !target || !RHOMBUS_SHAPES.includes(target.shape)) return;
          cb(target);
        }
      );
    };

    /**
     * Where an attack starts, for the line drawn to the target: the attacking NPC's own token when
     * one attacks (4b5b3b), otherwise the attacker's player token on the target's map.
     */
    const attackerPosition = (info, target, tokenId, cb) => {
      if (tokenId) return db.get('SELECT x, z FROM locations WHERE id = ?', [tokenId], (e, row) => cb(e ? null : row));
      const onBattleMap = target.battle_map_id !== null && target.battle_map_id !== undefined;
      const attackerSql = onBattleMap
        ? 'SELECT x, z FROM locations WHERE shape = "rhombus" AND owner = ? AND battle_map_id = ? AND floor_index = ?'
        : 'SELECT x, z FROM locations WHERE shape = "rhombus" AND owner = ? AND battle_map_id IS NULL';
      const attackerParams = onBattleMap
        ? [info.userName, target.battle_map_id, target.floor_index]
        : [info.userName];
      db.get(attackerSql, attackerParams, (e, row) => cb(e ? null : row));
    };

    /** Who an attack is by, in the log: the roller, or the NPC they attack with ("Rex (Vex)"). */
    const attackerLabel = (info, forName) => (forName
      ? `${forName} (${identity.displayName(info.userName)})` : identity.displayName(info.userName));

    const makeEmitResult = (info, target, weapon, base = {}, tokenId = null) => (extra) => {
      const onBattleMap = target.battle_map_id !== null && target.battle_map_id !== undefined;
      attackerPosition(info, target, tokenId, (attackerRow) => {
        io.emit('attackResult', {
          attackerId: socket.id,
          attackerName: info.userName,
          targetId: target.id,
          targetName: target.name,
          attackType: weapon.attackType,
          attackerPos: attackerRow ? { x: attackerRow.x, z: attackerRow.z } : null,
          targetPos: { x: target.x, z: target.z },
          isBattleMap: onBattleMap,
          weaponName: weapon.name,
          aimed: false,
          ...base,
          ...extra,
        });
      });
    };

    // ── SR6 attacks ──────────────────────────────────────────────────────────
    // Attack pool (AGI + skill + weapon dice) - 5s/6s are hits, 0 hits is a
    // miss. AR vs the token's Armor Rating (melee_ac slot) shifts the DV by
    // ±1. On a hit the potential DV applies to Physical HP; the soak roll is
    // adjudicated manually (GM can heal back what was soaked).
    const handleSr6Attack = (info, payload, color, off) => {
      const system = 'shadowrun_6e';
      rollSheetOf(info, payload, system, ({ row: sheetRow, forName, tokenId }) => {
          const attackerData = JSON.parse(sheetRow.data || '{}');
          const weapon = attackSr6.getWeapon(attackerData, payload.weaponIndex);
          if (!weapon) {
            return socket.emit('sheetAttackError', { message: 'INVALID_WEAPON // SET NAME, DV (e.g. 3P) AND SKILL ON YOUR SHEET' });
          }
          getAttackTarget(payload.targetId, (target) => {
            // Armor Rating lives in the melee_ac slot (0 when unset)
            const armor = target.melee_ac !== null && target.melee_ac !== undefined ? target.melee_ac : 0;
            let pool;
            try { pool = attackSr6.rollAttack(attackerData, weapon); } catch (e) { return; }
            const dvMod = attackSr6.arDvMod(weapon, armor);
            const arTag = dvMod > 0 ? ` (AR ${weapon.ar} > ARMOR ${armor}: +1 DV)`
              : dvMod < 0 ? ` (AR ${weapon.ar} < ARMOR ${armor}: -1 DV)` : '';

            // Defender with a sheet dodges automatically (REA+INT pool);
            // net hits decide the hit and amp the DV. Sheetless tokens
            // don't defend - any attacker hit lands at base DV.
            getDefenderSheet(target, system, (defenderRow) => {
              const defenderData = defenderRow ? JSON.parse(defenderRow.data || '{}') : {};
              const defense = defenderRow ? attackSr6.rollDefense(defenderData) : null;
              const netHits = defense ? pool.hits - defense.hits : pool.hits;
              const hit = defense ? netHits > 0 : pool.hits > 0;
              // SR6: net hits add to the Damage Value
              const damage = attackSr6.finalDamage(weapon, dvMod, defense ? netHits : 0);
              const defenderName = target.owner && target.shape === 'rhombus'
                ? identity.displayName(target.owner) : target.name;

              const hitHistory =
                `${attackerLabel(info, forName)} attacks ${target.name} with ${weapon.name} ` +
                `[${pool.breakdown}]` +
                (defense ? ` vs dodge [${defense.breakdown}] — net ${Math.max(0, netHits)}` : '') +
                ` — ${hit ? `HIT · ${damage}${weapon.dv.track}${arTag} · GM: soak BOD+ARMOR` : 'MISS'}`
                + (off && hit && damage > 0 ? notTakenTail(damage) : '');
              const emitResult = makeEmitResult(info, target, weapon, { hit, roll: pool.hits, ac: armor, glitch: pool.glitch }, tokenId);

              const resolve = () => {
                broadcastRoll(info.userName, pool, hitHistory, hit ? color : '#ff3333', () => {
                  if (!hit || damage <= 0) return emitResult({});
                  if (off) return emitResult({ damage, notApplied: true });
                  applyTokenDamage(target, damage, (newHp) => {
                    emitResult({ damage, through: damage, targetHp: newHp, targetDown: newHp <= 0 });
                  });
                }, boardOf('TO HIT', hit ? 'HIT' : 'MISS'));
              };
              if (defense) {
                broadcastRoll(defenderName, defense,
                  `${defenderName} dodges [${defense.breakdown}]`, '#00ccff', resolve, boardOf('DODGE'));
              } else {
                resolve();
              }
            });
          });
      });
    };

    // ── CWN attacks ──────────────────────────────────────────────────────────
    // 1d20 + BHB + skill + attribute mod (+weapon atk) vs the token's AC.
    // Hit: damage + mod straight to HP (no soak - AC prices the armor in),
    // multiplied on a traumatic hit when the cwn_trauma house rule is on.
    // Miss: a shock weapon still deals its shock damage if its shock AC
    // covers the target. Frail defenders die outright at 0 HP.
    const handleCwnAttack = (info, payload, color, off) => {
      const system = 'cities_without_number';
      rollSheetOf(info, payload, system, ({ row: sheetRow, forName, updated, tokenId }) => {
          const attackerData = JSON.parse(sheetRow.data || '{}');
          // A mounted weapon belongs to one of the sheet's vehicles and is fired as its
          // own action by a gunner, so the client names the vehicle rather than the
          // mount being merged into the personal weapon list.
          const vehicleIndex = payload.vehicleIndex;
          // A gunner fires the car's guns with their own skill, so only the weapon row
          // comes off the owner's sheet — everything the roll is built from is still the
          // attacker's. The vehicle is whichever one they have declared they are in, so
          // there is nothing for the client to name and nothing for it to get wrong.
          const findWeapon = (cb) => {
            if (payload.rideMount) return vehicleState.getRideWeapon(db, attackerData, payload.weaponIndex, cb);
            // Body weaponry is resolved from the installed chrome rather than a weapon
            // row, so it is named separately - `cyberIndex` counts the cyber weapons a
            // character has, not their position in the cyberware list.
            if (payload.cyberIndex) return cb(attackCwn.getCyberWeapon(attackerData, payload.cyberIndex));
            cb(vehicleIndex
              ? attackCwn.getVehicleWeapon(attackerData, vehicleIndex, payload.weaponIndex)
              : attackCwn.getWeapon(attackerData, payload.weaponIndex));
          };
          findWeapon((weapon) => {
          if (!weapon) {
            return socket.emit('sheetAttackError', {
              message: payload.cyberIndex
                ? 'NO_SUCH_CYBER_WEAPON // INSTALL AND PLACE THE IMPLANT FIRST'
                : (vehicleIndex || payload.rideMount)
                  ? 'INVALID_MOUNT // SET NAME, DMG (e.g. 2d8) AND SKILL ON THE VEHICLE MOUNT'
                  : 'INVALID_WEAPON // SET NAME, DMG (e.g. 1d8+1) AND SKILL ON YOUR SHEET',
            });
          }
          getAttackTarget(payload.targetId, (target) => {
            // The defender's sheet is read once, before the to-hit rather than after it:
            // whether they are in a vehicle decides the AC, so it can no longer be
            // fetched lazily at damage time. It was already being fetched twice below.
            getDefenderSheet(target, system, (defender) => {
              let defenderData = {};
              try { defenderData = defender ? JSON.parse(defender.data || '{}') : {}; } catch (e) { defenderData = {}; }

              resolveOccupiedVehicle(defender, defenderData, (ride) => {
              // Two ACs, and the book is explicit that they are picked by attack type:
              // "Ranged attacks target ranged AC and melee attacks target melee AC"
              // (p33). melee_ac is the canonical slot; ranged falls back to it for a
              // token whose columns have never diverged.
              const meleeAc = target.melee_ac !== null && target.melee_ac !== undefined ? target.melee_ac : 10;
              const tokenAc = weapon.attackType === 'ranged'
                ? (target.ranged_ac !== null && target.ranged_ac !== undefined ? target.ranged_ac : meleeAc)
                : meleeAc;
              // You are shooting the vehicle, so you are beating its AC, not the AC of
              // whoever is sitting inside it.
              const ac = ride ? ride.vehicle.ac : tokenAc;
              const acNote = ride ? ` (${ride.vehicle.name}, ${ride.vehicle.moving ? 'moving' : 'stationary'})` : '';

              // Firing out of a moving vehicle is harder, whether the gun is a mount or
              // one you are leaning out of the window with. Resolved rather than read off
              // the attacker's own sheet, because movement lives on the vehicle now and
              // the vehicle may be someone else's.
              vehicleState.resolve(db, sheetRow.id, attackerData, (attackerVehicle) => {
              const firePenalty = attackerVehicle && attackerVehicle.moving ? attackCwn.MOVING_FIRE_PENALTY : 0;

              db.get(`SELECT value FROM global_settings WHERE key = 'cwn_trauma'`, (tErr, tRow) => {
                const traumaOn = tErr || !tRow || tRow.value !== '0'; // default ON
                let toHit;
                // A loaded plug grants the weapon's skill for as long as it is in (p64),
                // overlaid on read like the chrome.
                const plugged = skillplugs.withPlugs(attackerData);
                try { toHit = attackCwn.rollToHit(plugged, weapon, undefined, { penalty: firePenalty }); } catch (e) { return; }
                // "A natural 1 on a skillplug-augmented attack roll is an automatic failure
                // that no reroll ability can save", and the jack locks for the scene. The
                // total is left alone in the breakdown so the table can see what it would
                // have been; what changes is whether it landed.
                const plugCrash = skillplugs.crashes(attackerData, 'attack', skillplugs.naturalOf(toHit, 'attack'));
                if (plugCrash) {
                  patchSheet(
                    db, sheetRow.id,
                    { [skillplugs.LOCKED_FIELD]: true },
                    () => io.emit('sheetUpdated', updated)
                  );
                }
                const hit = !plugCrash && toHit.total >= ac;
                const hitHistory =
                  `${attackerLabel(info, forName)} attacks ${target.name} with ${weapon.name} ` +
                  (firePenalty ? 'from a moving vehicle ' : '') +
                  `[${toHit.breakdown} = ${toHit.total} vs AC ${ac}${acNote}] — ${hit ? 'HIT' : 'MISS'}`
                  + (plugCrash ? ' — PLUG CRASH: JACK DOWN FOR THE SCENE' : '');

                const emitResult = makeEmitResult(info, target, weapon, {
                  hit, roll: toHit.total, ac,
                  vehicle: ride ? { name: ride.vehicle.name, moving: ride.vehicle.moving, armorRating: ride.vehicle.armorRating } : null,
                }, tokenId);

                // Applies damage and tags Frail deaths / GM prompts in the
                // result. `outcome` carries the actual dice of the damage
                // roll so the dice tray can render them (shock passes none -
                // no dice are rolled on shock).
                const dealDamage = (amount, outcome, tagHistory, resultExtras, traumatic) => {
                  // APPLY DAMAGE OFF (8b5d): the working said and nothing taken, no soak spent, no vehicle or token hit
                  // points, nor what only taking it would say (DOWN, FRAIL, ARMOR HELD, what is left).
                  if (off) {
                    let history = tagHistory;
                    let through;
                    if (ride) {
                      through = attackCwn.applyArmorRating(amount, ride.vehicle.armorRating);
                      history += ` — ${ride.vehicle.name}: ${amount} − AR ${ride.vehicle.armorRating} = ${through}`;
                    } else {
                      const soak = attackCwn.applySoak(amount, defenderData.soak_current);
                      through = soak.through;
                      if (soak.absorbed > 0) history += ` — SOAK ${soak.absorbed} absorbed, ${soak.through} through`;
                    }
                    return broadcastRoll(info.userName, outcome ?? { rolls: {}, modTotal: 0, total: amount }, history + notTakenTail(through), color,
                      () => emitResult({ ...resultExtras, through, notApplied: true }), boardOf(outcome ? 'DAMAGE' : 'SHOCK', 'NOT APPLIED'));
                  }
                  // A hit on an occupied vehicle hits the vehicle: Armour Rating cuts
                  // the damage and the rest comes off its HP. Nobody inside is touched
                  // until it is destroyed, at which point it stops being cover and the
                  // next shot resolves against them normally.
                  if (ride) {
                    const through = attackCwn.applyArmorRating(amount, ride.vehicle.armorRating);
                    return applyVehicleDamage(ride, through, (newHp) => {
                      const wrecked = attackCwn.vehicleDestroyed(newHp);
                      let history = `${tagHistory} — ${ride.vehicle.name}: ${amount} − AR ${ride.vehicle.armorRating} = ${through} (${newHp}/${ride.vehicle.hpMax})`;
                      if (wrecked) history += ' — VEHICLE DESTROYED';
                      else if (through === 0) history += ' — ARMOR HELD';
                      broadcastRoll(info.userName, outcome ?? { rolls: {}, modTotal: 0, total: amount }, history, color, () => {
                        emitResult({
                          ...resultExtras,
                          through,
                          vehicleHp: newHp, vehicleHpMax: ride.vehicle.hpMax, vehicleDestroyed: wrecked,
                        });
                      }, boardOf(outcome ? 'DAMAGE' : 'SHOCK', wrecked ? 'DESTROYED' : through === 0 ? 'ARMOR HELD' : null));
                    });
                  }
                  const frail = Number(defenderData.frail) === 1;
                  // Armor spends its own hit points first. A pool rather than a reduction:
                  // it empties, refills at the start of a scene, and while it lasts the
                  // wearer takes nothing. Written back before the hit point damage so a
                  // second shot in the same exchange meets what the first one left.
                  const soak = attackCwn.applySoak(amount, defenderData.soak_current);
                  if (soak.absorbed > 0 && defender && defender.id) {
                    defenderData.soak_current = soak.soakLeft;
                    patchSheet(db, defender.id, { soak_current: soak.soakLeft });
                  }
                  applyTokenDamage(target, soak.through, (newHp) => {
                    const down = newHp <= 0;
                    let history = tagHistory;
                    if (soak.absorbed > 0) {
                      history += ` — SOAK ${soak.absorbed} absorbed`
                        + (soak.through === 0 ? ' — ARMOR HELD' : `, ${soak.through} through`)
                        + ` (${soak.soakLeft} soak left)`;
                    }
                    if (down && frail) history += ' — FRAIL: INSTANT DEATH';
                    else if (down && traumatic) history += ' — DOWNED BY A TRAUMATIC HIT · GM: PHYSICAL SAVE OR MAJOR INJURY';
                    else if (down) history += ' — MORTALLY WOUNDED';
                    broadcastRoll(info.userName, outcome ?? { rolls: {}, modTotal: 0, total: amount }, history, color, () => {
                      emitResult({
                        ...resultExtras, targetHp: newHp, targetDown: down, frailDeath: down && frail,
                        soakAbsorbed: soak.absorbed, soakLeft: soak.soakLeft, through: soak.through,
                      });
                    }, boardOf(outcome ? 'DAMAGE' : 'SHOCK', down && frail ? 'DEAD' : down ? 'DOWN' : soak.through === 0 ? 'ARMOR HELD' : null));
                  });
                };

                const toHitBoard = boardOf('TO HIT', hit ? 'HIT' : plugCrash ? 'PLUG CRASH' : 'MISS');
                if (!hit) {
                  const shock = attackCwn.shockDamage(attackerData, weapon, ac);
                  return broadcastRoll(info.userName, toHit, hitHistory, color, () => {
                    if (shock <= 0) return emitResult({});
                    dealDamage(shock, null, `${weapon.name} SHOCK vs ${target.name} — ${shock} damage on the miss`, { shock, damage: shock, through: shock }, false);
                  }, toHitBoard);
                }

                broadcastRoll(info.userName, toHit, hitHistory, color, () => {
                  let dmg;
                  try { dmg = attackCwn.rollDamage(attackerData, weapon); } catch (e) { return emitResult({}); }
                  // Trauma resolves vs the DEFENDER's Trauma Target (sheet
                  // field trauma_target, default 6); the weapon rating is
                  // the damage multiplier.
                  // A vehicle has its own Trauma Target, and only weapons marked ! in the book can
                  // traumatise one at all — the occupant's trauma target is not the car's.
                  // Boneshaker leaves the defender wide open: every Trauma Die rolled
                  // against them takes +2 (p60). A car is not on drugs, so the penalty
                  // rides with the person and not with the vehicle they are sitting in.
                  const trauma = ride
                    ? attackCwn.rollTrauma(weapon, traumaOn, ride.vehicle.traumaTarget, undefined, { vsVehicle: true })
                    : attackCwn.rollTrauma(weapon, traumaOn, defenderData.trauma_target, undefined, {
                        defenderBonus: cwnPharma.activeEffects(defenderData).incomingTrauma,
                      });
                  const traumatic = !!(trauma && trauma.traumatic);
                  const total = Math.max(0, traumatic ? dmg.total * trauma.rating : dmg.total);
                  let dmgHistory = `${weapon.name} damage vs ${target.name} [${dmg.breakdown} = ${dmg.total}]`;
                  if (trauma) {
                    dmgHistory += traumatic
                      ? ` — TRAUMA d${trauma.die}: ${trauma.roll} vs TT ${trauma.tt} — TRAUMATIC HIT x${trauma.rating} = ${total}`
                      : ` — trauma d${trauma.die}: ${trauma.roll} < TT ${trauma.tt}, no trauma`;
                  }
                  dealDamage(total, dmg, dmgHistory, {
                    damage: total, through: total,
                    traumatic, traumaRoll: trauma ? trauma.roll : null,
                  }, traumatic);
                }, toHitBoard);
              });
              });
              });
            });
            }
          );
          });
      });
    };

    socket.on('sheetAttack', (payload) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.userName) return;
      if (!payload || !payload.targetId) return;
      pendingAttacks.delete(socket.id); // sheet attacks resolve in one step - no manual roll pending
      const color = typeof payload.color === 'string' ? payload.color : '#00ff00';
      // With the game, its APPLY DAMAGE (8b5d): OFF rolls and logs a hit and leaves the target as it was.
      const gameAndApply = (cb) => getGameSystem((err, system) => (err ? cb(err)
        : db.get('SELECT value FROM global_settings WHERE key = ?', [BUILT_IN_APPLY_SETTING], (aErr, aRow) =>
          cb(null, system, damageRulesOf(null, { [BUILT_IN_APPLY_SETTING]: !aErr && aRow ? aRow.value : undefined }).apply === 'off'))));
      // ATTACK AS an NPC (8b6a): it must be in the target's scene, as the custom games' box asks too.
      const inScene = (cb) => {
        if (payload.location_id === undefined || payload.location_id === null) return cb();
        db.all('SELECT id, shape, owner, controllers, battle_map_id, floor_index FROM locations WHERE id IN (?, ?)', [payload.location_id, payload.targetId], (e, rows) => {
          if (e || !rows) return;
          const token = rows.find((r) => r.id === Number(payload.location_id));
          const target = rows.find((r) => r.id === Number(payload.targetId));
          const problem = attackAsProblem({ token, target, isGm: isAdminSocket(socket), controls: !!token && tokenAccess.controls(token, info.userName) });
          if (problem) return socket.emit('sheetAttackError', { message: `CAN'T ATTACK AS THAT NPC // ${problem.toUpperCase()}` });
          cb();
        });
      };
      gameAndApply((err, system, off) => inScene(() => {
        if (err) return;
        if (system === 'cities_without_number') return handleCwnAttack(info, payload, color, off);
        if (system === 'shadowrun_6e') return handleSr6Attack(info, payload, color, off);
        if (system !== 'cyberpunk_red') return;
        rollSheetOf(info, payload, system, ({ row: sheetRow, hp: attackerHp, forName, updated, tokenId }) => {
            const attackerData = JSON.parse(sheetRow.data || '{}');
            const weapon = sheetAttack.getWeapon(attackerData, payload.weaponIndex);
            if (!weapon) {
              return socket.emit('sheetAttackError', { message: 'INVALID_WEAPON // SET NAME, DMG (e.g. 3d6) AND SKILL ON YOUR SHEET' });
            }
            const aimed = !!payload.aimed;
            db.get(
              `SELECT id, name, owner, x, z, melee_ac, ranged_ac, shape, battle_map_id, floor_index,
                      hp_current, hp_max, hp_temp
               FROM locations WHERE id = ?`,
              [payload.targetId],
              (err3, target) => {
                if (err3 || !target || !RHOMBUS_SHAPES.includes(target.shape)) return;
                const meleeDv = target.melee_ac !== null && target.melee_ac !== undefined ? target.melee_ac : 10;
                const rangedDv = target.ranged_ac !== null && target.ranged_ac !== undefined ? target.ranged_ac : meleeDv;
                const dv = weapon.attackType === 'ranged' ? rangedDv : meleeDv;

                db.get(`SELECT value FROM global_settings WHERE key = 'luck_negates_fumble'`, (lnErr, lnRow) => {
                const luckNegatesFumble = !lnErr && lnRow && lnRow.value === '1';
                // Declared LUCK on the to-hit: flat bonus and/or 1-pip fumble
                // shield - the shield only exists while the house rule is on
                const spend = sheetAttack.resolveLuckSpend(
                  attackerData.luck,
                  Number.isInteger(payload.luck) ? payload.luck : 0,
                  payload.luckNegate === true && luckNegatesFumble
                );
                const noFumble = spend.negate || (luckNegatesFumble && spend.bonus > 0);
                const luck = spend.total;
                let toHit;
                try { toHit = sheetAttack.rollToHit(attackerData, weapon, aimed, cryptoRng, { luck: spend.bonus, noFumble, hp: attackerHp }); } catch (e) { return; }
                const hit = toHit.total >= dv;
                const critTag = toHit.critical === 'success' ? ' — CRITICAL!'
                  : toHit.critical === 'failure' ? ' — FUMBLE!' : '';
                const aimedTag = aimed ? ' (AIMED)' : '';
                const luckTag = (spend.bonus > 0 ? ` (LUCK +${spend.bonus})` : '')
                  + (spend.negate ? ' (LUCK: FUMBLE SHIELD)' : '');
                const woundTag = attackerHp !== null && attackerHp <= 0 ? ' (MORTALLY WOUNDED -4)'
                  : attackerHp !== null && Number(attackerData.seriously_wounded) > 0 && attackerHp <= Number(attackerData.seriously_wounded) ? ' (WOUNDED -2)' : '';
                const hitHistory =
                  `${attackerLabel(info, forName)} attacks ${target.name} with ${weapon.name}${aimedTag}${luckTag}${woundTag} ` +
                  `[${toHit.breakdown} = ${toHit.total} vs DV ${dv}] — ${hit ? 'HIT' : 'MISS'}${critTag}`;
                // Spend the declared LUCK
                if (luck > 0) {
                  // Subtracted from what the sheet holds now, not from the copy this
                  // attack was resolved against several callbacks ago. The attacker's sheet:
                  // the player's own, or the NPC they attack with.
                  patchSheet(
                    db,
                    sheetRow.id,
                    (d) => ({ luck: Math.max(0, (Number(d.luck) || 0) - luck) }),
                    () => io.emit('sheetUpdated', updated)
                  );
                }

                const emitResult = (extra) => {
                  const onBattleMap = target.battle_map_id !== null && target.battle_map_id !== undefined;
                  attackerPosition(info, target, tokenId, (attackerRow) => {
                    io.emit('attackResult', {
                      hit,
                      attackerId: socket.id,
                      attackerName: info.userName,
                      targetId: target.id,
                      targetName: target.name,
                      attackType: weapon.attackType,
                      roll: toHit.total,
                      ac: dv,
                      attackerPos: attackerRow ? { x: attackerRow.x, z: attackerRow.z } : null,
                      targetPos: { x: target.x, z: target.z },
                      isBattleMap: onBattleMap,
                      weaponName: weapon.name,
                      aimed,
                      ...extra,
                    });
                  });
                };

                const toHitBoard = boardOf('TO HIT', hit ? 'HIT' : 'MISS');
                if (!hit) return broadcastRoll(info.userName, toHit, hitHistory, color, () => emitResult({}), toHitBoard);

                // Hit: damage, SP soak, ablation, HP write-through.
                broadcastRoll(info.userName, toHit, hitHistory, color, () => {
                  let dmg;
                  try { dmg = sheetAttack.rollDamage(attackerData, weapon); } catch (e) { return emitResult({}); }
                  getDefenderSheet(target, system, (defender) => {
                    const defenderData = defender ? JSON.parse(defender.data || '{}') : {};
                    const spField = aimed ? 'sp_head' : 'sp_body';
                    const sp = Number(defenderData[spField]) || 0;

                    // Shield intercepts first (only when the defender has a sheet)
                    const shieldBefore = defender ? (Number(defenderData.sp_shield) || 0) : 0;
                    const shield = sheetAttack.applyShield(dmg.total, shieldBefore);
                    // Overflow past the shield soaks against location SP
                    const { through: armorThrough, ablated } = sheetAttack.applyArmor(shield.remaining, sp, aimed);
                    // Critical injury (2+ max-face damage dice): bonus damage ignores armor
                    const crit = sheetAttack.isCriticalInjury(dmg.rolls);
                    const through = armorThrough + (crit ? sheetAttack.CRIT_BONUS_DAMAGE : 0);
                    const location = aimed ? 'HEAD' : 'BODY';

                    let dmgHistory = `${weapon.name} damage vs ${target.name} [${dmg.breakdown} = ${dmg.total}]`;
                    if (shield.absorbed > 0) {
                      // What is left of it only where it is taken (8b5d).
                      dmgHistory += ` — SHIELD absorbs ${shield.absorbed}${off ? '' : shield.destroyed ? ' (SHIELD DOWN)' : ` (${shield.newShield} left)`}`;
                    }
                    if (shield.remaining > 0) {
                      dmgHistory += ` — SP ${location} ${sp} soaks ${Math.min(sp, shield.remaining)}` +
                        (armorThrough > 0
                          ? `, ${armorThrough} DAMAGE THROUGH${aimed ? ' (HEADSHOT x2)' : ''}${ablated && defender && !off ? ', SP ABLATES -1' : ''}`
                          : ' — NO PENETRATION');
                    }
                    if (crit) {
                      dmgHistory += ` — CRITICAL INJURY! +${sheetAttack.CRIT_BONUS_DAMAGE} DIRECT · GM: ROLL THE INJURY TABLE`;
                    }
                    if (off) dmgHistory += notTakenTail(through);

                    const resultExtras = {
                      damage: dmg.total, sp, through, ablated, location,
                      shieldAbsorbed: shield.absorbed, shieldLeft: shield.newShield,
                      criticalInjury: crit,
                    };

                    const finish = () => {
                      broadcastRoll(info.userName, dmg, dmgHistory, color, () => {
                        if (off) return emitResult({ ...resultExtras, ablated: false, notApplied: true });
                        if (through <= 0) return emitResult({ ...resultExtras, through: 0 });
                        applyTokenDamage(target, through, (newHp) => {
                          emitResult({ ...resultExtras, targetHp: newHp, targetDown: newHp <= 0 });
                        });
                      }, boardOf('DAMAGE', crit ? 'CRITICAL INJURY' : off ? 'NOT APPLIED' : through <= 0 ? 'ARMOR HELD' : null));
                    };

                    // Under OFF the armor and shield stay as they were too (8b5d).
                    const sheetChanged = !off && defender && ((ablated && shield.remaining > 0) || shield.absorbed > 0);
                    if (sheetChanged) {
                      // Through the queue, and applied to a fresh read rather than to the
                      // copy parsed before the roll was resolved. The defender is very
                      // likely looking at this sheet while it is being shot at, and the
                      // old form wrote back a whole blob captured several steps earlier —
                      // so an edit made in between was simply erased.
                      mutateSheet(
                        db,
                        defender.id,
                        (data) => {
                          if (ablated && shield.remaining > 0) data[spField] = Math.max(0, sp - 1);
                          if (shield.absorbed > 0) data.sp_shield = shield.newShield;
                          return data;
                        },
                        () => {
                          if (!defender.is_npc) io.emit('sheetUpdated', { username: defender.username, system });
                          finish();
                        }
                      );
                    } else {
                      finish();
                    }
                  });
                }, toHitBoard);
                });
              }
            );
        });
      }));
    });

    // ── CP:R death saves ─────────────────────────────────────────────────────
    // Only meaningful at 0 HP or less. The escalating penalty lives in the
    // sheet's own data (death_save_penalty) and resets when healed above 0.
    socket.on('requestDeathSave', () => {
      const info = userSockets.get(socket.id);
      if (!info || !info.userName) return;
      getGameSystem((err, system) => {
        if (err || system !== 'cyberpunk_red') return;
        db.get(
          `SELECT id, data FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0`,
          [info.userName, system],
          (err2, row) => {
            if (err2 || !row) return;
            db.get(
              `SELECT hp_current FROM locations WHERE shape = 'rhombus' AND owner = ?
               ORDER BY (battle_map_id IS NULL) DESC LIMIT 1`,
              [info.userName],
              (err3, hpRow) => {
                if (err3 || !hpRow) return;
                if (hpRow.hp_current === null || hpRow.hp_current > 0) return;
                const data = JSON.parse(row.data || '{}');
                const body = Number(data.body) || 0;
                const save = sheetAttack.rollDeathSave(body, data.death_save_penalty);
                const penTag = save.penalty > 0 ? `+${save.penalty} ` : '';
                const historyString =
                  `${identity.displayName(info.userName)} DEATH SAVE [${save.die} ${penTag}= ${save.total}, UNDER BODY ${body} TO LIVE] — ` +
                  (save.success ? 'STABILIZED THIS ROUND' : save.die === 10 ? 'NATURAL 10 — DEAD' : 'DEAD');
                // Roll broadcasts first; the penalty write + banner refresh land
                // after the client's 5s dice animation so the sheet doesn't
                // change mid-roll.
                const outcome = { rolls: { 10: [save.die] }, modTotal: save.penalty, total: save.total };
                const saveBoard = boardOf('DEATH SAVE', save.success ? 'STABLE' : 'DEAD');
                broadcastRoll(info.userName, outcome, historyString, '#ff3333', () => {
                  setTimeout(() => {
                    // Only the penalty changes, and it is applied to a fresh read. The old
                    // form wrote back the blob parsed *before* the five-second dice
                    // animation, so anything edited while the dice were rolling was
                    // erased — and a death save is exactly when a table is busiest.
                    mutateSheet(
                      db,
                      row.id,
                      (fresh) => ({ ...fresh, death_save_penalty: save.penalty + 1 }),
                      () => {
                        io.emit('sheetUpdated', { username: info.userName, system });
                        io.emit('deathSaveResult', {
                          userName: info.userName,
                          die: save.die,
                          penalty: save.penalty,
                          total: save.total,
                          body,
                          success: save.success,
                        });
                      }
                    );
                  }, DICE_ANIM_MS);
                }, saveBoard);
              }
            );
          }
        );
      });
    });

    // ── CWN stabilization ────────────────────────────────────────────────────
    // At 0 HP a CWN character is Mortally Wounded (dead after 6 rounds). The
    // clicking user's own sheet provides the Heal skill: 2d6 + Heal + INT mod
    // vs 8 + rounds down. Success: target back to 1 HP with the Frail
    // condition. Failure burns a round; the tracked count lives on the
    // TARGET's sheet (rounds_since_downed) and resets when healed above 0.
    socket.on('requestStabilize', (payload) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.userName) return;
      const targetUsername = String(payload?.targetUsername || '').trim();
      if (!targetUsername) return;
      getGameSystem((err, system) => {
        if (err || system !== 'cities_without_number') return;
        db.get(
          `SELECT data FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0`,
          [info.userName, system],
          (err2, rollerRow) => {
            if (err2 || !rollerRow) return;
            const rollerData = JSON.parse(rollerRow.data || '{}');
            db.get(
              `SELECT id, data FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0`,
              [targetUsername, system],
              (err3, targetRow) => {
                if (err3 || !targetRow) return;
                db.get(
                  `SELECT hp_current, hp_max FROM locations WHERE shape = 'rhombus' AND owner = ?
                   ORDER BY (battle_map_id IS NULL) DESC LIMIT 1`,
                  [targetUsername],
                  (err4, hpRow) => {
                    if (err4 || !hpRow) return;
                    if (hpRow.hp_current === null || hpRow.hp_current > 0) return;
                    const targetData = JSON.parse(targetRow.data || '{}');
                    if (Number(targetData.frail) === 1) return; // Frail at 0 HP = dead, nothing to stabilize
                    if (stabilizeInFlight.has(targetUsername)) return; // roll already resolving
                    const rounds = Math.max(0, Number(targetData.rounds_since_downed) || 0);
                    const noTools = payload?.noTools === true;
                    let check;
                    try { check = attackCwn.rollStabilize(rollerData, rounds, noTools); } catch (e) { return; }
                    stabilizeInFlight.add(targetUsername);

                    // The roll broadcasts first; the sheet/HP consequences land
                    // after the client's 5s dice animation so the banner doesn't
                    // spoil the result mid-roll.
                    const applyOutcome = () => {
                      stabilizeInFlight.delete(targetUsername);
                      io.emit('stabilizeResult', {
                        roller: info.userName,
                        target: targetUsername,
                        total: check.total,
                        dc: check.dc,
                        success: check.success,
                      });
                      if (check.success) {
                        // Someone else's sheet, being written while they are very likely
                        // looking at it - this is the moment they are on the floor.
                        patchSheet(
                          db,
                          targetRow.id,
                          { frail: 1, rounds_since_downed: 0 },
                          () => {
                            db.run(
                              `UPDATE locations SET hp_current = 1 WHERE shape = 'rhombus' AND owner = ?`,
                              [targetUsername],
                              () => {
                                emitUpdate({ isRhombusOnly: true });
                                io.emit('sheetUpdated', { username: targetUsername, system });
                              }
                            );
                          }
                        );
                      } else {
                        patchSheet(
                          db,
                          targetRow.id,
                          { rounds_since_downed: targetData.rounds_since_downed },
                          () => io.emit('sheetUpdated', { username: targetUsername, system })
                        );
                      }
                    };

                    const fmt = (n) => (n >= 0 ? `+${n}` : `${n}`);
                    const partsTag = ` (HEAL ${fmt(check.healSkill)}, INT ${fmt(check.intMod)})`;
                    let historyString;
                    if (check.success) {
                      historyString =
                        `${identity.displayName(info.userName)} stabilizes ${identity.displayName(targetUsername)}${partsTag} [${check.breakdown} = ${check.total} vs DC ${check.dc}] — ` +
                        `STABILIZED AT 1 HP — NOW FRAIL`;
                    } else {
                      const newRounds = rounds + 1;
                      targetData.rounds_since_downed = newRounds;
                      const dead = newRounds >= attackCwn.MORTAL_WOUND_ROUNDS;
                      historyString =
                        `${identity.displayName(info.userName)} tries to stabilize ${identity.displayName(targetUsername)}${partsTag} [${check.breakdown} = ${check.total} vs DC ${check.dc}] — FAILED` +
                        (dead ? ` — ${attackCwn.MORTAL_WOUND_ROUNDS} ROUNDS DOWN — DEAD` : ` (round ${newRounds} of ${attackCwn.MORTAL_WOUND_ROUNDS})`);
                    }
                    broadcastRoll(info.userName, check, historyString, check.success ? '#00ff00' : '#ff3333', () => {
                      setTimeout(applyOutcome, DICE_ANIM_MS);
                    }, boardOf('STABILIZE', check.success ? 'STABLE' : rounds + 1 >= attackCwn.MORTAL_WOUND_ROUNDS ? 'DEAD' : 'FAILED'));
                  }
                );
              }
            );
          }
        );
      });
    });

    // ── CWN Deluxe: cast a spell row ─────────────────────────────────────────
    // Spells are player-entered (name / effect / dmg dice / effort cost) -
    // the app knows no spell rules. One click: rolls the damage dice (if
    // any), spends the Effort cost, and broadcasts the effect. Casting with
    // insufficient Effort is an OVERCAST - the GM rolls the consequence
    // table and applies System Strain by hand.
    socket.on('castSpell', (payload) => {
      const info = userSockets.get(socket.id);
      if (!info || !info.userName) return;
      const index = Number(payload?.index);
      if (!Number.isInteger(index) || index < 1 || index > 4) return;
      getGameSystem((err, system) => {
        if (err || system !== 'cities_without_number') return;
        db.get(`SELECT value FROM global_settings WHERE key = 'cwn_deluxe'`, (dErr, dRow) => {
          if (dErr || !dRow || dRow.value !== '1') return; // Deluxe off
          db.get(
            `SELECT id, data FROM character_sheets WHERE username = ? AND system = ? AND is_npc = 0`,
            [info.userName, system],
            (err2, row) => {
              if (err2 || !row) return;
              const data = JSON.parse(row.data || '{}');
              const name = String(data[`spell${index}_name`] || '').trim();
              if (!name) return;
              const effect = String(data[`spell${index}_effect`] || '').trim();
              const dmgStr = String(data[`spell${index}_dmg`] || '').trim();
              const cost = Math.max(0, Number(data[`spell${index}_cost`]) || 0);
              const effort = Math.max(0, Number(data.mage_effort) || 0);
              const overcast = cost > effort;

              // Optional damage dice (pure dice + flat, same rule as weapons)
              let dmg = null;
              if (/^\d+d\d+([+-]\d+)?$/i.test(dmgStr)) {
                try {
                  dmg = rollEngine.executeRoll(rollEngine.resolveFormula(dmgStr, {}), 'sum');
                } catch (e) { dmg = null; }
              }

              const costTag = cost > 0 ? ` (${cost} EFFORT)` : '';
              const overcastTag = overcast ? ' — OVERCAST! GM: d20 + Cast + CON mod on the consequence table' : '';
              const effectTag = effect ? ` — ${effect}` : '';
              const dmgTag = dmg ? ` [${dmg.breakdown} = ${dmg.total} damage]` : '';
              const historyString = `${identity.displayName(info.userName)} casts ${name}${costTag}${dmgTag}${effectTag}${overcastTag}`;

              const finish = () => {
                const outcome = dmg ?? { rolls: {}, modTotal: 0, total: 0 };
                broadcastRoll(info.userName, outcome, historyString, overcast ? '#ff3333' : '#bb66ff', () => {
                  io.emit('spellCast', { userName: info.userName, name, overcast, damage: dmg ? dmg.total : null });
                }, boardOf(name.toUpperCase(), overcast ? 'OVERCAST' : null));
              };

              if (cost > 0) {
                patchSheet(
                  db,
                  row.id,
                  (d) => ({ mage_effort: Math.max(0, (Number(d.mage_effort) || 0) - cost) }),
                  () => {
                    io.emit('sheetUpdated', { username: info.userName, system });
                    finish();
                  }
                );
              } else {
                finish();
              }
            }
          );
        });
      });
    });

    // ── Radio Feed ──────────────────────────────────────────────────────────────

    socket.on('musicLoad', (data) => {
      if (!isAdminSocket(socket)) return;
      const { trackId, src, name } = data;
      musicState = { ...musicState, playing: false, trackId, src, name, position: 0 };
      musicReadySet.clear();
      if (musicReadyTimeout) { clearTimeout(musicReadyTimeout); musicReadyTimeout = null; }
      io.emit('musicLoad', { trackId, src, name });

      // Gate: wait for all non-spectator sockets to report ready, or 5s timeout.
      const expectedCount = [...userSockets.values()].length;
      if (expectedCount === 0) { startPlayback(0); return; }
      musicReadyTimeout = setTimeout(resolveReady, 5000);
    });

    socket.on('musicReady', () => {
      musicReadySet.add(socket.id);
      const expectedCount = [...userSockets.keys()].length;
      if (musicReadySet.size >= expectedCount) resolveReady();
    });

    socket.on('musicPause', (data) => {
      if (!isAdminSocket(socket)) return;
      musicState.playing = false;
      musicState.position = data.position ?? musicState.position;
      io.emit('musicPause', { position: musicState.position });
    });

    // Resume from the paused position — no buffering gate (track is already loaded).
    socket.on('musicResume', () => {
      if (!isAdminSocket(socket)) return;
      if (!musicState.src) return;
      startPlayback(musicState.position);
    });

    socket.on('musicSeek', (data) => {
      if (!isAdminSocket(socket)) return;
      musicState.position = data.position ?? 0;
      const payload = { position: musicState.position, timestamp: Date.now() };
      io.emit('musicSeek', payload);
    });

    socket.on('musicNext', (data) => {
      if (!isAdminSocket(socket)) return;
      const { trackId, src, name } = data;
      musicState = { ...musicState, playing: true, trackId, src, name, position: 0 };
      io.emit('musicNext', { trackId, src, name });
    });

    socket.on('musicPrev', (data) => {
      if (!isAdminSocket(socket)) return;
      const { trackId, src, name } = data;
      musicState = { ...musicState, playing: true, trackId, src, name, position: 0 };
      io.emit('musicPrev', { trackId, src, name });
    });

    socket.on('musicShuffle', (data) => {
      if (!isAdminSocket(socket)) return;
      musicState.shuffle = !!data.enabled;
      io.emit('musicShuffle', { enabled: musicState.shuffle });
    });

    socket.on('musicLoop', (data) => {
      if (!isAdminSocket(socket)) return;
      musicState.loop = !!data.enabled;
      io.emit('musicLoop', { enabled: musicState.loop });
    });

    // Streamer mode: admin pushes director state (camera mode, target, visibility, HUD).
    socket.on('directorUpdate', (state) => {
      if (!isAdminSocket(socket) || !state) return;
      directorState = state;
      io.to('spectators').emit('directorUpdate', directorState);
    });

    // Streamer mode: transient admin camera pose for mirror mode (~30Hz while it moves, not stored).
    socket.on('streamerCamera', (pose) => {
      if (!isAdminSocket(socket)) return;
      socket.to('spectators').emit('streamerCamera', pose);
    });

    // Streamer mode: admin hover over a rhombus — spectators show its name tag.
    socket.on('streamerHover', (data) => {
      if (!isAdminSocket(socket)) return;
      socket.to('spectators').emit('streamerHover', data);
    });

    // Streamer mode: transient battle map camera pose (pan x/z + ortho zoom, ~30Hz while it moves).
    socket.on('streamerBattleCamera', (pose) => {
      if (!isAdminSocket(socket)) return;
      socket.to('spectators').emit('streamerBattleCamera', pose);
    });

    socket.on('disconnect', () => {
      connections.delete(socket.id);
      pendingAttacks.delete(socket.id);
      if (socket.isSpectator) {
        console.log('Spectator disconnected:', socket.id);
        broadcastSpectatorCount();
        return;
      }
      const info = userSockets.get(socket.id);
      if (info) {
        console.log('User disconnected:', socket.id, 'Username:', info.userName);
        userSockets.delete(socket.id);
        // Their hits go with their last window: closing the sheet's tab leaves the map's alone.
        if (![...userSockets.values()].some((other) => other.userName === info.userName)) { hitsWaiting.drop(info.userName); lastRolls.drop(info.userName); }
        if (editRequests.has(info.userName)) tellEditRequests();
        // Emit rhombusFading first, then broadcastActiveUsers so clients start
        // the fade animation before isOnline flips to false in their useFrame loop.
        db.get('SELECT id FROM locations WHERE shape = "rhombus" AND owner = ?', [info.userName], (err, row) => {
          if (!err && row) io.emit('rhombusFading', { id: row.id, owner: info.userName });
          broadcastActiveUsers();
        });
      }
    });
  });
};
