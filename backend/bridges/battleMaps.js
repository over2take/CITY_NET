// A bridge's battle maps, kept and used as a building's are (routes/battle_maps.js).
//
// A battle map is known by the place it belongs to: its maps, the tokens on it, who is there, its fights and its start
// positions all carry that one number. A building's is its id. Bridges are numbered apart, so theirs goes below zero, where
// no building ever is, and everything that asks "the same map?" works for both. -1 is taken: it is a token being cleared
// off a map (sockets/index.js), so the first bridge is -2. The frontend has the same rule in utils/battlePlaces.ts.
//
// What a saved city carries of both is buildings/savedBattleMaps.js.

/** The number a bridge's battle maps go by. */
const battlePlaceOf = (bridgeId) => -1 - Number(bridgeId);

module.exports = { battlePlaceOf };
