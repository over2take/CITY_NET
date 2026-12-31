import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { makeView, type View } from '../../test/cameraView';
import { fiber } from '../../test/fakeFiber';

vi.mock('@react-three/fiber', () => import('../../test/fakeFiber'));

import { DistrictInteractions } from '../MapElements';

type Props = React.ComponentProps<typeof DistrictInteractions>;
let view: View;
const page = (more: Partial<Props>) => <DistrictInteractions {...{ view: 'draw_roads', roadTrail: [], setRoadTrail: vi.fn(), rhombusState: { active: false }, ...more } as Props} />;
const middle = () => view.seen([40, 0, -70]).map(v => Math.round(v) + 0);

afterEach(cleanup);

describe('the view in DRAW_ROADS', () => {
  it('starts over the middle of the map, and stays where it is from one layer to the other', () => {
    view = fiber.current = makeView();
    const { rerender } = render(page({ roadLayerMode: 'road' }));
    view.run(.5);
    expect(view.camera.position.toArray().map(v => Math.round(v) + 0)).toEqual([0, 100, 0]);
    view.controls.setLookAt(40, 160, -69.9, 40, 0, -70, false);
    view.run(.5);
    expect(middle()).toEqual([0, 0]);
    rerender(page({ roadLayerMode: 'overpass' }));
    view.run(.5);
    expect(view.camera.position.toArray().map(Math.round)).toEqual([40, 160, -70]);
    // Tilted to see how high it is, then straight down again on what was in the middle.
    view.controls.rotatePolarTo(1, false);
    view.run(.5);
    expect(view.camera.position.y).toBeLessThan(100);
    rerender(page({ roadLayerMode: 'road' }));
    view.run(.5);
    expect(middle()).toEqual([0, 0]);
    expect(view.camera.position.y).toBeCloseTo(160, 0);
    // Looking at something up in the air: what is behind it on the ground is in the middle.
    rerender(page({ roadLayerMode: 'overpass' }));
    view.controls.setLookAt(40, 100, -20, 40, 50, -45, false);
    view.run(.5);
    expect(middle()).toEqual([0, 0]);
    rerender(page({ roadLayerMode: 'road' }));
    view.run(.5);
    expect(middle()).toEqual([0, 0]);
  });

  it('starts over the middle again the next time it is opened', () => {
    view = fiber.current = makeView();
    const { rerender } = render(page({ roadLayerMode: 'road' }));
    view.controls.setLookAt(40, 160, -69.9, 40, 0, -70, false);
    view.run(.5);
    rerender(page({ view: 'list', roadLayerMode: 'road' }));
    rerender(page({ roadLayerMode: 'road' }));
    view.run(.5);
    expect(view.camera.position.toArray().map(Math.round)).toEqual([0, 100, 0]);
  });
});
