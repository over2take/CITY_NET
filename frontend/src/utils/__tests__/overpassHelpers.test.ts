import { describe, it, expect } from 'vitest';
import {
  bridgePoints,
  savedOverpasses,
  straightEnds,
  elevationAt,
  buildOverpassGeometry,
  isEndpointConnected,
  isEndpointConnectedToOverpass,
  snapToOverpassEdge,
  pointToSegmentDist,
  sampleOverpassPath,
  bridgeLandings,
  parseOverpassPoints,
  wholeDecks,
  isHighway,
  rowElevation,
  type BridgeLook,
} from '../overpassHelpers';

// ─── pointToSegmentDist ───────────────────────────────────────────────────────

describe('pointToSegmentDist', () => {
  it('returns 0 for a point on the segment', () => {
    expect(pointToSegmentDist(5, 0, 0, 0, 10, 0)).toBeCloseTo(0);
  });

  it('returns perpendicular distance for a point beside the segment', () => {
    expect(pointToSegmentDist(5, 3, 0, 0, 10, 0)).toBeCloseTo(3);
  });

  it('clamps to the nearest endpoint for points beyond the segment', () => {
    // Point is past the end — closest point is (10,0)
    expect(pointToSegmentDist(15, 0, 0, 0, 10, 0)).toBeCloseTo(5);
    // Point is before the start — closest point is (0,0)
    expect(pointToSegmentDist(-3, 0, 0, 0, 10, 0)).toBeCloseTo(3);
  });

  it('handles a zero-length segment (point vs point)', () => {
    expect(pointToSegmentDist(3, 4, 0, 0, 0, 0)).toBeCloseTo(5);
  });

  it('works for diagonal segments', () => {
    // Segment (0,0)-(10,10): perpendicular from (0,10) is √(50)≈7.07
    expect(pointToSegmentDist(0, 10, 0, 0, 10, 10)).toBeCloseTo(Math.sqrt(50), 3);
  });
});

const params = { height: 10, width: 6, rampLength: 20, pillarSpacing: 12 };

describe('elevationAt', () => {
  it('is 0 at both ends and full height on the flat middle of a long road', () => {
    // Length 100, ramps of 20 each → flat from s=20 to s=80
    expect(elevationAt(0, 100, 10, 20)).toBeCloseTo(0);
    expect(elevationAt(100, 100, 10, 20)).toBeCloseTo(0);
    expect(elevationAt(50, 100, 10, 20)).toBeCloseTo(10);
    expect(elevationAt(20, 100, 10, 20)).toBeCloseTo(10);
    expect(elevationAt(80, 100, 10, 20)).toBeCloseTo(10);
  });

  it('rises linearly along the ramp', () => {
    expect(elevationAt(10, 100, 10, 20)).toBeCloseTo(5); // halfway up the ramp
    expect(elevationAt(95, 100, 10, 20)).toBeCloseTo(2.5); // 5 units from far end
  });

  it('scales peak height down when road length ≤ 2 × rampLength', () => {
    // Length 20, rampLength 20 → slopes meet in the middle at s=10.
    // slope = 10/20 = 0.5 → peak = 0.5 * 10 = 5, half the target height.
    expect(elevationAt(10, 20, 10, 20)).toBeCloseTo(5);
    // Slope angle unchanged — no bow shape
    expect(elevationAt(5, 20, 10, 20)).toBeCloseTo(2.5);
  });

  it('suppresses the ramp on a connected start (deck flat to the join)', () => {
    expect(elevationAt(0, 100, 10, 20, true, false)).toBeCloseTo(10);
    expect(elevationAt(5, 100, 10, 20, true, false)).toBeCloseTo(10);
    // Far end still ramps down
    expect(elevationAt(100, 100, 10, 20, true, false)).toBeCloseTo(0);
  });

  it('suppresses the ramp on a connected end', () => {
    expect(elevationAt(100, 100, 10, 20, false, true)).toBeCloseTo(10);
    expect(elevationAt(0, 100, 10, 20, false, true)).toBeCloseTo(0);
  });
});

describe('buildOverpassGeometry — tiles', () => {
  it('classifies flat vs ramp tiles on a long road', () => {
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    const { tiles, totalLength } = buildOverpassGeometry(pts, params, []);
    expect(totalLength).toBeCloseTo(100);
    const flat = tiles.filter(t => !t.isRamp);
    const ramps = tiles.filter(t => t.isRamp);
    expect(flat.length).toBeGreaterThan(0);
    expect(ramps.length).toBeGreaterThan(0);
    // Flat tiles sit at full height with no pitch
    flat.forEach(t => { expect(t.y).toBeCloseTo(10); expect(t.pitch).toBeCloseTo(0); });
    // Ramp slope never exceeds atan(height / rampLength); tiles fully inside
    // a ramp hit it exactly (tiles straddling the ramp/flat break are shallower)
    const expectedPitch = Math.atan(10 / 20);
    ramps.forEach(t => expect(Math.abs(t.pitch)).toBeLessThanOrEqual(expectedPitch + 1e-6));
    const maxPitch = Math.max(...ramps.map(t => Math.abs(t.pitch)));
    expect(maxPitch).toBeCloseTo(expectedPitch, 5);
  });

  it('produces only ramp tiles (no flat) when slopes meet in the middle', () => {
    const pts = [{ x: 0, z: 0 }, { x: 30, z: 0 }]; // length 30 < 2×20
    const { tiles } = buildOverpassGeometry(pts, params, []);
    expect(tiles.length).toBeGreaterThan(0);
    tiles.forEach(t => expect(t.isRamp).toBe(true));
    // Peak scales: slope 0.5 × half-length 15 = 7.5, never reaching 10
    tiles.forEach(t => expect(t.y).toBeLessThan(10));
  });

  it('keeps the deck flat at a connected start (overpass junction)', () => {
    // An overpass whose path crosses through the start point triggers connected start
    const otherOverpasses = [{ points: [{ x: -1, z: -10 }, { x: 1, z: 10 }], width: 4 }];
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    const { tiles } = buildOverpassGeometry(pts, params, [], { otherOverpasses });
    // First tile should already be at full height, unpitched
    expect(tiles[0].y).toBeCloseTo(10, 1);
    expect(tiles[0].pitch).toBeCloseTo(0, 3);
    // Last tile still ramps down
    expect(tiles[tiles.length - 1].isRamp).toBe(true);
  });

  it('returns empty geometry for degenerate paths', () => {
    expect(buildOverpassGeometry([{ x: 0, z: 0 }], params, []).tiles).toHaveLength(0);
    expect(buildOverpassGeometry([{ x: 0, z: 0 }, { x: 0.1, z: 0 }], params, []).tiles).toHaveLength(0);
  });
});

