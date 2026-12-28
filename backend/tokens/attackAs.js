// ATTACK AS (8b6a; approved mockup docs/mockups/waiting-hits.html, sections 1 and 2, answered 2026-11-25): who an attack is
// made as, and the hits waiting for each character's damage.
//
// The scene is the target's: its battle map and floor, or the city map. An NPC is attacked with only from there, by the GM
// or a player who controls it, and never the target itself. No range or line of sight is asked: that stays the table's call.
//
// A HIT waits for its own character's DAMAGE: the roller's own sheet ('self') or an NPC's, by the token it is rolled for. So a
// GM running several NPCs sends each one's damage to that one's target, never another's.
//
// One person may have several windows open, the map and their sheet in its own tab (2026-12-23), each a connection of its own.
// An attack belongs to the window it was picked in, and any of that person's windows may roll for it; a HIT is the person's.

const NPC_SHAPES = ['enemy_rhombus', 'friendly_rhombus'];

/** Two tokens in one scene: the same battle map and floor, or both on the city map. */
const sameScene = (a, b) => {
  const mapA = a.battle_map_id ?? null;
  const mapB = b.battle_map_id ?? null;
  if (mapA !== mapB) return false;
  return mapA === null || (a.floor_index ?? null) === (b.floor_index ?? null);
};

/**
 * Why `token` can't be attacked as against `target`, or null when it can. `isGm` the GM (any NPC in the scene), `controls`
 * whether the asker controls that token (TOKEN CONTROL).
 */
const attackAsProblem = ({ token, target, isGm, controls }) => {
  if (!token || !NPC_SHAPES.includes(token.shape)) return 'Not an NPC';
  if (!target) return 'No target';
  if (token.id === target.id) return 'Not the target itself';
  if (!isGm && !controls) return 'Not one you may attack with';
  if (!sameScene(token, target)) return "Not in the target's scene";
  return null;
};

/** Whose a HIT or a DAMAGE is: an NPC's, by its token, or the roller's own character's. */
const characterKey = (tokenId) => (tokenId === null || tokenId === undefined ? 'self' : `npc:${tokenId}`);

/**
 * The attacks picked on the map, each waiting for its to-hit: one per window (socket id), kept with the window and whose it
 * is, so the window it was picked in can be told it was answered.
 */
const createAttacksWaiting = () => {
  const byWindow = new Map();
  return {
    set(window, userName, attack) {
      // Put last, as the newest.
      byWindow.delete(window);
      byWindow.set(window, { ...attack, window, userName });
    },
    get(window) { return byWindow.get(window) ?? null; },
    /**
     * The attack a roll from the sheet in `window` answers, made as the character `key` (characterKey): that window's own,
     * else the last that person picked in another, as their sheet in its own tab has no map to pick on. Null for none.
     */
    answeredBy(window, userName, key) {
      const forIt = [...byWindow.values()].filter((a) => a.userName === userName && characterKey(a.as) === key);
      return forIt.find((a) => a.window === window) ?? forIt.at(-1) ?? null;
    },
    delete(window) { byWindow.delete(window); },
  };
};

/**
 * The hits waiting, per person, per character: account -> character -> { targetId, until, critical }, `critical` where it was one. One per character, so a new
 * hit by one replaces only that one's; `take` hands back a hit still in time and lets it go either way.
 */
const createHitsWaiting = () => {
  const byPerson = new Map();
  return {
    set(userName, key, hit) {
      if (!byPerson.has(userName)) byPerson.set(userName, new Map());
      byPerson.get(userName).set(key, hit);
    },
    letGo(userName, key) {
      const mine = byPerson.get(userName);
      if (!mine) return;
      mine.delete(key);
      if (mine.size === 0) byPerson.delete(userName);
    },
    take(userName, key, now = Date.now()) {
      const hit = byPerson.get(userName)?.get(key);
      if (!hit) return null;
      this.letGo(userName, key);
      return hit.until < now ? null : hit;
    },
    /** Whether the hit still waiting was a critical one, for its damage to roll as one. */
    isCritical(userName, key, now = Date.now()) {
      const hit = byPerson.get(userName)?.get(key);
      return !!hit && hit.critical === true && hit.until >= now;
    },
    drop(userName) { byPerson.delete(userName); },
    has(userName, key) { return !!byPerson.get(userName)?.has(key); },
  };
};

/**
 * Whether a gear line's roll (systemBuilder/gearRolls.js rollGear) is a to-hit that answers a waiting attack (the user,
 * 2026-12-01): a DICE column's roll of one d20 and what is added, as the sheet shows it +n. A DAMAGE never is.
 */
const isToHit = (made) => !!made && made.ok === true && made.kind === 'dice' && Array.isArray(made.dice) && made.dice.length === 1
  && made.dice[0].sides === 20 && Array.isArray(made.dice[0].rolls) && made.dice[0].rolls.length === 1;

module.exports = { NPC_SHAPES, sameScene, attackAsProblem, characterKey, createAttacksWaiting, createHitsWaiting, isToHit };
