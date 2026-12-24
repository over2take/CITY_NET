import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';

const drawn = vi.hoisted(() => ({ mesh: { material: { depthWrite: true } }, props: {} as Record<string, unknown> }));
vi.mock('@react-three/drei', () => ({
  Grid: React.forwardRef((props: Record<string, unknown>, ref: React.Ref<unknown>) => {
    drawn.props = props;
    React.useImperativeHandle(ref, () => drawn.mesh);
    return null;
  }),
}));
import { GroundGrid } from '../GroundGrid';
import { GRID_NAME } from '../../hooks/useMapExport';

describe('GroundGrid', () => {
  it('is drawn before the water and the streets, and never hides them', () => {
    render(<GroundGrid sectionColor="#111111" cellColor="#222222" />);
    expect(drawn.props.renderOrder).toBeLessThan(0);
    expect(drawn.mesh.material.depthWrite).toBe(false);
  });

  it('keeps the theme colors, and the name the map export looks for', () => {
    render(<GroundGrid sectionColor="#111111" cellColor="#222222" />);
    expect(drawn.props).toMatchObject({ name: GRID_NAME, sectionColor: '#111111', cellColor: '#222222' });
  });
});
