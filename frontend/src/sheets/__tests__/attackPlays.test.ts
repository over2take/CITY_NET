import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { ANIMATIONS, animationOf, colorOf } from '../attackPlays';

const { STANDARD } = createRequire(import.meta.url)('../../../../backend/systemBuilder/damageTypes.js');

/** What a hit plays and in what color (approved mockup weapon-animations, answers 1 A and 2 A, 2026-12-22). */
describe('which animation', () => {
  it('the one said; unsaid, or one this app hasn\'t got, as its way starts', () => {
    expect(animationOf('beam', 'melee').name).toBe('BEAM');
    expect([animationOf(null, 'melee').id, animationOf(undefined, 'ranged').id, animationOf('sneeze', 'ranged').id]).toEqual(['slash', 'shot', 'shot']);
  });
});

describe('its color', () => {
  const shot = animationOf('shot', 'ranged');
  it('its damage type\'s, else red for MELEE and amber for RANGED; a strike\'s is its own', () => {
    expect([colorOf(shot, 'ranged', 'cold'), colorOf(shot, 'ranged', null), colorOf(shot, 'melee', 'the_gms_own')]).toEqual(['#7fd8ff', '#ffaa00', '#ff4444']);
    expect(ANIMATIONS.filter((a) => a.own).map((a) => a.id)).toEqual(['lightning', 'fire', 'ice', 'water']);
    expect(colorOf(animationOf('ice', 'melee'), 'melee', 'fire')).toBe('#7fd8ff');
  });

  it('every starter damage type but PHYSICAL has one, each its own', () => {
    const drawn = (STANDARD as { id: string }[]).map(({ id }) => [id, colorOf(shot, 'ranged', id)]);
    expect(drawn.filter(([, c]) => c === '#ffaa00').map(([id]) => id)).toEqual(['physical']);
    expect(new Set(drawn.map(([, c]) => c)).size).toBe(drawn.length);
  });
});
