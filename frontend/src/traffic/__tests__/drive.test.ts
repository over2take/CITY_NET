// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { generateCity } from '../../cityGen';
import { seededRng } from '../../cityGen/rng';
import { deckAt, mapDecks } from '../../utils/decks';
import { drawnOverpasses } from '../../utils/drawnOverpass';
import { pointToSegmentDist } from '../../utils/overpassHelpers';
import { shapeUp } from '../../utils/rampShapes';
import { setBusy } from '../busy';
import { carCount, MOST_CARS, Traffic, type Car, CAR_WIDTH, touch } from '../drive';
import { trafficDecks } from '../fromMap';
import { network, ON_STREET, type Deck, type Lane, type Road, spot } from '../network';

const road = (x1: number, z1: number, x2: number, z2: number, width = 6): Road => ({ x1, z1, x2, z2, width });
const cross = (width = 6, other = 6) => [road(-90, 0, 90, 0, width), road(0, -90, 0, 90, other)];
const ring = [...Array.from({ length: 12 }, (_, i) => [i, i + 1].map(k => k * Math.PI / 6)).map(([a, b]) => road(14 * Math.cos(a), 14 * Math.sin(a), 14 * Math.cos(b), 14 * Math.sin(b), 5)),
  road(14, 0, 120, 0), road(-14, 0, -120, 0), road(0, 14, 0, 120), road(0, -14, 0, -120)];

function traffic(roads: Road[], count: number, decks: Deck[] = [], seed = 7) {
  const cars = new Traffic(network(roads, decks), seededRng(seed));
  cars.fill(count);
  return cars;
}
/** Drive for so many seconds, and look at the cars after every step. */
function drive(cars: Traffic, seconds: number, look: (shown: Car[]) => void = () => {}) {
  for (let i = 0; i < seconds * 20; i++) {
    cars.step(.05);
    look(cars.cars.filter(c => c.fade > .5));
  }
}
const place = (cars: Traffic, car: Car) => cars.where(car);