describe('buildOverpassGeometry — pillars', () => {
  it('places pillars under the elevated deck at the given spacing', () => {
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    const { pillars } = buildOverpassGeometry(pts, params, []);
    expect(pillars.length).toBeGreaterThan(0);
    // All pillars support an elevated deck
    pillars.forEach(p => expect(p.height).toBeGreaterThan(1.5));
    // Consecutive pillars are ~pillarSpacing apart
    for (let i = 1; i < pillars.length; i++) {
      const d = Math.hypot(pillars[i].x - pillars[i - 1].x, pillars[i].z - pillars[i - 1].z);
      expect(d).toBeCloseTo(12, 0);
    }
  });

  it('skips pillar candidates that land on an existing road', () => {
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    // Road crossing underneath at x=50
    const crossing = [{ x1: 50, z1: -50, x2: 50, z2: 50, width: 6 }];
    const withRoad = buildOverpassGeometry(pts, params, crossing);
    const without = buildOverpassGeometry(pts, params, []);
    expect(withRoad.pillars.length).toBeLessThan(without.pillars.length);
    // No surviving pillar is inside the crossing road's footprint
    withRoad.pillars.forEach(p => {
      expect(pointToSegmentDist(p.x, p.z, 50, -50, 50, 50)).toBeGreaterThan(3);
    });
  });

  it('skips pillars that would spear a lower overpass crossing beneath', () => {
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    // A lower deck crossing underneath at x=50.
    const lower = [{ points: [{ x: 50, z: -50 }, { x: 50, z: 50 }], width: 6, height: 4 }];
    const withOther = buildOverpassGeometry(pts, params, [], { otherOverpasses: lower });
    const without = buildOverpassGeometry(pts, params, []);
    expect(withOther.pillars.length).toBeLessThan(without.pillars.length);
    withOther.pillars.forEach(p => {
      expect(pointToSegmentDist(p.x, p.z, 50, -50, 50, 50)).toBeGreaterThan(3);
    });
  });

  it('keeps pillars under a deck that passes overhead', () => {
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    // Same crossing, but higher than this deck — nothing is speared.
    const higher = [{ points: [{ x: 50, z: -50 }, { x: 50, z: 50 }], width: 6, height: 40 }];
    const withOther = buildOverpassGeometry(pts, params, [], { otherOverpasses: higher });
    const without = buildOverpassGeometry(pts, params, []);
    expect(withOther.pillars.length).toBe(without.pillars.length);
  });

  it('skips pillars under a crossing deck of unknown height', () => {
    // Without a height there is no way to tell, so the cautious choice is to
    // leave the pillar out rather than risk it spearing the deck.
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    const unknown = [{ points: [{ x: 50, z: -50 }, { x: 50, z: 50 }], width: 6 }];
    const withOther = buildOverpassGeometry(pts, params, [], { otherOverpasses: unknown });
    const without = buildOverpassGeometry(pts, params, []);
    expect(withOther.pillars.length).toBeLessThan(without.pillars.length);
  });

  it('skips pillars that would stand on its own lower stretch', () => {
    // It climbs west to east, turns back, and crosses over its own ramp at (20, 0).
    const loop = [{ x: 0, z: 0 }, { x: 120, z: 0 }, { x: 120, z: 60 }, { x: 20, z: 60 }, { x: 20, z: -60 }];
    const build = (more: object = {}) => buildOverpassGeometry(loop, { height: 9, width: 6, rampLength: 80, pillarSpacing: 2, ...more }, []).pillars;
    // On the way down beside the crossing, and on the ramp under it.
    const over = (pillars: ReturnType<typeof build>) => pillars.filter(p => Math.abs(p.x - 20) < .1 && Math.abs(p.z) < 58);
    const near = (pillars: ReturnType<typeof build>) => over(pillars).map(p => Math.abs(p.z)).sort((a, b) => a - b)[0];
    // Half the road, the pillar and some space.
    expect(near(build())).toBeGreaterThan(3.5);
    expect(near(build())).toBeLessThan(6.5);
    expect(near(build({ width: 10 }))).toBeGreaterThan(5.5);
    // The ramp underneath keeps its own, also right below the crossing.
    expect(build().some(p => p.z === 0 && Math.abs(p.x - 20) < 2.5)).toBe(true);
    // A road that doesn't cross itself keeps all of them.
    expect(buildOverpassGeometry([{ x: 0, z: 0 }, { x: 200, z: 0 }], { height: 9, width: 6, rampLength: 80, pillarSpacing: 2 }, []).pillars.length).toBeGreaterThan(80);
  });

  it('does not place stubby pillars near ground level on ramps', () => {
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    const { pillars } = buildOverpassGeometry(pts, { ...params, pillarSpacing: 2 }, []);
    pillars.forEach(p => expect(p.height).toBeGreaterThanOrEqual(1.5));
  });
});

