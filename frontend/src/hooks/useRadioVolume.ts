import { useEffect, type RefObject } from 'react';

/**
 * The radio's loudness (fix, 2026-12-05; the user: "when playing something for the first time it seems to play it at full
 * blast"): its own slider times the master's, nothing while sound is off. A saved value that isn't a number counts as its
 * default, since an audio element given a non-number throws.
 */
export const radioVolume = (music: number, master: number, enabled: boolean): number => {
  if (!enabled) return 0;
  const part = (v: number, fallback: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback);
  return part(music, 0.8) * part(master, 0.5);
};

/**
 * Keeps the radio's audio element at radioVolume. `present` is whether the element is on the page: it is drawn only once
 * signed in, so a volume set before then reached nothing, and the element played at the browser's own 100% until a slider
 * or mute was touched.
 */
export function useRadioVolume(
  audioRef: RefObject<HTMLAudioElement | null>,
  { music, master, enabled, present }: { music: number; master: number; enabled: boolean; present: boolean },
) {
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = radioVolume(music, master, enabled);
  }, [audioRef, music, master, enabled, present]);
}
