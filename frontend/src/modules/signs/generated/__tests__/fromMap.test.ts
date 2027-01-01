import { describe, expect, it } from 'vitest';
import { signedBuildings, type SignRow } from '../fromMap';

const row = (id: number, more: Partial<SignRow> = {}): SignRow => ({ id, x: id * 10, y: 0, z: 0, width: 6, height: 12, depth: 5, shape: 'box', name: 'URBAN', ...more });

describe('the map\'s buildings for the signs', () => {
  it('one for each, with all of its parts, whichever comes first', () => {
    const made = signedBuildings([row(2, { parent_id: 1, y: 12, name: 'ROOT' }), row(1, { structure_type: 'CORPO' }), row(3, { name: 'SLUMS' })]);
    expect(made.map(b => [b.zone, b.parts.map(p => p.y), b.signs])).toEqual([['CORPO', [12, 0], true], ['SLUMS', [0], true]]);
  });

  it('leaves out tokens, paths, parts of nothing, and a hidden building with all of its parts', () => {
    expect(signedBuildings([row(1, { shape: 'rhombus' }), row(2, { shape: 'enemy_rhombus' }), row(3, { shape: 'none' }), row(4, { shape: 'alley' }), row(5, { shape: 'court_walk' }), row(6, { parent_id: 99 }),
      row(7, { is_hidden: 1 }), row(8, { parent_id: 7 }), row(9, { height: 0 })])).toEqual([]);
  });

  it('only upright, straight walls can carry a sign', () => {
    const flat = (more: Partial<SignRow>) => signedBuildings([row(1, more)])[0].parts[0].flat;
    expect([{}, { rotation: 1 }, { rotation_x: Math.PI }].map(flat)).toEqual([true, true, true]);
    expect([{ shape: 'cylinder' }, { shape: 'sphere' }, { shape: 'pyramid' }, { rotation_x: .3 }, { rotation_z: Math.PI / 2 }].map(flat)).toEqual([false, false, false, false, false]);
  });

  it('a name someone gave it, never the kind it was made as, and signs turned off', () => {
    const [named, made, off] = signedBuildings([row(1, { name: ' Mama Lo\'s ', structure_type: 'MARKETS' }), row(2), row(3, { has_signage: 0 })]);
    expect(named).toMatchObject({ name: 'Mama Lo\'s', zone: 'MARKETS', signs: true });
    expect(made).not.toHaveProperty('name');
    expect(off.signs).toBe(false);
  });
});
