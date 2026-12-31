import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RampShapes, Ring } from '../../hooks/useRampShapes';
import type { Held } from '../../hooks/useStamps';
import type { Entry, Whole } from '../../utils/freeShapes';
import type { Shaped } from '../../utils/rampShapes';
import { RampShapesPanel } from '../RampShapesPanel';

/** RAMPS TO THE STREET in DRAW_ROADS. */

const ring: Ring = { key: 'a', at: { x: 0, y: 8, z: 0 }, kind: 'street', shapes: ['CLOVERLEAF', 'TWO LOOPS', 'DIAMOND'], stands: 'NONE', wants: 'NONE' };
const shaped = (more: Partial<Shaped> = {}): Shaped => ({ rows: [], roads: [], goneRamps: [], goneRoads: [], hits: [], named: 0, cut: 0, meets: [], tried: { ramps: [], reach: [] }, at: { a: { shape: 'DIAMOND', says: 'FOUR RAMPS.', problem: null } }, problem: null, ...more });
const show = (more: Partial<RampShapes> = {}) => {
  const shapes: RampShapes = { rings: [ring], shaped: null, short: null, climbing: false, picked: null, held: null, ghost: null, changed: false, put: 0, choose: vi.fn(), press: vi.fn(), hover: vi.fn(), aim: vi.fn(), place: vi.fn(), turn: vi.fn(), cross: vi.fn(), move: vi.fn(), remove: vi.fn(), takeBack: vi.fn(), letGo: vi.fn(), clear: vi.fn(), ...more };
  const { unmount } = render(<RampShapesPanel shapes={shapes} />);
  return { shapes, unmount, buttons: () => screen.queryAllByRole('button').map(b => b.textContent), pressed: () => screen.queryAllByRole('button', { pressed: true }).map(b => b.textContent), status: () => screen.getByRole('status').textContent };
};
const held = (shape: Held['shape'], more: Partial<Held> = {}): Held => ({ shape, turn: 0, low: 'street', ...more });

