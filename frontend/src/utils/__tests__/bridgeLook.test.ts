// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { bridgeSite } from '../../cityGen/v2/crossings/looks';
import { LEAST } from '../../cityGen/v2/crossings/styles';
import { lookChanges, lookForm, pickedLook, siteOf, whyNot, type PickedLook } from '../bridgeLook';
import { mapBridges, type BridgeRow } from '../bridges';
import { bridgePoints, type BridgeLook, type BridgeStyle, type OverpassPoint } from '../overpassHelpers';

// How a bridge looks, picked in EDIT_BRIDGE (2026-12-24): what the form shows and sends.

/** A river from top to bottom, 52 wide, as the server sends it. */
const river = { id: 1, points: [{ x: -26, z: -100 }, { x: 26, z: -100 }, { x: 26, z: 100 }, { x: -26, z: 100 }], points_json: '' };
river.points_json = JSON.stringify(river.points);
const look: BridgeLook = { style: 'needle', sky: 50, banks: [6, 54], walk: true };
const row = (id: number, points: OverpassPoint[], more: Partial<BridgeRow> = {}): BridgeRow =>
  ({ id, points: JSON.stringify(points), height: 3, width: 6, ramp_length: 24, pillar_spacing: 16, ...more });
/** One the generator made, and one drawn by hand. */
const made = (more: Partial<BridgeRow> = {}) => row(1, [{ x: -30, z: 0, eased: true, look }, { x: 30, z: 0 }], more);
const byHand = (more: Partial<BridgeRow> = {}) => row(1, [{ x: -30, z: 0 }, { x: -11, z: .3 }, { x: 14, z: -.2 }, { x: 30, z: 0 }], more);

type Map = Parameters<typeof siteOf>[1];
const site = (r: BridgeRow, more: Partial<Map> = {}) => siteOf(mapBridges([r], [river])[0], { roads: [], locations: [], waterBodies: [river], overpasses: [r], ...more });
const block = (z: number, more = {}) => ({ x: 0, y: 0, z, width: 60, height: 8, depth: 8, shape: 'box', ...more });
const none: PickedLook = { style: null, tall: null, walk: null };
const form = (r: BridgeRow, picked: Partial<PickedLook> = {}, more: Partial<Map> = {}) => lookForm(r, site(r, more)!, { ...none, ...picked });

describe('what is around a bridge', () => {
  it('is none for one that bends', () => {
    expect(site(row(1, [{ x: -30, z: 0 }, { x: 0, z: 6 }, { x: 30, z: 0 }]))).toBeNull();
    // A hand's straight line wavers a little.
    expect(site(byHand())).toMatchObject({ length: 60, wet: true, walk: true });
  });

  it('is what the generator goes by', () => {
    const planned = bridgeSite({ ...made(), points: [{ x: -30, z: 0, eased: true }, { x: 30, z: 0 }] } as Parameters<typeof bridgeSite>[0],
      { streets: [], buildings: [], water: [river], raised: [] }, { sidewalk: 1.5, near: 45, give: 12 });
    for (const style of ['needle', 'gates', 'arches'] as const) expect(site(made())!.stand({ style })).toEqual(planned.stand({ style }));
  });

  it('is a highway if that is up in the air at both ends, and an overpass is none, though it has lanes too', () => {
    const lanes: BridgeLook = { ...look, style: 'plain', lanes: 4, walk: false }, up = (eased?: boolean) => row(1, [{ x: -30, z: 0, ...(eased ? { eased } : {}), look: lanes }, { x: 30, z: 0 }], { height: 9, ramp_length: eased ? 24 : 0 });
    expect(site(up())).toMatchObject({ high: true, walk: false });
    expect(site(up(true))).toMatchObject({ high: false, walk: true });
    // It keeps its lanes in any style, on the map as in the form.
    const { columns, look: shown } = form(up(), { style: 'arches' });
    expect(shown).toMatchObject({ style: 'arches', lanes: 4, walk: false });
    expect(bridgePoints({ ...up(), ...columns })[0].look).toEqual(shown);
  });

  it('is its streets, buildings and other raised roads, and not the tokens on it', () => {
    const why = (more: Partial<Map>) => site(made(), more)!.stand({ style: 'gates' }).problem;
    expect(why({})).toBeUndefined();
    expect(why({ roads: [{ x1: -40, z1: 9, x2: 40, z2: 9, width: 6 }] })).toBe('street');
    expect(why({ locations: [block(-11)] })).toBe('building');
    for (const shape of ['rhombus', 'enemy_rhombus', 'friendly_rhombus']) expect(why({ locations: [block(-11, { shape })] })).toBeUndefined();
    // Another one, bent, whose second stretch runs beside this one. Its own path is never in its way.
    expect(why({ overpasses: [made(), row(2, [{ x: -40, z: 60 }, { x: -40, z: 9 }, { x: 40, z: 9 }])] })).toBe('raised');
    expect(why({ overpasses: [made(), row(2, [{ x: -40, z: 60 }, { x: 40, z: 60 }])] })).toBeUndefined();
  });

  it('goes by its own two inclines, or the one it has for both', () => {
    // Under the deck near one end, where it is high enough only with a short incline there.
    const under = (more: Partial<BridgeRow>) => site(made(more), { locations: [block(4.5, { x: 22, width: 2, depth: 2, height: 1.4 })] })!.walk;
    expect(under({ ramp_length: 24 })).toBe(false);
    expect(under({ ramp_length: 24, ramp_length_start: 24, ramp_length_end: 6 })).toBe(true);
    expect(under({ ramp_length: 6 })).toBe(true);
    expect(under({ ramp_length: 6, ramp_length_start: 6, ramp_length_end: 24 })).toBe(false);
  });
});