describe('sampleOverpassPath', () => {
  it('produces evenly spaced samples following the elevation profile', () => {
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    const samples = sampleOverpassPath(pts, { height: 10, rampLength: 20 }, [], 4);
    expect(samples.length).toBeGreaterThan(20);
    // Ends at ground, middle at full height
    expect(samples[0].y).toBeCloseTo(0);
    expect(samples[samples.length - 1].y).toBeCloseTo(0);
    const mid = samples[Math.floor(samples.length / 2)];
    expect(mid.y).toBeCloseTo(10, 1);
    // x runs monotonically from 0 to 100
    expect(samples[0].x).toBeCloseTo(0);
    expect(samples[samples.length - 1].x).toBeCloseTo(100);
  });

  it('road proximity does not suppress start ramp (roads are ground-level)', () => {
    const roads = [{ x1: 0, z1: 0, x2: -50, z2: 0 }];
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    const samples = sampleOverpassPath(pts, { height: 10, rampLength: 20 }, roads, 4);
    // Start should still ramp from ground (road proximity no longer suppresses ramp)
    expect(samples[0].y).toBeCloseTo(0);
    expect(samples[samples.length - 1].y).toBeCloseTo(0);
  });

  it('returns empty for degenerate input', () => {
    expect(sampleOverpassPath([{ x: 0, z: 0 }], { height: 10, rampLength: 20 })).toHaveLength(0);
  });
});

describe('bridgeLandings', () => {
  const look = { style: 'plain', sky: 0, banks: [0, 9], walk: true } as const;

  it('is both ends of a City Gen 2.0 bridge, and whether its sidewalk goes over', () => {
    const start = { x: 1, z: 2, eased: true }, end = { x: 10, z: 2 };
    const landings = (walk?: boolean) => bridgeLandings({ points: [walk === undefined ? start : { ...start, look: { ...look, banks: [0, 9], walk } }, end], ramp_length: 3 });
    expect(landings(true)).toEqual([{ x: 1, z: 2, walk: true }, { x: 10, z: 2, walk: true }]);
    // One made before bridges had looks has none.
    for (const walk of [false, undefined]) expect(landings(walk)).toEqual([{ x: 1, z: 2, walk: false }, { x: 10, z: 2, walk: false }]);
  });

  it('is nowhere on a bridge drawn by hand or by the older layouts', () => {
    expect(bridgeLandings({ points: [{ x: 1, z: 2 }, { x: 10, z: 2 }], ramp_length: 3 })).toEqual([]);
    expect(bridgeLandings({ points: '[]', ramp_length: 3 })).toEqual([]);
  });

  it('is only the end of a highway that comes down', () => {
    const at = (ramp_length_start: number | null, ramp_length_end: number | null) =>
      bridgeLandings({ points: JSON.stringify([{ x: 1, z: 2, eased: true }, { x: 10, z: 2 }]), ramp_length: 0, ramp_length_start, ramp_length_end }).map(p => p.x);
    expect([at(3, 0), at(0, 3), at(3, 3), at(0, 0), at(null, 3)]).toEqual([[1], [10], [1, 10], [], [10]]);
  });
});

describe('parseOverpassPoints', () => {
  it('passes arrays through and parses JSON strings', () => {
    const pts = [{ x: 1, z: 2 }];
    expect(parseOverpassPoints(pts)).toBe(pts);
    expect(parseOverpassPoints(JSON.stringify(pts))).toEqual(pts);
  });

  it('returns empty array on malformed input', () => {
    expect(parseOverpassPoints('not json')).toEqual([]);
    expect(parseOverpassPoints('{"x":1}')).toEqual([]);
  });
});

describe('elevationAt — edge cases', () => {
  it('returns 0 when rampLength is 0 (flat bridge from end to end)', () => {
    // slope = height / 0.001 (clamped) → enormous slope, so min(height, slope*0) = 0 at ends
    // but at middle it should clamp to height
    expect(elevationAt(50, 100, 10, 0)).toBeCloseTo(10);
  });

  it('both ends connected → full height along entire span', () => {
    expect(elevationAt(0,   100, 10, 20, true, true)).toBeCloseTo(10);
    expect(elevationAt(50,  100, 10, 20, true, true)).toBeCloseTo(10);
    expect(elevationAt(100, 100, 10, 20, true, true)).toBeCloseTo(10);
  });
});

describe('buildOverpassGeometry — multi-segment (curved) path', () => {
  it('handles a 3-point L-shaped path', () => {
    const pts = [{ x: 0, z: 0 }, { x: 50, z: 0 }, { x: 50, z: 50 }];
    const { tiles, totalLength } = buildOverpassGeometry(pts, params, []);
    expect(totalLength).toBeCloseTo(100);
    expect(tiles.length).toBeGreaterThan(0);
    // Flat tiles at height, ramp tiles below it
    tiles.forEach(t => expect(t.y).toBeLessThanOrEqual(10 + 1e-6));
  });

  it('totalLength equals sum of segment lengths', () => {
    const pts = [{ x: 0, z: 0 }, { x: 30, z: 0 }, { x: 30, z: 40 }];
    const { totalLength } = buildOverpassGeometry(pts, params, []);
    expect(totalLength).toBeCloseTo(70); // 30 + 40
  });
});

