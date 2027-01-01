/**
 * A header for the requests that save one change to the map: a generated city goes as water, roads,
 * each bridge and then its buildings, and UNDO takes back all that carry the same one in a single
 * press (backend/history.js). Ask for a new one per change, and give it to every request of it.
 *
 * Not crypto.randomUUID: a table on a home network is on plain http, where browsers don't have it.
 */
export const newChange = (): Record<string, string> => ({
  'X-Change': `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
});