describe('a car', () => {
  it('drives on at the end of its street, and never jumps', () => {
    const cars = traffic(cross(), 10), been = new Map<number, Set<number>>(), last = new Map<number, { x: number; z: number }>();
    drive(cars, 60, shown => {
      for (const id of [...last.keys()]) if (!shown.some(c => c.id === id)) last.delete(id);
      for (const car of shown) {
        const p = place(cars, car), before = last.get(car.id);
        // At most 13.5 a second.
        if (before) expect(Math.hypot(p.x - before.x, p.z - before.z)).toBeLessThan(.7);
        last.set(car.id, p);
        been.set(car.id, (been.get(car.id) ?? new Set()).add(car.lane.street.id));
      }
    });
    expect(Math.max(...[...been.values()].map(s => s.size))).toBeGreaterThan(2);
    expect(cars.stuck).toBe(0);
    expect(cars.cars).toHaveLength(10);
  });

  it('goes straight on more often than it turns, and more often to a busy street', () => {
    const count = (busy: number) => {
      const cars = traffic(cross(), 12), out = [0, 0];
      for (const s of cars.net.streets) if (s.line.some(p => Math.abs(p.x) > 80)) s.weight = busy;
      let before = new Map<number, number>();
      // Long enough for the share to come out the same each time.
      drive(cars, 1200, shown => {
        const now = new Map(shown.map(c => [c.id, c.lane.street.id]));
        for (const c of shown) {
          const from = cars.net.streets.find(s => s.id === before.get(c.id));
          if (from && from !== c.lane.street && from.line.some(p => p.x < -80)) out[c.lane.street.line.some(p => p.x > 80) ? 0 : 1]++;
        }
        before = now;
      });
      return out[0] / (out[0] + out[1]);
    };
    const usual = count(1), busy = count(8);
    expect(usual).toBeGreaterThan(.38);
    expect(usual).toBeLessThan(.65);
    expect(busy).toBeGreaterThan(.8);
  });

  it('fades out at the end of a dead end, and one comes in again', () => {
    const cars = traffic([road(0, 0, 60, 0)], 2);
    let faint = 0;
    drive(cars, 30, () => { for (const c of cars.cars) if (c.fade > .05 && c.fade < .5 && c.lane.length - c.s < 4) faint++; });
    expect(faint).toBeGreaterThan(5);
    expect(cars.cars).toHaveLength(2);
  });

  it('goes one way around a roundabout and off it again', () => {
    const cars = traffic(ring, 14), around = new Map<number, number>();
    let most = 0, seen = 0;
    drive(cars, 90, shown => {
      for (const car of shown) {
        const { x, z, dx, dz } = place(cars, car);
        if (car.lane.street.ring < 0 || car.turn) { around.delete(car.id); continue; }
        seen++;
        expect(x * dz - z * dx).toBeLessThan(0);
        around.set(car.id, (around.get(car.id) ?? 0) + 1);
        most = Math.max(most, around.get(car.id)!);
      }
    });
    expect(seen).toBeGreaterThan(200);
    // A quarter of it at a time, and never on and on.
    expect(most * .05).toBeLessThan(15);
    expect(cars.stuck).toBe(0);
  });

  it('goes around on the inside and merges to the outer lane before it leaves, from the lane of its street that fits', () => {
    // Every street to it comes from another one, where a car picks its lane.
    const out = [road(120, -70, 120, 70), road(-120, -70, -120, 70), road(-70, 120, 70, 120), road(-70, -120, 70, -120)], cars = traffic([...ring, ...out], 40), way = new Map<number, string[]>(), done: string[] = [];
    drive(cars, 180, shown => {
      for (const id of [...way.keys()]) if (!shown.some(c => c.id === id)) way.delete(id);
      for (const car of shown) {
        if (car.turn) continue;
        const { street, slot } = car.lane, been = way.get(car.id), now = `${street.id}:${slot}`;
        if (street.ring < 0) { if (been && been.length > 1) done.push(been.map(b => b.split(':')[1]).join('')); way.set(car.id, [now]); } else if (been && been[been.length - 1] !== now) been.push(now);
      }
    });
    // The lane it comes from, then its lane on each quarter: one quarter on the outside, or the inside up to the last one.
    const kinds = new Set(done);
    expect(done.length).toBeGreaterThan(60);
    for (const kind of kinds) expect(kind.slice(1)).toMatch(/^0{0,3}1$/);
    expect([...kinds].filter(k => k.startsWith('0') && k.length > 2)).not.toEqual([]);
    const fits = done.filter(k => (k.length === 2) === (k[0] === '1')).length;
    expect(fits / done.length).toBeGreaterThan(.9);
    expect(cars.stuck).toBe(0);
  });

  it.each([['on the street and over a corner', cross(8, 5), 26], ['on a full roundabout', ring, 40]] as const)('keeps off the others, %s', (_, roads, count) => {
    const cars = traffic([...roads], count);
    let close = 9, seen = 0, met = 0;
    drive(cars, 90, shown => {
      seen += shown.length;
      shown.forEach((a, i) => shown.slice(i + 1).forEach(b => {
        const p = place(cars, a), q = place(cars, b);
        close = Math.min(close, Math.hypot(p.x - q.x, p.z - q.z));
        if (touch(p, a.length, q, b.length, -.02)) met++;
      }));
    });
    expect(close).toBeGreaterThan(CAR_WIDTH);
    // Their real shapes: a corner of one may brush another now and then.
    expect(met / seen).toBeLessThan(.0005);
  });

  it('never waits on a corner for one that waits for it', () => {
    const cars = traffic(cross(8, 5), 40), pair = () => cars.cars.flatMap(a => cars.cars.filter(b => a.turn && b.turn && a.turn !== b.turn && a.turn.from === b.turn.from).map(b => [a, b]))[0];
    let tried = 0;
    for (let i = 0; i < 2400 && tried < 5; i++) {
      cars.step(.05);
      const two = pair();
      if (!two) continue;
      tried++;
      // Side by side on their way out of the same lane, so each is in the other's way.
      const on = two.map(c => c.turn);
      for (const c of two) Object.assign(c, { s: .6, v: 0 });
      cars.step(.05);
      expect(two.filter(c => c.v > 0).length).toBeLessThan(2);
      drive(cars, 6);
      expect(two.map((c, k) => c.turn === on[k])).toEqual([false, false]);
    }
    expect(tried).toBe(5);
  });

  it('knows where it will be around the corner', () => {
    const cars = traffic(cross(), 12);
    let looked = 0;
    drive(cars, 20, shown => {
      for (const c of shown) {
        if (!c.turn || c.turn.length - c.s > .1) continue;
        looked++;
        // All of it past the corner: as far along the next street as is left after the turn.
        const { to, length } = c.turn, far = c.length + 2, at = cars.where(c, far), on = spot(to.line, to.cum, c.s + far - c.length / 2 - length);
        expect([at.x, at.z]).toEqual([expect.closeTo(on.x), expect.closeTo(on.z)]);
      }
    });
    expect(looked).toBeGreaterThan(3);
  });

  it('touches another by its shape, however the two stand', () => {
    const at = (x: number, z: number, angle = 0, y = 0) => ({ x, y, z, dx: Math.cos(angle), dz: Math.sin(angle) }), one = at(0, 0), meets = (b: ReturnType<typeof at>, gap = 0) => [touch(one, 1.4, b, 1.4, gap), touch(b, 1.4, one, 1.4, gap)];
    // In a row, side by side, and across.
    expect([meets(at(1.35, 0)), meets(at(1.45, 0)), meets(at(0, .55)), meets(at(0, .65)), meets(at(.95, 0, Math.PI / 2)), meets(at(1.05, 0, Math.PI / 2))]).toEqual([[true, true], [false, false], [true, true], [false, false], [true, true], [false, false]]);
    // Turned by half of a right angle, its corner is what comes near.
    expect([meets(at(1.1, .5, Math.PI / 4)), meets(at(1.1, -1.1, Math.PI / 4))]).toEqual([[true, true], [false, false]]);
    // Here only the sides of the turned one keep them apart.
    expect(meets(at(0.65, -0.9, Math.PI / 4))).toEqual([false, false]);
    // The longer one of two, a gap that counts too, and one on a bridge above.
    expect([touch(one, 1.8, at(1.55, 0), 1.4), touch(one, 1.4, at(1.55, 0), 1.4), ...meets(at(1.45, 0), .06), ...meets(at(0, 0, 0, 5))]).toEqual([true, false, true, true, false, false]);
  });

  it('gets its turn from a side street however busy the main one is', () => {
    const cars = traffic([road(-90, 0, 90, 0, 9), road(0, 0, 0, 60, 4)], 40);
    for (const s of cars.net.streets) s.weight = s.width > 5 ? 9 : 1;
    let longest = 0;
    drive(cars, 120, shown => { for (const c of shown) if (c.lane.street.width < 5 && c.since >= 0) longest = Math.max(longest, cars.time - c.since); });
    expect(longest).toBeGreaterThan(.5);
    expect(longest).toBeLessThan(14);
    expect(cars.stuck).toBe(0);
  });

  it('goes onto a corner only with room to leave it', () => {
    const cars = traffic(cross(4, 4), 24);
    let broken: Car | undefined, waited = 0;
    drive(cars, 60, shown => {
      // One stops just past the corner for ten seconds.
      if (!broken && cars.time > 5) { broken = shown.find(c => !c.turn && c.lane.from.arms.length > 1 && c.s < 1.5); if (broken) Object.assign(broken, { wish: 0, v: 0, till: cars.time + 10 }); }
      if (!broken || cars.time > (broken as Car & { till: number }).till) return;
      const { lane } = broken;
      expect(shown.filter(c => c.turn?.to === lane && c.v < .2)).toEqual([]);
      if (shown.some(c => c.next?.to === lane && !c.turn && !c.granted && c.v < .2)) waited++;
    });
    expect(waited).toBeGreaterThan(20);
  });

  it('lets the wider street go first', () => {
    const cars = traffic(cross(9, 4), 30), waited = { 9: 0, 4: 0 }, there = { 9: 0, 4: 0 };
    drive(cars, 120, shown => {
      for (const c of shown) {
        const width = c.lane.street.width as 9 | 4;
        there[width]++;
        if (c.v < .2) waited[width]++;
      }
    });
    expect(waited[4] / there[4]).toBeGreaterThan(1.5 * waited[9] / there[9]);
  });

  it('takes a ramp down from the outer lane only, and never turns back up there', () => {
    const deck = (from: number, to: number, ends: Deck['ends']): Deck => ({ path: [from, to].map(x => ({ x, y: 9.38, z: 0 })), width: 14.8, lanes: 4, walls: [1, 1], ends });
    const decks = [deck(-200, -30, ['w', 'j']), deck(-30, 200, ['j', 'e']), { path: [{ x: -30, y: 9.38, z: 5.6 }, { x: 0, y: 9.38, z: 9.5 }, { x: 70, y: .18, z: 30 }], width: 4.4, way: 1 as const, ends: ['j', null] as Deck['ends'] }];
    const cars = traffic([road(70, 30, 70, 200)], 24, decks), before = new Map<number, { x: number; dir: number; slot: number; way: boolean }>();
    let down = 0;
    drive(cars, 120, shown => {
      for (const id of [...before.keys()]) if (!shown.some(c => c.id === id)) before.delete(id);
      for (const c of shown) {
        const was = before.get(c.id), way = !!c.lane.street.way;
        if (was && way && !was.way) { down++; expect([was.slot, was.dir]).toEqual([1, 1]); }
        if (was && !way && c.lane.street.width > 9) expect(c.lane.line[1].x > c.lane.line[0].x ? 1 : -1).toBe(was.dir);
        before.set(c.id, { x: 0, dir: c.lane.line[1].x > c.lane.line[0].x ? 1 : -1, slot: c.lane.slot, way });
      }
    });
    expect(down).toBeGreaterThan(3);
  });
});