describe('buildOverpassGeometry — tile yaw', () => {
  it('yaw is 0 for a path going in the +x direction', () => {
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    const { tiles } = buildOverpassGeometry(pts, params, []);
    tiles.forEach(t => expect(t.yaw).toBeCloseTo(0));
  });

  it('yaw is π/2 for a path going in the +z direction', () => {
    const pts = [{ x: 0, z: 0 }, { x: 0, z: 100 }];
    const { tiles } = buildOverpassGeometry(pts, params, []);
    // atan2(-(dz), dx) = atan2(-100, 0) = -π/2; three renders may flip, just check magnitude
    tiles.forEach(t => expect(Math.abs(t.yaw)).toBeCloseTo(Math.PI / 2));
  });
});

describe('buildOverpassGeometry — connected end suppression', () => {
  it('does NOT suppress ramp when end is near a road endpoint (roads are at ground)', () => {
    // Road endpoints are ground-level — proximity should not kill the ramp
    const roads = [{ x1: 100, z1: 0, x2: 150, z2: 0, width: 4 }];
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    const { tiles } = buildOverpassGeometry(pts, params, roads);
    // Both ends should still ramp (neither connected to an elevated overpass)
    expect(tiles[0].isRamp).toBe(true);
    expect(tiles[tiles.length - 1].isRamp).toBe(true);
  });

  it('suppresses ramp when end merges into another overpass (elevated junction)', () => {
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    // Another overpass whose path passes right through the end point
    const otherOverpasses = [{ points: [{ x: 98, z: -10 }, { x: 102, z: 10 }], width: 4 }];
    const { tiles } = buildOverpassGeometry(pts, params, [], { otherOverpasses });
    // End should be flat at full height (no ramp)
    expect(tiles[tiles.length - 1].isRamp).toBe(false);
    expect(tiles[tiles.length - 1].y).toBeCloseTo(10, 1);
    // Start still ramps up
    expect(tiles[0].isRamp).toBe(true);
  });

  it('opts.connectedStart/End force flat deck at both ends', () => {
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    const { tiles } = buildOverpassGeometry(pts, params, [], { connectedStart: true, connectedEnd: true });
    tiles.forEach(t => {
      expect(t.isRamp).toBe(false);
      expect(t.y).toBeCloseTo(10, 1);
    });
  });
});

describe('buildOverpassGeometry — zero rampLength', () => {
  it('all interior tiles are flat at full height when rampLength is 0', () => {
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    const { tiles } = buildOverpassGeometry(pts, { ...params, rampLength: 0 }, []);
    // Ramp is sub-tile in length so only the first and last tiles straddle the
    // elevation jump; every interior tile should be flat at full height
    const interior = tiles.slice(1, -1);
    expect(interior.length).toBeGreaterThan(0);
    interior.forEach(t => {
      expect(t.isRamp).toBe(false);
      expect(t.y).toBeCloseTo(10, 1);
    });
  });
});

describe('sampleOverpassPath — multi-segment', () => {
  it('interpolates through all waypoints of an L-shaped path', () => {
    const pts = [{ x: 0, z: 0 }, { x: 50, z: 0 }, { x: 50, z: 50 }];
    const samples = sampleOverpassPath(pts, { height: 10, rampLength: 20 }, [], 4);
    expect(samples.length).toBeGreaterThan(10);
    // First sample near (0,0), last near (50,50)
    expect(samples[0].x).toBeCloseTo(0);
    expect(samples[0].z).toBeCloseTo(0);
    expect(samples[samples.length - 1].x).toBeCloseTo(50, 0);
    expect(samples[samples.length - 1].z).toBeCloseTo(50, 0);
  });

  it('step size controls sample density', () => {
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    const coarse = sampleOverpassPath(pts, { height: 10, rampLength: 20 }, [], 20);
    const fine   = sampleOverpassPath(pts, { height: 10, rampLength: 20 }, [], 2);
    expect(fine.length).toBeGreaterThan(coarse.length);
  });
});

describe('elevationAt — an eased road that comes down at one end', () => {
  const at = (start: number, end: number) => [0, 20, 40, 60, 80, 100].map(s => +elevationAt(s, 100, 9, 0, false, false, start, end, true).toFixed(2));
  it('stays up at the other', () => {
    expect(at(40, 0)).toEqual([-.2, 4.4, 9, 9, 9, 9]);
    expect(at(0, 40)).toEqual([9, 9, 9, 9, 4.4, -.2]);
    expect(at(40, 40)).toEqual([-.2, 4.4, 9, 9, 4.4, -.2]);
    expect(at(0, 0)).toEqual([9, 9, 9, 9, 9, 9]);
  });
});

