import { AMOUNTS } from './levels';
import { heading, lengths, spot, type Hub, type Lane, type Network, type Point, type Street } from './network';

// How the cars drive (2026-12-26, the owner: "let's see give way"). They keep right, follow each other, turn onto the next street at a corner,
// and give way: the wider street goes first, then whoever came first, and nobody waits forever. On a roundabout those already on it go first.
// On a raised road with more than one lane a fast car passes a slow one on the inside and moves back to the right (2026-12-30).
// Every browser drives its own cars, so nothing here is sent to anyone.

/** The way over a junction, from one lane to the next. */
interface Turn { id: number; from: Lane; to: Lane; hub: Hub; line: Point[]; cum: number[]; length: number; limit: number; left: boolean; cars: Car[]; clash: Map<number, number> }
interface Way { street: Street; dir: 1 | -1 }

export interface Car {
  id: number;
  lane: Lane;
  /** The junction it is on, and the one it came over last, as its back may still be there. */
  turn: Turn | null;
  over: Turn | null;
  /** The lane it is moving over from, and how far over it is from 0 to 1. */
  aside: { from: Lane; done: number } | null;
  /** Where it goes at the end of its lane, and where after that: that says which lane it needs. */
  next: Turn | null;
  after: Way | null;
  /** The street it leaves a roundabout by. */
  exit: number;
  /** Its turn has come to go over the junction. */
  granted: boolean;
  /** How far along its lane or turn its nose is, how fast it goes and how fast it would like to. */
  s: number;
  v: number;
  wish: number;
  length: number;
  color: number;
  /** How much of it shows, from 0 to 1. */
  fade: number;
  leaving: boolean;
  /** Since when it waits at a junction, how long it has stood still, and whether the street behind the junction stands still. */
  since: number;
  still: number;
  blocked: boolean;
}

/** How wide and high a car is. It is 1.1 to 1.8 long. */
export const CAR_WIDTH = .6, CAR_HEIGHT = .44;
const BRAKE = 13, SPEED_UP = 8, GAP = .55, ON_RING = 7;
/** What a car is worth more in its turn when the one before it from the same lane is just going. */
const STREAM = 1.5;
/** How many seconds a car leaves between itself and the next one it lets by, at a corner and as it joins a roundabout, where all go one way. */
const MARGIN = 1.5, RING_MARGIN = .3;
/** Nobody waits longer than this before they come first, or stands longer than this at all. */
const PATIENCE = 4, STUCK = 14;
/** What a car takes up of a street with the space it keeps, when they stand close. */
const CAR_ROOM = 2.8;
/** How far a car drives while it moves over to the next lane, and up to where it is in the way in both. */
const MOVE = 7, HALF_WAY = .55;
/** How much faster than the car ahead one likes to go to pass it, and how many seconds of free road it wants on the right before it moves back. */
const FASTER = 1, FREE = 2;
/** Two lanes nearer to each other than this have no room for a car on each. */
const APART = CAR_WIDTH + .5;
const smooth = (t: number) => t * t * (3 - 2 * t);
/** The steps in which a car looks at the way before it. */
const LOOK = .2;
const TOP = 600, PER_UNIT = .07, SEATS = .12;

/** The most cars there ever are, on BUSY. */
export const MOST_CARS = TOP * AMOUNTS.BUSY;

/** How many cars a map gets: 7 for every 100 units of street and at most 600, times `much`. More than that jams a small map, as they wait for each other. */
export function carCount({ streets }: Network, much = 1) {
  const total = streets.reduce((sum, s) => sum + s.length, 0), lanes = streets.reduce((sum, s) => sum + s.lanes.reduce((l, lane) => l + lane.length, 0), 0);
  return Math.round(Math.min(Math.min(total * PER_UNIT, TOP) * much, lanes * SEATS));
}

