/**
 * Who gets which button and folder in a token's window.
 *
 * The old window's conditions, carried over one for one. Every viewer is checked against
 * the full list it should see - not just that a button appears - so a button leaking to
 * someone who never had it fails here by name. Health was two buttons and is a folder now;
 * the split carried over with it: who had UPDATE_HEALTH edits, who had CHECK_HEALTH watches.
 */

import { describe, it, expect } from 'vitest';
import { hitPointsTarget, linkedHealthTarget, tokenActionKeys, tokenView, attackAsOptions, fightTokens, stabilizeHelpers, type TokenViewer } from '../tokenActions';
import { controlsToken } from '../../utils/tokenControl';

describe('who a viewer may attack as (4b5b4b; the target\'s scene for players too, a fight first, 8b6a)', () => {
  const grant = (users: string[], all = false) => JSON.stringify({ all, users });
  const target = { id: 1, shape: 'enemy_rhombus', battle_map_id: 4, floor_index: 0 };
  const locations = [
    target,
    { id: 2, name: 'Rex', shape: 'friendly_rhombus', controllers: grant(['vex']), battle_map_id: null },
    { id: 3, name: '', shape: 'friendly_rhombus', controllers: grant([], true), battle_map_id: 4, floor_index: 0, sheet_data: '{}' },
    { id: 4, name: 'Ghoul', shape: 'enemy_rhombus', controllers: grant(['vex'], true), battle_map_id: 4, floor_index: 0, sheet_data: '{}' },
    { id: 5, name: 'Upstairs', shape: 'enemy_rhombus', battle_map_id: 4, floor_index: 1, sheet_data: '{}' },
    { id: 6, name: 'Sheetless', shape: 'enemy_rhombus', battle_map_id: 4, floor_index: 0 },
    { id: 7, name: 'Elsewhere', shape: 'enemy_rhombus', battle_map_id: null, sheet_data: '{}' },
    { id: 8, name: 'Vex', shape: 'rhombus', owner: 'vex', battle_map_id: 4, floor_index: 0, sheet_data: '{}' },
    { id: 9, name: 'Upstairs Pet', shape: 'friendly_rhombus', controllers: grant(['vex']), battle_map_id: 4, floor_index: 1 },
  ];
  const as = (over: object) => attackAsOptions({ locations, userName: 'vex', isGm: false, target, controls: controlsToken, ...over });
  const one = (id: number, name: string, inFight = false) => ({ id, name, inFight });

  it('a player: each friendly NPC the GM gave them in the target\'s scene, never an enemy; no sheet asked (they aren\'t sent them)', () => {
    // Rex on the city map and the pet upstairs are elsewhere; a player is never sent sheet_data.
    expect(as({})).toEqual([one(3, 'NPC')]);
    expect(as({ userName: 'ash' })).toEqual([one(3, 'NPC')]);
    expect(as({ userName: null })).toEqual([]);
    expect(as({ target: { id: 99, battle_map_id: null } })).toEqual([one(2, 'Rex')]);
    expect(as({ target: { id: 99, battle_map_id: 4, floor_index: 1 } })).toEqual([one(9, 'Upstairs Pet')]);
    expect(as({ target: undefined })).toEqual([]);
  });

  it('the GM: each NPC with a sheet on the target\'s map and floor, not the target', () => {
    expect(as({ isGm: true })).toEqual([one(3, 'NPC'), one(4, 'Ghoul')]);
    expect(as({ isGm: true, target: { id: 7, battle_map_id: null } })).toEqual([]);
    expect(as({ isGm: true, target: { id: 99, battle_map_id: null } })).toEqual([one(7, 'Elsewhere')]);
    expect(as({ isGm: true, target: undefined })).toEqual([]);
  });

  it('a fight running there: its NPCs first, the rest after, each in map order', () => {
    expect(as({ isGm: true, fight: [4] })).toEqual([one(4, 'Ghoul', true), one(3, 'NPC')]);
    expect(as({ isGm: true, fight: [4, 3] })).toEqual([one(3, 'NPC', true), one(4, 'Ghoul', true)]);
    // A combatant elsewhere, or the target, changes nothing.
    expect(as({ isGm: true, fight: [5, 1] })).toEqual([one(3, 'NPC'), one(4, 'Ghoul')]);
  });

  it('a fight\'s NPCs by token, from its combatants\' ids; players and anything else left out', () => {
    expect(fightTokens([{ id: 'npc:12' }, { id: 'player:vex' }, { id: 'npc:3' }, { id: 'npc:x' }, { id: 'npc:4:2' }])).toEqual([12, 3]);
    expect(fightTokens(null)).toEqual([]);
    expect(fightTokens(undefined)).toEqual([]);
  });
});