describe('elevationAt — split ramp lengths', () => {
  it('uses rampLengthStart for the start ramp and rampLengthEnd for the end ramp', () => {
    // path length 100, start ramp 10, end ramp 30, height 10
    // at s=5: halfway up start ramp → 5
    expect(elevationAt(5,  100, 10, 20, false, false, 10, 30)).toBeCloseTo(5);
    // at s=10: top of start ramp → full height
    expect(elevationAt(10, 100, 10, 20, false, false, 10, 30)).toBeCloseTo(10);
    // at s=50: flat middle → full height
    expect(elevationAt(50, 100, 10, 20, false, false, 10, 30)).toBeCloseTo(10);
    // at s=70: top of end ramp (30 from end) → full height
    expect(elevationAt(70, 100, 10, 20, false, false, 10, 30)).toBeCloseTo(10);
    // at s=85: halfway down end ramp → 5
    expect(elevationAt(85, 100, 10, 20, false, false, 10, 30)).toBeCloseTo(5);
    // at s=100: ground at far end → 0
    expect(elevationAt(100, 100, 10, 20, false, false, 10, 30)).toBeCloseTo(0);
  });

  it('rampLengthStart=0 keeps start at full height, end still ramps', () => {
    expect(elevationAt(0,   100, 10, 20, false, false, 0, 20)).toBeCloseTo(10);
    expect(elevationAt(50,  100, 10, 20, false, false, 0, 20)).toBeCloseTo(10);
    expect(elevationAt(100, 100, 10, 20, false, false, 0, 20)).toBeCloseTo(0);
  });

  it('rampLengthEnd=0 keeps end at full height, start still ramps', () => {
    expect(elevationAt(0,   100, 10, 20, false, false, 20, 0)).toBeCloseTo(0);
    expect(elevationAt(50,  100, 10, 20, false, false, 20, 0)).toBeCloseTo(10);
    expect(elevationAt(100, 100, 10, 20, false, false, 20, 0)).toBeCloseTo(10);
  });

  it('both split ramps 0 → flat deck full length', () => {
    expect(elevationAt(0,   100, 10, 20, false, false, 0, 0)).toBeCloseTo(10);
    expect(elevationAt(50,  100, 10, 20, false, false, 0, 0)).toBeCloseTo(10);
    expect(elevationAt(100, 100, 10, 20, false, false, 0, 0)).toBeCloseTo(10);
  });

  it('connectedStart overrides rampLengthStart', () => {
    // connected start always forces full height at s=0 regardless of rampLengthStart
    expect(elevationAt(0, 100, 10, 20, true, false, 40, 20)).toBeCloseTo(10);
  });

  it('connectedEnd overrides rampLengthEnd', () => {
    expect(elevationAt(100, 100, 10, 20, false, true, 20, 40)).toBeCloseTo(10);
  });

  it('falls back to rampLength when split values are undefined', () => {
    // No split args — should behave identically to the base elevationAt
    expect(elevationAt(10, 100, 10, 20, false, false, undefined, undefined)).toBeCloseTo(5);
    expect(elevationAt(50, 100, 10, 20, false, false, undefined, undefined)).toBeCloseTo(10);
  });
});

describe('buildOverpassGeometry — split ramp lengths', () => {
  it('produces a short start ramp and long end ramp when split', () => {
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    const { tiles } = buildOverpassGeometry(pts, { ...params, rampLengthStart: 5, rampLengthEnd: 30 }, []);
    // First tile is near ground, should be ramped
    expect(tiles[0].isRamp).toBe(true);
    // Tile at s≈7 (past 5-unit start ramp) should be flat
    const earlyFlat = tiles.find(t => t.x > 7 && t.x < 20);
    expect(earlyFlat).toBeDefined();
    expect(earlyFlat!.isRamp).toBe(false);
    expect(earlyFlat!.y).toBeCloseTo(10, 1);
    // Tile near s=90 (inside 30-unit end ramp) should be ramped
    const lateRamp = tiles.find(t => t.x > 85 && t.x < 95);
    expect(lateRamp).toBeDefined();
    expect(lateRamp!.isRamp).toBe(true);
    expect(lateRamp!.y).toBeLessThan(10);
  });

  it('rampLengthStart=0, rampLengthEnd=0 → all interior tiles flat', () => {
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    const { tiles } = buildOverpassGeometry(pts, { ...params, rampLengthStart: 0, rampLengthEnd: 0 }, []);
    const interior = tiles.slice(1, -1);
    expect(interior.length).toBeGreaterThan(0);
    interior.forEach(t => {
      expect(t.isRamp).toBe(false);
      expect(t.y).toBeCloseTo(10, 1);
    });
  });

  it('rampLengthStart=0 → first tile at full height', () => {
    const pts = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    const { tiles } = buildOverpassGeometry(pts, { ...params, rampLengthStart: 0, rampLengthEnd: 20 }, []);
    expect(tiles[0].y).toBeCloseTo(10, 1);
    expect(tiles[0].isRamp).toBe(false);
    // Far end should still slope down
    expect(tiles[tiles.length - 1].isRamp).toBe(true);
  });
});

describe('isEndpointConnected', () => {
  it('detects a nearby road endpoint within tolerance', () => {
    const roads = [{ x1: 10, z1: 0, x2: 50, z2: 0 }];
    expect(isEndpointConnected({ x: 11, z: 1 }, roads)).toBe(true);
    expect(isEndpointConnected({ x: 30, z: 0 }, roads)).toBe(false); // mid-segment ≠ endpoint
    expect(isEndpointConnected({ x: 100, z: 100 }, roads)).toBe(false);
  });
});

