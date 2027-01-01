export const tokenDuration = 3000;

/**
 * One frame of a token gliding to its spot: a share of the way left, by the time since the last frame, and never more than all of
 * it. A hidden tab draws nothing, so its first frame back counts every second away: uncapped, that threw the token off the map (2026-12-23).
 */
export const glide = (from: number, to: number, seconds: number): number => {
  const share = Math.min(1, 2.6 * seconds);
  return from * (1 - share) + to * share;
};

export type Motion = { phase: 'appearing' | 'fading' | 'hidden'; since: number; from: number };

// Reverse from the actual size if removal interrupts placement. A finished
// fade stays at zero until an explicit appearance, even on a slow refresh.
export function tokenFrame(motion: Motion, now: number) {
  const t = Math.max(0, Math.min(1, (now - motion.since) / tokenDuration));
  const entering = motion.phase === 'appearing';
  const amount = entering ? motion.from + (1 - motion.from) * t
    : motion.phase === 'hidden' ? 0 : motion.from * (1 - t);
  return {
    /** How much of it is there: its size, and how solid it is. */
    scaleMult: amount,
    rotationSpeed: 1 + 20 * (1 - amount),
  };
}