interface Placed { x: number; y: number; z: number; dx: number; dz: number }
/** Whether two cars of these lengths touch, or come closer than `gap`: their shapes as seen from above. */
export function touch(a: Placed, long: number, b: Placed, other: number, gap = 0) {
  if (Math.abs(a.y - b.y) > 1) return false;
  const x = b.x - a.x, z = b.z - a.z, [p, q] = [a, b].map(({ dx, dz }) => { const l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; });
  const cos = Math.abs(p[0] * q[0] + p[1] * q[1]), sin = Math.abs(p[0] * q[1] - p[1] * q[0]), half = CAR_WIDTH / 2;
  // Along and across each of the two: apart one of these ways, they don't touch.
  const near = ([u, v]: number[], own: number, its: number) => Math.abs(x * u + z * v) < own / 2 + its / 2 * cos + half * sin + gap && Math.abs(x * v - z * u) < half + its / 2 * sin + half * cos + gap;
  return near(p, long, other) && near(q, other, long);
}

const last = <T>(list: T[]): T | undefined => list[list.length - 1];

/** The same place along another lane of a street: they bend together, so each has its points where the other has. */
const across = (from: Lane, to: Lane, s: number) => {
  const { piece, t } = spot(from.line, from.cum, s);
  return to.cum[piece - 1] + (to.cum[piece] - to.cum[piece - 1]) * t;
};

export class Traffic {
  cars: Car[] = [];
  time = 0;
  /** How many stood too long and were taken off the road, for the tests. */
  stuck = 0;
  readonly net: Network;
  private random: () => number;
  private lanes = new Map<Lane, Car[]>();
  private inside = new Map<Hub, Car[]>();
  private turns = new Map<number, Turn>();
  private ids = 0;
  private want = 0;
  private moving = 0;
  /** Cars with no place on the map now. They try again each step. */
  private waiting: Car[] = [];
  private total = 0;
  private widest: number;
  /** The raised roads with room to pass on. */
  private passing: Street[];
  /** High up, how much of a lane before its end, or after its start, is as good as the same as the one of a ramp beside it, and which that is. */
  private merges = new Map<Lane, number>();
  private forks = new Map<Lane, { other: Lane; until: number }>();

  constructor(net: Network, random: () => number = Math.random) {
    this.net = net;
    this.random = random;
    for (const street of net.streets) for (const lane of street.lanes) this.lanes.set(lane, []);
    for (const hub of net.hubs) this.inside.set(hub, []);
    this.widest = this.lanes.size;
    for (const hub of net.hubs) if (hub.high) for (const end of [true, false]) {
      const lanes = net.streets.flatMap(s => s.lanes).filter(l => (end ? l.hub : l.from) === hub);
      for (const ramp of lanes.filter(l => l.street.way)) for (const lane of lanes.filter(l => !l.street.way && l.slot === Math.max(...lanes.filter(o => o.street === l.street).map(o => o.slot)))) {
        const a = heading(ramp.line, end), b = heading(lane.line, end), place = ({ line, cum, length }: Lane, far: number) => spot(line, cum, end ? length - far : far);
        let far = 0;
        while (a.x * b.x + a.z * b.z > .5 && far < Math.min(ramp.length, lane.length) / 2 && Math.hypot(place(ramp, far).x - place(lane, far).x, place(ramp, far).z - place(lane, far).z) < APART) far += .5;
        for (const [one, other] of [[ramp, lane], [lane, ramp]]) if (far && end) this.merges.set(one, far); else if (far) this.forks.set(one, { other, until: far });
      }
    }
    this.passing = net.streets.filter(s => s.high && !s.way && s.lanes.some(l => l.slot > 0));
  }

  private on(lane: Lane) { return this.lanes.get(lane)!; }

  /** Bring the number of cars to this. */
  fill(count: number) {
    this.want = count;
    this.total = this.net.streets.reduce((sum, s) => sum + s.weight * s.length, 0);
    while (this.cars.length < count && this.enter(false));
    for (const [i, car] of this.cars.entries()) if (i >= count) car.leaving = true;
  }

  /** After the buildings change: some of the cars where there are too many now leave, and come back where there are too few. */
  settle(seconds = 6) { this.moving = seconds; }

