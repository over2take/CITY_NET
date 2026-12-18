// Which buttons and folders a token's window offers, to whom.
//
// Pure, and apart from the handlers, so the rules can be read in one place and tested for
// every kind of viewer. The buttons are the old token window's conditions carried over one
// for one: changing the window's look was not a reason to change who can purge a token or
// open a sheet, and a test holds each of them. Health moved from two buttons into a folder,
// with the same split: the old UPDATE_HEALTH viewers change it, CHECK_HEALTH viewers watch it.

import { asLabel, todaysWords, type WordLookup } from '../sheets/words';
import { recipientKey } from '../sheets/giveItems';

export type TokenActionKey =
  | 'attack' | 'melee' | 'ranged'
  | 'player-sheet' | 'npc-sheet' | 'generate-sheet' | 'edit'
  | 'vehicles' | 'bank' | 'give' | 'enemy-vehicles' | 'battle'
  | 'ping' | 'broadcast' | 'purge';

export interface TokenViewer {
  /** Signed in as the GM (main or granted). */
  isAdmin: boolean;
  /** The main admin, not a granted editor. */
  isPrimaryAdmin: boolean;
  /** This viewer owns this token. */
  isOwner: boolean;
  /** Past the login screen at all. */
  isLoggedIn: boolean;
  /** A player's token, as opposed to an enemy or friendly NPC. */
  isPlayerToken: boolean;
  /** The token has an owner recorded. */
  hasOwner: boolean;
  /** The token is linked to an NPC sheet, and that sheet is for the running system. */
  sheetHere: boolean;
  /** The token is linked to an NPC sheet at all. */
  linked: boolean;
  /** An attack is being set up by this viewer, against any target. */
  attackPending: boolean;
  /** The system resolves attacks from the sheet's weapons, so one ATTACK button. */
  sheetCombat: boolean;
  /**
   * A game made in the builder (the user, 2026-12-12: "systems made in the builder should just have a single attack button, to reduce
   * confusion"): one ATTACK, as its sheet links one defense; MELEE and RANGED only in the plain generic game.
   */
  oneAttack?: boolean;
  /** The viewer may delete this token: the GM, or a player their own token. */
  canManage: boolean;
  /** Someone has a vehicle to be seated in. */
  hasRoster: boolean;
  /** The running system has vehicles at all. */
  systemHasVehicles: boolean;
  /** The running system has a bank (a custom system can turn it off). */
  systemHasBank: boolean;
  /** The running system has GIVE ITEM (data/buildingTypes giveAvailable; a custom system can switch it off). */
  systemHasGive?: boolean;
  /** The running system has combat (a custom system can turn it off): no attack buttons without. */
  systemHasCombat: boolean;
  /** This location has battle maps. */
  hasBattleMaps: boolean;
  /**
   * The GM gave this viewer this friendly NPC (utils/tokenControl.ts controlsToken, 4b5b4): they
   * read its sheet, roll from it and change its health, as an owner does their own token.
   */
  controls?: boolean;
}

export function tokenActionKeys(v: TokenViewer): TokenActionKey[] {
  const isNpc = !v.isPlayerToken;
  const keys: TokenActionKey[] = [];

  // Attacking: anyone signed in, at anything but their own token, when not already mid-attack.
  if (v.isLoggedIn && !v.isOwner && !v.attackPending && v.systemHasCombat) {
    keys.push(...(v.sheetCombat || v.oneAttack ? ['attack' as const] : ['melee' as const, 'ranged' as const]));
  }
  // A player's sheet: its owner, or the GM.
  if (v.isPlayerToken && v.hasOwner && (v.isOwner || v.isAdmin)) keys.push('player-sheet');
  // An NPC's sheet, and what the GM does before it has one. A player the GM gave a friendly NPC
  // reads its sheet too, read-only; whether it has one yet, the window says.
  if (isNpc && ((v.isAdmin && v.sheetHere) || (!v.isAdmin && v.controls))) keys.push('npc-sheet');
  if (v.isAdmin && isNpc && !v.sheetHere) keys.push('generate-sheet');
  if (v.isAdmin && isNpc && !v.linked) keys.push('edit');
  if (v.hasRoster) keys.push('vehicles');
  if (v.isAdmin && v.isPlayerToken && v.systemHasBank) keys.push('bank');
  // GIVE ITEM (4g4c) with this character ticked: a player's character, or an NPC with a sheet here.
  if (v.isAdmin && v.systemHasGive && ((v.isPlayerToken && v.hasOwner) || (isNpc && v.sheetHere))) keys.push('give');
  // The enemy roster never reaches a player's client at all.
  if (v.isAdmin && v.systemHasVehicles) keys.push('enemy-vehicles');
  if (v.hasBattleMaps) keys.push('battle');
  keys.push('ping');
  if (v.isAdmin) keys.push('broadcast');
  if (v.canManage) keys.push('purge');
  return keys;
}

