import { useEffect, useRef } from 'react';
import type { View } from './cameraView';

// '@react-three/fiber' for a test on makeView: what is rendered while a view is the `current` one belongs to it, its frames with it.

export const fiber: { current: View | null } = { current: null };

export const useThree = (pick?: (state: View['state']) => unknown) => (pick ? pick(fiber.current!.state) : fiber.current!.state);

export const useFrame = (run: (state: object, delta: number) => void, order = 0) => {
  const latest = useRef(run);
  useEffect(() => { latest.current = run; });
  useEffect(() => {
    const { frames } = fiber.current!;
    const frame = { run: (state: object, delta: number) => latest.current(state, delta), order };
    frames.push(frame);
    return () => { frames.splice(frames.indexOf(frame), 1); };
  }, [order]);
};
