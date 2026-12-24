import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';

vi.mock('@react-three/fiber', () => ({ useFrame: vi.fn() }));
const { deck, towers } = vi.hoisted(() => ({ deck: vi.fn(), towers: vi.fn() }));
vi.mock('../../utils/continuousDeck', async load => {
  const real = await load<typeof import('../../utils/continuousDeck')>();
  return { ...real, continuousDeck: deck.mockImplementation(real.continuousDeck) };
});
vi.mock('../../utils/bridgeTowers', async load => {
  const real = await load<typeof import('../../utils/bridgeTowers')>();
  return { ...real, bridgeTowers: towers.mockImplementation(real.bridgeTowers) };
});
import { ThemeContext, THEMES } from '../../theme/themes';
import { Overpasses } from '../Overpasses';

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

  it('leaves a bridge bent by more points to the older drawing', () => {
    const bent = { ...row(1), points: JSON.stringify([{ x: 0, z: 0, eased: true, look }, { x: 30, z: 10 }, { x: 60, z: 0 }]) };
    expect(drawn([bent])).toEqual({ bridges: 0, tiles: 3 });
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
