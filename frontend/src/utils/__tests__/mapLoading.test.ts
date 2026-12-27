import { describe, it, expect } from 'vitest';
import { buildingsIn, loadSteps, loadTitle, type MapLoad } from '../mapLoading';

const load = (change: Partial<MapLoad>): MapLoad => ({ kind: 'open', name: '', step: 'receive', buildings: 0, failed: false, shown: true, ...change });

describe('the loading sign\'s words', () => {
  it('names the map to the GM who loads it and to nobody else', () => {
    expect(loadTitle(load({ kind: 'gm', name: 'NIGHT CITY' }))).toBe('LOADING NIGHT CITY');
    expect(loadTitle(load({ kind: 'player', name: 'NIGHT CITY' }))).toBe('THE GM IS CHANGING THE MAP');
    expect(loadTitle(load({ kind: 'gm' }))).toBe('LOADING THE MAP');
    expect(loadTitle(load({}))).toBe('LOADING THE MAP');
  });

  it('lists the steps up to the one it is at', () => {
    expect(loadSteps(load({ kind: 'gm', name: 'A', step: 'place' }))).toEqual(['Put the saved map in place']);
    expect(loadSteps(load({ kind: 'player', step: 'receive' }))).toEqual(['Put the new map in place', 'Receive the map']);
    expect(loadSteps(load({ step: 'streets', buildings: 9 }))).toEqual(['Receive the map', 'Draw streets and water']);
    expect(loadSteps(load({ step: 'buildings', buildings: 3769 })).at(-1)).toBe('Draw 3,769 buildings');
    expect(loadSteps(load({ step: 'buildings', buildings: 1 })).at(-1)).toBe('Draw 1 building');
  });

  it('counts a building of several parts once, and no tokens, parks or trees', () => {
    const row = (name: string, shape = 'box', parent_id: number | null = null) => ({ name, shape, parent_id }) as Parameters<typeof buildingsIn>[0][number];
    expect(buildingsIn([row('CORPO'), row('CORPO', 'box', 1), row('PARK'), row('HOLOTREE_TRUNK', 'cylinder'), row('PARKSIDE HOTEL'),
      row('V', 'rhombus'), row('Ganger', 'enemy_rhombus'), row('Medic', 'friendly_rhombus')])).toBe(2);
  });
});