  /** Take over the cars of the map as it was before a change. Those on a lane that is still there drive on, and the others come back somewhere else. */
  takeOver(old: Traffic) {
    const name = ({ line, slot }: Lane) => [line[0], last(line)!].map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`).join() + slot;
    const same = new Map([...this.lanes.keys()].map(lane => [name(lane), lane]));
    for (const [lane, cars] of old.lanes) {
      const now = same.get(name(lane));
      for (const car of now ? cars : []) {
        if (car.leaving) continue;
        const mine: Car = { ...car, id: this.ids++, lane: now!, turn: null, over: null, next: null, after: null, exit: -1, aside: null };
        this.on(now!).push(mine);
        this.cars.push(mine);
        this.plan(mine);
      }
    }
  }

  private anyStreet(ends: boolean): Street | undefined {
    const list = ends ? this.net.streets.filter(s => s.lanes.some(l => l.from.arms.length === 1)) : this.net.streets;
    const size = (s: Street) => s.weight * (ends ? 1 : s.length);
    let at = this.random() * list.reduce((sum, s) => sum + size(s), 0);
    return list.find(s => (at -= size(s)) <= 0) ?? last(list);
  }

  /** Put a car on the map, a new one or one that was on it: where a street begins at the edge, or anywhere there's room. */
  private enter(atEnd: boolean, old?: Car): boolean {
    for (let tries = 0; tries < 12; tries++) {
      const street = (atEnd && this.anyStreet(true)) || this.anyStreet(false);
      if (!street) return false;
      const starts = street.lanes.filter(l => l.from.arms.length === 1), lanes = atEnd && starts.length ? starts : street.lanes, lane = lanes[Math.floor(this.random() * lanes.length)];
      const length = old?.length ?? 1.1 + this.random() * .7, s = lanes === starts ? length : length + this.random() * Math.max(0, lane.length - length - .5);
      // Not where a ramp and its road are still as good as one.
      if (s - length < (this.forks.get(lane)?.until ?? 0) || lane.length - s < (this.merges.get(lane) ?? 0)) continue;
      const cars = this.on(lane), found = cars.findIndex(c => c.s < s), i = found < 0 ? cars.length : found, ahead = cars[i - 1], behind = cars[i];
      if ((ahead && ahead.s - ahead.length - s < 1.2) || (behind && s - length - behind.s < 1.2 + behind.v * .35)) continue;
      const wish = old?.wish ?? 6 + this.random() * 7.5;
      const fresh = { lane, turn: null, over: null, aside: null, next: null, after: null, exit: -1, granted: false, s, v: wish * .6, fade: 0, leaving: false, since: -1, still: 0, blocked: false };
      const car: Car = old ? Object.assign(old, fresh) : { ...fresh, id: this.ids++, wish, length, color: Math.floor(this.random() * 3) };
      cars.splice(i, 0, car);
      if (!old) this.cars.push(car);
      this.plan(car);
      return true;
    }
    return false;
  }

  /** Whether a car can go on this way from a lane. High up it only goes on ahead, and down a ramp only from the outer lane. */
  private canTake(from: Lane, { street, dir }: Way) {
    const to = street.lanes.find(l => l.dir === dir && l.from === from.hub);
    if (!to || (street === from.street && dir !== from.dir)) return false;
    if (!from.hub.high) return true;
    const a = heading(from.line, true), b = heading(to.line, false);
    // Where the road itself ends in ramps, all of its lanes go down them.
    const goesOn = from.hub.arms.some(arm => arm !== from.street && !arm.way);
    return a.x * b.x + a.z * b.z > .5 && (!street.way || !goesOn || !from.street.lanes.some(l => l.dir === from.dir && l.slot > from.slot));
  }

  /** How much of the way in this direction is still free. Drivers keep away from a street that is full already. */
  private free({ street, dir }: Way) {
    const lanes = street.lanes.filter(l => l.dir === dir), taken = lanes.reduce((sum, l) => sum + this.on(l).length * CAR_ROOM / l.length, 0) / lanes.length;
    return Math.max(.02, 1 - taken) ** 2;
  }

  /** Where a car goes at the end of this lane: more often to a busy street, and more often straight on. */
  private pick(car: Car, lane: Lane): Way | null {
    const ways = [...new Set(lane.hub.arms)].flatMap(street => ([1, -1] as const).map(dir => ({ street, dir }))).filter(way => this.canTake(lane, way));
    const around = ways.find(w => w.street.ring >= 0), off = ways.filter(w => w.street.ring < 0);
    if (lane.street.ring >= 0) {
      const leave = off.find(w => w.street.id === car.exit);
      if (leave) car.exit = -1;
      return leave ?? around ?? off[0] ?? null;
    }
    if (around) {
      // Onto a roundabout: it knows by now which street it leaves by. Back the way it came only if there is no other.
      const exits = new Set(this.net.hubs.filter(h => h.arms.some(a => a.ring === around.street.ring)).flatMap(h => h.arms.filter(a => a.ring < 0 && a !== lane.street && a.lanes.some(l => l.from === h))));
      car.exit = this.choose([...exits], s => s.weight)?.id ?? lane.street.id;
      return around;
    }
    const end = heading(lane.line, true);
    // Nobody turns sharply around onto a ramp, or off one: that one is for those who come from the other side.
    return this.choose(ways, ({ street, dir }) => {
      const start = heading(street.lanes.find(l => l.dir === dir)!.line, false), cos = end.x * start.x + end.z * start.z;
      return street.weight * this.free({ street, dir }) * (cos < -.3 && (street.way || lane.street.way) ? 0 : cos > .8 ? 2 : cos < -.6 ? .15 : 1);
    }) ?? null;
  }

  private choose<T>(list: T[], worth: (one: T) => number): T | undefined {
    const all = list.map(worth);
    let at = this.random() * all.reduce((sum, w) => sum + w, 0);
    return list[all.findIndex(w => (at -= w) <= 0)] ?? last(list);
  }

  /** The lane to take on the next street: the outer one to turn right after it, the inner one to turn left, and its own to go straight on.
   * On a roundabout, and on the way to one, the outer lane is for whoever leaves it by the first street and the inner one for all others. */
  private laneFor({ street, dir }: Way, after: Way | null, from: Lane, exit: number): Lane {
    const lanes = street.lanes.filter(l => l.dir === dir), outer = last(lanes)!, own = lanes[Math.min(from.slot, lanes.length - 1)];
    // Up a ramp it comes in on the outside.
    if (from.hub.high) return from.street.way ? outer : own;
    if (!after) return own;
    if (street.ring >= 0) return after.street.ring >= 0 ? lanes[0] : outer;
    if (after.street.ring >= 0) return after.street.lanes[0].hub.arms.some(a => a.id === exit) ? outer : lanes[0];
    const a = heading(outer.line, true), b = heading(after.street.lanes.find(l => l.dir === after.dir)!.line, false), side = a.x * b.z - a.z * b.x;
    return after.street.way || side > .45 ? outer : side < -.45 ? lanes[0] : own;
  }

  private plan(car: Car) {
    const next = car.after && this.canTake(car.lane, car.after) ? car.after : this.pick(car, car.lane);
    const outer = next && last(next.street.lanes.filter(l => l.dir === next.dir))!;
    car.after = outer && this.pick(car, outer);
    car.next = next && this.turnTo(car.lane, this.laneFor(next, car.after, car.lane, car.exit));
    car.granted = car.blocked = false;
    car.since = -1;
  }

  /** The curve from one lane to the next. */
  private turnTo(from: Lane, to: Lane): Turn {
    const key = from.id * this.widest + to.id, had = this.turns.get(key);
    if (had) return had;
    const a = last(from.line)!, b = to.line[0], u = heading(from.line, true), v = heading(to.line, false), gap = Math.max(.05, Math.hypot(b.x - a.x, b.z - a.z));
    const angle = Math.acos(Math.max(-1, Math.min(1, u.x * v.x + u.z * v.z))), straight = angle < .05;
    const pull = gap * (straight ? .34 : Math.min(.62, 4 / 3 * Math.tan(angle / 4) / (2 * Math.sin(angle / 2)))), steps = straight ? 2 : 10;
    const line = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps, m = 1 - t, [p, q, r, s] = [m * m * m, 3 * m * m * t, 3 * m * t * t, t * t * t];
      return { x: p * a.x + q * (a.x + u.x * pull) + r * (b.x - v.x * pull) + s * b.x, y: a.y + (b.y - a.y) * t, z: p * a.z + q * (a.z + u.z * pull) + r * (b.z - v.z * pull) + s * b.z };
    }), cum = lengths(line), radius = angle < .1 ? 1e3 : gap / (2 * Math.sin(angle / 2));
    const turn: Turn = { id: this.turns.size, from, to, hub: from.hub, line, cum, length: last(cum)!, limit: Math.max(3, Math.min(14, Math.sqrt(9 * radius))), left: u.x * v.z - u.z * v.x < -.45, cars: [], clash: new Map() };
    this.turns.set(key, turn);
    return turn;
  }

  /** How far a car on one way over a junction has to be before it is out of the way of another, 0 if it never is in it. From the same lane, one simply follows the other. */
  private clash(a: Turn, b: Turn): number {
    if (a === b || a.from === b.from) return 0;
    const had = a.clash.get(b.id);
    if (had !== undefined) return had;
    const [p, q] = [a, b].map(turn => Array.from({ length: 15 }, (_, i) => spot(turn.line, turn.cum, turn.length * i / 14)));
    const near = (m: Point, n: Point) => Math.hypot(m.x - n.x, m.z - n.z) < CAR_WIDTH + .55;
    const until = (one: Point[], other: Point[], { length }: Turn) => (a.to === b.to ? Infinity : (one.findLastIndex(m => other.some(n => near(m, n))) + 1) / 14 * length);
    b.clash.set(a.id, until(q, p, b));
    a.clash.set(b.id, until(p, q, a));
    return a.clash.get(b.id)!;
  }

  /** Who goes first: whoever is on the roundabout, then the wider street, with a left turn after the others. Waiting makes up for all of it. */
  private rank(car: Car) {
    if (car.lane.street.ring >= 0) return 60;
    const waited = car.since < 0 ? 0 : this.time - car.since;
    return Math.round(car.lane.street.width) - (car.next!.left ? .5 : 0) + 20 * Math.floor(waited / PATIENCE);
  }

  /** Whether a car is on a junction, may go onto it, or has its back still there. */
  private isOn(hub: Hub, { turn, lane, granted, over, s, length }: Car) {
    return turn ? turn.hub === hub : (lane.hub === hub && granted) || (over?.hub === hub && s - length < .2);
  }

  /** How far a car can go before it touches one that got onto the junction before it, whichever way either of them takes. Only the later one waits, so no two ever wait for each other. */
  private clear(car: Car, { hub }: Turn) {
    const inside = this.inside.get(hub)!, first = inside.slice(0, Math.max(0, inside.indexOf(car))).filter(o => this.isOn(hub, o)).map(o => ({ at: this.where(o), length: o.length }));
    if (first.length) for (let way = LOOK; way < car.v * car.v / (2 * BRAKE) + 1; way += LOOK) {
      const at = this.where(car, way);
      if (first.some(o => touch(at, car.length, o.at, o.length, .06))) return way - LOOK;
    }
    return Infinity;
  }

  /** Whether a car `away` from a junction can go over it now. */
  private grant(car: Car, away: number) {
    const turn = car.next!, { hub, to } = turn;
    if (car.since < 0) car.since = this.time;
    const inside = this.inside.get(hub)!.filter(o => this.isOn(hub, o));
    this.inside.set(hub, inside);
    // Never onto a junction without room to leave it.
    const before = last(this.on(to)), taken = inside.reduce((sum, o) => sum + ((o.turn ?? (o.granted ? o.next : null))?.to === to ? o.length + 1 : 0), 0);
    const full = (before ? before.s - before.length + before.v * .4 : to.length + 4) - taken < car.length + .7;
    // The others go on past it only if the street it wants stands still, not if that is just busy: it would never get its turn.
    car.blocked = full && !!before && before.v < 1;
    if (full) return;
    if (inside.some(o => {
      if (o.turn) return o.s - o.length < this.clash(o.turn, turn);
      if (o.granted && o.lane.hub === hub) return this.clash(o.next!, turn) > 0;
      return o.over!.length + o.s - o.length < this.clash(o.over!, turn);
    })) return;
    const mine = this.rank(car) + (inside.some(o => o.over?.from === car.lane || (o.granted && o.lane === car.lane)) ? STREAM : 0);
    for (const lane of hub.lanes) {
      const o = lane !== car.lane && this.on(lane).find(c => !c.granted);
      if (!o || !o.next || o.leaving || o.blocked || !this.clash(o.next, turn)) continue;
      if ((lane.length - o.s) / Math.max(2.5, o.v) >= away / Math.max(3, car.v) + (lane.street.ring >= 0 ? RING_MARGIN : MARGIN)) continue;
      const theirs = this.rank(o), first = o.since >= 0 && (o.since < car.since || (o.since === car.since && o.id < car.id));
      if (theirs > mine + .01 || (Math.abs(theirs - mine) <= .01 && first)) return;
    }
    inside.push(car);
    car.granted = true;
  }

  /** The speed of a car that wants to go this fast and has this much room behind one that goes `lead`. */
  private speed(car: Car, wish: number, room: number, lead: number, dt: number) {
    const want = Math.min(wish, room <= 0 ? 0 : Math.sqrt(lead * lead + 2 * BRAKE * room));
    return Math.max(0, want > car.v ? Math.min(want, car.v + SPEED_UP * dt) : Math.max(want, car.v - 3 * BRAKE * dt));
  }

  step(dt: number) {
    this.time += dt;
    for (const street of this.passing) for (const lane of street.lanes) for (const car of [...this.on(lane)]) this.moveOver(car);
    for (const [lane, cars] of this.lanes) if (cars.length) this.driveLane(lane, cars, dt);
    for (const turn of this.turns.values()) if (turn.cars.length) this.driveTurn(turn, dt);
    for (const car of [...this.cars]) this.goOn(car, dt);
    this.moving -= dt;
    const again = this.waiting;
    this.waiting = [];
    for (const car of again) if (!this.enter(false, car)) this.waiting.push(car);
  }

  /** Move a car over: in, past a slower one ahead of it, or back out where the road is free again. */
  private moveOver(car: Car) {
    const { lane, aside, s, v, wish, length } = car;
    if (aside || car.turn || car.granted || car.leaving || s - length < Math.max(1, this.forks.get(lane)?.until ?? 0) || lane.length - s < MOVE + v) return;
    const ahead = this.nearest(lane, s, 1);
    const to = (slot: number, worth: (lead: Car | undefined, room: number) => boolean) => {
      const other = lane.street.lanes.find(l => l.dir === lane.dir && l.slot === slot);
      if (!other || !this.fits(car, other)) return false;
      const at = across(lane, other, s), lead = this.nearest(other, at, 1), back = this.nearest(other, at, -1), room = lead ? lead.s - lead.length - at : Infinity;
      // Nobody has to brake hard for it, and it doesn't for the one it comes in behind.
      const brake = (fast: number, slow: number) => 1 + Math.max(0, fast * fast - slow * slow) / BRAKE;
      if (room < brake(v, lead?.v ?? v) || (back && at - length - back.s < brake(back.v, v)) || !worth(lead, room)) return false;
      const cars = this.on(other), before = cars.findIndex(c => c.s < at);
      this.leave(car);
      cars.splice(before < 0 ? cars.length : before, 0, car);
      const way = car.next && !lane.hub.high ? { street: car.next.to.street, dir: car.next.to.dir } : null;
      Object.assign(car, { lane: other, s: at, aside: { from: lane, done: 0 }, after: way });
      this.plan(car);
      return true;
    };
    const slow = ahead && ahead.v < wish - FASTER && ahead.s - ahead.length - s < v + 3;
    if (slow) to(lane.slot - 1, (lead, room) => !lead || room > 2 * v || lead.v > ahead.v + FASTER);
    else to(lane.slot + 1, (lead, room) => !lead || room > FREE * wish || (room > v && lead.v >= wish));
  }

  /** Whether a car can go where it wants to from another lane: a left turn is from the inside, a right one from the outside, and a ramp leaves from there too. */
  private fits({ next }: Car, lane: Lane) {
    if (!next) return true;
    const { street, dir } = next.to;
    if (lane.hub.high) return !street.way || this.canTake(lane, { street, dir });
    const a = heading(next.from.line, true), b = heading(next.to.line, false), side = a.x * b.z - a.z * b.x;
    return Math.abs(side) < .45 || (side < 0 ? lane.slot < next.from.slot : lane.slot > next.from.slot);
  }

  /** The next car before or behind a place on a lane, with those that are still half on it as they move over. */
  private nearest(lane: Lane, s: number, way: 1 | -1): Car | undefined {
    let best: Car | undefined, least = Infinity;
    const see = (car: Car, at: number) => { const far = (at - s) * way; if (far > 0 && far < least) { least = far; best = at === car.s ? car : { ...car, s: at }; } };
    for (const car of this.on(lane)) see(car, car.s);
    for (const other of lane.street.lanes) if (other !== lane && other.dir === lane.dir) {
      for (const car of this.on(other)) if (car.aside?.from === lane && car.aside.done < HALF_WAY) see(car, across(other, lane, car.s));
    }
    return best;
  }

  /** The room a car has at a place on a lane, or before its start, behind one that is just leaving it for a ramp, or going on where this one takes the ramp. */
  private parting(lane: Lane, s: number) {
    const fork = this.forks.get(lane);
    if (!fork || s > fork.until) return null;
    const before = this.on(fork.other).findLast(o => o.s > s && o.s - o.length < fork.until);
    return before ? { room: before.s - before.length - s - GAP, lead: before.v } : null;
  }

  private driveLane(lane: Lane, cars: Car[], dt: number) {
    let open = true;
    const early = this.merges.get(lane) ?? 0;
    cars.forEach((car, i) => {
      const ahead = cars[i - 1], left = lane.length - car.s;
      let wish = lane.street.ring >= 0 ? Math.min(car.wish, ON_RING) : car.wish, room = ahead ? ahead.s - ahead.length - car.s - GAP : Infinity, lead = ahead?.v ?? 0;
      if (car.next) {
        if (!car.granted && open && left - early < car.v * car.v / (2 * BRAKE) + car.v * .5 + 1.5) this.grant(car, left);
        if (car.granted) {
          wish = Math.min(wish, Math.sqrt(car.next.limit ** 2 + 14 * left));
          const other = ahead ? undefined : last(car.next.cars) ?? last(this.on(car.next.to));
          if (other) [room, lead] = [left + (other.turn ? 0 : car.next.length) + other.s - other.length - GAP, other.v];
          const clear = left < 3 ? this.clear(car, car.next) : Infinity;
          if (clear < room) [room, lead] = [clear, 0];
        } else {
          open = false;
          const stop = Math.max(0, left - early - .15);
          if (stop < room || 2 * BRAKE * stop < lead * lead + 2 * BRAKE * Math.max(0, room)) [room, lead] = [stop, 0];
        }
      }
      const fork = this.parting(lane, car.s);
      if (fork && fork.room < room) [room, lead] = [fork.room, fork.lead];
      if (lane.street.high) {
        // One that is moving over is in the way in both lanes, and has both before it. Up to where the next one was before this step, so there is
        // room left to steer out from behind it.
        const from = car.aside && car.aside.done < HALF_WAY ? car.aside.from : lane;
        for (const one of new Set([lane, from])) {
          const at = one === lane ? car.s : across(lane, one, car.s), other = this.nearest(one, at, 1), free = other ? other.s - other.length - other.v * dt - at - GAP : Infinity;
          if (free < room) [room, lead] = [free, other!.v];
        }
      }
      car.v = this.speed(car, wish, room, lead, dt);
      if (car.aside && (car.aside.done += car.v * dt / MOVE) >= 1) car.aside = null;
      car.s = Math.min(car.s + car.v * dt, ahead ? ahead.s - ahead.length - .12 : Infinity, car.next && !car.granted ? lane.length : Infinity);
    });
  }

  private driveTurn(turn: Turn, dt: number) {
    turn.cars.forEach((car, i) => {
      const ahead = turn.cars[i - 1], before = last(this.on(turn.to));
      let [room, lead] = ahead ? [ahead.s - ahead.length - car.s - GAP, ahead.v] : before ? [turn.length - car.s + before.s - before.length - GAP, before.v] : [Infinity, 0];
      const clear = this.clear(car, turn), fork = this.parting(turn.to, car.s - turn.length);
      if (clear < room) [room, lead] = [clear, 0];
      if (fork && fork.room < room) [room, lead] = [fork.room, fork.lead];
      car.v = this.speed(car, Math.min(car.wish, turn.limit), room, lead, dt);
      car.s = Math.min(car.s + car.v * dt, ahead ? ahead.s - ahead.length - .1 : Infinity);
    });
  }

  /** From its lane onto the junction, from there onto the next lane, and off the map where a street ends. */
  private goOn(car: Car, dt: number) {
    if (car.s === Infinity) return;
    car.still = car.v < .15 ? car.still + dt : 0;
    if (car.still > STUCK && !car.leaving && !car.turn) {
      car.leaving = true;
      this.stuck++;
    }
    if (this.moving > 0 && !car.leaving && !car.turn && !car.granted && this.random() < dt * .5) {
      const { street } = car.lane, fair = street.weight * street.length / this.total * this.cars.length;
      if (street.lanes.reduce((sum, l) => sum + this.on(l).length, 0) > fair * 1.15 + .5) car.leaving = true;
    }
    const left = car.lane.length - car.s, shown = car.next || car.turn ? 1 : Math.max(0, Math.min(1, left / 6));
    car.fade = car.leaving ? Math.max(0, car.fade - dt * 1.6) : Math.min(shown, car.fade + dt * 1.6);
    if (car.turn) {
      const { cars, to, length } = car.turn;
      if (car.s < length) return;
      cars.splice(cars.indexOf(car), 1);
      this.on(to).push(car);
      Object.assign(car, { s: car.s - length, turn: null, lane: to });
      this.plan(car);
    } else if (car.next ? car.granted && left <= 0 : left < .05) {
      this.leave(car);
      if (car.next) {
        car.s = -left;
        car.turn = car.over = car.next;
        car.turn.cars.push(car);
      } else if (!this.enter(true, car)) this.park(car);
    } else if (car.leaving && car.fade <= 0) {
      this.leave(car);
      if (this.cars.length > this.want) {
        this.cars.splice(this.cars.indexOf(car), 1);
        car.granted = false;
        car.over = null;
      } else if (!this.enter(false, car)) this.park(car);
    }
  }

  private leave(car: Car) {
    const cars = this.on(car.lane);
    cars.splice(cars.indexOf(car), 1);
  }

  private park(car: Car) {
    Object.assign(car, { fade: 0, v: 0, s: Infinity, turn: null, over: null, next: null, granted: false, leaving: false });
    this.waiting.push(car);
  }

  /** Where a car is, or will be so much further: its middle, half of its length behind its nose, and the way it goes there. */
  where({ turn, over, next, granted, lane, s, length, aside }: Car, further = 0) {
    const now = turn ?? lane, middle = s - length / 2 + further, after = turn ? turn.to : granted ? next : null;
    if (further && after && middle > now.length) return spot(after.line, after.cum, middle - now.length);
    const before = middle >= 0 ? null : turn ? turn.from : over?.to === lane ? over : null;
    // Its nose is over the line and its middle isn't yet.
    if (before) return spot(before.line, before.cum, before.length + middle);
    const at = spot(now.line, now.cum, middle);
    if (!aside || turn) return at;
    const from = spot(aside.from.line, aside.from.cum, across(lane, aside.from, middle)), t = Math.min(1, aside.done + further / MOVE), left = 1 - smooth(t), turning = 6 * t * (1 - t) / MOVE;
    const x = from.x - at.x, y = from.y - at.y, z = from.z - at.z;
    return { ...at, x: at.x + x * left, y: at.y + y * left, z: at.z + z * left, dx: at.dx - x * turning, dz: at.dz - z * turning };
  }
}