const base: TokenViewer = {
  isAdmin: false, isPrimaryAdmin: false, isOwner: false, isLoggedIn: true, isPlayerToken: true, hasOwner: true,
  sheetHere: false, linked: false, attackPending: false, sheetCombat: false, canManage: false,
  hasRoster: false, systemHasVehicles: false, systemHasBank: true, systemHasCombat: true, hasBattleMaps: false,
};
const keys = (over: Partial<TokenViewer>) => tokenActionKeys({ ...base, ...over });

describe('a player looking at a token', () => {
  it('can attack another player and ping', () => {
    expect(keys({})).toEqual(['melee', 'ranged', 'ping']);
  });

  it('gets one ATTACK in a game made in the builder (the user, 2026-12-12: "a single attack button"); MELEE and RANGED in the plain one', () => {
    expect(keys({ oneAttack: true })).toEqual(['attack', 'ping']);
    expect(keys({ oneAttack: false })).toEqual(['melee', 'ranged', 'ping']);
  });

  it('gets one ATTACK where the sheet picks the weapon', () => {
    expect(keys({ sheetCombat: true })).toEqual(['attack', 'ping']);
  });

  it('cannot attack while already setting one up', () => {
    expect(keys({ attackPending: true })).toEqual(['ping']);
  });

  it('manages their own token: sheet, delete - and never attacks it', () => {
    expect(keys({ isOwner: true, canManage: true })).toEqual(['player-sheet', 'ping', 'purge']);
  });

  it('sees an NPC like another player, with none of the GM\'s sheet controls', () => {
    expect(keys({ isPlayerToken: false, hasOwner: false })).toEqual(['melee', 'ranged', 'ping']);
  });

  it('gets VEHICLES when there is somewhere to sit, and nothing about enemy cars', () => {
    expect(keys({ hasRoster: true, systemHasVehicles: true })).toEqual(['melee', 'ranged', 'vehicles', 'ping']);
  });

  it('cannot attack before signing in', () => {
    expect(keys({ isLoggedIn: false })).toEqual(['ping']);
  });

  it('opens the sheet of a friendly NPC the GM gave them, and no GM controls (4b5b4)', () => {
    expect(keys({ isPlayerToken: false, hasOwner: true, controls: true })).toEqual(['melee', 'ranged', 'npc-sheet', 'ping']);
    // Even before the GM has made it a sheet: the window says so.
    expect(keys({ isPlayerToken: false, controls: true, linked: false, sheetHere: false })).toContain('npc-sheet');
    // A player token can't be handed over, so `controls` never opens one.
    expect(keys({ controls: true })).toEqual(['melee', 'ranged', 'ping']);
  });
});