describe('the cars of a map', () => {
  it('are 7 for every 100 of street, 600 at most, and as many as the GM wants of that', () => {
    const net = network(cross(9, 9), []);
    expect([1, .5, 0].map(much => carCount(net, much))).toEqual([25, 13, 0]);
    const large = network(Array.from({ length: 30 }, (_, i) => road(-500, i * 40, 500, i * 40)), []);
    expect([1, .5, 1.3].map(much => carCount(large, much))).toEqual([600, 300, MOST_CARS]);
    // No more than fit on narrow streets.
    expect(carCount(network([road(0, 0, 100, 0, 4)], []), 9)).toBe(24);
  });

  it('leave and come as their number changes, a few at a time and never all at once', () => {
    const cars = traffic(cross(), 20);
    drive(cars, 5);
    const old = new Set(cars.cars);
    cars.fill(8);
    expect(cars.cars).toHaveLength(20);
    drive(cars, 8);
    expect(cars.cars).toHaveLength(8);
    expect(cars.cars.every(c => old.has(c))).toBe(true);
    cars.fill(14);
    expect(cars.cars).toHaveLength(14);
    cars.fill(0);
    drive(cars, 8);
    expect(cars.cars).toEqual([]);
  });

  it('move over to where it gets busy', () => {
    const roads = [road(-200, 0, 200, 0), road(-200, 300, 200, 300)], cars = traffic(roads, 30);
    const share = () => cars.cars.filter(c => place(cars, c).z > 150).length / 30;
    drive(cars, 5);
    expect(share()).toBeLessThan(.75);
    setBusy(cars.net, [{ x: 0, z: 310, pull: 60 }, { x: -120, z: 310, pull: 60 }, { x: 120, z: 310, pull: 60 }]);
    cars.fill(30);
    cars.settle();
    drive(cars, 8);
    expect(share()).toBeGreaterThan(.8);
  });

  it('drive on where they are when the map changes somewhere else', () => {
    const cars = traffic(cross(), 16), after = new Traffic(network([...cross(), road(200, -50, 200, 50)], []), seededRng(3));
    drive(cars, 4);
    const there = (t: Traffic) => t.cars.filter(c => !c.turn).map(c => { const p = place(t, c); return `${p.x.toFixed(1)} ${p.z.toFixed(1)} ${c.color}`; }).sort();
    after.takeOver(cars);
    expect(after.cars.length).toBeGreaterThan(10);
    expect(there(after)).toEqual(there(cars));
    after.fill(16);
    expect(after.cars).toHaveLength(16);
    drive(after, 20);
    expect(after.stuck).toBe(0);
    // Not those that were on their way out.
    cars.fill(5);
    const fewer = new Traffic(network(cross(), []), seededRng(3));
    fewer.takeOver(cars);
    expect(fewer.cars.length).toBeLessThanOrEqual(5);
    // Theirs and not the old map's: those of a street that is gone come back on the others.
    const gone = new Traffic(network(cross().slice(1), []), seededRng(3));
    gone.takeOver(cars);
    expect(gone.cars).toEqual([]);
  });

  it('are none on a map with no streets', () => {
    const cars = traffic([], 5);
    drive(cars, 1);
    expect(cars.cars).toEqual([]);
  });
});

