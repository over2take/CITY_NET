import { roleLabels, type LibraryModel, type ModelRoles, type BuildingRole } from '../cityGen/buildingSelection';

export async function loadCampusModels(token: string): Promise<LibraryModel[]> {
  const res = await fetch('/api/locations/custom-library', { headers: { Authorization: 'Bearer ' + token } });
  if (!res.ok) throw new Error('Cannot load custom models');
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error('Invalid custom library');
  return data;
}

export function savedRoles(key: string): ModelRoles {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '{}');
    return Object.fromEntries(Object.entries(data).filter((entry): entry is [string, BuildingRole] =>
      typeof entry[1] === 'string' && Object.hasOwn(roleLabels, entry[1])));
  } catch { return {}; }
}
