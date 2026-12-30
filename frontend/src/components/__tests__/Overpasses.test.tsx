import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';

vi.mock('@react-three/fiber', () => ({ useFrame: vi.fn() }));
const { deck, line, towers, structure, clicks } = vi.hoisted(() => ({ deck: vi.fn(), line: vi.fn(), towers: vi.fn(), structure: vi.fn(), clicks: vi.fn() }));
vi.mock('../../utils/overpassStructure', async load => {
  const real = await load<typeof import('../../utils/overpassStructure')>();
  return { ...real, overpassStructure: structure.mockImplementation(real.overpassStructure) };
});
vi.mock('../../hooks/useBuildingClick', async load => {
  const real = await load<typeof import('../../hooks/useBuildingClick')>();
  return { useBuildingClick: clicks.mockImplementation(real.useBuildingClick) };
});
vi.mock('../../utils/continuousDeck', async load => {
  const real = await load<typeof import('../../utils/continuousDeck')>();
  return { ...real, continuousDeck: deck.mockImplementation(real.continuousDeck), deckLine: line.mockImplementation(real.deckLine) };
});
vi.mock('../../utils/bridgeTowers', async load => {
  const real = await load<typeof import('../../utils/bridgeTowers')>();
  return { ...real, bridgeTowers: towers.mockImplementation(real.bridgeTowers) };
});
import { ThemeContext, THEMES } from '../../theme/themes';
import { mapBridges, type BridgeRow } from '../../utils/bridges';
import { OverpassPreview, Overpasses } from '../Overpasses';
import { Vector3 } from 'three';
import { drawnOverpasses } from '../../utils/drawnOverpass';
import type { OverpassRow } from '../../utils/overpassHelpers';

const look = { style: 'needle', sky: 80, banks: [3, 57], walk: true };
const row = (id: number, more: object = {}, z = 0) => ({ id, points: JSON.stringify([{ x: 0, z, ...more }, { x: 60, z }]),
  height: 3, width: 6, ramp_length: 24, ramp_length_start: 24, ramp_length_end: 24, pillar_spacing: 16 });
const drawn = (overpasses: ReturnType<typeof row>[], sidewalks?: boolean) => {
  deck.mockClear(); towers.mockClear();
  const { container } = render(<Overpasses overpasses={overpasses} roads={[]} sidewalks={sidewalks} />);
  return { bridges: container.querySelectorAll('group[name="bridge"]').length, tiles: container.querySelectorAll('instancedmesh').length };
};