it.each([['RIVER', 3014551171, 642.39, 671.23, 'METROPOLIS'], ['LAKE', 2349039984, 480.56, 461.69, 'METROPOLIS'], ['COAST', 3058693638, 387.21, 343.23, 'METROPOLIS'], ['NONE', 731, 420, 420, 'BSP']] as const)(
  'no car leaves the road, runs into another or stands forever in a %s city (%s)', (water, seed, w, h, layout) => {
    const { roads, overpasses } = generateCity({ min: { x: -w / 2, z: -h / 2 }, max: { x: w / 2, z: h / 2 } },
      { layout, sectionType: 'MIXED', water, overpassDensity: 'sparse', overpasses: true, roundabouts: 'normal' }, { locations: [], roads: [] }, seededRng(seed));
    const decks = trafficDecks(overpasses.map((o, id) => ({ ...o, id: id + 1 })), roads), net = network(roads, decks), cars = new Traffic(net, seededRng(5));
    cars.fill(carCount(net));
    let spots = 0, off = 0;
    drive(cars, 12, shown => {
      if (Math.round(cars.time * 20) % 10) return;
      for (const car of shown) {
        const p = place(cars, car);
        // Not those on a bridge or a ramp.
        if (p.y > ON_STREET + .005) continue;
        spots++;
        // The corners are rounded, so a turn may cut them a little.
        if (!roads.some(r => pointToSegmentDist(p.x, p.z, r.x1, r.z1, r.x2, r.z2) <= r.width / 2 + (car.turn ? 1 : -.14))) off++;
      }
    });
    expect(spots).toBeGreaterThan(2000);
    expect(off).toBe(0);
    expect(cars.stuck).toBe(0);
  });

