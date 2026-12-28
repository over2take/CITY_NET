import type { ActiveUser, Location } from '../types';
import type { Bridge } from './bridges';

// Whose a battle map is: a building's or a bridge's. Everything about one carries a single number: its maps, the tokens on it, who is
// there, its fights, the stream. A building's is its id. Bridges are numbered apart, so theirs goes below zero, where no building ever is.
// The server has the same rule in bridges/battleMaps.js. An overpass is a piece of street and has none (utils/bridges.ts).

/** The number a bridge's battle maps go by. -1 is taken by a token being cleared off a map, so the first bridge is -2. */
export const battlePlaceOf = (bridgeId: number) => -1 - bridgeId;

export const battleMapsUrl = (place: number) =>
  (place < -1 ? `/api/overpasses/${-1 - place}/battle_maps` : `/api/locations/${place}/battle_maps`);

const bridgeAt = (place: number, bridges: Bridge[]) => bridges.find((bridge) => battlePlaceOf(bridge.id) === place);

export interface BattlePlace {
  label: string;
  /** The feet in a unit of each of its maps, as mapScale reads them. */
  scales?: string | number | null;
  /** Where a change of its scales is saved, and what is sent there. */
  url: string;
  change: (scales: string) => object;
}

/** The building or bridge a battle map belongs to. Undefined once it is gone from the city. */
export function battlePlace(place: number, locations: Location[], bridges: Bridge[]): BattlePlace | undefined {
  const bridge = bridgeAt(place, bridges);
  if (bridge) {
    return {
      label: bridge.label, scales: bridge.row.map_scale_multiplier, url: `/api/overpasses/${bridge.id}`,
      change: (map_scale_multiplier) => ({ map_scale_multiplier }),
    };
  }
  const building = locations.find((l) => l.id === place);
  return building && {
    label: building.name || 'UNKNOWN', scales: building.map_scale_multiplier, url: `/api/locations/${building.id}`,
    // A building is saved whole.
    change: (map_scale_multiplier) => ({ ...building, map_scale_multiplier }),
  };
}

const STANDARD = 5;
const listed = (scales: BattlePlace['scales']): (number | null)[] | null => {
  if (typeof scales !== 'string' || !scales.startsWith('[')) return null;
  try { return JSON.parse(scales); } catch { return null; }
};

/** The feet in a unit on one floor: its own, else the first floor's, else 5. An older place has one number for all its floors. */
export const mapScale = (scales: BattlePlace['scales'], floor: number): number => {
  const list = listed(scales);
  return (list ? list[floor] ?? list[0] : parseFloat(String(scales))) || STANDARD;
};

/** Its scales with one floor's changed. A floor before it that never had one is left empty. */
export const withMapScale = (scales: BattlePlace['scales'], floor: number, feet: number): string => {
  const list = [...(listed(scales) ?? [mapScale(scales, 0)])];
  list[floor] = feet || STANDARD;
  return JSON.stringify(list);
};

/** Someone is on one of its battle maps. */
export const isFightingAt = (users: ActiveUser[] | undefined, place: number) =>
  !!users?.some((user) => Number(user.currentBattleMapId) === place);

/** What a fight's scene is called. The server knows the name of a bridge that has one, and calls the rest BRIDGE; the map knows which. */
export const withBridgeNumber = (label: string, sceneKey: string, bridges: Bridge[]) => {
  const bridge = bridgeAt(parseInt(sceneKey.replace('building:', ''), 10), bridges);
  return bridge && !bridge.row.name ? label.replace(/^BRIDGE/, bridge.label) : label;
};
