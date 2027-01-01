import type { Location, PendingRequest } from '../types';
import type { Bridge } from './bridges';
import { isUserDefinedName } from './locationHelpers';

// A player asking the GM to let them edit a building or a bridge, and what the GM's answer opens. Buildings and
// bridges are numbered apart, so number 7 can be both: a request says which kind it is for.

export type EditTarget = { locationId: number } | { bridgeId: number };

export interface Asking {
  userName: string;
  emit: (event: string, payload: unknown) => void;
  /** Someone already holds editing rights, so a request would only be refused. */
  someoneEditing: boolean;
  notify: (message: string) => void;
}

/** REQUEST_EDITING_RIGHTS, in a building's window and in a bridge's. */
export function askToEdit({ userName, emit, someoneEditing, notify }: Asking, target: EditTarget, name: string): void {
  if (someoneEditing) { notify('ANOTHER_USER_ACCESSING_DATA_POINTS'); return; }
  emit('requestEditing', { userId: userName, userName, ...target, locationName: name });
  notify('REQUEST_SENT_TO_ADMIN');
}

/** What a request is for: its name, and what approving it opens for the player. Nothing to open once it is gone from the map. */
export function requestedPlace(request: PendingRequest, locations: Location[], bridges: Bridge[]): { name: string; opens?: { location: Location } | { bridge: Bridge } } {
  if (request.bridgeId !== undefined) {
    const bridge = bridges.find((b) => b.id === request.bridgeId);
    return { name: bridge?.label ?? request.locationName, opens: bridge && { bridge } };
  }
  const location = locations.find((l) => String(l.id) === String(request.locationId));
  return { name: isUserDefinedName(request.locationName) ? request.locationName : `STRUCT_${request.locationId}`, opens: location && { location } };
}