// ── Which folders ───────────────────────────────────────────────────────────

export interface TokenView {
  /**
   * Change health - the numbers, HEAL, DAMAGE, injuries - or only watch it: the heart
   * monitor and the injury map, never a number, for someone else's token.
   */
  health: 'edit' | 'watch';
  /** The GM's defense edit and manual initiative entry, under HEALTH. */
  gmSections: boolean;
  /** Your own token: your defense, and rolls straight off your sheet. */
  quickActions: boolean;
  /** Notes only the main admin reads, on NPC tokens. */
  gmNotes: boolean;
}

export function tokenView(v: TokenViewer): TokenView {
  const ownPlayerToken = v.isPlayerToken && v.isOwner;
  return {
    health: v.isAdmin || ownPlayerToken || (!v.isPlayerToken && v.controls) ? 'edit' : 'watch',
    gmSections: v.isAdmin,
    quickActions: ownPlayerToken,
    // What the GM knows about a player is not this, and a granted editor never reads it.
    gmNotes: v.isAdmin && v.isPrimaryAdmin && !v.isPlayerToken,
  };
}

// ── What each button does ───────────────────────────────────────────────────

/**
 * Everything the buttons reach for, handed in rather than imported, so a test can press every
 * button and see exactly what it sent, fetched or opened.
 */
export interface TokenActionContext {
  location: any;
  /** The admin or editor token, for the calls that need one. */
  authToken: string;
  emit: (event: string, payload: unknown) => void;
  fetch: (url: string, init?: RequestInit) => Promise<{ ok: boolean }>;
  refreshLocations: () => unknown;
  /** The linked NPC sheet, when there is one. */
  sheetLink: { sheet_id: number; npc_label: string } | null;
  /** The tier GENERATE_SHEET asks for, already resolved; undefined where the system has none. */
  tier: string | undefined;
  /**
   * The level a custom system's tier is worked out for (backend systemBuilder/tierRolls.js, 4b4e);
   * undefined for the built-in systems, whose tiers take none.
   */
  level?: number;
  isOwner: boolean;
  /** The running system's words (sheets/words.ts), for VIEW_BANK; today's text when not given. */
  words?: WordLookup;
  open: {
    ownSheet: () => void;
    /** Their own SHEET.EXE opened on ACTIONS, as an attack they start in a game made in the builder (2026-12-18). */
    sheetForAttack?: () => void;
    playerSheet: (owner: string) => void;
    npcSheet: (sheet: { id: number; npc_label: string; token_shape: string; locationId: number }) => void;
    /** The read-only sheet of a friendly NPC the GM gave this player (4b5b4). */
    controlledSheet: (npc: { locationId: number; name: string }) => void;
    editLocation: (location: any) => void;
    vehicles: () => void;
    bank: (owner: string) => void;
    /** GIVE.EXE with this character ticked, by its key there (sheets/giveItems.ts recipientKey). */
    give?: (recipient: string) => void;
    enemyVehicles: () => void;
    battleMap: (locationId: number) => void;
  };
  ping: () => void;
  broadcast: () => void;
  /** The token is gone: close its window. */
  clearSelection: () => void;
}

const LABEL: Record<TokenActionKey, string> = {
  attack: '⚔ ATTACK', melee: '⚔ MELEE', ranged: '🏹 RANGED',
  'player-sheet': 'OPEN_SHEET', 'npc-sheet': 'OPEN_SHEET', 'generate-sheet': 'GENERATE_SHEET', edit: 'EDIT_DATA_POINT',
  vehicles: 'VEHICLES', bank: 'VIEW_BANK', give: 'GIVE_ITEM', 'enemy-vehicles': 'ENEMY VEHICLES', battle: 'ENTER BATTLE MAP',
  ping: 'BROADCAST PING', broadcast: 'BROADCAST_THIS', purge: 'REMOVE_TOKEN',
};

export interface BuiltTokenAction {
  key: TokenActionKey;
  label: string;
  onClick: () => void | Promise<void>;
  title?: string;
  tone?: 'primary' | 'normal' | 'accent' | 'danger';
}