describe('cars on the ramps of a highway drawn by hand', () => {
  it('go from the street onto the highway and off it, on the road all the way, none against the arrows and none stuck', () => {
    const bent = Array.from({ length: 60 }, (_, i) => ({ x: -160 + 320 * i / 59, z: -40 * Math.sin(Math.PI * i / 59) ** 2 }));
    for (const line of [[{ x: -160, z: 0 }, { x: 160, z: 0 }], bent]) {
      const settings = { width: 9, ramp: 45 }, first = drawnOverpasses([line], { ...settings, height: 8, kind: 'HIGHWAY' }, { roads: [], overpasses: [] }).rows.map(r => ({ ...r, id: 1 }));
      const made = drawnOverpasses([[{ x: 10, z: 170 }, { x: 0, z: line === bent ? -36 : 2 }]], { ...settings, height: 12, kind: 'STREET' }, { roads: [], overpasses: first });
      const rows = [...first, ...made.rows.map((r, i) => ({ ...r, id: i + 2 }))], decks = trafficDecks(rows, []), top = mapDecks(rows), cars = traffic([], 30, decks);
      expect([made.problem, decks.filter(d => d.way).map(d => d.way)]).toEqual([null, [1, 1]]);
      // The place where the street parts, and the two where a ramp and the highway meet.
      expect(cars.net.hubs.map(h => h.arms.length).sort()).toEqual([1, 1, 1, 3, 3, 3]);
      const on = new Map<number, number>(), last = new Map<number, { x: number; z: number }>(), gone = new Set<string>(), slots = new Map<number, number>(), down = new Set<number>();
      drive(cars, 90, shown => {
        for (const id of [...last.keys()]) if (!shown.some(c => c.id === id)) { last.delete(id); on.delete(id); }
        for (const car of shown) {
          const p = place(cars, car), now = car.lane.street.id, before = on.get(car.id), was = last.get(car.id), y = deckAt(top, p.x, p.z);
          if (was) expect(Math.hypot(p.x - was.x, p.z - was.z)).toBeLessThan(.75);
          if (before !== undefined && before !== now) { gone.add(`${before} ${now}`); if (car.lane.street.way && !cars.net.streets.find(s => s.id === before)!.line.some(q => Math.abs(q.x) > 60)) down.add(slots.get(car.id)!); }
          slots.set(car.id, car.lane.slot);
          on.set(car.id, now);
          last.set(car.id, p);
          if (p.y > 7.5) { expect(y).not.toBeNull(); expect(Math.abs(p.y - y!)).toBeLessThan(.5); }
        }
      });
      const ramps = cars.net.streets.filter(s => s.way).map(s => s.id);
      // Onto each of the two and off again: four ways, and never back.
      for (const id of ramps) expect([[...gone].filter(g => g.endsWith(` ${id}`)).length, [...gone].filter(g => g.startsWith(`${id} `)).length]).toEqual([1, 1]);
      // Down from both lanes of the street.
      expect(down.size).toBe(2);
      expect(cars.stuck).toBe(0);
    }
  });
});

