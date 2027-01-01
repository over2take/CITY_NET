import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { radioVolume, useRadioVolume } from '../useRadioVolume';

/**
 * The radio's volume (fix, 2026-12-05): its own slider times the master's, and set on the audio element once it is there,
 * which is only after sign-in. Before, it was set while there was no element and the radio played at full volume.
 */

describe('radioVolume', () => {
  it('the radio\'s own slider times the master\'s; nothing with sound off', () => {
    expect(radioVolume(0.8, 0.5, true)).toBeCloseTo(0.4);
    expect(radioVolume(1, 1, true)).toBe(1);
    expect(radioVolume(0.8, 0.5, false)).toBe(0);
  });

  it('kept between 0 and 1, and a saved value that isn\'t a number counted as its default', () => {
    expect(radioVolume(2, 1, true)).toBe(1);
    expect(radioVolume(-1, 0.5, true)).toBe(0);
    expect(radioVolume(NaN, 1, true)).toBeCloseTo(0.8);
    expect(radioVolume(1, NaN, true)).toBeCloseTo(0.5);
  });
});

describe('useRadioVolume', () => {
  it('sets the element once it is there, as after sign-in, without a slider touched', () => {
    const ref: { current: HTMLAudioElement | null } = { current: null };
    const values = { music: 0.8, master: 0.5, enabled: true, present: false };
    const { rerender } = renderHook((v) => useRadioVolume(ref, v), { initialProps: values });
    // Signed in: the element is drawn, nothing else changed.
    const audio = document.createElement('audio');
    expect(audio.volume).toBe(1);
    ref.current = audio;
    rerender({ ...values, present: true });
    expect(audio.volume).toBeCloseTo(0.4);
  });

  it('follows the master slider and mute', () => {
    const audio = document.createElement('audio');
    const ref = { current: audio };
    const values = { music: 0.8, master: 0.5, enabled: true, present: true };
    const { rerender } = renderHook((v) => useRadioVolume(ref, v), { initialProps: values });
    rerender({ ...values, master: 0.25 });
    expect(audio.volume).toBeCloseTo(0.2);
    rerender({ ...values, master: 0.25, enabled: false });
    expect(audio.volume).toBe(0);
  });
});
