import { byHand } from './overpassHelpers';
import type { Building, Shaped } from './rampShapes';

type Send = (method: 'POST' | 'DELETE', url: string, body?: object) => Promise<unknown>;

/** What the shapes put in the way of themselves, in words. Empty with nothing in the way. */
export function inTheWay({ hits, named, cut }: Shaped): string {
  const count = (n: number, one: string) => (n ? `${n} ${one}${n > 1 ? 'S' : ''}` : '');
  return [count(hits.length, 'BUILDING') + (named ? ` (${named} WITH A NAME)` : ''), count(cut, 'STREET')].filter(Boolean).join(' AND ');
}

/** The question before anything goes. */
export function removalQuestion({ hits, named, cut }: Shaped): string {
  const many = (n: number, one: string) => `${n} ${one}${n > 1 ? 's' : ''}`;
  const goes = [hits.length && `removes ${many(hits.length, 'building')}${named ? ` (${named} with a name)` : ''}`, cut && `cuts back ${many(cut, 'street')}`].filter(Boolean);
  return `The new ramps need room. This ${goes.join(' and ')}. One UNDO brings it all back.`;
}

/** Save the shapes: what goes first, then the streets, then the ramps. Everything is sent with one change, so one UNDO takes it all back. */
export async function saveShapes({ goneRamps, goneRoads, hits, roads, rows }: Shaped, buildings: Building[], send: Send) {
  for (const id of goneRamps) await send('DELETE', `/api/overpasses/${id}`);
  for (const { id } of goneRoads) if (id !== undefined) await send('DELETE', `/api/roads/${id}`);
  // A building goes with all of its parts.
  const ids = buildings.filter(b => hits.includes(b.id) || (b.parent_id != null && hits.includes(b.parent_id))).map(b => b.id);
  if (ids.length) await send('POST', '/api/locations/batch-delete', { ids });
  if (roads.length) await send('POST', '/api/roads', roads);
  if (rows.length) await send('POST', '/api/overpasses', rows.map(row => ({ ...byHand(row), id: undefined })));
}