describe('a shape between a highway and a street', () => {
  it.each(['DIAMOND', 'CLOVERLEAF', 'TRUMPET'] as const)('has cars on every ramp of a %s, up those that go up and down the others, and none turn back there', shape => {
    const highway = drawnOverpasses([[{ x: -260, z: 0 }, { x: 260, z: 0 }]], { height: 8, width: 9, ramp: 45, kind: 'HIGHWAY' }, { roads: [], overpasses: [] }).rows.map(r => ({ ...r, id: 1 }));
    const map = { roads: [{ ...road(0, 200, 0, shape === 'TRUMPET' ? 9 : -200), width: 6, joined: 1 }], overpasses: highway }, made = shapeUp(map, { '0.0,0.0': shape });
    const rows = [...highway, ...made.rows], roads = [...map.roads, ...made.roads] as never, net = network(roads, trafficDecks(rows, roads)), links = net.streets.filter(s => s.way && !s.high), ramps = net.streets.filter(s => s.way && s.high);
    expect([made.problem, ramps.length, links.length]).toEqual([null, made.rows.length, made.rows.length]);
    const cars = new Traffic(net, seededRng(4)), on = new Map<number, Lane>(), been = new Set<number>();
    cars.fill(40);
    drive(cars, 150, shown => {
      for (const { id, lane } of shown) {
        const was = on.get(id);
        on.set(id, lane);
        if (!was || was === lane || !(was.street.way || lane.street.way)) continue;
        been.add(lane.street.id);
        const [p, q] = was.line.slice(-2), [a, b] = lane.line, cos = ((q.x - p.x) * (b.x - a.x) + (q.z - p.z) * (b.z - a.z)) / Math.hypot(q.x - p.x, q.z - p.z) / Math.hypot(b.x - a.x, b.z - a.z);
        expect(cos).toBeGreaterThan(-.35);
      }
    });
    expect([...ramps, ...links].filter(s => !been.has(s.id))).toEqual([]);
    expect(cars.stuck).toBe(0);
  });
});

describe('a highway with every way on and off', () => {
  it('has cars go both ways on and both ways off, over the bridge and around the loop, and none touch or are stuck', () => {
    const line = [{ x: -260, z: 0 }, { x: 260, z: 0 }], set = { height: 8, width: 9, ramp: 45 };
    const highway = drawnOverpasses([line], { ...set, kind: 'HIGHWAY' }, { roads: [], overpasses: [] }).rows.map(r => ({ ...r, id: 1 }));
    const made = drawnOverpasses([[{ x: 0, z: 200 }, { x: 0, z: 2 }]], { ...set, ways: 'ALL WAYS' }, { roads: [], overpasses: highway });
    const net = network([], trafficDecks([...highway, ...made.rows.map((r, i) => ({ ...r, id: i + 2 }))], [])), ways = net.streets.filter(s => s.way);
    expect([made.problem, ways.length]).toEqual([null, 4]);
    // Each ramp is one that cars can come to and go on from.
    for (const street of ways) for (const hub of [street.lanes[0].from, street.lanes[0].hub]) expect(hub.arms.length).toBeGreaterThan(2);
    const cars = new Traffic(net, seededRng(3)), used = new Set<number>(), over = new Set<number>();
    cars.fill(60);
    let step = 0;
    drive(cars, 60, shown => {
      for (const car of shown) { const { x, z } = place(cars, car); if (car.lane.street.way && !car.turn) used.add(car.lane.street.id); if (Math.abs(x) < 5 && Math.abs(z) < 4 && !car.lane.street.way && car.lane.street.line.some(p => p.z > 20)) over.add(car.id); }
      if (step++ % 3) return;
      const at = shown.map(car => cars.where(car));
      shown.forEach((a, i) => { for (let k = i + 1; k < shown.length; k++) if (Math.abs(at[i].x - at[k].x) + Math.abs(at[i].z - at[k].z) < 4) expect(touch(at[i], a.length, at[k], shown[k].length)).toBe(false); });
    });
    expect([used.size, over.size > 3, cars.stuck]).toEqual([4, true, 0]);
  });
});

