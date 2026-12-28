import { describe, expect, it } from 'vitest';
import { deckAt, grab, landing, mapDecks, standAt, tokenHeight } from '../decks';
import type { OverpassPoint, OverpassRow } from '../overpassHelpers';

/** Standing on raised roads: the height of the road above a spot, and where the pointer meets the map. */

const row = (points: OverpassPoint[], more: Partial<OverpassRow> = {}): OverpassRow =>
  ({ id: 1, points, height: 8, width: 6, ramp_length: 20, pillar_spacing: 12, ...more });
/** Drawn by hand along x, up over 20, flat for 20 and down over 20. */
const straight = row([{ x: 0, z: 0 }, { x: 60, z: 0 }]);
/** A ray from one point of the world through another. */
const ray = (from: number[], to: number[]) => ({
  origin: { x: from[0], y: from[1], z: from[2] },
  direction: { x: to[0] - from[0], y: to[1] - from[1], z: to[2] - from[2] },
});

it('has the place where a ramp widens beside its road, from a point to as wide as the ramp', () => {
  const look = (lanes: number) => ({ style: 'plain' as const, sky: 0, banks: [0, 75] as [number, number], walk: false, lanes });
  const highway = row([{ x: -200, z: 0, look: look(4) }, { x: 200, z: 0 }], { height: 9, width: 14.8, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0 });
  // It parts from the road's edge at 0, and is 4.4 wide there.
  const ramp = row([{ x: -.616, z: 9.512, eased: true, look: look(1) }, { x: 71.384, z: 30.512 }], { id: 2, height: 9, width: 4.4, ramp_length: 75, ramp_length_start: 0, ramp_length_end: 75 });
  const both = mapDecks([highway, ramp]), alone = mapDecks([ramp]);
  const spots = [[-29, 7.5], [-25, 7.8], [-15, 9.3], [-5, 10.9], [-1.5, 11.4]], outside = [[-31, 7.5], [-25, 8.4], [-15, 9.9], [-5, 11.4]];
  for (const [x, z] of spots) expect([deckAt(both, x, z), deckAt(alone, x, z)], x + ',' + z).toEqual([expect.closeTo(9.25, 5), null]);
  for (const [x, z] of outside) expect(deckAt(both, x, z), x + ',' + z).toBeNull();
  // From there on it is the ramp, going down.
  const on = [7.064, 11.752] as const;
  expect(deckAt(both, ...on)).toBe(deckAt(alone, ...on));
  expect(deckAt(both, ...on)).toBeLessThan(9.24);
});

