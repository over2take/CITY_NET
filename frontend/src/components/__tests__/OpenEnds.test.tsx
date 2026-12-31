import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { drawnOverpasses } from '../../utils/drawnOverpass';
import type { OverpassRow } from '../../utils/overpassHelpers';
import { OpenEnds } from '../OpenEnds';

vi.mock('@react-three/drei', () => ({ Html: ({ position, children }: { position: number[]; children: React.ReactNode }) => <div data-testid="at" data-at={position.map(Math.round).join()}>{children}</div> }));

const settings = { height: 8, width: 9, ramp: 0, kind: 'HIGHWAY' as const }, line = (from: number, to: number) => [{ x: from, z: 0 }, { x: to, z: 0 }];
const there = { ...drawnOverpasses([line(-200, 0)], settings, { roads: [], overpasses: [] }).rows[0], id: 7 } as OverpassRow;
const dots = () => screen.queryAllByTestId('at').map(e => e.dataset.at);

describe('OpenEnds', () => {
  it('is a dot up at each end a highway can go on from, and at the ends of the longer one while that is drawn', () => {
    const { rerender } = render(<OpenEnds overpasses={[there]} drawn={null} roads={[]} />);
    expect(dots()).toEqual(['-200,9,0', '0,9,0']);
    expect(screen.getAllByRole('img', { name: 'A HIGHWAY CAN GO ON FROM HERE' })).toHaveLength(2);
    rerender(<OpenEnds overpasses={[there]} drawn={drawnOverpasses([line(0, 150)], settings, { roads: [], overpasses: [there] })} roads={[]} />);
    expect(dots()).toEqual(['-200,9,0', '150,9,0']);
    rerender(<OpenEnds overpasses={[]} drawn={null} roads={[]} />);
    expect(dots()).toEqual([]);
  });
});