/** The buttons this viewer gets, each wired to what it does. */
export function buildTokenActions(viewer: TokenViewer, c: TokenActionContext): BuiltTokenAction[] {
  const loc = c.location;
  const attack = (attackType: 'melee' | 'ranged') => c.emit('initiateAttack', { targetId: loc.id, attackType });

  const does: Record<TokenActionKey, Omit<BuiltTokenAction, 'key' | 'label'>> = {
    // In a game made in the builder a player's attack opens their sheet on ACTIONS too (the user, 2026-12-18): one open turns to it.
    attack: { tone: 'primary', onClick: () => { attack('melee'); if (viewer.oneAttack && !viewer.isAdmin) c.open.sheetForAttack?.(); } },
    melee: { tone: 'primary', onClick: () => attack('melee') },
    ranged: { tone: 'primary', onClick: () => attack('ranged') },
    'player-sheet': { onClick: () => (c.isOwner ? c.open.ownSheet() : c.open.playerSheet(loc.owner)) },
    'npc-sheet': {
      onClick: () => {
        if (!viewer.isAdmin) return c.open.controlledSheet({ locationId: loc.id, name: loc.name || 'NPC' });
        if (c.sheetLink) c.open.npcSheet({ id: c.sheetLink.sheet_id, npc_label: c.sheetLink.npc_label, token_shape: loc.shape, locationId: loc.id });
      },
    },
    'generate-sheet': { onClick: () => c.emit('generateNpcSheet', { location_id: loc.id, tier: c.tier, ...(c.level !== undefined ? { level: c.level } : {}) }) },
    edit: { onClick: () => c.open.editLocation(loc) },
    vehicles: { onClick: () => c.open.vehicles() },
    bank: { onClick: () => c.open.bank(loc.owner) },
    give: {
      title: 'Give this character an item, free',
      onClick: () => c.open.give?.(recipientKey(viewer.isPlayerToken ? { kind: 'player', username: loc.owner } : { kind: 'npc', location_id: loc.id })),
    },
    'enemy-vehicles': { title: 'Enemy vehicles, kept on NPC sheets between sessions', onClick: () => c.open.enemyVehicles() },
    battle: { tone: 'accent', onClick: () => c.open.battleMap(loc.id) },
    ping: { title: 'Show everyone where this is', onClick: () => c.ping() },
    broadcast: { title: 'Point the stream camera at this object', onClick: () => c.broadcast() },
    purge: {
      tone: 'danger',
      onClick: async () => {
        const res = await c.fetch(`/api/locations/${loc.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${c.authToken}` } });
        if (res.ok) { c.clearSelection(); c.refreshLocations(); }
      },
    },
  };

  // Worded like the sidebar's own remove buttons: your token is yours to take off the map.
  // VIEW_BANK in a custom system's own word for the bank (VIEW_COIN_PURSE).
  const word = c.words ?? todaysWords;
  const label = (key: TokenActionKey) => {
    if (key === 'purge' && viewer.isPlayerToken && viewer.isOwner) return 'REMOVE_MY_TOKEN';
    if (key === 'bank') return `VIEW_${asLabel(word('bank', 'singular', 'BANK'))}`;
    return LABEL[key];
  };
  return tokenActionKeys(viewer).map((key) => ({ key, label: label(key), ...does[key] }));
}

/**
 * A player who has never placed their token is shown one that does not exist yet (id -1).
 * Health needs a real row, so the HEALTH folder offers to make one; this is what it makes.
 */
export async function createPlayerTokenRow(
  c: Pick<TokenActionContext, 'fetch' | 'authToken' | 'refreshLocations'>,
  owner: string,
) {
  await c.fetch('/api/locations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.authToken}` },
    body: JSON.stringify({ name: owner, description: '', shape: 'rhombus', owner, x: 0, y: 0, z: 0, width: 1, height: 1, depth: 1, hp_current: 100, hp_max: 100, hp_temp: 0, battle_map_id: -1, floor_index: -1 }),
  });
  await c.refreshLocations();
}

/**
 * Who a viewer may attack as, besides themselves (4b5b4b; the server's rule is tokens/tokenAccess.js
 * and sockets rollSheetOf). A player: each friendly NPC the GM gave them. The GM: each NPC with a
 * sheet on the target's map and floor, the target itself left out. The server refuses anything
 * else, so this only decides what ATTACK AS offers.
 */
/** One of ATTACK AS's NPCs: its token, its name, and whether it is in the fight running in the target's scene. */
export interface AttackAsOption { id: number; name: string; inFight: boolean }

/**
 * Whom ATTACK AS offers beside YOU (4b5b4b; 8b6a, mockup waiting-hits, "who's in the list"). The scene is the target's: its
 * battle map and floor, or the city map. The GM gets every NPC with a sheet there, a player the NPCs there they control,
 * never the target itself (the server asks the same, tokens/attackAs.js). `fight`, the tokens in the fight running there:
 * they come first, the rest after, each kept in map order.
 */