describe('isEndpointConnectedToOverpass', () => {
  const path1 = [{ x: 0, z: 0 }, { x: 100, z: 0 }];

  it('returns true when the point is within tolerance of a segment (not just vertices)', () => {
    // Point at x=50 on the segment z=0 — between vertices, not near either endpoint
    expect(isEndpointConnectedToOverpass({ x: 50, z: 2 }, [path1])).toBe(true);
    expect(isEndpointConnectedToOverpass({ x: 50, z: -2 }, [path1])).toBe(true);
  });

  it('returns true near a path vertex', () => {
    expect(isEndpointConnectedToOverpass({ x: 1, z: 1 }, [path1])).toBe(true);
  });

  it('returns false when the point is beyond tolerance', () => {
    expect(isEndpointConnectedToOverpass({ x: 200, z: 200 }, [path1])).toBe(false);
    expect(isEndpointConnectedToOverpass({ x: 50, z: 5 }, [path1])).toBe(false); // 5 > tol=3
  });

  it('returns false for an empty paths array', () => {
    expect(isEndpointConnectedToOverpass({ x: 0, z: 0 }, [])).toBe(false);
  });

  it('checks across multiple other paths', () => {
    const path2 = [{ x: 200, z: 200 }, { x: 250, z: 200 }];
    expect(isEndpointConnectedToOverpass({ x: 225, z: 201 }, [path1, path2])).toBe(true);
  });

  it('respects a custom tolerance', () => {
    // Point 4 units perpendicular from segment — default tol=3 misses, tol=5 catches
    expect(isEndpointConnectedToOverpass({ x: 50, z: 4 }, [path1], 3)).toBe(false);
    expect(isEndpointConnectedToOverpass({ x: 50, z: 4 }, [path1], 5)).toBe(true);
  });
});

describe('snapToOverpassEdge', () => {
  const other = { points: [{ x: 0, z: 0 }, { x: 100, z: 0 }], width: 10 };

  it('snaps to the centreline of the closest segment', () => {
    // Point sitting 3 units above the centreline at x=50
    const snapped = snapToOverpassEdge({ x: 50, z: 3 }, [other]);
    expect(snapped).not.toBeNull();
    expect(snapped!.x).toBeCloseTo(50);
    expect(snapped!.z).toBeCloseTo(0); // centreline z=0
  });

  it('returns null when nothing is within tolerance + half-width', () => {
    const result = snapToOverpassEdge({ x: 50, z: 200 }, [other]);
    expect(result).toBeNull();
  });

  it('returns null for an empty others array', () => {
    expect(snapToOverpassEdge({ x: 50, z: 0 }, [])).toBeNull();
  });

  it('picks the nearest segment when multiple others exist', () => {
    const other2 = { points: [{ x: 0, z: 100 }, { x: 100, z: 100 }], width: 10 };
    // Point at z=8 — closer to other (z=0) than other2 (z=100)
    const snapped = snapToOverpassEdge({ x: 50, z: 8 }, [other, other2]);
    expect(snapped).not.toBeNull();
    expect(snapped!.z).toBeCloseTo(0);
  });

  it('clamps to the nearest segment endpoint for points past the end', () => {
    // x=120, past the end of the segment at x=100
    const snapped = snapToOverpassEdge({ x: 102, z: 2 }, [other]);
    expect(snapped).not.toBeNull();
    expect(snapped!.x).toBeCloseTo(100);
    expect(snapped!.z).toBeCloseTo(0);
  });
});

describe('buildOverpassGeometry — otherOverpasses snapping', () => {
  it('snaps connected start to the centreline of the other overpass', () => {
    // Crossing overpass running along z=0
    const other = { points: [{ x: 0, z: 0 }, { x: 100, z: 0 }], width: 8 };
    // This overpass starts 2 units above the other's centreline — should snap to z=0
    const pts = [{ x: 50, z: 2 }, { x: 50, z: 60 }];
    const { tiles } = buildOverpassGeometry(
      pts, params, [], { otherOverpasses: [other] }
    );
    expect(tiles.length).toBeGreaterThan(0);
    // First tile should be flat (connectedStart suppresses ramp)
    expect(tiles[0].isRamp).toBe(false);
    expect(tiles[0].y).toBeCloseTo(params.height, 1);
  });

  it('does not snap when the endpoint is out of range', () => {
    const other = { points: [{ x: 0, z: 0 }, { x: 100, z: 0 }], width: 8 };
    const pts = [{ x: 50, z: 200 }, { x: 50, z: 260 }]; // far from other
    const { tiles } = buildOverpassGeometry(
      pts, params, [], { otherOverpasses: [other] }
    );
    // Not snapped — start should ramp up normally
    expect(tiles[0].isRamp).toBe(true);
  });

  it('explicit rampLengthStart overrides overpass connection detection', () => {
    const other = { points: [{ x: 0, z: 0 }, { x: 100, z: 0 }], width: 8 };
    const pts = [{ x: 50, z: 2 }, { x: 50, z: 80 }];
    // rampLengthStart explicitly set — should NOT auto-connect
    const { tiles } = buildOverpassGeometry(
      pts, { ...params, rampLengthStart: 15 }, [], { otherOverpasses: [other] }
    );
    // First tile should still be ramping (explicit ramp length wins over auto-connect)
    expect(tiles[0].isRamp).toBe(true);
  });
});

describe('sampleOverpassPath — overpass connectivity', () => {
  it('suppresses the start ramp when the endpoint is near another overpass path', () => {
    const otherPath = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    // Overpass starting 2 units from the other's centreline
    const pts = [{ x: 50, z: 2 }, { x: 50, z: 60 }];
    const samples = sampleOverpassPath(
      pts, { height: 10, rampLength: 20 }, [], 4, [otherPath]
    );
    expect(samples.length).toBeGreaterThan(0);
    expect(samples[0].y).toBeCloseTo(10); // no ramp — connected start
  });

  it('does not suppress the ramp when explicit rampLengthStart is set', () => {
    const otherPath = [{ x: 0, z: 0 }, { x: 100, z: 0 }];
    const pts = [{ x: 50, z: 2 }, { x: 50, z: 60 }];
    const samples = sampleOverpassPath(
      pts, { height: 10, rampLength: 20, rampLengthStart: 15 }, [], 4, [otherPath]
    );
    // Explicit rampLengthStart means connectedStart is false — starts at ground
    expect(samples[0].y).toBeCloseTo(0);
  });
});