describe('Overpasses', () => {
  it('draws a bridge as it always was unless it has a City Gen 2.0 look', () => {
    // Drawn by hand or by an older layout, then one made by 2.0 before its bridges had looks.
    expect(drawn([row(1)])).toEqual({ bridges: 0, tiles: 3 });
    expect(drawn([row(1, { eased: true })])).toEqual({ bridges: 0, tiles: 3 });
    expect(deck).not.toHaveBeenCalled();
    expect(drawn([row(1, { eased: true, look })])).toEqual({ bridges: 1, tiles: 0 });
    expect(drawn([])).toEqual({ bridges: 0, tiles: 0 });
  });

  it('draws both kinds on one map', () => {
    expect(drawn([row(1), row(2, { eased: true, look }, 40), row(3, { eased: true, look }, 80)])).toEqual({ bridges: 2, tiles: 3 });
  });

  it('draws one with lanes or without as a model around a bend, on legs and under lamps', () => {
    const around = (id: number, more: object, far = 0) => ({ ...row(id, {}, 0), width: 9, height: 8, points: JSON.stringify([{ x: far, z: 0, eased: true, look: { style: 'plain', sky: 0, banks: [0, 170], walk: false, ...more } }, { x: far + 80, z: 0 }, { x: far + 110, z: 30 }, { x: far + 110, z: 90 }]) });
    structure.mockClear();
    expect(drawn([around(1, { lanes: 4 }), around(2, {}, 400)])).toEqual({ bridges: 2, tiles: 0 });
    const [{ legs, lamps, path }] = structure.mock.calls[0];
    expect([legs.at.length > 3, lamps.length > 1, path.length > 50]).toEqual([true, true, true]);
    expect(towers).toHaveBeenCalledTimes(1);
  });

  it('leaves a bridge with towers that is bent by more points to the older drawing', () => {
    const bent = { ...row(1), points: JSON.stringify([{ x: 0, z: 0, eased: true, look }, { x: 30, z: 10 }, { x: 60, z: 0 }]) };
    expect(drawn([bent])).toEqual({ bridges: 0, tiles: 3 });
  });

  it('draws one from before looks as a model once it is given a style, with its own inclines', () => {
    const stands = JSON.stringify({ sky: 0, banks: [6, 54], walk: true }), byHand = { ...row(1), points: JSON.stringify([{ x: 0, z: 0 }, { x: 25, z: .3 }, { x: 60, z: 0 }]) };
    expect(drawn([byHand])).toEqual({ bridges: 0, tiles: 3 });
    expect(drawn([{ ...byHand, style: 'arches', stands, tower_height: 17, has_sidewalk: 0 } as typeof byHand])).toEqual({ bridges: 1, tiles: 0 });
    const [{ look: shown, path }] = towers.mock.calls[0];
    expect(shown).toEqual({ style: 'arches', sky: 0, banks: [6, 54], walk: false, tall: 17 });
    // Halfway up a straight incline it is half as high.
    const half = path.reduce((a: { x: number }, b: { x: number }) => (Math.abs(b.x - 12) < Math.abs(a.x - 12) ? b : a));
    expect(half.y).toBeCloseTo(3 * half.x / 24, 1);
  });

  it('puts the deck under the traffic, with the look it was saved with', () => {
    drawn([row(1, { eased: true, look })]);
    const [path, width, walks] = deck.mock.calls[0];
    expect([path[0], path[path.length - 1]]).toEqual([{ x: 0, y: expect.closeTo(-.2), z: 0 }, { x: 60, y: expect.closeTo(-.2), z: 0 }]);
    expect([width, walks]).toEqual([6, true]);
    expect(towers.mock.calls[0][0]).toMatchObject({ width: 6, look, path });
    // The pillars that hold up the rest of the deck come along.
    expect(towers.mock.calls[0][0].pillars.length).toBeGreaterThan(0);
  });

  it('draws an overpass with lanes as what it is: walls, legs beside the street under it, and lamps', () => {
    const over = (id: number, z: number, more = {}) => ({ ...row(id, { eased: true, look: { ...look, style: 'plain', lanes: 4 } }, z), height: 6, ...more });
    const show = (rows: ReturnType<typeof over>[], sidewalks?: boolean) => {
      deck.mockClear(); line.mockClear(); towers.mockClear(); structure.mockClear();
      const roads = [{ x1: 30, z1: -20, x2: 30, z2: 20, width: 5 }];
      const { container } = render(<Overpasses overpasses={rows} roads={roads} sidewalks={sidewalks} />);
      expect(container.querySelectorAll('group[name="bridge"]')).toHaveLength(rows.length);
      return structure.mock.calls.map(([parts]) => parts);
    };
    const [{ legs, lamps, look: shown }] = show([over(1, 0)]);
    expect(towers).not.toHaveBeenCalled();
    expect([deck.mock.calls[0][5], line.mock.calls[0][2]]).toEqual([4, 4]);
    // Half of the street, its sidewalk and a leg, from the middle at 30.
    expect(legs.at).toEqual([25, 35].map(n => expect.closeTo(n, 0)));
    expect(lamps).toEqual([expect.closeTo(30)]);
    expect(shown).toMatchObject({ style: 'plain', walk: true });
    expect(show([over(1, 0)], false)[0].look.walk).toBe(false);
    // Another road above it leaves no room for its lamps, and that one keeps its own.
    const [low, high] = show([over(1, 0), over(2, 1, { height: 14 })]);
    expect([low.lamps, high.lamps]).toEqual([[], [expect.closeTo(30)]]);
    // One further down would be under its legs.
    expect([low.legs.at.length, high.legs.at]).toEqual([2, []]);
  });

  it('draws a highway that crosses water in one go, with the towers of its bridge', () => {
    const piece = (id: number, from: number, to: number, style = 'plain') => ({ ...row(id), height: 9, width: 14.8, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0,
      points: JSON.stringify([{ x: from, z: 0, look: { style, sky: 0, banks: [4, to - from - 4], walk: false, lanes: 4 } }, { x: to, z: 0 }]) });
    towers.mockClear(); structure.mockClear();
    render(<Overpasses overpasses={[piece(1, 0, 90), piece(2, 90, 150, 'cable'), piece(3, 150, 300)]} roads={[]} />);
    expect(towers).not.toHaveBeenCalled();
    const parts = structure.mock.calls.map(([p]) => p);
    expect(parts.map(p => p.joined)).toEqual([[false, true], [true, true], [true, false]]);
    expect(parts.map(p => p.look.style)).toEqual(['plain', 'cable', 'plain']);
  });

  it('draws a ramp as a part of the highway it leaves', () => {
    const lanes = (n: number) => ({ look: { style: 'plain', sky: 0, banks: [0, 75], walk: false, lanes: n } });
    const highway = { ...row(1), height: 9, width: 14.8, ramp_length: 0, ramp_length_start: 0, ramp_length_end: 0, points: JSON.stringify([{ x: -200, z: 0, ...lanes(4) }, { x: 200, z: 0 }]) };
    const ramp = { ...row(2), height: 9, width: 4.4, ramp_length: 75, ramp_length_start: 0, ramp_length_end: 75, points: JSON.stringify([{ x: -.616, z: 9.512, eased: true, ...lanes(1) }, { x: 71.384, z: 30.512 }]) };
    const show = (...rows: (typeof ramp)[]) => {
      deck.mockClear(); line.mockClear(); structure.mockClear();
      render(<Overpasses overpasses={rows} roads={[]} />);
      return structure.mock.calls.map(([parts], i) => ({ ...parts, deck: deck.mock.calls[i][6] }));
    };
    const [high, own] = show(highway, ramp), open = [{ from: expect.closeTo(170), to: expect.closeTo(200), side: 1 }];
    expect([high.open, high.deck.open, high.join, high.joined]).toEqual([open, open, undefined, [false, false]]);
    expect(own).toMatchObject({ open: [], join: { off: true }, joined: [true, false], lamps: [], legs: { side: 0 } });
    expect(own.deck.join).toBe(own.join);
    expect(high.lamps.length).toBeGreaterThan(3);
    // One lane has no line down its middle.
    expect(line.mock.calls.map(call => call[2])).toEqual([4]);
    // Without its road it is closed there, and the road is whole without it.
    expect(show(ramp)[0]).toMatchObject({ open: [], join: undefined, joined: [false, false] });
    expect(show(highway)[0].open).toEqual([]);
  });

  it('has no sidewalk where the map shows none, or the bridge has none', () => {
    const walks = (own: boolean, shown?: boolean) => {
      drawn([row(1, { eased: true, look: { ...look, walk: own } })], shown);
      return [deck.mock.calls[0][2], towers.mock.calls[0][0].look.walk];
    };
    expect(walks(true)).toEqual([true, true]);
    expect(walks(true, false)).toEqual([false, false]);
    expect(walks(false, true)).toEqual([false, false]);
  });

  it('has seams between the slabs only where it has a sidewalk', () => {
    const lines = (walk: boolean) => render(<Overpasses overpasses={[row(1, { eased: true, look: { ...look, walk } })]} roads={[]} />)
      .container.querySelectorAll('linesegments').length;
    expect([lines(true), lines(false)]).toEqual([2, 1]);
  });

  it.each(Object.values(THEMES))('takes its colors from the $id theme', theme => {
    deck.mockClear(); towers.mockClear();
    const { container } = render(<ThemeContext.Provider value={theme}>
      <Overpasses overpasses={[row(1, { eased: true, look })]} roads={[]} />
    </ThemeContext.Provider>);
    expect(deck.mock.calls[0][3]).toBe(theme);
    expect(towers.mock.calls[0][1]).toBe(theme);
    const colors = [...container.querySelectorAll('meshbasicmaterial, linebasicmaterial')].map(m => m.getAttribute('color')).filter(Boolean);
    expect(colors).toEqual([theme.background, theme.primary, theme.highlight]);
  });
});