export function attackAsOptions(c: {
  locations: any[];
  userName: string | null;
  isGm: boolean;
  target: any;
  controls: (row: any, userName: string | null) => boolean;
  fight?: number[];
}): AttackAsOption[] {
  if (!c.target) return [];
  const sameScene = (l: any) => (l.battle_map_id ?? null) === (c.target.battle_map_id ?? null)
    && (l.battle_map_id == null || (l.floor_index ?? null) === (c.target.floor_index ?? null));
  const fight = new Set(c.fight ?? []);
  const shown = c.locations
    .filter((l) => (l.shape === 'enemy_rhombus' || l.shape === 'friendly_rhombus') && l.id !== c.target.id && sameScene(l))
    // The GM sees which have a sheet; a player is never sent NPC sheets (npcPrivacy.js), so the server asks it for them.
    .filter((l) => (c.isGm ? !!l.sheet_data : c.controls(l, c.userName)))
    .map((l) => ({ id: l.id, name: l.name || 'NPC', inFight: fight.has(l.id) }));
  return [...shown.filter((o) => o.inFight), ...shown.filter((o) => !o.inFight)];
}

/**
 * Who the GM may have stabilize a token down (8c4b2; the mockup's HELPED BY, as ATTACK AS picks): the characters in its scene,
 * players' first (one each, however many copies), then NPCs, never the one down nor another copy of them.
 */
type SceneToken = { id: number; name?: string | null; shape?: string | null; owner?: string | null; battle_map_id?: number | null; floor_index?: number | null };
export function stabilizeHelpers(locations: SceneToken[], target: SceneToken | null | undefined): { id: number; name: string }[] {
  if (!target) return [];
  const sameScene = (l: SceneToken) => (l.battle_map_id ?? null) === (target.battle_map_id ?? null)
    && (l.battle_map_id == null || (l.floor_index ?? null) === (target.floor_index ?? null));
  const them = (l: SceneToken) => l.id === target.id || (target.shape === 'rhombus' && l.shape === 'rhombus' && !!target.owner && l.owner === target.owner);
  const players = new Map<string, { id: number; name: string }>();
  const npcs: { id: number; name: string }[] = [];
  for (const l of locations) {
    if (!sameScene(l) || them(l)) continue;
    if (l.shape === 'rhombus' && l.owner) { if (!players.has(l.owner)) players.set(l.owner, { id: l.id, name: l.name || l.owner }); }
    else if (l.shape === 'enemy_rhombus' || l.shape === 'friendly_rhombus') npcs.push({ id: l.id, name: `${l.name || 'NPC'} (NPC)` });
  }
  return [...players.values(), ...npcs];
}

/** The NPCs in a fight, by token, from its combatants' ids ("npc:12"; a player's is their name). */
export const fightTokens = (combatants: { id: string }[] | null | undefined): number[] =>
  (combatants ?? []).map((c) => /^npc:(\d+)$/.exec(String(c.id))).filter((m): m is RegExpExecArray => !!m).map((m) => Number(m[1]));

const TOKEN_SHAPES = ['rhombus', 'enemy_rhombus', 'friendly_rhombus'];

export const isTokenShape = (shape: unknown) => TOKEN_SHAPES.includes(shape as string);

/**
 * Whose health the sidebar's HIT_POINTS button opens, in the token window's HEALTH folder.
 *
 * A player's own token - or, before they have placed one, the stand-in quick access shows,
 * where HEALTH offers to make the record. The GM's is the selected token, and with none
 * selected there is nothing to open.
 */
/**
 * The token a sheet's linked health opens, for the GM's view of a sheet (2026-10-31): a player's
 * own token on the map being viewed, or an NPC's by its token id; or a notice when it has none here.
 */
export function linkedHealthTarget(locations: any[], who: { username?: string | null; locationId?: number | null }): { token: any } | { notice: string } {
  const token = who.locationId != null
    ? locations.find((l) => l.id === who.locationId)
    : locations.find((l) => l.shape === 'rhombus' && l.owner === who.username);
  return token && isTokenShape(token.shape) ? { token } : { notice: `${(who.username || 'THIS NPC').toUpperCase()} HAS NO TOKEN ON THIS MAP` };
}

export function hitPointsTarget(c: {
  isGm: boolean;
  selected: any;
  locations: any[];
  userName: string | null;
}): { token: any } | { notice: string } | null {
  if (c.isGm) {
    return c.selected && isTokenShape(c.selected.shape) ? { token: c.selected } : { notice: 'SELECT_A_TOKEN_FIRST' };
  }
  if (!c.userName) return null;
  const own = c.locations.find((l) => l.shape === 'rhombus' && l.owner === c.userName);
  return {
    token: own ?? {
      id: -1, shape: 'rhombus', owner: c.userName, name: c.userName,
      description: 'OPERATOR_ONLINE — beacon not yet deployed',
      x: 0, y: 0, z: 0, width: 0, height: 0, depth: 0,
    },
  };
}