describe('cars on a raised road with two lanes each way', () => {
  const bend = Array.from({ length: 90 }, (_, i) => ({ x: -250 + 500 * i / 89, z: 60 * Math.sin(Math.PI * 2 * i / 89) }));
  const highway = drawnOverpasses([bend], { height: 8, width: 9, ramp: 45, kind: 'HIGHWAY' }, { roads: [], overpasses: [] }).rows.map(r => ({ ...r, id: 1 }));
  /** A slow car on the outer lane with a fast one behind it, both going one way. */
  const pair = (rows = highway, fast = 13, back = 60) => {
    const cars = traffic([], 2, trafficDecks(rows, [])), lane = cars.net.streets[0].lanes.find(l => l.dir === 1 && l.slot === 1)!, all = (cars as unknown as { lanes: Map<Lane, Car[]> }).lanes;
    for (const list of all.values()) list.length = 0;
    const [slow, quick] = cars.cars;
    for (const [car, s, wish] of [[slow, 80, 6], [quick, back, fast]] as const) Object.assign(car, { lane, s, wish, v: wish, fade: 1, turn: null, over: null, next: null, after: null, aside: null, granted: false });
    all.get(lane)!.push(slow, quick);
    return { cars, slow, quick, lane };
  };

  it.each([60, 78])('pass a slower one on the inside and move back to the right, a little at a time (from %s)', back => {
    const { cars, slow, quick, lane } = pair(highway, 13, back), slots = [1];
    // Right behind it, as after a while in a row.
    if (back > 60) Object.assign(quick, { s: slow.s - slow.length - .6, v: 6 });
    let was = place(cars, quick), ahead = 0;
    drive(cars, 16, () => {
      const p = place(cars, quick);
      if (slots[slots.length - 1] !== quick.lane.slot) slots.push(quick.lane.slot);
      if (!ahead && quick.lane === lane && quick.s > slow.s) ahead = cars.time;
      expect(Math.hypot(p.x - was.x, p.z - was.z)).toBeLessThan(.75);
      expect(touch(p, quick.length, place(cars, slow), slow.length)).toBe(false);
      // It points the way it goes, also as it moves over.
      if (quick.v > 5) expect(((p.x - was.x) * p.dx + (p.z - was.z) * p.dz) / Math.hypot(p.x - was.x, p.z - was.z) / Math.hypot(p.dx, p.dz)).toBeGreaterThan(.995);
      was = p;
    });
    expect(slots).toEqual([1, 0, 1]);
    expect(ahead).toBeGreaterThan(0);
    expect(ahead).toBeLessThan(10);
    // The slow one never left its lane, and never had to brake.
    expect([slow.lane, slow.v]).toEqual([lane, 6]);
  });

  it('stay behind one that is hardly slower, and where there is one lane each way', () => {
    const { cars, slow, quick, lane } = pair(highway, 6.9);
    drive(cars, 12, () => expect(quick.lane).toBe(lane));
    // Not so close that it couldn't steer out.
    drive(cars, 12, () => expect(quick.lane).toBe(lane));
    expect(slow.s - slow.length - quick.s).toBeGreaterThan(.45);
    expect(slow.s - slow.length - quick.s).toBeLessThan(2);
    const thin = drawnOverpasses([bend], { height: 8, width: 6, ramp: 45, kind: 'HIGHWAY' }, { roads: [], overpasses: [] }).rows.map(r => ({ ...r, id: 1 }));
    const one = traffic([], 20, trafficDecks(thin, []));
    drive(one, 20, shown => { for (const car of shown) expect(car.lane.slot).toBe(0); });
  });

  it('wait with it while another comes up on the inside', () => {
    const { cars, slow, quick, lane } = pair(), inner = lane.street.lanes.find(l => l.dir === 1 && l.slot === 0)!;
    const third: Car = { ...quick, id: 99, lane: inner, s: 58, wish: 13.5, v: 13.5 };
    cars.cars.push(third);
    (cars as unknown as { lanes: Map<Lane, Car[]> }).lanes.get(inner)!.push(third);
    let first = 0;
    drive(cars, 12, () => {
      if (!first && quick.lane === inner) { first = cars.time; expect(third.s).toBeGreaterThan(quick.s); }
      for (const [a, b] of [[quick, third], [quick, slow], [slow, third]]) expect(touch(place(cars, a), a.length, place(cars, b), b.length)).toBe(false);
      expect(third.v).toBeGreaterThan(13);
    });
    expect(first).toBeGreaterThan(0);
  });

  it('keep to the outer lane before the ramp they want to take, or the turn to the right', () => {
    const { cars, quick, lane } = pair(), fits = (to: object) => (cars as unknown as { fits: (car: Car, lane: Lane) => boolean }).fits({ ...quick, next: to } as Car, lane.street.lanes.find(l => l.dir === 1 && l.slot === 0)!);
    const end = lane.line[lane.line.length - 1], before = lane.line[lane.line.length - 2], x = end.x - before.x, z = end.z - before.z;
    const way = (dx: number, dz: number) => ({ from: lane, to: { street: lane.street, dir: 1, line: [end, { ...end, x: end.x + dx, z: end.z + dz }] } });
    // On, to the left and to the right.
    expect([fits(way(x, z)), fits(way(z, -x)), fits(way(-z, x))]).toEqual([true, true, false]);
  });

  it('seldom drive in a row behind a slow one, and never touch, not where a ramp leaves or joins either', () => {
    const made = drawnOverpasses([[{ x: 10, z: 190 }, { x: 0, z: 2 }]], { height: 8, width: 9, ramp: 45, kind: 'STREET' }, { roads: [], overpasses: highway });
    const decks = trafficDecks([...highway, ...made.rows.map((r, i) => ({ ...r, id: i + 2 }))], []);
    // Among these are the ones where cars came near to it.
    for (const seed of [5, 8]) {
      const cars = traffic([], 80, decks, seed), used = new Set<string>();
      const { forks } = cars as unknown as { forks: Map<Lane, unknown> };
      const lanes = new Map<number, { lane: Lane; time: number; ramp: boolean }>();
      let row = 0, all = 0, step = 0;
      drive(cars, 60, shown => {
        for (const car of shown) {
          used.add(`${car.lane.street.way ? 'ramp' : 'road'} ${car.lane.slot}`);
          const was = lanes.get(car.id), over = !!was && was.lane !== car.lane && was.lane.street === car.lane.street && was.lane.dir === car.lane.dir;
          // Never past the ramp it wants.
          if (over) { expect(cars.time - was.time).toBeGreaterThan(1); if (!car.lane.slot) { expect(was.ramp).toBe(false); if (forks.has(was.lane)) expect(car.s - car.length).toBeGreaterThan(10); } }
          lanes.set(car.id, { lane: car.lane, time: over ? cars.time : was?.time ?? -9, ramp: !!car.next?.to.street.way && car.lane.hub.arms.some(arm => arm !== car.lane.street && !arm.way) });
        }
        if (step++ % 2) return;
        const at = shown.map(car => place(cars, car));
        shown.forEach((car, i) => {
          for (let k = i + 1; k < shown.length; k++) if (Math.abs(at[i].x - at[k].x) + Math.abs(at[i].z - at[k].z) < 4) expect(touch(at[i], car.length, at[k], shown[k].length)).toBe(false);
          if (car.lane.street.way || car.turn) return;
          all++;
          if (shown.some(o => o.lane === car.lane && o.s > car.s && o.s - o.length - car.s < 1.5)) row++;
        });
      });
      // Four in ten without passing.
      expect(row / all).toBeLessThan(.2);
      expect([...used].sort()).toEqual(['ramp 0', 'road 0', 'road 1']);
      expect(cars.stuck).toBe(0);
    }
  });
});