describe('a bridge as something to pick', () => {
  const river = { points: [{ x: 20, z: -900 }, { x: 40, z: -900 }, { x: 40, z: 900 }, { x: 20, z: 900 }] };
  const water = [{ ...river, points_json: JSON.stringify(river.points) }];
  const theme = THEMES.crimson;
  type Show = { selectedId?: number; onSelect?: (id: number) => void; isDragging?: boolean; over?: unknown[] };
  const show = (rows: BridgeRow[], { over = water, ...more }: Show = {}) => {
    deck.mockClear(); towers.mockClear(); clicks.mockClear();
    return render(<ThemeContext.Provider value={theme}><Overpasses overpasses={rows} roads={[]} bridges={mapBridges(rows, over)} {...more} /></ThemeContext.Provider>).container;
  };
  const generated = (id: number, more: Partial<BridgeRow> = {}) => ({ ...row(id, { eased: true, look }, id * 40), ...more });
  const drawnByHand = (id: number, more: Partial<BridgeRow> = {}) => ({ ...row(id, {}, id * 40), ...more });
  const colorsOf = (box: Element, what: string) => [...box.querySelectorAll(what)].map(m => m.getAttribute('color'));

  it('has the purple of a named building on its edges and towers, and its road stays as it was', () => {
    const box = show([generated(1, { name: 'Span' })]);
    expect([deck.mock.calls[0][4], towers.mock.calls[0][2]]).toEqual(['#8800ff', '#8800ff']);
    expect(colorsOf(box, 'linebasicmaterial').filter(Boolean)).toEqual(['#8800ff']);
    expect(colorsOf(box, 'meshbasicmaterial').filter(Boolean)).toEqual([theme.background, theme.highlight]);
  });

  it.each([[{ isDanger: 1, name: 'Span' }, theme.danger], [{ isFavorite: 1, name: 'Span' }, theme.friendly], [{ photo_url: '/a.png' }, undefined], [{}, undefined]])('%o is marked %s', (more, color) => {
    show([generated(1, more)]);
    expect([deck.mock.calls[0][4], towers.mock.calls[0][2]]).toEqual([color, color]);
    const box = show([drawnByHand(1, more)]);
    expect(colorsOf(box, 'group[name="bridge-marks"] linebasicmaterial')).toEqual(color ? [color] : []);
  });

  it('glows whole when it is picked, in the color of its edges, and only that one', () => {
    const rows = [generated(1), generated(2, { name: 'Span' }), drawnByHand(3), drawnByHand(4, { isDanger: 1 })];
    const glow = (selectedId?: number) => colorsOf(show(rows, { selectedId }), 'mesh[name="bridge-glow"] meshbasicmaterial');
    expect(glow()).toEqual([]);
    // Its deck and what stands on it, or an older one as a single shape.
    expect(glow(1)).toEqual([theme.primary, theme.primary]);
    expect(glow(2)).toEqual(['#8800ff', '#8800ff']);
    expect(glow(3)).toEqual([theme.primary]);
    expect(glow(4)).toEqual([theme.danger]);
    // Nobody said anything about it, so it has the glow and no lines.
    expect(show([drawnByHand(3)], { selectedId: 3 }).querySelectorAll('group[name="bridge-marks"] linesegments')).toHaveLength(0);
  });

  it('is picked by a click on it, and an overpass is not', () => {
    const onSelect = vi.fn(), click = (box: Element) => { const it = box.querySelector('group[name="bridge"]')!; fireEvent.pointerDown(it); fireEvent.pointerUp(it); };
    click(show([generated(7)], { onSelect }));
    expect(onSelect.mock.calls).toEqual([[7]]);
    // While the map is dragged, over dry land, and while a click on the map is for something else.
    click(show([generated(7)], { onSelect, isDragging: true }));
    click(show([generated(7)], { onSelect, over: [] }));
    click(show([generated(7)]));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('knows which older bridge a tile or a pillar is part of, and which are only an overpass', () => {
    const onSelect = vi.fn(), overpass = { ...row(1, {}, 0), points: JSON.stringify([{ x: 60, z: 0 }, { x: 120, z: 0 }]) };
    show([drawnByHand(5), overpass, drawnByHand(8)], { onSelect });
    // The tiles' and the pillars', in that order.
    const counts = clicks.mock.calls.slice(0, 2).map(([, target, select]) => {
      const owners = Array.from({ length: 200 }, (_, i) => target(i)?.id);
      expect([...new Set(owners)]).toEqual([5, undefined, 8]);
      expect(target(undefined)).toBeUndefined();
      select(target(owners.indexOf(8)));
      expect(onSelect).toHaveBeenLastCalledWith(8);
      return owners.filter(Boolean).length;
    });
    // Far fewer pillars than tiles, so neither goes by the other's.
    expect(counts[1]).toBeLessThan(counts[0] / 2);
  });

  it('colors each pillar of an older one by its marks, and finds roads built later under the pointer', () => {
    const mesh = { setMatrixAt: vi.fn(), setColorAt: vi.fn(), computeBoundingSphere: vi.fn(), instanceMatrix: {}, instanceColor: { needsUpdate: false } };
    const had = Object.keys(mesh).filter(k => k in HTMLElement.prototype);
    expect(had).toEqual([]);
    Object.assign(HTMLElement.prototype, mesh);
    try {
      const pillars = (rows: BridgeRow[]) => { mesh.setColorAt.mockClear(); show(rows); return new Set(mesh.setColorAt.mock.calls.map(([, c]) => `#${c.getHexString()}`)); };
      expect(pillars([drawnByHand(1), drawnByHand(2, { name: 'Span' })])).toEqual(new Set([theme.border, '#8800ff']));
      expect(mesh.instanceColor.needsUpdate).toBe(true);
      expect(pillars([drawnByHand(1)])).toEqual(new Set([theme.border]));
      const rows = [drawnByHand(1)], view = render(<Overpasses overpasses={rows} roads={[]} />);
      mesh.computeBoundingSphere.mockClear();
      view.rerender(<Overpasses overpasses={[...rows, drawnByHand(2)]} roads={[]} />);
      // The road's and the pillars'.
      expect(mesh.computeBoundingSphere).toHaveBeenCalledTimes(2);
    } finally { for (const k of Object.keys(mesh)) delete (HTMLElement.prototype as unknown as Record<string, unknown>)[k]; }
  });
});

describe('an overpass while it is drawn', () => {
  const trail = [[0, 0], [80, 0], [80, 80]].map(([x, z]) => new Vector3(x, 0, z));
  const shown = ({ look = '2.0', lines = [trail], split, overpasses = [] }: { look?: string; lines?: Vector3[][]; split?: [number, number]; overpasses?: OverpassRow[] } = {}) => {
    structure.mockClear(); deck.mockClear();
    const roads = look === 'LEGACY' ? null : drawnOverpasses(lines, { height: 8, width: 9, ramp: 50, split }, { roads: [], overpasses });
    const { container } = render(<OverpassPreview drawn={roads} overpasses={overpasses} trail={lines} height={8} width={9} rampLength={50} roads={[]} />);
    return { models: container.querySelectorAll('group[name="bridge"]').length, ghost: container.querySelectorAll('boxgeometry').length };
  };
  it('is the very road that will be built in 2.0, with its bend, height and slopes', () => {
    expect(shown({ look: '2.0' })).toEqual({ models: 1, ghost: 0 });
    const [path] = deck.mock.calls[0];
    expect(Math.max(...path.map((p: Vector3) => p.y))).toBeCloseTo(8, 1);
    shown({ look: '2.0', split: [0, 50] });
    expect(deck.mock.calls[0][0][0].y).toBeCloseTo(8, 1);
  });
  it('is drawn with those it joins, open where they meet, and no others', () => {
    const save = (line: [number, number][], id: number) => ({ ...drawnOverpasses([line.map(([x, z]) => ({ x, z }))], { height: 8, width: 9, ramp: 50 }, { roads: [], overpasses: [] }).rows[0], id }) as OverpassRow;
    const other = save([[-80, 80], [240, 80]], 5), far = save([[-80, 300], [240, 300]], 6);
    expect(shown({ overpasses: [other, far] }).models).toBe(2);
    const [old, mine] = structure.mock.calls.map(([part]) => part);
    expect(old.open!.map(o => o.side).sort()).toEqual([-1, 0]);
    expect([mine.mouths!.length, mine.joined, mine.path[mine.path.length - 1].y]).toEqual([1, [false, true], expect.closeTo(8, 1)]);
    expect(mine.path[mine.path.length - 1].z).toBeLessThan(76);
    // Meanwhile the map leaves those out.
    const { container } = render(<Overpasses overpasses={[other, far]} roads={[]} hidden={[5]} />);
    expect(container.querySelectorAll('group[name="bridge"]')).toHaveLength(1);
  });
  it('is a ghost in LEGACY, and nothing before there is a line', () => {
    expect(shown({ look: 'LEGACY' }).models).toBe(0);
    expect(shown({ look: 'LEGACY' }).ghost).toBeGreaterThan(10);
    expect(shown({ look: '2.0', lines: [] })).toEqual({ models: 0, ghost: 0 });
  });
});

describe('two overpasses that cross at the same height', () => {
  const pair = (width = 9) => {
    const lines = [[[-150, 0], [150, 0]], [[0, -150], [0, 150]]].map(l => l.map(([x, z]) => ({ x, z })));
    return drawnOverpasses(lines, { height: 8, width, ramp: 50 }, { roads: [], overpasses: [] }).rows.map((r, i) => ({ ...r, id: i + 1 })) as OverpassRow[];
  };
  it('are drawn as one that goes through and one in two parts, each with its own legs and lamps', () => {
    structure.mockClear();
    const { container } = render(<Overpasses overpasses={pair()} roads={[]} />), parts = structure.mock.calls.map(([part]) => part);
    expect(container.querySelectorAll('group[name="bridge"]')).toHaveLength(3);
    expect(parts.map(p => p.mouths!.length)).toEqual([0, 1, 1]);
    expect(parts.map(p => p.joined)).toEqual([[false, false], [false, true], [true, false]]);
    for (const { path, legs, lamps } of parts.slice(1)) {
      const long = path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - path[i].x, p.z - path[i].z), 0);
      expect(legs.at.length).toBeGreaterThan(2);
      for (const s of [...legs.at, ...lamps]) expect(s > 0 && s < long).toBe(true);
    }
  });
  it('that are too narrow for walls stand on their own pillars, none twice', () => {
    towers.mockClear();
    render(<Overpasses overpasses={pair(3)} roads={[]} />);
    const all = towers.mock.calls.slice(1).flatMap(([part]) => part.pillars.map(p => `${p.x} ${p.z}`));
    expect(all.length).toBeGreaterThan(4);
    expect(new Set(all).size).toBe(all.length);
  });
});