describe('the GM looking at a token', () => {
  const gm = { isAdmin: true, canManage: true };

  it('on a player: their sheet, their bank, the camera and delete', () => {
    expect(keys(gm)).toEqual(['melee', 'ranged', 'player-sheet', 'bank', 'ping', 'broadcast', 'purge']);
  });

  it('on an NPC with no sheet: generate one, or edit the token by hand', () => {
    expect(keys({ ...gm, isPlayerToken: false, hasOwner: false }))
      .toEqual(['melee', 'ranged', 'generate-sheet', 'edit', 'ping', 'broadcast', 'purge']);
  });

  it('on an NPC with a sheet for this system: open it, and no hand edit', () => {
    expect(keys({ ...gm, isPlayerToken: false, hasOwner: false, sheetHere: true, linked: true }))
      .toEqual(['melee', 'ranged', 'npc-sheet', 'ping', 'broadcast', 'purge']);
  });

  it('on an NPC whose sheet is for another system: generate, but no hand edit', () => {
    expect(keys({ ...gm, isPlayerToken: false, hasOwner: false, sheetHere: false, linked: true }))
      .toEqual(['melee', 'ranged', 'generate-sheet', 'ping', 'broadcast', 'purge']);
  });

  it('gets ENEMY VEHICLES where the system has vehicles, and battle maps where there are some', () => {
    expect(keys({ ...gm, systemHasVehicles: true, hasBattleMaps: true }))
      .toEqual(['melee', 'ranged', 'player-sheet', 'bank', 'enemy-vehicles', 'battle', 'ping', 'broadcast', 'purge']);
  });
});

describe('which folders a viewer gets', () => {
  const view = (over: Partial<TokenViewer>) => tokenView({ ...base, ...over });
  const npc = { isPlayerToken: false, hasOwner: false };

  it("a player on someone else's token watches their health, and nothing else", () => {
    expect(view({})).toEqual({ health: 'watch', gmSections: false, quickActions: false, gmNotes: false });
    expect(view(npc)).toEqual({ health: 'watch', gmSections: false, quickActions: false, gmNotes: false });
  });

  it('a player on their own token changes their health and gets QUICK ACTIONS', () => {
    expect(view({ isOwner: true })).toEqual({ health: 'edit', gmSections: false, quickActions: true, gmNotes: false });
  });

  it('a player given a friendly NPC changes its health, without QUICK ACTIONS or GM sections (4b5b4)', () => {
    expect(view({ ...npc, controls: true })).toEqual({ health: 'edit', gmSections: false, quickActions: false, gmNotes: false });
    expect(view({ controls: true })).toEqual({ health: 'watch', gmSections: false, quickActions: false, gmNotes: false });
  });

  it('owning an NPC token is not owning a character: no rolls, and health only watched', () => {
    expect(view({ ...npc, isOwner: true })).toEqual({ health: 'watch', gmSections: false, quickActions: false, gmNotes: false });
  });

  it('the main admin on an NPC edits health, defense and initiative, and keeps notes', () => {
    expect(view({ ...npc, isAdmin: true, isPrimaryAdmin: true })).toEqual({ health: 'edit', gmSections: true, quickActions: false, gmNotes: true });
  });

  it('the GM on a player token edits health, but keeps no notes on players', () => {
    expect(view({ isAdmin: true, isPrimaryAdmin: true })).toEqual({ health: 'edit', gmSections: true, quickActions: false, gmNotes: false });
  });

  it('a granted editor never reads the GM notes', () => {
    expect(view({ ...npc, isAdmin: true, isPrimaryAdmin: false }).gmNotes).toBe(false);
  });
});

