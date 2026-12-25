import { describe, expect, it, vi } from 'vitest';
import type { Location } from '../../types';
import { mapBridges } from '../bridges';
import { askToEdit, requestedPlace } from '../editRequests';

// Asking the GM to edit a building or a bridge (2026-12-24). The two are numbered apart, so here both are number 7.

const place = { id: 7, name: "VIC'S ARMS" } as Location;
const [span, unnamed] = mapBridges([7, 8].map((id) => ({
  id, points: JSON.stringify([{ x: -30, z: id }, { x: 30, z: id }]), height: 5, width: 8, ramp_length: 12, pillar_spacing: 12, name: id === 7 ? 'Old Span' : null, isDanger: 1,
})), []);
const request = (what: object) => ({ userId: 'ghost', userName: 'ghost', locationName: 'WHAT IT WAS CALLED', ...what });

describe('askToEdit', () => {
  const asking = (someoneEditing: boolean) => ({ userName: 'ghost', someoneEditing, emit: vi.fn(), notify: vi.fn() });

  it('says who asks, for which building or bridge, and what it is called', () => {
    const c = asking(false);
    askToEdit(c, { bridgeId: 7 }, 'Old Span');
    askToEdit(c, { locationId: 7 }, "VIC'S ARMS");
    expect(c.emit.mock.calls).toEqual([
      ['requestEditing', { userId: 'ghost', userName: 'ghost', bridgeId: 7, locationName: 'Old Span' }],
      ['requestEditing', { userId: 'ghost', userName: 'ghost', locationId: 7, locationName: "VIC'S ARMS" }],
    ]);
    expect(c.notify.mock.calls).toEqual([['REQUEST_SENT_TO_ADMIN'], ['REQUEST_SENT_TO_ADMIN']]);
  });

  it('asks nothing while someone else is editing', () => {
    const c = asking(true);
    askToEdit(c, { bridgeId: 7 }, 'Old Span');
    expect(c.emit).not.toHaveBeenCalled();
    expect(c.notify.mock.calls).toEqual([['ANOTHER_USER_ACCESSING_DATA_POINTS']]);
  });
});

describe('requestedPlace', () => {
  it('a bridge and a building with the same number are not mixed up', () => {
    expect(requestedPlace(request({ bridgeId: 7 }), [place], [span, unnamed])).toEqual({ name: 'Old Span', opens: { bridge: span } });
    expect(requestedPlace(request({ locationId: 7 }), [place], [span, unnamed])).toEqual({ name: 'WHAT IT WAS CALLED', opens: { location: place } });
  });

  it('one without a name goes by its number', () => {
    expect(requestedPlace(request({ bridgeId: 8, locationName: 'BRIDGE 5' }), [], [span, unnamed]).name).toBe('BRIDGE 2');
    expect(requestedPlace(request({ locationId: 7, locationName: '' }), [place], []).name).toBe('STRUCT_7');
  });

  it('gone from the map, it is still named, and there is nothing to open', () => {
    expect(requestedPlace(request({ bridgeId: 7 }), [place], [])).toEqual({ name: 'WHAT IT WAS CALLED', opens: undefined });
    expect(requestedPlace(request({ locationId: 7 }), [], [span])).toEqual({ name: 'WHAT IT WAS CALLED', opens: undefined });
  });
});