describe('RAMPS TO THE STREET', () => {
  it('has every shape with no crossing on the map too, but not AUTO', () => {
    const { buttons } = show({ rings: [] });
    expect(screen.getByText(/^PICK A SHAPE AND CLICK WHERE IT GOES\. IT BRINGS ITS OWN ROADS\./)).toBeInTheDocument();
    expect(buttons()).toEqual(['DIAMOND', 'TWO LOOPS', 'CLOVERLEAF', 'NEAR SIDE', 'TRUMPET']);
  });

  it('turns what is held, and lets a CLOVERLEAF pass over a highway', () => {
    const { shapes, unmount } = show({ rings: [], held: held('DIAMOND', { turn: 30 }) });
    expect(screen.getByText(/^CLICK WHERE THE DIAMOND GOES: ANYWHERE ON THE MAP\./)).toBeInTheDocument();
    fireEvent.change(screen.getByRole('slider', { name: 'TURNED: 30°' }), { target: { value: '15' } });
    expect(shapes.turn).toHaveBeenCalledWith(-15);
    expect(screen.queryByRole('group', { name: 'IT PASSES OVER' })).toBeNull();
    unmount();
    const leaf = show({ rings: [], held: held('CLOVERLEAF', { low: 'highway' }) }), under = within(screen.getByRole('group', { name: 'IT PASSES OVER' }));
    expect(under.getByRole('button', { pressed: true })).toHaveTextContent('A HIGHWAY');
    fireEvent.click(under.getByRole('button', { name: 'A STREET' }));
    expect(leaf.shapes.cross).toHaveBeenCalledWith('street');
    leaf.unmount();
    // On a ring there is nothing to turn.
    const auto = show({ held: held('AUTO') });
    expect(screen.queryByRole('slider')).toBeNull();
    auto.unmount();
    show({ picked: { ...ring, wants: 'CLOVERLEAF' }, shaped: shaped() });
    expect([screen.queryByRole('slider'), screen.queryByRole('group', { name: 'IT PASSES OVER' })]).toEqual([null, null]);
  });

  it('can be any shape where it has roads of its own, put down just now or on the map', () => {
    const put = { shape: 'DIAMOND' as const, at: { x: 0, z: 0 }, turn: 45, low: 'street' as const }, entry: Entry = { id: 1, put }, whole = { ...put, key: 'a', highways: [], ramps: [], roads: [] } as Whole;
    for (const picked of [{ ...ring, wants: 'DIAMOND' as const, entry }, { ...ring, stands: 'DIAMOND' as const, wants: 'DIAMOND' as const, whole }]) {
      const { buttons, pressed, shapes, unmount } = show({ rings: [picked], picked });
      expect([buttons(), pressed()]).toEqual([['DIAMOND', 'TWO LOOPS', 'CLOVERLEAF', 'NEAR SIDE', 'TRUMPET', 'MOVE', 'REMOVE', 'DONE'], ['DIAMOND']]);
      expect([screen.getByText('THIS SHAPE HAS ROADS OF ITS OWN. MOVE AND REMOVE TAKE THEM TOO.'), screen.getByRole('slider', { name: 'TURNED: 45°' })]).toHaveLength(2);
      fireEvent.click(screen.getByRole('button', { name: 'REMOVE' }));
      expect(shapes.remove).toHaveBeenCalled();
      unmount();
    }
  });

  it('has every shape to hold while no ring is picked, and says what to do with it', () => {
    const { shapes, buttons, pressed, unmount } = show();
    expect(buttons()).toEqual(['AUTO', 'DIAMOND', 'TWO LOOPS', 'CLOVERLEAF', 'NEAR SIDE', 'TRUMPET']);
    expect([pressed(), screen.getByText(/^CLICK A RING ON THE MAP/).textContent]).toEqual([[], 'CLICK A RING ON THE MAP, OR PICK A SHAPE AND CLICK WHERE IT GOES. IT NEEDS NO ROADS TO BE THERE.']);
    fireEvent.click(screen.getByRole('button', { name: 'TRUMPET' }));
    expect(shapes.choose).toHaveBeenCalledWith('TRUMPET');
    unmount();
    const trumpet = show({ held: held('TRUMPET') });
    expect(trumpet.pressed()).toEqual(['TRUMPET']);
    expect(screen.getByText('CLICK WHERE THE TRUMPET GOES: A RING, OR ANYWHERE ON THE MAP. THERE IT BRINGS ITS OWN HIGHWAY AND STREET. R TURNS IT, ESC LETS GO. IT IS LARGE: ZOOM OUT FIRST.')).toBeInTheDocument();
    expect(screen.getByText('FOUR RAMPS, ONE OF THEM A LOOP. EVERY WAY ON AND OFF.')).toBeInTheDocument();
    trumpet.unmount();
    show({ held: held('AUTO') });
    expect(screen.getByText(/^CLICK WHERE THE RAMPS GO\./)).toBeInTheDocument();
  });

  it('has only what can stand at the ring that is picked, the least first', () => {
    const { buttons, pressed, shapes, unmount } = show({ picked: ring });
    expect(screen.getByText('IT PASSES OVER A STREET HERE.')).toBeInTheDocument();
    expect([buttons(), pressed()]).toEqual([['NONE', 'AUTO', 'DIAMOND', 'TWO LOOPS', 'CLOVERLEAF', 'DONE'], ['NONE']]);
    fireEvent.click(screen.getByRole('button', { name: 'DONE' }));
    expect(shapes.letGo).toHaveBeenCalled();
    unmount();
    const end = show({ picked: { ...ring, kind: 'end', shapes: ['TRUMPET', 'NEAR SIDE'] } });
    expect(end.buttons()).toEqual(['NONE', 'AUTO', 'NEAR SIDE', 'TRUMPET', 'DONE']);
    end.unmount();
    // Nothing can be put where the highway is gone.
    expect(show({ picked: { ...ring, kind: 'gone', shapes: [], stands: 'DIAMOND', wants: 'DIAMOND' } }).buttons()).toEqual(['NONE', 'MOVE', 'REMOVE', 'DONE']);
  });

  it('moves and removes what stands there or will', () => {
    const { shapes, status, unmount } = show({ picked: { ...ring, wants: 'DIAMOND' }, shaped: shaped() });
    expect(status()).toBe('FOUR RAMPS.');
    fireEvent.click(screen.getByRole('button', { name: 'MOVE' }));
    fireEvent.click(screen.getByRole('button', { name: 'REMOVE' }));
    expect(shapes.move).toHaveBeenCalled();
    expect(shapes.remove).toHaveBeenCalled();
    unmount();
    // Already on its way out.
    expect(show({ picked: { ...ring, stands: 'DIAMOND', wants: 'NONE' }, shaped: shaped({ at: { a: { shape: 'NONE', says: '', problem: null } } }) }).buttons()).not.toContain('REMOVE');
  });

  it('says why there is no ring where it is still climbing, and comes into sight when a ring is picked', () => {
    const { status, unmount } = show({ rings: [], climbing: true });
    expect(status()).toMatch(/^NO RAMPS YET: IT CROSSES A STREET WHERE IT IS STILL CLIMBING\. DRAW IT LONGER ON BOTH SIDES/);
    unmount();
    const seen = vi.fn();
    Element.prototype.scrollIntoView = seen;
    show().unmount();
    expect(seen).not.toHaveBeenCalled();
    show({ picked: ring });
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('says before a shape is picked that the highway is too short', () => {
    const { status, unmount } = show({ short: '90 MORE AT EACH END' });
    expect(status()).toBe('TOO SHORT FOR RAMPS YET. THE HIGHWAY NEEDS ABOUT 90 MORE AT EACH END, OR A SHORTER RAMP_LENGTH.');
    unmount();
    const wrong = show({ short: '90 MORE AT EACH END', picked: ring, shaped: shaped({ problem: 'NO ROOM.' }) });
    expect(wrong.status()).toBe('NO ROOM.');
    wrong.unmount();
    // One that fits elsewhere says its own.
    expect(show({ short: '90 MORE AT EACH END', picked: ring, shaped: shaped({}) }).status()).not.toMatch(/TOO SHORT/);
  });

  it('says what is in the way, and first what is wrong', () => {
    const way = show({ picked: ring, shaped: shaped({ hits: [1, 2], cut: 1 }) });
    expect(way.status()).toBe('2 BUILDINGS AND 1 STREET IN THE WAY. GENERATE ASKS BEFORE IT REMOVES ANYTHING, AND ONE UNDO BRINGS IT ALL BACK.');
    way.unmount();
    expect(show({ picked: ring, shaped: shaped({ hits: [1], problem: 'NO ROOM.' }) }).status()).toBe('NO ROOM.');
    expect(within(screen.getByRole('region', { name: 'RAMPS TO THE STREET' })).getByRole('group')).toBeInTheDocument();
  });
});