describe('straightEnds', () => {
  const line = (...at: [number, number][]) => at.map(([x, z]) => ({ x, z }));
  it('is the two ends of a line a hand drew straight, and none of a bent one', () => {
    const drawn = line([0, 0], [12, .5], [30, -.4], [60, 0]);
    expect(straightEnds(drawn)).toEqual([drawn[0], drawn[3]]);
    expect(straightEnds(line([0, 0], [12, .51], [60, 0]))).toBeNull();
    // Past its own end and back is no straight line.
    expect(straightEnds(line([0, 0], [70, 0], [60, 0]))).toBeNull();
  });

  it('is none of a path that goes nowhere', () => {
    expect([[], line([1, 1]), line([1, 1], [1, 1]), line([1, 1], [9, 1], [1, 1])].map(p => straightEnds(p))).toEqual([null, null, null, null]);
  });
});

describe('wholeDecks', () => {
  const piece = (id: number, a: [number, number], b: [number, number], more: object = {}) =>
    ({ id, points: JSON.stringify([{ x: a[0], z: a[1], look: { style: 'plain', id } }, { x: b[0], z: b[1] }]), ramp_length: 0, ...more });
  const ends = (rows: ReturnType<typeof piece>[]) => wholeDecks(rows).map(r => {
    const p = parseOverpassPoints(r.points);
    return [r.id, p[0].x, p[p.length - 1].x];
  });

  it('puts a highway that is saved in pieces together, in whatever order they come', () => {
    const [a, b, c] = [piece(1, [0, 0], [40, 10]), piece(2, [40, 10], [80, 20]), piece(3, [80, 20], [200, 50])];
    expect(ends([a, b, c])).toEqual([[1, 0, 200]]);
    expect(ends([c, a, b])).toEqual([[1, 0, 200]]);
    // It goes by the look of the first.
    expect(wholeDecks([b, a])[0].points[0]).toMatchObject({ x: 0, z: 0, look: { id: 1 } });
    expect(ends([a, c])).toEqual([[1, 0, 40], [3, 80, 200]]);
  });

  it('comes down where its first and its last piece do', () => {
    const [a, b, c] = [piece(1, [0, 0], [40, 10], { ramp_length_start: 30, ramp_length_end: 0 }), piece(2, [40, 10], [80, 20], { ramp_length_start: 0, ramp_length_end: 0 }),
      piece(3, [80, 20], [200, 50], { ramp_length_start: 0, ramp_length_end: 25 })];
    expect(wholeDecks([b, c, a])).toMatchObject([{ id: 1, ramp_length: 0, ramp_length_start: 30, ramp_length_end: 25 }]);
  });

  it('leaves alone what does not go on in a line, and anything with ramps', () => {
    const a = piece(1, [0, 0], [40, 0]), rest = [piece(2, [40, 0], [40, 60]), piece(3, [40, 0], [90, 0], { ramp_length: 20 }), piece(4, [40, 5], [90, 5]), piece(5, [40, 0], [10, 0])];
    for (const other of rest) expect(wholeDecks([a, other])).toEqual([a, other]);
    const bent = { ...a, id: 6, points: '[{"x":40,"z":0},{"x":60,"z":9},{"x":90,"z":0}]' };
    expect(wholeDecks([a, bent])).toEqual([a, bent]);
    expect(wholeDecks([])).toEqual([]);
  });
});