describe('deckAt', () => {
  const decks = mapDecks([straight]);

  it('is the top of the road, up its ramp and along its middle', () => {
    expect(deckAt(decks, 30, 0)).toBeCloseTo(8.25, 5);
    expect(deckAt(decks, 9, 0)).toBeCloseTo(3.85, 5);
    expect(deckAt(decks, 10.5, 0)).toBeCloseTo(4.45, 5);
    expect(deckAt(decks, 51, 0)).toBeCloseTo(3.85, 5);
  });

  it('goes by each end\'s own ramp where they differ', () => {
    const uneven = mapDecks([{ ...straight, ramp_length_start: 6, ramp_length_end: 30 }]);
    expect(deckAt(uneven, 7.5, 0)).toBeCloseTo(8.25, 5);
    expect(deckAt(uneven, 45, 0)).toBeCloseTo(4.25, 5);
  });

  it('is as high at both ends of a highway as along the way', () => {
    const look = { style: 'plain' as const, sky: 0, banks: [0, 60] as [number, number], walk: false, lanes: 4 };
    const high = mapDecks([row([{ x: 0, z: 0, look }, { x: 60, z: 0 }], { height: 9, width: 14.8, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0 })]);
    for (const x of [.1, 30, 59.9]) for (const z of [-7.3, 0, 7.3]) expect(deckAt(high, x, z)).toBeCloseTo(9.25, 5);
    for (const [x, z] of [[-.1, 0], [60.1, 0], [30, 7.5]]) expect(deckAt(high, x, z)).toBeNull();
  });

  it('is nothing beside it, before it and past its end', () => {
    for (const [x, z] of [[30, 3.01], [30, -3.01], [-0.1, 0], [60.1, 0]]) expect(deckAt(decks, x, z)).toBeNull();
    for (const z of [2.99, -2.99]) expect(deckAt(decks, 30, z)).toBeCloseTo(8.25, 5);
  });

  it('goes by the width each road was given, and a slanted one by its own way', () => {
    expect(deckAt(mapDecks([row([{ x: 0, z: 0 }, { x: 60, z: 0 }], { width: 24 })]), 30, 11.9)).toBeCloseTo(8.25, 5);
    const slanted = mapDecks([row([{ x: 0, z: 0 }, { x: 60, z: 60 }])]);
    expect(deckAt(slanted, 32, 28)).toBeCloseTo(8.25, 5);
    expect(deckAt(slanted, 32.2, 27.8)).toBeNull();
  });

  it('has no gap at a seam between two pieces, where a spot snapped to the grid often is', () => {
    const ways = [straight, { ...straight, ramp_length_start: 6, ramp_length_end: 30 }, row([{ x: -37, z: 11 }, { x: 53, z: -29 }]), row([{ x: 7, z: -50 }, { x: 7, z: 41 }])];
    for (const way of ways) {
      const decks = mapDecks([way]);
      const [a, b] = way.points as OverpassPoint[];
      const pieces = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 3);
      for (let i = 1; i < pieces; i++) expect(deckAt(decks, a.x + (b.x - a.x) * i / pieces, a.z + (b.z - a.z) * i / pieces)).toBeGreaterThan(0.25);
    }
  });

  it('is the higher road where two cross, whichever was made first', () => {
    const low = row([{ x: 30, z: -30 }, { x: 30, z: 30 }], { id: 2, height: 4 });
    for (const rows of [[straight, low], [low, straight]]) {
      expect(deckAt(mapDecks(rows), 30, 0)).toBeCloseTo(8.25, 5);
      expect(deckAt(mapDecks(rows), 30, 5)).toBeCloseTo(4.25, 5);
    }
  });

  it('has no gap on the outside of a bend', () => {
    const bent = mapDecks([row([{ x: 0, z: 0 }, { x: 30, z: 0 }, { x: 30, z: 30 }], { ramp_length: 0 })]);
    // Around the corner at 30, 0, a little inside where the two outer edges meet as drawn.
    for (const [x, z] of [[30, 0], [31, -1], [29, -2.5], [32.5, 1]]) expect(deckAt(bent, x, z)).toBeCloseTo(8.25, 5);
    expect(deckAt(bent, 34, -4)).toBeNull();
  });

  it('goes by how a road that joins another is drawn: no ramp at that end, and run up to it', () => {
    const branch = row([{ x: 30, z: 2.5 }, { x: 30, z: 40 }], { id: 2 });
    expect(deckAt(mapDecks([straight, branch]), 30, 6)).toBeCloseTo(8.25, 5);
    // On its own it comes down to the street there.
    expect(deckAt(mapDecks([branch]), 30, 3)).toBeLessThan(1);
  });

  it('meets the street at both ends of a City Gen 2.0 bridge, and takes in its sidewalks where they show', () => {
    const look = { style: 'plain', sky: 40, banks: [3, 57], walk: true } as const;
    const bridge = (walk: boolean) => row([{ x: 0, z: 0, eased: true, look: { ...look, walk } }, { x: 60, z: 0 }], { ramp_length_start: 24, ramp_length_end: 24 });
    const decks = mapDecks([bridge(true)]);
    expect(deckAt(decks, 0, 0)).toBeCloseTo(0.05, 5);
    expect(deckAt(decks, 60, 0)).toBeCloseTo(0.05, 5);
    expect(deckAt(decks, 30, 4.4)).toBeCloseTo(8.25, 5);
    expect(deckAt(decks, 30, 4.6)).toBeNull();
    expect(deckAt(mapDecks([bridge(true)], false), 30, 4.4)).toBeNull();
    expect(deckAt(mapDecks([bridge(false)]), 30, 4.4)).toBeNull();
  });

  it('reads rows as the server sends them, and skips one with no path', () => {
    expect(deckAt(mapDecks([{ ...straight, points: JSON.stringify(straight.points) }]), 30, 0)).toBeCloseTo(8.25, 5);
    expect(mapDecks([row([]), row([{ x: 1, z: 1 }]), { ...straight, points: 'nothing' }])).toEqual([]);
    expect(mapDecks([row([]), straight])).toEqual(mapDecks([straight]));
    expect(deckAt(null, 30, 0)).toBeNull();
  });
});

describe('standAt', () => {
  it('is the road above, the street, or higher still where a GM put it higher', () => {
    const decks = mapDecks([straight]);
    expect(standAt(decks, 0.1, 30, 0)).toBeCloseTo(8.25, 5);
    expect(standAt(decks, 0.1, 30, 9)).toBe(0.1);
    expect(standAt(decks, 20, 30, 0)).toBe(20);
    expect(standAt(null, -1, 30, 0)).toBe(-1);
  });
});

