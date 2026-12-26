/** How much traffic the GM wants on the map, for everyone. The server knows the same four (backend/viewSettings.js). */
export const TRAFFIC_LEVELS = ['OFF', 'QUIET', 'NORMAL', 'BUSY'] as const;
export type TrafficLevel = (typeof TRAFFIC_LEVELS)[number];
/** The share of the usual number of cars at each. */
export const AMOUNTS: Record<TrafficLevel, number> = { OFF: 0, QUIET: .5, NORMAL: 1, BUSY: 1.6 };