describe('what the form shows', () => {
  it('is the look of the generator with nothing picked', () => {
    const f = form(made());
    expect(f.look).toEqual(look);
    expect(f).toMatchObject({ walk: true, autoWalk: true, columns: { style: null, tower_height: null, has_sidewalk: null, stands: null } });
    expect(f.tall).toBe(25);
    expect(f.range).toEqual([LEAST.needle, 63]);
    expect(f.problem).toBeUndefined();
  });

  it('is nothing for an older bridge until it has a style', () => {
    expect(form(byHand())).toEqual({ columns: { style: null, tower_height: null, has_sidewalk: null, stands: null }, tall: 0, range: [0, 0], walk: false, autoWalk: false });
    expect(form(byHand(), { style: 'arches' }).look).toMatchObject({ style: 'arches', walk: true });
  });

  it('is what the map draws once it is saved', () => {
    for (const r of [made(), byHand()]) for (const style of Object.keys(LEAST) as BridgeStyle[]) for (const picked of [{ style }, { style, tall: 33, walk: false }]) {
      const { columns, look: shown } = form(r, picked);
      expect(bridgePoints({ ...r, ...columns })[0].look).toEqual(shown);
    }
  });

  it('keeps the place a style was given, whatever is built around it later', () => {
    const { columns } = form(made(), { style: 'cable' }), saved = made(columns), tower = { locations: [block(30, { width: 8, height: 200 })] };
    expect(JSON.parse(columns.stands!)).toEqual({ sky: 0, banks: expect.any(Array), walk: true });
    expect(form(saved, pickedLook(saved), tower).columns.stands).toBe(columns.stands);
    // Another style is given its own, by what is there now.
    expect(JSON.parse(form(saved, { style: 'gates' }, tower).columns.stands!).sky).toBe(200);
    // Saved by something that left the place out, it gets one.
    expect(form(made({ style: 'cable' }), { style: 'cable' }).columns.stands).toBe(columns.stands);
  });

  it('goes no lower than traffic needs and no higher than the server takes', () => {
    expect(form(made(), { tall: 40 })).toMatchObject({ tall: 40, range: [9, 63] });
    expect(form(made(), { style: 'gates' }).range).toEqual([5, 40]);
    expect(form(made(), { style: 'needle' }, { locations: [block(30, { width: 8, height: 900 })] }).range).toEqual([9, 92]);
    const long = row(1, [{ x: -90, z: 0, eased: true, look: { ...look, sky: 900, banks: [4, 176] } }, { x: 90, z: 0 }]);
    expect(form(long).range).toEqual([9, 120]);
  });

  it('says whether the sidewalk goes over, and whether it would by itself', () => {
    expect(form(made(), { walk: false })).toMatchObject({ walk: false, autoWalk: true });
    const narrow = { locations: [block(8.4)] };
    expect(form(byHand(), { style: 'plain' }, narrow)).toMatchObject({ walk: false, autoWalk: false, problem: undefined });
    expect(form(byHand(), { style: 'plain', walk: true }, narrow)).toMatchObject({ walk: true, autoWalk: false, problem: 'building' });
  });

  it('looks for room where it stands and as high as it is, not as it would be built now', () => {
    // A needle's legs reach farther out the lower it is, and with this low block it would be a low one.
    const beside = { locations: [block(11.6)] };
    expect(form(made(), {}, beside)).toMatchObject({ tall: 25, problem: undefined });
    expect(form(made(), { tall: 9 }, beside).problem).toBe('building');
    // A block grown over one of its gates, which would stand farther out now.
    const saved = made(form(made(), { style: 'gates' }).columns), grown = { locations: [block(0, { x: -26, width: 3, depth: 20 })] };
    expect(form(saved, pickedLook(saved), grown).problem).toBe('building');
  });

  it('says what is in the way, in words', () => {
    expect(form(made(), { style: 'gates' }, { locations: [block(-11)] }).problem).toBe('building');
    expect((['street', 'building', 'raised', 'short'] as const).map((p) => whyNot('gates', p))).toEqual([
      'NEON GATES: A STREET IS IN THE WAY', 'NEON GATES: A BUILDING IS IN THE WAY', 'NEON GATES: ANOTHER RAISED ROAD IS IN THE WAY', 'NEON GATES: THE BRIDGE IS TOO SHORT']);
  });
});

describe('what is saved', () => {
  it('starts as what the bridge has', () => {
    expect(pickedLook(made())).toEqual(none);
    expect(pickedLook(made({ style: 'arches', tower_height: 30, has_sidewalk: 0 }))).toEqual({ style: 'arches', tall: 30, walk: false });
    expect(pickedLook(made({ has_sidewalk: 1 })).walk).toBe(true);
  });

  it('is only what was changed, and a style takes its place along', () => {
    const changes = (r: BridgeRow, picked: PickedLook) => lookChanges(r, picked, lookForm(r, site(r)!, picked));
    expect(changes(made(), none)).toEqual({});
    expect(changes(made(), { ...none, tall: 30 })).toEqual({ tower_height: 30 });
    expect(changes(made(), { ...none, walk: false })).toEqual({ has_sidewalk: false });
    expect(changes(made(), { ...none, style: 'arches' })).toEqual({ style: 'arches', stands: { sky: 0, banks: expect.any(Array), walk: true } });
    const saved = made({ ...form(made(), { style: 'arches', tall: 20, walk: false }).columns });
    expect(changes(saved, pickedLook(saved))).toEqual({});
    expect(changes(saved, none)).toEqual({ style: null, stands: null, tower_height: null, has_sidewalk: null });
  });
});