describe('landing', () => {
  const decks = mapDecks([straight]);

  it('is the top of the road pointed at, not the street behind it', () => {
    const at = landing(decks, ray([30, 48.25, 40], [30, 8.25, 0]))!;
    expect([at.x, at.z]).toEqual([expect.closeTo(30, 5), expect.closeTo(0, 5)]);
    const plain = landing(null, ray([30, 48.25, 40], [30, 8.25, 0]))!;
    expect(plain.z).toBeCloseTo(-8.25, 5);
  });

  it('finds a spot on a ramp, seen along it and across it', () => {
    for (const from of [[-30, 40, 0], [70, 60, 0], [10.5, 40, 50]]) {
      const at = landing(decks, ray(from, [10.5, 4.45, 0]))!;
      expect([at.x, at.z]).toEqual([expect.closeTo(10.5, 4), expect.closeTo(0, 4)]);
    }
  });

  it('is the street beside the road, and the street seen under it', () => {
    expect(landing(decks, ray([30, 40, 50], [30, 0, 20]))!.z).toBeCloseTo(20, 5);
    // From low down, below the deck.
    expect(landing(decks, ray([30, 5, 50], [30, 0, -10]))!.z).toBeCloseTo(-10, 5);
  });

  it('is never the underside of a road, seen from below it', () => {
    // Under the middle of the deck, looking down; and under its ramp, looking out along it.
    expect(landing(decks, ray([30, 5, -2], [30, 0, -6]))!.z).toBeCloseTo(-6, 5);
    expect(landing(decks, ray([45, 1, 0], [70, 0, 0]))!.x).toBeCloseTo(70, 5);
  });

  it('is the higher road where two cross', () => {
    const over = row([{ x: 30, z: -30 }, { x: 30, z: 30 }], { id: 2, height: 16 });
    for (const rows of [[straight, over], [over, straight]]) {
      expect(landing(mapDecks(rows), ray([60, 46.25, 0], [30, 16.25, 0]))!.x).toBeCloseTo(30, 5);
    }
  });

  it('is nowhere for a ray into the sky or level with the ground', () => {
    expect(landing(decks, ray([30, 10, 40], [30, 20, 0]))).toBeNull();
    for (const y of [10, -5]) expect(landing(decks, ray([30, y, 40], [30, y, 0]))).toBeNull();
    // Turned away: the map is behind it.
    expect(landing(null, ray([30, -5, 40], [30, -9, 0]))).toBeNull();
  });
});

describe('grab', () => {
  const decks = mapDecks([straight]);

  it('keeps a token where it stands while the pointer has not moved, on the street, a road, or the far edge of one', () => {
    for (const [x, z] of [[30, 20], [30, 0], [10.5, 0], [30, -2.9]]) {
      // Taken by its middle, above its foot.
      const pointer = ray([25, 60, 50], [x, standAt(decks, 0, x, z) + 1, z]);
      const at = landing(decks, pointer, grab(decks, pointer, { x, z }))!;
      expect([at.x, at.z]).toEqual([expect.closeTo(x, 4), expect.closeTo(z, 4)]);
    }
  });

  it('keeps it under the pointer as it is pulled along the road', () => {
    const from = [25, 60, 50];
    const held = grab(decks, ray(from, [25, 9.25, 0]), { x: 25, z: 0 });
    const at = landing(decks, ray(from, [35, 9.25, 0]), held)!;
    expect(Math.hypot(at.x - 35, at.z)).toBeLessThan(0.3);
  });

  it('is no shift at all for a ray level with the ground', () => {
    expect(grab(decks, ray([0, 5, 0], [9, 5, 0]), { x: 30, z: 0 })).toEqual({ x: 0, z: 0 });
  });
});

describe('tokenHeight', () => {
  const decks = mapDecks([straight]);
  const beside = { x: 30, z: 20 }, over = { x: 30, z: 0 };

  it('is on the road from the first frame, and never under it on the way across', () => {
    expect(tokenHeight(0.5, 0.5, decks, 0, over, over, 0.016)).toBeCloseTo(8.75, 5);
    // From one side to the other: over it, not through it.
    expect(tokenHeight(0.5, 0.5, decks, 0, { x: 30, z: -20 }, over, 0.016)).toBeCloseTo(8.75, 5);
  });

  it('starts up before it gets there, and glides back down to the street', () => {
    const up = tokenHeight(0.5, 0.5, decks, 0, over, beside, 0.1);
    expect(up).toBeGreaterThan(0.5);
    expect(up).toBeLessThan(8.75);
    const down = tokenHeight(8.75, 0.5, decks, 0, beside, beside, 0.1);
    expect(down).toBeLessThan(8.75);
    expect(down).toBeGreaterThan(0.5);
    expect(tokenHeight(8.75, 0.5, decks, 0, beside, beside, 5)).toBeCloseTo(0.5, 5);
  });

  it('follows a ramp up and down as it glides along it', () => {
    for (const [from, to] of [[3, 18], [18, 3]]) {
      let x = from;
      let y = deckAt(decks, x, 0)! + 0.5;
      for (let i = 0; i < 120; i++) {
        x = x + (to - x) * 2.6 / 60;
        y = tokenHeight(y, 0.5, decks, 0, { x: to, z: 0 }, { x, z: 0 }, 1 / 60);
        expect(Math.abs(y - 0.5 - deckAt(decks, x, 0)!)).toBeLessThan(0.05);
      }
    }
  });

  it('leaves one a GM raised higher than the road up there', () => {
    expect(tokenHeight(20.5, 0.5, decks, 20, over, over, 5)).toBeCloseTo(20.5, 5);
  });

  it('is as it was with no roads above', () => {
    expect(tokenHeight(3, 0.5, null, 0.1, over, over, 5)).toBeCloseTo(0.6, 5);
  });
});