describe('cars where raised roads join', () => {
  const map = (lines: [number, number][][]) => drawnOverpasses(lines.map(l => l.map(([x, z]) => ({ x, z }))), { height: 8, width: 9, ramp: 50 }, { roads: [], overpasses: [] }).rows.map((r, i) => ({ ...r, id: i + 1 }));
  const through: [number, number][] = [[-160, 0], [160, 0]], bend: [number, number][] = [[-160, 60], [-60, 8], [0, 0], [60, 8], [160, 60]];
  it('turn from one onto the other, on the road all the way, and none gets stuck', () => {
    for (const lines of [[through, [[0, -150], [0, 150]]], [through, [[90, 150], [1, 2]]], [bend, [[0, 150], [0, 2]]]] as [number, number][][][]) {
      const rows = map(lines), decks = trafficDecks(rows, []), top = mapDecks(rows), cars = traffic([], 30, decks);
      const hub = cars.net.hubs.filter(h => h.arms.length > 2);
      expect(hub.map(h => [h.arms.length, h.high])).toEqual([[lines[1].some(([, z]) => z < 0) ? 4 : 3, false]]);
      const last = new Map<number, number>();
      let turned = 0;
      drive(cars, 90, shown => {
        for (const car of shown) {
          const p = place(cars, car), before = last.get(car.id), now = car.lane.street.id;
          if (before !== undefined && before !== now) turned++;
          last.set(car.id, now);
          const y = deckAt(top, p.x, p.z);
          if (p.y > 7.5) { expect(y).not.toBeNull(); expect(Math.abs(p.y - y!)).toBeLessThan(.4); }
        }
      });
      expect(turned).toBeGreaterThan(20);
      expect(cars.stuck).toBe(0);
    }
  });
});
