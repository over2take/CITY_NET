import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';

vi.mock('@react-three/fiber', () => ({ useFrame: vi.fn(), useThree: () => ({}) }));
const grid = vi.hoisted(() => ({ order: 0 }));
vi.mock('@react-three/drei', () => ({
  Line: () => null,
  Grid: React.forwardRef((props: { renderOrder: number }) => { grid.order = props.renderOrder; return null; }),
}));
import { GroundGrid } from '../GroundGrid';
import { Roads, WaterBodies } from '../MapElements';
import { Overpasses } from '../Overpasses';
import { Sidewalks } from '../Sidewalks';
import { DRAW_ORDER } from '../../utils/drawOrder';
import { mapStreets } from '../../utils/joinedStreets';

const road = (joined: number) => ({ id: 1, x1: -60, z1: 0, x2: 60, z2: 0, width: 6, color: '#00ff00', joined });
const bridge = { id: 1, points: '[{"x":-30,"z":0},{"x":30,"z":0}]', height: 6, width: 6, ramp_length: 10, pillar_spacing: 12 };
const smooth = { ...bridge, points: '[{"x":-30,"z":0,"eased":true,"look":{"style":"cable","sky":60,"banks":[3,57],"walk":true}},{"x":30,"z":0}]' };
/** The order of each solid surface drawn, without the glowing lines on top. They hide nothing. */
const orders = (ui: React.ReactElement) => [...render(ui).container.querySelectorAll('mesh, instancedmesh')]
  .filter(mesh => !mesh.querySelector('[blending]')).map(mesh => Number(mesh.getAttribute('renderorder') ?? 0));

describe('the order the ground is drawn in', () => {
  it('is the grid, bridges, streets, then water, however the camera is turned', () => {
    // Equal orders are left to the renderer, which goes by the camera.
    render(<GroundGrid sectionColor="#111111" cellColor="#222222" />);
    const [deck, pillar, ...more] = orders(<Overpasses overpasses={[bridge]} roads={[]} />);
    const water = orders(<WaterBodies waterBodies={[{ id: 1, points_json: '[{"x":-9,"z":-9},{"x":9,"z":-9},{"x":9,"z":9}]' }]} />);
    expect([more, water]).toEqual([[], [0]]);
    for (const joined of [0, 1]) {
      const streets = orders(<Roads streets={mapStreets([road(joined)])} />);
      expect(streets.length).toBeGreaterThan(0);
      const order = [grid.order, deck, pillar, Math.min(...streets)];
      expect(order).toEqual([...new Set(order)].sort((a, b) => a - b));
      expect(Math.max(...streets)).toBeLessThan(water[0]);
    }
  });

  it('gives a City Gen 2.0 bridge the same place in that order', () => {
    const [ground, paint, towers] = orders(<Overpasses overpasses={[smooth]} roads={[]} />);
    expect([ground, paint, towers]).toEqual([DRAW_ORDER.deck, DRAW_ORDER.deck, DRAW_ORDER.pillar]);
  });

  it('draws the sidewalks after the water, as before', () => {
    expect(Math.min(...orders(<Sidewalks streets={mapStreets([road(1)])} />))).toBeGreaterThan(0);
  });
});