describe('whose health HIT_POINTS opens', () => {
  const sgg = { id: 5, shape: 'rhombus', owner: 'ghost' };
  const ganger = { id: 9, shape: 'enemy_rhombus', owner: 'gm' };
  const bar = { id: 2, shape: 'box', owner: null };
  const locations = [ganger, sgg, bar];

  it("a player's own token, whatever is selected", () => {
    expect(hitPointsTarget({ isGm: false, selected: ganger, locations, userName: 'ghost' })).toEqual({ token: sgg });
  });

  it('a stand-in for a player who has not placed one, which HEALTH can make real', () => {
    const found = hitPointsTarget({ isGm: false, selected: null, locations, userName: 'viper' });
    expect(found).toMatchObject({ token: { id: -1, shape: 'rhombus', owner: 'viper' } });
  });

  it("an NPC the player made is not the player's token", () => {
    const own = { id: 11, shape: 'friendly_rhombus', owner: 'ghost' };
    expect(hitPointsTarget({ isGm: false, selected: null, locations: [own], userName: 'ghost' }))
      .toMatchObject({ token: { id: -1 } });
  });

  it('nothing before signing in', () => {
    expect(hitPointsTarget({ isGm: false, selected: null, locations, userName: null })).toBeNull();
  });

  it("the GM's selected token - player or NPC", () => {
    expect(hitPointsTarget({ isGm: true, selected: ganger, locations, userName: 'gm' })).toEqual({ token: ganger });
    expect(hitPointsTarget({ isGm: true, selected: sgg, locations, userName: 'gm' })).toEqual({ token: sgg });
  });

  it('asks the GM to select a token when none, or a building, is selected', () => {
    expect(hitPointsTarget({ isGm: true, selected: null, locations, userName: 'gm' })).toEqual({ notice: 'SELECT_A_TOKEN_FIRST' });
    expect(hitPointsTarget({ isGm: true, selected: bar, locations, userName: 'gm' })).toEqual({ notice: 'SELECT_A_TOKEN_FIRST' });
  });
});

describe("the token a sheet's linked health opens, in the GM's view (2026-10-31)", () => {
  const locations = [
    { id: 1, shape: 'rhombus', owner: 'cody', name: 'Cody' },
    { id: 2, shape: 'enemy_rhombus', owner: null, name: 'GANGER' },
    { id: 3, shape: 'box', owner: 'cody', name: 'House' },
  ];

  it("a player's own token, or an NPC's by its id", () => {
    expect(linkedHealthTarget(locations, { username: 'cody' })).toEqual({ token: locations[0] });
    expect(linkedHealthTarget(locations, { locationId: 2 })).toEqual({ token: locations[1] });
  });

  it('says so when the character has no token on this map, or the id is not a token', () => {
    expect(linkedHealthTarget(locations, { username: 'vex' })).toEqual({ notice: 'VEX HAS NO TOKEN ON THIS MAP' });
    expect(linkedHealthTarget(locations, { locationId: 3 })).toEqual({ notice: 'THIS NPC HAS NO TOKEN ON THIS MAP' });
    expect(linkedHealthTarget(locations, { locationId: 9 })).toEqual({ notice: 'THIS NPC HAS NO TOKEN ON THIS MAP' });
  });
});

describe("who may stabilize a token down, the GM's HELPED BY (8c4b2)", () => {
  const at = (id: number, shape: string, more: Record<string, unknown> = {}) => ({ id, name: `T${id}`, shape, owner: null, battle_map_id: null, floor_index: null, ...more });
  it('the characters in its scene, players first and once each, then NPCs; never the one down nor their other copies', () => {
    const kes = at(1, 'rhombus', { owner: 'kes', name: 'Kes' });
    const rows = [
      kes, at(2, 'rhombus', { owner: 'kes', name: 'Kes' }),
      at(3, 'enemy_rhombus', { name: 'Ogre' }), at(4, 'rhombus', { owner: 'ash', name: 'Ash' }), at(5, 'rhombus', { owner: 'ash', name: 'Ash' }),
      at(6, 'friendly_rhombus', { name: '' }), at(7, 'box'), at(8, 'rhombus', { owner: 'vex', name: '' }),
      // Another scene: a battle map's, or another floor of it.
      at(9, 'rhombus', { owner: 'pip', battle_map_id: 4, floor_index: 0 }),
    ];
    expect(stabilizeHelpers(rows, kes)).toEqual([{ id: 4, name: 'Ash' }, { id: 8, name: 'vex' }, { id: 3, name: 'Ogre (NPC)' }, { id: 6, name: 'NPC (NPC)' }]);
    const below = at(10, 'enemy_rhombus', { battle_map_id: 4, floor_index: 0 });
    expect(stabilizeHelpers([...rows, below, at(11, 'friendly_rhombus', { battle_map_id: 4, floor_index: 1 })], below)).toEqual([{ id: 9, name: 'T9' }]);
    expect(stabilizeHelpers(rows, null)).toEqual([]);
  });
});
