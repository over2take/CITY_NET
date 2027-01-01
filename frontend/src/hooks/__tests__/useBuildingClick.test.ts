import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useBuildingClick } from '../useBuildingClick';

const hit = (instanceId = 0, props: Partial<PointerEvent> = {}) => ({
  instanceId, stopPropagation: vi.fn(),
  nativeEvent: { clientX: 20, clientY: 15, pointerId: 1, movementX: 0, movementY: 0, ...props } as PointerEvent,
});
function setup() {
  const select = vi.fn();
  const buildings = [{ id: 3 }, { id: 7 }];
  const hook = renderHook((dragging: boolean) =>
    useBuildingClick(dragging, (index = 0) => buildings[index], select), { initialProps: false });
  return { ...hook, select };
}

it('lets a token release through a newly mounted building and through an armed hitbox', () => {
  const { result, rerender, select } = setup();
  const drop = hit();
  result.current.onPointerUp(drop);
  result.current.onPointerDown(hit());
  rerender(true);
  result.current.onPointerUp(drop);
  rerender(false);
  result.current.onPointerUp(drop);
  expect(drop.stopPropagation).not.toHaveBeenCalled();
  expect(select).not.toHaveBeenCalled();
});

it('selects the nearest matching building once and ignores another pointer', () => {
  const { result, select } = setup();
  const down = hit(1);
  result.current.onPointerDown(down);
  result.current.onPointerDown({ ...down, instanceId: 0 });
  result.current.onPointerUp(hit(1, { pointerId: 2 }));
  expect(select).not.toHaveBeenCalled();
  const up = hit(1);
  result.current.onPointerUp(up);
  result.current.onPointerUp(up);
  expect(select.mock.calls).toEqual([[{ id: 7 }]]);
  expect(up.stopPropagation).toHaveBeenCalledTimes(1);
});

it('rejects a different instance, drag movement and releases outside the click threshold', () => {
  const { result, select } = setup();
  result.current.onPointerDown(hit());
  result.current.onPointerUp(hit(1));
  result.current.onPointerDown(hit());
  result.current.onPointerMove(hit(0, { movementX: -10 }));
  result.current.onPointerUp(hit());
  result.current.onPointerDown(hit());
  result.current.onPointerUp(hit(0, { clientY: 25 }));
  expect(select).not.toHaveBeenCalled();
});
