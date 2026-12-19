export const tokenDuration = 3000;
export type Motion = { phase: 'appearing' | 'fading' | 'hidden'; since: number; from: number };

// Reverse from the actual size if removal interrupts placement. A finished
// fade stays at zero until an explicit appearance, even on a slow refresh.
export function tokenFrame(motion: Motion, now: number, opacity: number) {
  const t = Math.max(0, Math.min(1, (now - motion.since) / tokenDuration));
  const entering = motion.phase === 'appearing';
  const amount = entering ? motion.from + (1 - motion.from) * t
    : motion.phase === 'hidden' ? 0 : motion.from * (1 - t);
  return {
    scaleMult: amount,
    baseOpacity: opacity * amount,
    rotationSpeed: 1 + 20 * (1 - amount),
  };
}