describe('bridgePoints', () => {
  const look = { style: 'needle' as const, sky: 50, banks: [6, 54] as [number, number], walk: true };
  const made = JSON.stringify([{ x: 0, z: 0, eased: true, look }, { x: 60, z: 0 }]), byHand = JSON.stringify([{ x: 0, z: 0 }, { x: 20, z: .2 }, { x: 60, z: 0 }]);
  const stands = JSON.stringify({ sky: 80, banks: [10, 50], walk: false });
  const lookOf = (row: Parameters<typeof bridgePoints>[0]) => bridgePoints(row)[0].look;

  it('has the look of the generator, and over it what someone picked', () => {
    expect(bridgePoints({ points: made })).toEqual(JSON.parse(made));
    expect(lookOf({ points: made, style: null, tower_height: null, has_sidewalk: null, stands: null })).toEqual(look);
    expect(lookOf({ points: made, tower_height: 33, has_sidewalk: 0 })).toEqual({ ...look, tall: 33, walk: false });
    expect(lookOf({ points: made, style: 'arches', stands })).toEqual({ style: 'arches', sky: 80, banks: [10, 50], walk: false });
    expect(lookOf({ points: made, style: 'arches', stands, has_sidewalk: 1 })?.walk).toBe(true);
    // Without a place of its own, a style stands where the generator's does.
    expect(lookOf({ points: made, style: 'gates' })).toEqual({ ...look, style: 'gates' });
    // A place left behind by a style that was taken back is not the generator's.
    expect(lookOf({ points: made, stands })).toEqual(look);
    expect(lookOf({ points: made, style: 'gates', stands: '{broken' })).toEqual({ ...look, style: 'gates' });
  });

  it('has the lanes of its road, whatever was picked for it', () => {
    const lanes = JSON.stringify([{ x: 0, z: 0, look: { ...look, lanes: 4 } }, { x: 60, z: 0 }]);
    expect(lookOf({ points: lanes, style: 'arches', stands })?.lanes).toBe(4);
    expect(lookOf({ points: lanes, tower_height: 20 })?.lanes).toBe(4);
    expect(lookOf({ points: made, style: 'arches', stands })).not.toHaveProperty('lanes');
  });

  it('leaves an older bridge as it was until it has a style, and then draws it from end to end', () => {
    expect(bridgePoints({ points: byHand, tower_height: 30, has_sidewalk: 1 })).toEqual(JSON.parse(byHand));
    expect(bridgePoints({ points: byHand, style: 'arches' })).toEqual(JSON.parse(byHand));
    expect(bridgePoints({ points: byHand, style: 'arches', stands })).toEqual([{ x: 0, z: 0, look: { style: 'arches', sky: 80, banks: [10, 50], walk: false } }, { x: 60, z: 0 }]);
    // Its inclines stay straight.
    expect(bridgePoints({ points: byHand, style: 'arches', stands })[0].eased).toBeUndefined();
  });

  it('has no style on a bent one', () => {
    const bent = JSON.stringify([{ x: 0, z: 0 }, { x: 30, z: 9 }, { x: 60, z: 0 }]);
    expect(bridgePoints({ points: bent, style: 'arches', stands })).toEqual(JSON.parse(bent));
    expect([bridgePoints({ points: '[]', style: 'arches', stands }), bridgePoints({ points: 'x' })]).toEqual([[], []]);
  });

  it('is what is drawn: the path its towers stand along is the one tokens stand on', () => {
    const row = { id: 1, height: 5, width: 8, ramp_length: 20, ramp_length_start: 20, ramp_length_end: 8, pillar_spacing: 12 };
    const [plain, dressed] = [{ ...row, points: byHand }, { ...row, points: byHand, style: 'arches' as const, stands }].map(r => savedOverpasses([r], [])[0]);
    expect([plain.look, plain.path]).toEqual([undefined, []]);
    expect(dressed.look).toMatchObject({ style: 'arches' });
    expect(dressed.path[0]).toMatchObject({ x: expect.closeTo(0), z: expect.closeTo(0) });
    expect(dressed.path[dressed.path.length - 1]).toMatchObject({ x: expect.closeTo(60), z: expect.closeTo(0) });
    for (const [i, t] of dressed.tiles.entries()) {
      const [a, b] = [dressed.path[i], dressed.path[i + 1]];
      expect([(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2].map((v, k) => Math.abs(v - [t.x, t.y, t.z][k]) < .02)).toEqual([true, true, true]);
    }
  });
});

it('a bent road meets its streets at its two ends only, where it comes down', () => {
  const bent = { points: [{ x: 0, z: 0, eased: true }, { x: 40, z: 0 }, { x: 60, z: 20 }, { x: 60, z: 80 }], ramp_length: 20 };
  expect(bridgeLandings(bent).map(({ x, z }) => [x, z])).toEqual([[0, 0], [60, 80]]);
  expect(bridgeLandings({ ...bent, ramp_length_end: 0 }).map(({ x, z }) => [x, z])).toEqual([[0, 0]]);
});

describe('a road with heights of its own along the way', () => {
  const look: BridgeLook = { style: 'plain', sky: 0, banks: [0, 100], walk: false, lanes: 4 };
  const points = [[0, 4], [40, 4], [50, 10], [60, 4], [100, 2]].map(([x, y], i) => ({ x, z: 0, y, ...(i ? {} : { eased: true, look }) }));
  const row = { id: 1, points, height: 4, width: 9, ramp_length: 30, pillar_spacing: 12 };
  it('is as high as its points say, for what is drawn, for the cars and for what stands under it', () => {
    for (const path of [savedOverpasses([row], [])[0].path, sampleOverpassPath(points, { height: 4, rampLength: 30 })]) {
      expect([path[0].y, path[path.length - 1].y]).toEqual([4, expect.closeTo(2)]);
      expect(path.reduce((best, p) => Math.max(best, p.y), 0)).toBeGreaterThan(9);
      for (const p of path) if (p.x <= 40) expect(p.y).toBeCloseTo(4);
    }
    expect([-5, 0, 45, 50, 80, 120].map(rowElevation(points, row))).toEqual([4, 4, 7, 10, 3, 2].map(y => expect.closeTo(y)));
    // One without them has its slopes, as before.
    const plain = { ...row, points: [{ x: 0, z: 0 }, { x: 100, z: 0 }] };
    expect([0, 15, 50, 85].map(rowElevation(plain.points, plain))).toEqual([0, 2, 4, 2]);
  });
  it('is never taken for a straight bridge, which has only its two ends', () => {
    expect(straightEnds(points)).toBeNull();
    expect(bridgePoints(row)).toBe(points);
  });
  it('is a highway if it was drawn as one, or made with a city, and a drawn street never is', () => {
    const one = (first: object, ramp_length = 45) => isHighway({ points: JSON.stringify([{ x: 0, z: 0, ...first }, { x: 9, z: 0 }]), ramp_length });
    expect([one({ look, highway: true }), one({ look }, 0), one({ look, joins: true }, 0), one({ look }), one({ look: { ...look, lanes: 1 } }, 0), one({}, 0)]).toEqual([true, true, false, false, false, false]);
    expect(isHighway({ points: '[]' })).toBe(false);
  });
});
