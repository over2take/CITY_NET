import type { Obstacle } from './types';

type SavedRoot = Obstacle & { id: number; temp_block_id?: string };

// Leave room below the server's 2 MiB JSON limit. Count UTF-8 bytes including
// commas and brackets, since names and descriptions can contain Unicode.
const budget = 1024 * 1024;

function* batches(rows: readonly object[]) {
  const encoder = new TextEncoder();
  let parts: string[] = [];
  let size = 2;
  for (const row of rows) {
    const json = JSON.stringify(row);
    const bytes = encoder.encode(json).length;
    if (bytes + 2 > budget) throw new Error('One city location exceeds the upload size limit');
    if (size + bytes + Number(parts.length > 0) > budget) {
      yield '[' + parts.join(',') + ']';
      parts = [];
      size = 2;
    }
    if (parts.length) size++;
    parts.push(json);
    size += bytes;
  }
  if (parts.length) yield '[' + parts.join(',') + ']';
}

/** Finish every root batch before the caller matches children across plots. `change`: the city's own, for UNDO (utils/oneChange.ts). */
export async function uploadCityLocations(rows: readonly object[], token: string, stage: 'Building' | 'Child building', change: Record<string, string> = {}) {
  const roots: SavedRoot[] = [];
  for (const body of batches(rows)) {
    const response = await fetch('/api/locations', {
      method: 'POST', headers: { ...change, 'X-City-Batch': '1', 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body,
    });
    if (!response.ok) throw new Error(stage + ' creation failed: ' + response.status);
    const result = await response.json();
    if (result.errors?.length) throw new Error(stage + ' creation failed for ' + result.errors.length + ' locations');
    if (stage === 'Building' && result.data) roots.push(...result.data);
  }
  return roots;
}
