import { useRef } from 'react';
import type { ThreeEvent } from '@react-three/fiber';

type Hit = Pick<ThreeEvent<PointerEvent>, 'nativeEvent' | 'instanceId' | 'stopPropagation'>;

// A captured token can release over a different mesh, including one that was
// just mounted for overlap. Never consume that release as a building click.
export function useBuildingClick<T extends { id: number }>(
  dragging: boolean | undefined,
  target: (index?: number) => T | undefined,
  select: (building: T) => void,
) {
  const press = useRef<{ event: PointerEvent; id: number; distance: number } | null>(null);
  return {
    onPointerDown({ nativeEvent, instanceId }: Hit) {
      // One ray can hit several instances. Keep the nearest one.
      if (press.current?.event === nativeEvent) return;
      const building = target(instanceId);
      press.current = building && !dragging ? { event: nativeEvent, id: building.id, distance: 0 } : null;
    },
    onPointerMove({ nativeEvent: e }: Hit) {
      const start = press.current;
      if (start && start.event.pointerId === e.pointerId) {
        start.distance += Math.abs(e.movementX) + Math.abs(e.movementY);
      }
    },
    onPointerUp(hit: Hit) {
      const start = press.current;
      const e = hit.nativeEvent;
      if (!start || start.event.pointerId !== e.pointerId) return;
      press.current = null;
      if (dragging || start.distance >= 10) return;
      // Movement outside this hitbox does not reach onPointerMove.
      if (Math.abs(start.event.clientX - e.clientX) + Math.abs(start.event.clientY - e.clientY) >= 10) return;
      const building = target(hit.instanceId);
      if (!building || building.id !== start.id) return;
      hit.stopPropagation();
      select(building);
    },
  };
}
