// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES } from '../../data/buildingTypes';
import { pullsOf, setBusy, trafficType, VALUES, type Building } from '../busy';
import { network } from '../network';

const building = (more: Partial<Building> = {}): Building => ({ id: 1, name: 'THE SPOT', x: 0, z: 0, width: 10, depth: 10, height: 3, ...more });

describe('what a building counts as', () => {
  it.each<[string, Partial<Building>]>([
    ['MARKETS', { building_type: 'bar', structure_type: 'CORPO', name: 'SLUMS' }], ['CORPO', { building_type: 'corp', structure_type: 'MARKETS' }],
    ['INDUSTRIAL', { building_type: 'industrial' }], ['URBAN', { building_type: 'residence', structure_type: 'MARKETS' }],
    ['SLUMS', { structure_type: 'SLUMS', classification: 'CORPO', name: 'MARKETS' }], ['LANDMARK', { classification: 'LANDMARK', name: 'MARKETS' }],
    ['CORPO', { name: ' CORPO ' }], ['PARK', { name: 'HOLOTREE_TRUNK' }], ['URBAN', {}], ['URBAN', { name: null, classification: 'toString' }],
  ])('%s', (type, row) => expect(trafficType(building(row))).toBe(type));

  it('is MARKETS for every shop a GM can set, and for a game\'s own', () => {
    for (const id of [...BUILDING_TYPES.filter(t => t.shop).map(t => t.id), 'unknown_shop_of_ours']) expect(trafficType(building({ building_type: id })), id).toBe('MARKETS');
  });
});

describe('what a building brings', () => {
  it('is its type\'s value times the root of its floor space, all of its parts together, where the largest stands', () => {
    // 100 on one floor and 25 on four.
    const parts = [building({ structure_type: 'MARKETS' }), building({ id: 2, parent_id: 1, name: 'CORPO_PART', x: 3, width: 5, depth: 5, height: 12 })];
    expect(pullsOf(parts)).toEqual([{ x: 0, z: 0, pull: 3 * Math.sqrt(200) }]);
    expect(pullsOf([...parts, building({ id: 3, parent_id: 1, x: 7, width: 20, height: 1 })])).toEqual([{ x: 7, z: 0, pull: 3 * 20 }]);
  });

  it('is nothing for tokens, alleys, parks and what has no size', () => {
    const none = [...['rhombus', 'enemy_rhombus', 'friendly_rhombus', 'alley', 'alley_marked', 'court_walk'].map(shape => ({ shape })), { name: 'PARK' }, { structure_type: 'PARK' }, { width: null }];
    expect(pullsOf(none.map((row, id) => building({ id: id + 1, ...row })))).toEqual([]);
  });
});

describe('how busy a street is', () => {
  // Two streets far apart, 120 long, and one between them.
  const roads = [{ x1: -60, z1: 0, x2: 60, z2: 0, width: 6 }, { x1: -60, z1: 400, x2: 60, z2: 400, width: 6 }];
  const busy = (rows: Partial<Building>[], more = roads) => {
    const net = network(more, []);
    setBusy(net, pullsOf(rows.map((row, i) => building({ id: i + 1, ...row }))));
    return net.streets.map(s => s.busy);
  };

  it('comes from what stands beside it', () => {
    const [near, far] = busy([{ z: 12 }]);
    expect(near).toBeGreaterThan(5 * far);
    expect(far).toBeGreaterThan(0);
    const [markets, industry] = busy([{ z: 12, structure_type: 'MARKETS' }, { z: 412, structure_type: 'INDUSTRIAL' }]);
    expect(markets).toBeGreaterThan(5 * industry);
    // The same everywhere where nothing stands.
    expect(busy([])).toEqual([1, 1]);
  });

  it('is passed on to the next streets', () => {
    const cross = [{ x1: -300, z1: 0, x2: 0, z2: 0, width: 6 }, { x1: 0, z1: 0, x2: 0, z2: 300, width: 6 }, { x1: 0, z1: 0, x2: 0, z2: -300, width: 6 }, ...roads.slice(1)];
    const beside = busy([{ x: -290, structure_type: 'MARKETS' }], cross);
    expect(beside[1]).toBeGreaterThan(beside[3] + .1);
  });

  it('is more than usual on a bridge, with more of the cars on a wider street', () => {
    const net = network([roads[0], { x1: 160, z1: 300, x2: 260, z2: 300, width: 9 }, { x1: 60, z1: 0, x2: 60, z2: 40, width: 6 }],
      [{ path: [{ x: 60, y: .18, z: 0 }, { x: 110, y: 9, z: 0 }, { x: 160, y: .18, z: 0 }], width: 6 }]);
    setBusy(net, []);
    const over = net.streets.find(s => s.high)!, wide = net.streets.find(s => !s.high && s.width === 9)!;
    expect(over.busy).toBeGreaterThanOrEqual(1.3);
    expect(wide.weight).toBeCloseTo(wide.busy * Math.sqrt(1.5));
  });
});

it('has a value for each of the PREMADE STRUCTURES, MARKETS the most and none for a park', () => {
  expect(VALUES).toEqual({ MARKETS: 3, LANDMARK: 2, CORPO: 1.5, URBAN: 1, CUSTOM: 1, SLUMS: .6, INDUSTRIAL: .5, PARK: 0 });
});
